// Member-level work for the SA engine (SA-02): member loads in local axes, the consistent (equivalent nodal)
// load vector, moment releases by static condensation, and internal forces / deflection along a member.
// Local member axes: x from end a to end b, y 90° counterclockwise from x. Local dofs [ua, va, θa, ub, vb, θb].
import type { Diagram, LocalLoad, Mat, SaMemberLoad, Station } from "./types";

// 5-point Gauss-Legendre on [-1, 1]: exact up to degree 9 (Hermite cubic × linear load is degree 4).
const GX = [0, -0.5384693101056831, 0.5384693101056831, -0.9061798459386640, 0.9061798459386640];
const GW = [0.5688888888888889, 0.4786286704993665, 0.4786286704993665, 0.2369268850561891, 0.2369268850561891];

/** Shape functions at ξ (mm from a) on a member of length L, for local dofs [ua, va, θa, ub, vb, θb]. */
export function shape(xi: number, L: number): number[] {
  const s = xi / L;
  return [1 - s, 1 - 3 * s * s + 2 * s ** 3, L * (s - 2 * s * s + s ** 3), s, 3 * s * s - 2 * s ** 3, L * (s ** 3 - s * s)];
}

/** Converts a member load to local axes on a member with direction cosines (c, s). Returns an error string if invalid. */
export function toLocal(ml: SaMemberLoad, L: number, c: number, s: number): LocalLoad | string {
  const rot = (gx: number, gy: number): [number, number] => (ml.axes === "global" ? [c * gx + s * gy, -s * gx + c * gy] : [gx, gy]);
  if (ml.kind === "point") {
    if (!(Number.isFinite(ml.at) && ml.at >= 0 && ml.at <= L)) return `A point load on member ${ml.member} must sit between 0 and ${+L.toFixed(1)} mm from its start.`;
    const [qx, qy] = rot(ml.Px ?? 0, ml.Py ?? 0);
    return { s: ml.at, e: ml.at, qx1: qx, qy1: qy, qx2: qx, qy2: qy, point: true };
  }
  const a = ml.from ?? 0, b = ml.to ?? L;
  if (!(Number.isFinite(a) && Number.isFinite(b) && a >= 0 && b <= L * (1 + 1e-12) && b > a))
    return `A distributed load on member ${ml.member} needs 0 ≤ from < to ≤ ${+L.toFixed(1)} mm.`;
  const [qx1, qy1] = rot(ml.wx1 ?? 0, ml.wy1 ?? 0);
  const [qx2, qy2] = rot(ml.wx2 ?? ml.wx1 ?? 0, ml.wy2 ?? ml.wy1 ?? 0);
  return { s: a, e: Math.min(b, L), qx1, qy1, qx2, qy2, point: false };
}

/** Consistent load vector p (equivalent nodal loads, local axes) of a set of local member loads. */
export function equivalentLoads(loads: LocalLoad[], L: number): number[] {
  const p = [0, 0, 0, 0, 0, 0];
  for (const ld of loads) {
    if (ld.point) {
      const N = shape(ld.s, L);
      for (let i = 0; i < 6; i++) p[i] += N[i] * (i === 0 || i === 3 ? ld.qx1 : ld.qy1);
      continue;
    }
    const h = (ld.e - ld.s) / 2, m = (ld.s + ld.e) / 2;
    for (let g = 0; g < 5; g++) {
      const xi = m + h * GX[g], t = (xi - ld.s) / (ld.e - ld.s), w = GW[g] * h;
      const qx = ld.qx1 + (ld.qx2 - ld.qx1) * t, qy = ld.qy1 + (ld.qy2 - ld.qy1) * t, N = shape(xi, L);
      for (let i = 0; i < 6; i++) p[i] += w * N[i] * (i === 0 || i === 3 ? qx : qy);
    }
  }
  return p;
}

/** Statically condenses released dofs R (2 = θa, 5 = θb) out of k and p. Rows/columns of R become zero. */
export function condense(k: Mat, p: number[], R: number[]): { k: Mat; p: number[] } {
  if (!R.length) return { k, p };
  const inv = invSmall(R.map((i) => R.map((j) => k[i][j])));
  const kc = k.map((r) => [...r]), pc = [...p];
  for (let i = 0; i < 6; i++) {
    if (R.includes(i)) continue;
    const kiR = R.map((r) => k[i][r]);
    const w = R.map((_, a) => kiR.reduce((s, v, b) => s + v * inv[b][a], 0)); // k_iR · k_RR⁻¹
    for (let j = 0; j < 6; j++) kc[i][j] = R.includes(j) ? 0 : k[i][j] - w.reduce((s, v, a) => s + v * k[R[a]][j], 0);
    pc[i] = p[i] - w.reduce((s, v, a) => s + v * p[R[a]], 0);
  }
  for (const r of R) { kc[r] = Array(6).fill(0); pc[r] = 0; }
  return { k: kc, p: pc };
}

/** Rotations at released ends: d_R = k_RR⁻¹ (p_R − k_RO d_O), from the unreleased k and p. */
export function releasedRotations(k: Mat, p: number[], d: number[], R: number[]): number[] {
  if (!R.length) return d;
  const inv = invSmall(R.map((i) => R.map((j) => k[i][j])));
  const rhs = R.map((r) => p[r] - d.reduce((s, v, j) => (R.includes(j) ? s : s + k[r][j] * v), 0));
  const out = [...d];
  R.forEach((r, a) => (out[r] = rhs.reduce((s, v, b) => s + inv[a][b] * v, 0)));
  return out;
}

function invSmall(A: Mat): Mat {
  if (A.length === 1) return [[1 / A[0][0]]];
  const det = A[0][0] * A[1][1] - A[0][1] * A[1][0];
  return [[A[1][1] / det, -A[0][1] / det], [-A[1][0] / det, A[0][0] / det]];
}

/** Internal forces at x (mm from a), from end-a forces [Na, Va, Ma] acting on the member and the loads on [0, x].
 *  `incl` decides whether a point load exactly at x is included (true = just right of it). */
export function stationAt(end: number[], loads: LocalLoad[], x: number, incl = true): Station {
  let Fx = end[0], Fy = end[1], Mo = -end[2] + end[1] * x; // Mo = sagging moment
  for (const ld of loads) {
    if (ld.point) {
      if (ld.s < x || (incl && ld.s === x)) { Fx += ld.qx1; Fy += ld.qy1; Mo += ld.qy1 * (x - ld.s); }
      continue;
    }
    if (x <= ld.s) continue;
    const t = Math.min(x, ld.e) - ld.s, len = ld.e - ld.s, d = x - ld.s;
    const kx = (ld.qx2 - ld.qx1) / len, ky = (ld.qy2 - ld.qy1) / len;
    Fx += ld.qx1 * t + (kx * t * t) / 2;
    Fy += ld.qy1 * t + (ky * t * t) / 2;
    Mo += ld.qy1 * (d * t - (t * t) / 2) + ky * ((d * t * t) / 2 - t ** 3 / 3);
  }
  return { x, N: -Fx, V: Fy, M: Mo };
}

/** N/V/M and deflection along a member. EI in N·mm², dl = local end displacements. */
export function diagram(end: number[], loads: LocalLoad[], L: number, EI: number, dl: number[], n = 96): Diagram {
  // Stations: a uniform grid, plus both sides of every point load and the ends of every distributed load.
  const pts: { x: number; incl: boolean }[] = [];
  for (let i = 0; i <= n; i++) pts.push({ x: (L * i) / n, incl: true });
  for (const ld of loads) {
    if (ld.point) { pts.push({ x: ld.s, incl: false }, { x: ld.s, incl: true }); }
    else { pts.push({ x: ld.s, incl: true }, { x: ld.e, incl: true }); }
  }
  pts.sort((p, q) => p.x - q.x || Number(p.incl) - Number(q.incl));
  const uniq = pts.filter((p, i) => i === 0 || p.x !== pts[i - 1].x || p.incl !== pts[i - 1].incl);
  // A point load at the very start or end changes nothing inside the member: keep one station there.
  const st = uniq
    .filter((p) => !((p.x === 0 && !p.incl) || (p.x === L && p.incl && uniq.some((q) => q.x === L && !q.incl))))
    .map((p) => stationAt(end, loads, p.x, p.incl));

  // Deflection: v'' = M/EI integrated twice on a fine grid (trapezoid), with v(0) = va and v(L) = vb.
  const m = n * 10, h = L / m, kap = Array.from({ length: m + 1 }, (_, i) => stationAt(end, loads, i * h).M / EI);
  const th = [0], w = [0];
  for (let i = 1; i <= m; i++) th.push(th[i - 1] + ((kap[i - 1] + kap[i]) * h) / 2);
  for (let i = 1; i <= m; i++) w.push(w[i - 1] + ((th[i - 1] + th[i]) * h) / 2);
  const C1 = (dl[4] - dl[1] - w[m]) / L;
  const vAt = (x: number) => {
    const f = Math.min(m - 1, Math.floor(x / h)), r = x / h - f;
    return dl[1] + C1 * x + w[f] + (w[f + 1] - w[f]) * r;
  };

  const out: Diagram = {
    x: st.map((s) => s.x), N: st.map((s) => s.N), V: st.map((s) => s.V), M: st.map((s) => s.M), v: st.map((s) => vAt(s.x)),
    max: { N: [0, 0], V: [0, 0], M: [0, 0], v: [0, 0] }, at: { Mmin: 0, Mmax: 0, vmin: 0, vmax: 0 },
  };
  // Moment extremes also where V changes sign between stations (refined by bisection on the exact V).
  const cand = st.map((s) => ({ x: s.x, M: s.M }));
  for (let i = 1; i < st.length; i++) {
    const a = st[i - 1], b = st[i];
    if (b.x > a.x && a.V * b.V < 0) {
      let lo = a.x, hi = b.x;
      for (let k = 0; k < 60; k++) { const mid = (lo + hi) / 2; if (stationAt(end, loads, mid).V * a.V > 0) lo = mid; else hi = mid; }
      const x = (lo + hi) / 2; cand.push({ x, M: stationAt(end, loads, x).M });
    }
  }
  const mm = (a: number[]): [number, number] => [Math.min(...a), Math.max(...a)];
  out.max.N = mm(out.N); out.max.V = mm(out.V); out.max.M = mm(cand.map((c) => c.M));
  const vs = Array.from({ length: m + 1 }, (_, i) => vAt(i * h));
  out.max.v = mm(vs);
  out.at.Mmin = cand.reduce((b, c) => (c.M < b.M ? c : b)).x; out.at.Mmax = cand.reduce((b, c) => (c.M > b.M ? c : b)).x;
  out.at.vmin = vs.indexOf(out.max.v[0]) * h; out.at.vmax = vs.indexOf(out.max.v[1]) * h;
  return out;
}
