// Dense linear algebra for the SA engine: Cholesky solve of the symmetric positive-definite stiffness matrix.
// 2D frames of a few hundred nodes stay well under a second in the browser; a banded solver comes with 3D (SA-15).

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
