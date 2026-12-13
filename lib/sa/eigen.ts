// v2.24.0 (SA-11): symmetric eigenvalue solver for buckling (and modal analysis, SA-12). Pure TypeScript.
// The generalized problem K φ = λ G φ, with K symmetric positive definite (the stiffness of a stable structure)
// and G symmetric, is turned into a standard one with the Cholesky factor K = L Lᵀ:
// A = L⁻¹ G L⁻ᵀ, A y = μ y, μ = 1/λ, φ = L⁻ᵀ y. Only the few largest μ (lowest positive λ) are needed: A is reduced
// to tridiagonal form (Householder), μ found by Sturm bisection and y by inverse iteration. jacobiEigen (all
// eigenpairs) is kept as an independent cross-check in scripts/sa-second-check.ts. No package is needed.

/** Every eigenvalue and eigenvector of a symmetric matrix (cyclic Jacobi). Vectors are the columns of `vectors`. */
export function jacobiEigen(A0: Float64Array[], maxSweeps = 60): { values: Float64Array; vectors: Float64Array[] } {
  const n = A0.length, A = A0.map((r) => Float64Array.from(r));
  const V = Array.from({ length: n }, (_, i) => { const r = new Float64Array(n); r[i] = 1; return r; });
  let norm = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) norm += A[i][j] * A[i][j];
  const tol = 1e-30 * (norm || 1);
  for (let sweep = 0; sweep < maxSweeps; sweep++) {
    let off = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += A[i][j] * A[i][j];
    if (off <= tol) break;
    for (let p = 0; p < n - 1; p++) for (let q = p + 1; q < n; q++) {
      const apq = A[p][q];
      if (Math.abs(apq) < 1e-300) continue;
      const app = A[p][p], aqq = A[q][q];
      const th = (aqq - app) / (2 * apq), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < n; k++) {
        const akp = A[k][p], akq = A[k][q];
        A[k][p] = c * akp - s * akq; A[k][q] = s * akp + c * akq;
      }
      for (let k = 0; k < n; k++) {
        const apk = A[p][k], aqk = A[q][k];
        A[p][k] = c * apk - s * aqk; A[q][k] = s * apk + c * aqk;
      }
      A[p][q] = A[q][p] = 0;
      for (let k = 0; k < n; k++) {
        const vkp = V[k][p], vkq = V[k][q];
        V[k][p] = c * vkp - s * vkq; V[k][q] = s * vkp + c * vkq;
      }
    }
  }
  return { values: Float64Array.from(A.map((r, i) => r[i])), vectors: V };
}

/** Lower Cholesky factor of a symmetric positive definite matrix, or the row where it fails. */
export function cholesky(K: Float64Array[], relTol = 1e-12): { ok: true; L: Float64Array[] } | { ok: false; row: number } {
  const n = K.length;
  let maxDiag = 0;
  for (let i = 0; i < n; i++) maxDiag = Math.max(maxDiag, Math.abs(K[i][i]));
  const tol = relTol * (maxDiag || 1), L = K.map(() => new Float64Array(n));
  for (let j = 0; j < n; j++) {
    let d = K[j][j];
    for (let k = 0; k < j; k++) d -= L[j][k] * L[j][k];
    if (!(d > tol)) return { ok: false, row: j };
    const ljj = Math.sqrt(d);
    L[j][j] = ljj;
    for (let i = j + 1; i < n; i++) {
      let s = K[i][j];
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      L[i][j] = s / ljj;
    }
  }
  return { ok: true, L };
}

/** The k largest eigenvalues of a symmetric matrix with their unit eigenvectors, largest first: Householder reduction to
 *  tridiagonal form, Sturm-sequence bisection for the eigenvalues, inverse iteration on the full matrix for the vectors.
 *  Much faster than Jacobi when only a few modes are needed. */
export function topEigen(A0: Float64Array[], k: number): { values: number[]; vectors: Float64Array[] } {
  const n = A0.length, A = A0.map((r) => Float64Array.from(r));
  if (!n) return { values: [], vectors: [] };
  // Householder: A ← H A H column by column; only the tridiagonal (d, e) is kept.
  for (let c = 0; c < n - 2; c++) {
    let nrm = 0;
    for (let i = c + 1; i < n; i++) nrm += A[i][c] * A[i][c];
    nrm = Math.sqrt(nrm);
    if (nrm < 1e-300) continue;
    const alpha = A[c + 1][c] > 0 ? -nrm : nrm, v = new Float64Array(n);
    for (let i = c + 1; i < n; i++) v[i] = A[i][c];
    v[c + 1] -= alpha;
    let vn = 0;
    for (let i = c + 1; i < n; i++) vn += v[i] * v[i];
    vn = Math.sqrt(vn);
    if (vn < 1e-300) continue;
    for (let i = c + 1; i < n; i++) v[i] /= vn;
    const p = new Float64Array(n);
    for (let i = c + 1; i < n; i++) { let t = 0; const r = A[i]; for (let j = c + 1; j < n; j++) t += r[j] * v[j]; p[i] = 2 * t; }
    let K = 0;
    for (let i = c + 1; i < n; i++) K += v[i] * p[i];
    for (let i = c + 1; i < n; i++) p[i] -= K * v[i]; // w = 2Av − 2(vᵀAv)v
    for (let i = c + 1; i < n; i++) { const r = A[i], vi = v[i], pi = p[i]; for (let j = c + 1; j < n; j++) r[j] -= vi * p[j] + pi * v[j]; }
    A[c + 1][c] = A[c][c + 1] = alpha;
    for (let i = c + 2; i < n; i++) A[i][c] = A[c][i] = 0;
  }
  const d = Array.from({ length: n }, (_, i) => A[i][i]), e = Array.from({ length: n - 1 }, (_, i) => A[i + 1][i]);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) { const r = (i > 0 ? Math.abs(e[i - 1]) : 0) + (i < n - 1 ? Math.abs(e[i]) : 0); lo = Math.min(lo, d[i] - r); hi = Math.max(hi, d[i] + r); }
  const scale = Math.max(Math.abs(lo), Math.abs(hi), 1e-300);
  const below = (x: number) => { // how many eigenvalues are below x
    let cnt = 0, q = d[0] - x;
    if (q < 0) cnt++;
    for (let i = 1; i < n; i++) { q = d[i] - x - (e[i - 1] * e[i - 1]) / (q === 0 ? 1e-300 * scale : q); if (q < 0) cnt++; }
    return cnt;
  };
  const values: number[] = [];
  for (let m = 0; m < Math.min(k, n); m++) {
    const target = n - 1 - m; // index from the bottom
    let a = lo, b = hi;
    for (let it = 0; it < 200 && b - a > 1e-15 * scale; it++) { const mid = (a + b) / 2; if (below(mid) > target) b = mid; else a = mid; }
    values.push((a + b) / 2);
  }
  // Vectors: inverse iteration with (A0 − σI), σ just off the eigenvalue, Gram-Schmidt against the vectors found.
  const vectors: Float64Array[] = [];
  for (const mu of values) {
    const sig = mu + 1e-10 * scale, M = A0.map((r, i) => { const x = Float64Array.from(r); x[i] -= sig; return x; }), piv = Array.from({ length: n }, (_, i) => i);
    for (let c = 0; c < n; c++) {
      let best = c;
      for (let i = c + 1; i < n; i++) if (Math.abs(M[i][c]) > Math.abs(M[best][c])) best = i;
      [M[c], M[best]] = [M[best], M[c]]; [piv[c], piv[best]] = [piv[best], piv[c]];
      if (Math.abs(M[c][c]) < 1e-300) M[c][c] = 1e-300 * scale;
      for (let i = c + 1; i < n; i++) { const f = (M[i][c] /= M[c][c]); if (f) for (let j = c + 1; j < n; j++) M[i][j] -= f * M[c][j]; }
    }
    const solve = (b: Float64Array) => {
      const x = Float64Array.from(piv.map((p) => b[p]));
      for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) x[i] -= M[i][j] * x[j];
      for (let i = n - 1; i >= 0; i--) { for (let j = i + 1; j < n; j++) x[i] -= M[i][j] * x[j]; x[i] /= M[i][i]; }
      return x;
    };
    let x = Float64Array.from({ length: n }, (_, i) => 1 + ((i * 7919) % 13) / 13);
    for (let it = 0; it < 4; it++) {
      for (const v of vectors) { let t = 0; for (let i = 0; i < n; i++) t += v[i] * x[i]; for (let i = 0; i < n; i++) x[i] -= t * v[i]; }
      x = solve(x);
      let nr = 0;
      for (let i = 0; i < n; i++) nr += x[i] * x[i];
      nr = Math.sqrt(nr) || 1;
      for (let i = 0; i < n; i++) x[i] /= nr;
    }
    for (const v of vectors) { let t = 0; for (let i = 0; i < n; i++) t += v[i] * x[i]; for (let i = 0; i < n; i++) x[i] -= t * v[i]; }
    let nr = 0;
    for (let i = 0; i < n; i++) nr += x[i] * x[i];
    nr = Math.sqrt(nr) || 1;
    vectors.push(x.map((v) => v / nr));
  }
  return { values, vectors };
}

/** K φ = λ G φ for K = L Lᵀ (given L) and symmetric G. Returns the k largest μ = 1/λ with their φ, largest first. */
export function generalized(L: Float64Array[], G: Float64Array[], k = 6): { mu: number; phi: Float64Array }[] {
  const n = L.length;
  // B = L⁻¹ G (forward substitution on each column), then A = B L⁻ᵀ = (L⁻¹ Bᵀ)ᵀ; A is symmetric.
  const fwd = (b: Float64Array) => { const y = new Float64Array(n); for (let i = 0; i < n; i++) { let s = b[i]; const r = L[i]; for (let q = 0; q < i; q++) s -= r[q] * y[q]; y[i] = s / r[i]; } return y; };
  const cols = Array.from({ length: n }, (_, j) => fwd(Float64Array.from(G.map((r) => r[j])))); // column j of L⁻¹G
  const A = Array.from({ length: n }, () => new Float64Array(n));
  for (let j = 0; j < n; j++) { const y = fwd(Float64Array.from(cols.map((c) => c[j]))); for (let i = 0; i < n; i++) A[j][i] = y[i]; }
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const v = (A[i][j] + A[j][i]) / 2; A[i][j] = A[j][i] = v; }
  const { values, vectors } = topEigen(A, k);
  return values.map((mu, m) => {
    const y = vectors[m], phi = new Float64Array(n);
    for (let i = n - 1; i >= 0; i--) { let s = y[i]; for (let r = i + 1; r < n; r++) s -= L[r][i] * phi[r]; phi[i] = s / L[i][i]; } // Lᵀ φ = y
    return { mu, phi };
  });
}
