// Dense linear algebra for the SA engine: Cholesky solve of the symmetric positive-definite stiffness matrix.
// 2D frames of a few hundred nodes stay well under a second in the browser; the 3D engine (SA-15) uses the banded
// solver at the end of this file.

export type CholOk = { ok: true; x: Float64Array };
export type CholFail = { ok: false; row: number };

/** Solves K x = F (K symmetric). Fails at the first pivot that is not clearly positive, which in a stiffness
 *  matrix means the structure can move without straining (a mechanism) along that degree of freedom. */
export function cholSolve(K: Float64Array[], F: Float64Array, relTol = 1e-12): CholOk | CholFail {
  const n = F.length;
  let maxDiag = 0;
  for (let i = 0; i < n; i++) maxDiag = Math.max(maxDiag, Math.abs(K[i][i]));
  const tol = relTol * (maxDiag || 1);
  const L = K.map((r) => Float64Array.from(r));
  for (let j = 0; j < n; j++) {
    let d = L[j][j];
    for (let k = 0; k < j; k++) d -= L[j][k] * L[j][k];
    if (!(d > tol)) return { ok: false, row: j };
    const ljj = Math.sqrt(d);
    L[j][j] = ljj;
    for (let i = j + 1; i < n; i++) {
      let s = L[i][j];
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      L[i][j] = s / ljj;
    }
  }
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) { let s = F[i]; for (let k = 0; k < i; k++) s -= L[i][k] * y[k]; y[i] = s / L[i][i]; }
  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < n; k++) s -= L[k][i] * x[k]; x[i] = s / L[i][i]; }
  return { ok: true, x };
}

export const matMul = (A: number[][], B: number[][]) =>
  A.map((row) => B[0].map((_, j) => row.reduce((s, a, k) => s + a * B[k][j], 0)));
export const transpose = (A: number[][]) => A[0].map((_, j) => A.map((r) => r[j]));
export const matVec = (A: number[][], v: number[]) => A.map((row) => row.reduce((s, a, k) => s + a * v[k], 0));

/** v3.0.0 (SA-15): banded Cholesky for the 3D engine. K is given as rows of (column, value) pairs for its upper
 *  triangle within half-bandwidth hb (K[i][j] for i ≤ j ≤ i + hb). Storage and work grow with n·hb and n·hb²
 *  instead of n² and n³, so a 3D frame of a few thousand degrees of freedom still solves in the browser.
 *  Fails like cholSolve at the first pivot that is not clearly positive (a mechanism along that DOF). */
export type Band = { n: number; hb: number; a: Float64Array }; // a[i*(hb+1) + (j-i)] = K[i][j], i ≤ j ≤ i+hb

export const bandNew = (n: number, hb: number): Band => ({ n, hb, a: new Float64Array(n * (hb + 1)) });
export function bandAdd(B: Band, i: number, j: number, v: number) {
  if (j < i) [i, j] = [j, i];
  if (j - i > B.hb) throw new Error(`band: (${i}, ${j}) outside half-bandwidth ${B.hb}`);
  B.a[i * (B.hb + 1) + (j - i)] += v;
}
export const bandGet = (B: Band, i: number, j: number) => {
  if (j < i) [i, j] = [j, i];
  return j - i > B.hb ? 0 : B.a[i * (B.hb + 1) + (j - i)];
};

/** Factorises B in place as Uᵀ U (U upper, banded) and solves for each right-hand side. */
export function bandSolve(B: Band, rhs: Float64Array[], relTol = 1e-12): { ok: true; x: Float64Array[] } | CholFail {
  const { n, hb } = B, w = hb + 1, a = Float64Array.from(B.a);
  let maxDiag = 0;
  for (let i = 0; i < n; i++) maxDiag = Math.max(maxDiag, Math.abs(a[i * w]));
  const tol = relTol * (maxDiag || 1);
  for (let i = 0; i < n; i++) {
    let d = a[i * w];
    for (let k = Math.max(0, i - hb); k < i; k++) { const u = a[k * w + (i - k)]; d -= u * u; }
    if (!(d > tol)) return { ok: false, row: i };
    const uii = Math.sqrt(d);
    a[i * w] = uii;
    const jEnd = Math.min(n - 1, i + hb);
    for (let j = i + 1; j <= jEnd; j++) {
      let s = a[i * w + (j - i)];
      for (let k = Math.max(0, j - hb); k < i; k++) s -= a[k * w + (i - k)] * a[k * w + (j - k)];
      a[i * w + (j - i)] = s / uii;
    }
  }
  const x = rhs.map((F) => {
    const y = Float64Array.from(F);
    for (let i = 0; i < n; i++) { let s = y[i]; for (let k = Math.max(0, i - hb); k < i; k++) s -= a[k * w + (i - k)] * y[k]; y[i] = s / a[i * w]; }
    for (let i = n - 1; i >= 0; i--) { let s = y[i]; const jEnd = Math.min(n - 1, i + hb); for (let j = i + 1; j <= jEnd; j++) s -= a[i * w + (j - i)] * y[j]; y[i] = s / a[i * w]; }
    return y;
  });
  return { ok: true, x };
}

/** Reverse Cuthill-McKee order of graph nodes 0..n-1 (adjacency lists), started from a lowest-degree node in each
 *  connected part. Numbering the nodes in this order keeps the stiffness band narrow. */
export function rcm(adj: number[][]): number[] {
  const n = adj.length, seen = new Uint8Array(n), order: number[] = [];
  const byDeg = [...Array(n).keys()].sort((p, q) => adj[p].length - adj[q].length);
  for (const s of byDeg) {
    if (seen[s]) continue;
    seen[s] = 1; const queue = [s];
    for (let h = 0; h < queue.length; h++) {
      const v = queue[h]; order.push(v);
      for (const u of [...adj[v]].sort((p, q) => adj[p].length - adj[q].length)) if (!seen[u]) { seen[u] = 1; queue.push(u); }
    }
  }
  return order.reverse();
}
