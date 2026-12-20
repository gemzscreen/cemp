// v3.0.0 (SA-15): 3D frame analysis by the direct stiffness method. Pure TypeScript, no DOM, no dependencies.
// Each node has 6 degrees of freedom (ux, uy, uz, rx, ry, rz); members are Euler-Bernoulli beams with St Venant
// torsion (no warping), rigidly connected, or axial-only truss bars. The stiffness is stored as a band after the
// nodes are renumbered by reverse Cuthill-McKee, and solved by banded Cholesky (lib/sa/linalg.ts).
// Units: N, mm, N·mm, MPa. Global axes as in 2D: X right, Y up, Z towards the viewer (right-handed), so a 2D model
// is the plane Z = 0. Rotations and moments are vectors, positive by the right-hand rule about each axis.
//
// Member local axes: x from end a to end b. For a member that is not vertical, local y lies in the vertical plane
// through the member and points up, and z = x × y is horizontal. For a vertical member, z is global Z and
// y = z × x. `roll` (degrees) then turns y and z about x. Iz is the second moment for bending in the local x-y plane
// (deflection v along y), Iy for bending in the x-z plane (deflection w along z), J the torsion constant.
//
// v3.12.0 (SA-24): member loads can be point loads anywhere along the member and partial or trapezoidal distributed
// loads (fixed-end forces by 3-point Gauss over each loaded length, exact for linear loads on the cubic beam shape
// functions); members can be pinned at either end (both bending moments released, by static condensation of the
// element; torsion and axial force still carried); and a model can carry its self-weight as dead load (γ·A per mm,
// down along global Y; truss bars take it half at each end node).
import { bandAdd, bandNew, bandSolve, rcm } from "./linalg";
import type { Fix, Mat } from "./types";
import type { LoadCase } from "./combos";

export type Sa3Node = { id: string; x: number; y: number; z: number };
export type Sa3Member = { id: string; a: string; b: string; E: number; G: number; A: number; Iy: number; Iz: number; J: number; roll?: number; truss?: boolean;
  /** v3.2.0 (SA-17), design only: library section key and steel design lengths in mm (missing = member length, kx = 1). */
  sec?: string; kx?: number; ly?: number; lb?: number;
  /** v3.12.0 (SA-24): pinned at end a / end b (My and Mz released there), and the unit weight γ in kN/m³ for
   *  self-weight (default 77, steel; NSCP 2015 Table 204-1). */
  ra?: boolean; rb?: boolean; g?: number;
  /** v3.20.0 (SA-31), RC design only: bars set on an RC beam or column (missing values are designed). */
  rc?: import("./rc").RcBars; col?: import("./rccol").ColBars };
export type Sa3Support = { node: string; ux?: Fix; uy?: Fix; uz?: Fix; rx?: Fix; ry?: Fix; rz?: Fix };
/** `lc` (v3.2.0, SA-17): the load case, default D. analyse3 applies every load at 1.0; lib/sa/design3d.ts factors them. */
/** v3.17.0 (SA-29): src "eq" marks the seismic forces the seismic panel put in, so it can replace them. */
/** v3.24.0 (SA-35): src "wind" marks the wind panel's forces in the same way. */
export type Sa3Load = { node: string; Fx?: number; Fy?: number; Fz?: number; Mx?: number; My?: number; Mz?: number; lc?: LoadCase; src?: "eq" | "wind" };
/** A load on a member in local (x, y, z) or global (X, Y, Z) axes. Default local axes, distributed, uniform over the
 *  whole member: wx, wy, wz per mm of member length. v3.12.0 (SA-24): `from`/`to` (mm from end a) make it partial and
 *  wx2, wy2, wz2 its values at `to` (trapezoidal; missing = the start values). `kind: "point"`: forces Px, Py, Pz (N)
 *  at `at` mm from end a. */
export type Sa3MemberLoad = { member: string; axes?: "local" | "global"; lc?: LoadCase; kind?: "dist" | "point";
  wx?: number; wy?: number; wz?: number; wx2?: number; wy2?: number; wz2?: number; from?: number; to?: number;
  at?: number; Px?: number; Py?: number; Pz?: number };
/** v3.12.0: `selfWeight` adds each member's γ·A as dead load (case D). */
export type Sa3Model = { nodes: Sa3Node[]; members: Sa3Member[]; supports: Sa3Support[]; loads: Sa3Load[]; memberLoads?: Sa3MemberLoad[]; selfWeight?: boolean;
  /** v3.17.0 (SA-29): Ev and ρ for the earthquake combinations (set by the seismic panel). */
  design?: { ev?: number; rho?: number };
  /** v3.18.0 (SA-30): the modal and seismic panel settings, only in saved copies (lib/sa/panels.ts Seis3Ui). */
  seis?: import("./panels").Seis3Ui;
  /** v3.24.0 (SA-35): the wind panel's settings, in saved copies only. */
  wind?: import("./wind3d").Wind3Ui };
/** A member load in the member's local axes: a point load at `a`, or a linear load from x1 (q1) to x2 (q2); mm, N, N/mm. */
export type Seg3 = { kind: "point"; a: number; P: number[] } | { kind: "dist"; x1: number; x2: number; q1: number[]; q2: number[] };

export const DOF3 = ["ux", "uy", "uz", "rx", "ry", "rz"] as const;
export const FORCE3 = ["Fx", "Fy", "Fz", "Mx", "My", "Mz"] as const;
export type Sa3Disp = Record<(typeof DOF3)[number], number>;
export type Sa3Reaction = Record<(typeof FORCE3)[number], number>;
/** Internal forces on the face of a cut whose outward normal is local +x (the end-b side of the left piece):
 *  N tension +, Vy, Vz, T (torsion) and My, Mz as moment vectors. In a 2D model Mz is the sagging moment. */
export type Sa3Station = { x: number; N: number; Vy: number; Vz: number; T: number; My: number; Mz: number };
export type Sa3MemberForces = {
  L: number;
  /** Local x, y, z unit vectors in global axes. */
  axes: [number[], number[], number[]];
  /** End forces ON the member in local axes: [Fx, Fy, Fz, Mx, My, Mz] at a, then at b. */
  end: number[];
  N: number; T: number;
  /** v3.2.0: the member's load in local axes as an average per mm (total ÷ L); from v3.12.0 only used to tell
   *  whether a member carries load across its length. The loads themselves are in `segs`. */
  w: number[];
  /** v3.12.0: the member's loads in local axes, so stationAt3 can find the forces anywhere. */
  segs: Seg3[];
  stations: Sa3Station[];
  /** [min, max] over the stations and, from v3.2.0, the points of zero shear where My or Mz peaks between them. */
  max: Record<"N" | "Vy" | "Vz" | "T" | "My" | "Mz", [number, number]>;
};
export type Sa3Ok = {
  ok: true;
  dof: number; free: number;
  /** Half-bandwidth of the stiffness as numbered by the user's node order and after reordering. */
  band: { given: number; used: number };
  order: string[];
  disp: Record<string, Sa3Disp>;
  reactions: Record<string, Sa3Reaction>;
  members: Record<string, Sa3MemberForces>;
  /** Rotations restrained automatically because nothing at the node resists them (truss joints) and no moment acts. */
  auto: string[];
  /** Σ loads + Σ reactions, forces (N) and moments about the origin (N·mm); ≈ 0 when the solve is right. */
  residual: number[];
  ms: number;
};
export type Sa3Fail = { ok: false; code: "input" | "mechanism"; reason: string };
export type Sa3Result = Sa3Ok | Sa3Fail;

const sub = (p: number[], q: number[]) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const dot = (p: number[], q: number[]) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
const cross = (p: number[], q: number[]) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
const unit = (p: number[]) => { const l = Math.hypot(p[0], p[1], p[2]); return p.map((v) => v / l); };

/** Local axes of a member from a to b (see the header), as rows x, y, z. */
export function memberAxes(pa: number[], pb: number[], roll = 0): [number[], number[], number[]] {
  const x = unit(sub(pb, pa));
  let y = Math.abs(x[1]) < 1 - 1e-9 ? unit(sub([0, 1, 0], x.map((v) => v * x[1]))) : unit(cross([0, 0, 1], x));
  let z = cross(x, y);
  if (roll) {
    const c = Math.cos((roll * Math.PI) / 180), s = Math.sin((roll * Math.PI) / 180);
    [y, z] = [y.map((v, i) => c * v + s * z[i]), z.map((v, i) => -s * y[i] + c * v)];
  }
  return [x, y, z];
}

/** 12×12 local stiffness, local dofs [u, v, w, θx, θy, θz] at a, then at b. */
export function localK3(m: Pick<Sa3Member, "E" | "G" | "A" | "Iy" | "Iz" | "J" | "truss">, L: number): Mat {
  const k: Mat = Array.from({ length: 12 }, () => Array(12).fill(0));
  const put = (i: number, j: number, v: number) => { k[i][j] = v; k[j][i] = v; };
  const ea = (m.E * m.A) / L;
  put(0, 0, ea); put(6, 6, ea); put(0, 6, -ea);
  if (m.truss) return k;
  const gj = (m.G * m.J) / L;
  put(3, 3, gj); put(9, 9, gj); put(3, 9, -gj);
  // bending in x-y (v, θz) with Iz, then in x-z (w, θy) with Iy (θy = −dw/dx, hence the sign changes)
  for (const [v, t, I, sg] of [[1, 5, m.Iz, 1], [2, 4, m.Iy, -1]] as const) {
    const a = (12 * m.E * I) / L ** 3, b = (6 * m.E * I) / L ** 2, c = (4 * m.E * I) / L, d = (2 * m.E * I) / L;
    put(v, v, a); put(v + 6, v + 6, a); put(v, v + 6, -a);
    put(v, t, sg * b); put(v, t + 6, sg * b); put(v + 6, t, -sg * b); put(v + 6, t + 6, -sg * b);
    put(t, t, c); put(t + 6, t + 6, c); put(t, t + 6, d);
  }
  return k;
}

/** v3.16.0 (SA-28): 12×12 local geometric stiffness of a 3D beam-column carrying axial force N (tension +), from the
 *  cubic displacement field, the 2D geoK in each bending plane (McGuire, Gallagher and Ziemian, Matrix Structural
 *  Analysis, 2nd ed., eq. 9.18, flexural terms). The torsion term N·Ip/(A·L) is left out on purpose: without
 *  warping stiffness it would show open sections (W shapes) twisting at loads far below the real torsional buckling
 *  load, so torsional and lateral-torsional buckling stay with the member checks (NSCP 505.4, 506.2). A truss bar
 *  takes the string stiffness N/L across. Compression lowers the stiffness, tension raises it. Signs follow localK3
 *  (θy = −dw/dx). */
export function geoK3(N: number, L: number, m: Pick<Sa3Member, "truss">): Mat {
  const k: Mat = Array.from({ length: 12 }, () => Array(12).fill(0));
  const put = (i: number, j: number, v: number) => { k[i][j] = v; k[j][i] = v; };
  const a = N / L;
  if (m.truss) {
    for (const v of [1, 2]) { put(v, v, a); put(v + 6, v + 6, a); put(v, v + 6, -a); }
    return k;
  }
  const b = (6 / 5) * a, c = N / 10, d = (2 * N * L) / 15, e = (N * L) / 30;
  for (const [v, r, sg] of [[1, 5, 1], [2, 4, -1]] as const) {
    put(v, v, b); put(v + 6, v + 6, b); put(v, v + 6, -b);
    put(v, r, sg * c); put(v, r + 6, sg * c); put(v + 6, r, -sg * c); put(v + 6, r + 6, -sg * c);
    put(r, r, d); put(r + 6, r + 6, d); put(r, r + 6, -e);
  }
  return k;
}

/** Equivalent nodal loads (local) of a uniform load (wx, wy, wz) per mm over the length L (closed form; v3.12.0 uses
 *  equivalentSegs3 for every load and keeps this for reference and the checks). */
export function equivalent3(w: number[], L: number): number[] {
  const [wx, wy, wz] = w, h = L / 2, q = (L * L) / 12;
  return [wx * h, wy * h, wz * h, 0, -wz * q, wy * q, wx * h, wy * h, wz * h, 0, wz * q, -wy * q];
}

/** kg = Tᵀ k T with T = diag(R, R, R, R), R the 3×3 rows of local axes. Works on 3×3 blocks. */
export function toGlobal(k: Mat, R: number[][]): Mat {
  const g: Mat = Array.from({ length: 12 }, () => Array(12).fill(0));
  for (let I = 0; I < 4; I++) for (let J = 0; J < 4; J++) {
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      let s = 0;
      for (let p = 0; p < 3; p++) { const kp = k[3 * I + p]; for (let q = 0; q < 3; q++) s += R[p][i] * kp[3 * J + q] * R[q][j]; }
      g[3 * I + i][3 * J + j] = s;
    }
  }
  return g;
}
const rotVec = (R: number[][], v: number[]) => R.map((r) => dot(r, v));                    // global → local
const rotBack = (R: number[][], v: number[]) => [0, 1, 2].map((i) => R[0][i] * v[0] + R[1][i] * v[1] + R[2][i] * v[2]); // local → global

const springOf = (f: Fix | undefined) => (typeof f === "number" && f > 0 ? f : 0);

/** Internal forces at x from end a: equilibrium of the piece a–x under the end forces at a and the loads on it.
 *  `side` −1 leaves out a point load exactly at x (the face just before it), +1 (default) includes it. */
function stationOf(end: number[], segs: Seg3[], x: number, side: 1 | -1 = 1): Sa3Station {
  const F = [end[0], end[1], end[2]], Mo = [0, 0, 0]; // Mo[k] = Σ (load component k × its distance behind the cut)
  for (const g of segs) {
    if (g.kind === "point") {
      if (g.a < x || (g.a === x && side > 0)) for (let k = 0; k < 3; k++) { F[k] += g.P[k]; Mo[k] += g.P[k] * (x - g.a); }
      continue;
    }
    if (x <= g.x1) continue;
    const xe = Math.min(x, g.x2), dl = xe - g.x1, d0 = x - g.x1, len = g.x2 - g.x1;
    for (let k = 0; k < 3; k++) {
      const q1 = g.q1[k], kk = len > 0 ? (g.q2[k] - q1) / len : 0;
      F[k] += q1 * dl + (kk * dl * dl) / 2;
      Mo[k] += q1 * (d0 * dl - (dl * dl) / 2) + kk * ((d0 * dl * dl) / 2 - (dl * dl * dl) / 3);
    }
  }
  return { x, N: -F[0], Vy: -F[1], Vz: -F[2], T: -end[3], My: -(end[4] + x * end[2] + Mo[2]), Mz: -(end[5] - x * end[1] - Mo[1]) };
}
/** Internal forces anywhere along a solved member (v3.2.0). */
export const stationAt3 = (mf: Sa3MemberForces, x: number, side: 1 | -1 = 1): Sa3Station => stationOf(mf.end, mf.segs, x, side);

const GAUSS3 = [[-Math.sqrt(3 / 5), 5 / 9], [0, 8 / 9], [Math.sqrt(3 / 5), 5 / 9]];
/** Points along a loaded length with their weights (3-point Gauss), each a point load q(s)·weight. */
function gaussPoints(g: Extract<Seg3, { kind: "dist" }>): { a: number; P: number[] }[] {
  const h = (g.x2 - g.x1) / 2, c = (g.x1 + g.x2) / 2;
  return GAUSS3.map(([t, wt]) => { const a = c + t * h, r = h > 0 ? (a - g.x1) / (g.x2 - g.x1) : 0; return { a, P: [0, 1, 2].map((k) => (g.q1[k] + (g.q2[k] - g.q1[k]) * r) * wt * h) }; });
}
/** Equivalent nodal loads (local, 12) of member loads on a member fixed at both ends: for a point load P at a, b = L − a:
 *  axial P·b/L and P·a/L; across, P·b²(3a + b)/L³ and P·a²(a + 3b)/L³ with end moments P·a·b²/L² and P·a²·b/L². */
export function equivalentSegs3(segs: Seg3[], L: number): number[] {
  const p = Array(12).fill(0);
  const pts = segs.flatMap((g) => (g.kind === "point" ? [{ a: g.a, P: g.P }] : gaussPoints(g)));
  for (const { a, P } of pts) {
    const b = L - a, L2 = L * L, L3 = L2 * L, sa = (b * b * (3 * a + b)) / L3, sb = (a * a * (a + 3 * b)) / L3, ma = (a * b * b) / L2, mb = (a * a * b) / L2;
    p[0] += (P[0] * b) / L; p[6] += (P[0] * a) / L;
    p[1] += P[1] * sa; p[7] += P[1] * sb; p[5] += P[1] * ma; p[11] -= P[1] * mb;
    p[2] += P[2] * sa; p[8] += P[2] * sb; p[4] -= P[2] * ma; p[10] += P[2] * mb;
  }
  return p;
}

/** Static condensation of released end rotations (local dofs `rel`): k' = Kff − Kfr·Krr⁻¹·Krf and p' = pf − Kfr·Krr⁻¹·pr,
 *  with the released rows and columns left zero, so the end forces there come out zero. */
export function condense3(k: Mat, p: number[], rel: number[]): { k: Mat; p: number[] } {
  if (!rel.length) return { k, p };
  const n = rel.length, keep = [...Array(12).keys()].filter((i) => !rel.includes(i));
  // invert Krr (n ≤ 4) by Gauss-Jordan
  const A = rel.map((i, r) => [...rel.map((j) => k[i][j]), ...rel.map((_, c) => (c === r ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let piv = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    [A[c], A[piv]] = [A[piv], A[c]];
    const d = A[c][c]; for (let j = 0; j < 2 * n; j++) A[c][j] /= d;
    for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c]; for (let j = 0; j < 2 * n; j++) A[r][j] -= f * A[c][j]; }
  }
  const inv = A.map((row) => row.slice(n));
  const kk: Mat = Array.from({ length: 12 }, () => Array(12).fill(0)), pp = Array(12).fill(0);
  for (const i of keep) {
    const t = rel.map((_, c) => rel.reduce((s, r, q) => s + k[i][r] * inv[q][c], 0)); // (Kfr·Krr⁻¹) row i
    for (const j of keep) kk[i][j] = k[i][j] - rel.reduce((s, r, c) => s + t[c] * k[r][j], 0);
    pp[i] = p[i] - rel.reduce((s, r, c) => s + t[c] * p[r], 0);
  }
  return { k: kk, p: pp };
}

/** v3.12.0: the model with its self-weight written out as dead loads (γ·A·10⁻⁶ N/mm down along global Y; truss bars
 *  half the weight at each end node, since they carry no load across), and `selfWeight` off. */
export function withSelfWeight3(m: Sa3Model): Sa3Model {
  if (!m.selfWeight) return m;
  const P = new Map(m.nodes.map((n) => [n.id, n])), loads = [...m.loads], memberLoads = [...(m.memberLoads ?? [])];
  for (const b of m.members) {
    const w = ((b.g ?? 77) * b.A) / 1e6;
    if (!(w > 0)) continue;
    if (b.truss) {
      const A = P.get(b.a), B = P.get(b.b);
      if (!A || !B) continue;
      const half = (w * Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z)) / 2;
      loads.push({ node: b.a, Fy: -half, lc: "D" }, { node: b.b, Fy: -half, lc: "D" });
    } else memberLoads.push({ member: b.id, axes: "global", wy: -w, lc: "D" });
  }
  return { ...m, loads, memberLoads, selfWeight: false };
}

/** Local segments of one member load, or a reason it can't be used. */
function segOf(ml: Sa3MemberLoad, R: number[][], L: number): Seg3 | string {
  const toL = (v: number[]) => (ml.axes === "global" ? rotVec(R, v) : v);
  if (ml.kind === "point") {
    const at = ml.at ?? 0, P = [ml.Px ?? 0, ml.Py ?? 0, ml.Pz ?? 0];
    if (![at, ...P].every(Number.isFinite)) return "needs numeric values";
    if (at < -1e-6 || at > L + 1e-6) return `has a point load at ${(at / 1000).toFixed(3)} m, beyond its length of ${(L / 1000).toFixed(3)} m`;
    return { kind: "point", a: Math.min(L, Math.max(0, at)), P: toL(P) };
  }
  const q1 = [ml.wx ?? 0, ml.wy ?? 0, ml.wz ?? 0], q2 = [ml.wx2 ?? q1[0], ml.wy2 ?? q1[1], ml.wz2 ?? q1[2]];
  const x1 = Math.max(0, ml.from ?? 0), x2 = Math.min(L, ml.to ?? L);
  if (![...q1, ...q2, x1, x2].every(Number.isFinite)) return "needs numeric values";
  if (!(x2 > x1)) return `has a load from ${(x1 / 1000).toFixed(3)} m to ${(x2 / 1000).toFixed(3)} m, which covers none of its length`;
  return { kind: "dist", x1, x2, q1: toL(q1), q2: toL(q2) };
}

/** v3.16.0 (SA-28): axial = each member's axial force (N, tension +) for the geometric stiffness (second-order runs). */
export type Analyse3Opts = { axial?: Record<string, number> };
export function analyse3(model0: Sa3Model, stations = 11, opts: Analyse3Opts = {}): Sa3Result {
  const t0 = Date.now(), model = withSelfWeight3(model0);
  const bad = (reason: string): Sa3Fail => ({ ok: false, code: "input", reason });
  const idx = new Map<string, number>();
  for (const n of model.nodes) {
    if (idx.has(n.id)) return bad(`Node ${n.id} is listed twice.`);
    if (![n.x, n.y, n.z].every(Number.isFinite)) return bad(`Node ${n.id} needs numeric x, y and z.`);
    idx.set(n.id, idx.size);
  }
  const nn = model.nodes.length, P = model.nodes.map((n) => [n.x, n.y, n.z]);
  if (!model.members.length) return bad("The model has no members.");
  const adj: number[][] = Array.from({ length: nn }, () => []);
  type El = { m: Sa3Member; ia: number; ib: number; L: number; R: number[][]; k: Mat; kg: Mat; p: number[]; segs: Seg3[] };
  const els: El[] = [], seenM = new Set<string>();
  for (const m of model.members) {
    if (seenM.has(m.id)) return bad(`Member ${m.id} is listed twice.`);
    seenM.add(m.id);
    const ia = idx.get(m.a), ib = idx.get(m.b);
    if (ia === undefined || ib === undefined) return bad(`Member ${m.id} joins a node that does not exist.`);
    if (ia === ib) return bad(`Member ${m.id} starts and ends at the same node.`);
    const L = Math.hypot(...sub(P[ib], P[ia]));
    if (!(L > 1e-6)) return bad(`Member ${m.id} has zero length.`);
    const need = m.truss ? [m.E, m.A] : [m.E, m.G, m.A, m.Iy, m.Iz, m.J];
    if (!need.every((v) => Number.isFinite(v) && v > 0)) return bad(`Member ${m.id} needs positive ${m.truss ? "E and A" : "E, G, A, Iy, Iz and J"}.`);
    const R = memberAxes(P[ia], P[ib], m.roll ?? 0), k = localK3(m, L), Nax = opts.axial?.[m.id];
    if (Nax) { const g = geoK3(Nax, L, m); for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) k[i][j] += g[i][j]; }
    els.push({ m, ia, ib, L, R, k, kg: k, p: Array(12).fill(0), segs: [] });
    adj[ia].push(ib); adj[ib].push(ia);
  }
  const elBy = new Map(els.map((e) => [e.m.id, e]));
  for (const ml of model.memberLoads ?? []) {
    const e = elBy.get(ml.member);
    if (!e) return bad(`A member load is on member ${ml.member}, which does not exist.`);
    const g = segOf(ml, e.R, e.L);
    if (typeof g === "string") return bad(`Member ${ml.member} ${g}.`);
    const across = g.kind === "point" ? g.P[1] || g.P[2] : g.q1[1] || g.q1[2] || g.q2[1] || g.q2[2];
    if (e.m.truss && across) return bad(`Member ${ml.member} is a truss bar and cannot carry a load across its length.`);
    e.segs.push(g);
  }
  // fixed-end forces, then the pins (condensation), then global stiffness
  for (const e of els) {
    e.p = equivalentSegs3(e.segs, e.L);
    const rel = e.m.truss ? [] : [...(e.m.ra ? [4, 5] : []), ...(e.m.rb ? [10, 11] : [])];
    ({ k: e.k, p: e.p } = condense3(e.k, e.p, rel));
    e.kg = toGlobal(e.k, e.R);
  }

  const ndof = 6 * nn, F = new Float64Array(ndof), fixed = new Uint8Array(ndof), spring = new Float64Array(ndof), diag = new Float64Array(ndof);
  for (const l of model.loads) {
    const i = idx.get(l.node);
    if (i === undefined) return bad(`A load is on node ${l.node}, which does not exist.`);
    if (!FORCE3.every((c) => Number.isFinite(l[c] ?? 0))) return bad(`The load on node ${l.node} needs numeric values.`);
    FORCE3.forEach((c, j) => (F[6 * i + j] += l[c] ?? 0));
  }
  for (const s of model.supports) {
    const i = idx.get(s.node);
    if (i === undefined) return bad(`A support is on node ${s.node}, which does not exist.`);
    DOF3.forEach((c, j) => { if (s[c] === true) fixed[6 * i + j] = 1; spring[6 * i + j] += springOf(s[c]); });
  }
  const dofsOf = (e: El) => [...Array(6).keys()].map((j) => 6 * e.ia + j).concat([...Array(6).keys()].map((j) => 6 * e.ib + j));
  for (const e of els) {
    const d = dofsOf(e), pg = [0, 3, 6, 9].flatMap((o) => rotBack(e.R, e.p.slice(o, o + 3)));
    d.forEach((g, i) => { diag[g] += e.kg[i][i]; F[g] += pg[i]; });
  }
  const auto: string[] = [];
  for (let i = 0; i < nn; i++) for (let j = 3; j < 6; j++) {
    const g = 6 * i + j;
    if (!fixed[g] && !spring[g] && diag[g] === 0) {
      if (F[g]) return { ok: false, code: "mechanism", reason: `Node ${model.nodes[i].id} carries a moment about ${"XYZ"[j - 3]} but nothing there resists rotation (only pinned members or truss bars meet there).` };
      fixed[g] = 1; auto.push(`${model.nodes[i].id} ${DOF3[j]}`);
    }
  }

  // number the free dofs node by node in reverse Cuthill-McKee order and measure both half-bandwidths
  const halfBand = (order: number[]) => {
    const num = new Int32Array(ndof).fill(-1); let c = 0;
    for (const i of order) for (let j = 0; j < 6; j++) if (!fixed[6 * i + j]) num[6 * i + j] = c++;
    let hb = 0;
    for (const e of els) {
      const fs = dofsOf(e).map((g) => num[g]).filter((v) => v >= 0);
      if (fs.length) hb = Math.max(hb, Math.max(...fs) - Math.min(...fs));
    }
    return { num, count: c, hb };
  };
  const given = halfBand([...Array(nn).keys()]), ord = rcm(adj), used0 = halfBand(ord);
  const { num, count, hb } = used0.hb <= given.hb ? used0 : given;
  const order = used0.hb <= given.hb ? ord : [...Array(nn).keys()];
  // every movement held (e.g. a fixed-fixed beam): nothing moves, the member loads go straight to the supports (v3.2.0)

  const B = bandNew(count, hb), Ff = new Float64Array(count);
  for (let g = 0; g < ndof; g++) if (num[g] >= 0) { Ff[num[g]] = F[g]; if (spring[g]) bandAdd(B, num[g], num[g], spring[g]); }
  for (const e of els) {
    const d = dofsOf(e).map((g) => num[g]);
    for (let i = 0; i < 12; i++) if (d[i] >= 0) for (let j = i; j < 12; j++) if (d[j] >= 0 && e.kg[i][j] !== 0) bandAdd(B, d[i], d[j], e.kg[i][j]);
  }
  const sol = count ? bandSolve(B, [Ff]) : ({ ok: true, x: [new Float64Array(0)] } as const);
  if (!sol.ok) {
    const g = num.indexOf(sol.row), node = model.nodes[Math.floor(g / 6)].id;
    return { ok: false, code: "mechanism", reason: `The structure can move freely at node ${node} along ${DOF3[g % 6]} (a mechanism): add a support, a member or a restraint there.` };
  }
  const D = new Float64Array(ndof);
  for (let g = 0; g < ndof; g++) if (num[g] >= 0) D[g] = sol.x[0][num[g]];

  const disp: Record<string, Sa3Disp> = {}, members: Record<string, Sa3MemberForces> = {};
  model.nodes.forEach((n, i) => (disp[n.id] = Object.fromEntries(DOF3.map((c, j) => [c, D[6 * i + j]])) as Sa3Disp));
  const sumF = new Float64Array(ndof); // Σ member end forces (global, on the members) at each dof
  const resid = [0, 0, 0, 0, 0, 0];
  for (const e of els) {
    const d = dofsOf(e), dg = d.map((g) => D[g]);
    const dl = [0, 3, 6, 9].flatMap((o) => rotVec(e.R, dg.slice(o, o + 3)));
    const end = e.k.map((row, i) => row.reduce((s, v, j) => s + v * dl[j], 0) - e.p[i]);
    const eg = [0, 3, 6, 9].flatMap((o) => rotBack(e.R, end.slice(o, o + 3)));
    d.forEach((g, i) => (sumF[g] += eg[i]));
    // stations along the member: equilibrium of the piece from a to x
    const segs = e.segs, st: Sa3Station[] = [];
    for (let s = 0; s < stations; s++) st.push(stationOf(end, segs, (e.L * s) / (stations - 1)));
    const peaks = [...st, ...peakStations3(end, segs, e.L)];
    const mm = (k: keyof Sa3Station): [number, number] => [Math.min(...peaks.map((r) => r[k])), Math.max(...peaks.map((r) => r[k]))];
    const pts = segs.flatMap((g) => (g.kind === "point" ? [{ a: g.a, P: g.P }] : gaussPoints(g)));
    const tot = [0, 1, 2].map((k) => pts.reduce((t, q) => t + q.P[k], 0));
    members[e.m.id] = { L: e.L, axes: e.R as [number[], number[], number[]], end, N: end[6], T: end[9], w: tot.map((v) => v / e.L), segs, stations: st,
      max: { N: mm("N"), Vy: mm("Vy"), Vz: mm("Vz"), T: mm("T"), My: mm("My"), Mz: mm("Mz") } };
    // member load resultants for the residual (each Gauss point or point load at its place)
    const ex = e.R[0];
    for (const q of pts) {
      const W = rotBack(e.R, q.P), at = P[e.ia].map((v, i) => v + ex[i] * q.a), mo = cross(at, W);
      for (let i = 0; i < 3; i++) { resid[i] += W[i]; resid[3 + i] += mo[i]; }
    }
  }
  const reactions: Record<string, Sa3Reaction> = {}, supported = new Set(model.supports.map((s) => s.node));
  model.nodes.forEach((n, i) => {
    // node equilibrium: joint load + reaction = Σ member end forces; F holds the joint loads plus the member-load terms
    const Pj = FORCE3.map((_, j) => F[6 * i + j] - memberEqAt(els, i, j));
    const R = FORCE3.map((_, j) => (fixed[6 * i + j] || spring[6 * i + j] ? sumF[6 * i + j] - Pj[j] : 0));
    if (supported.has(n.id)) reactions[n.id] = Object.fromEntries(FORCE3.map((c, j) => [c, R[j]])) as Sa3Reaction;
    const tot = Pj.map((v, j) => v + R[j]), mo = cross(P[i], tot.slice(0, 3));
    for (let j = 0; j < 3; j++) { resid[j] += tot[j]; resid[3 + j] += tot[3 + j] + mo[j]; }
  });
  return { ok: true, dof: ndof, free: count, band: { given: given.hb, used: hb }, order: order.map((i) => model.nodes[i].id), disp, reactions, members, auto, residual: resid, ms: Date.now() - t0 };
}

/** Stations where a force can peak between the evenly spaced ones: both faces of each point load, the ends of each
 *  loaded length, and the points of zero shear Vy or Vz (where Mz or My peaks), found on each piece between those
 *  places (shear there is at most quadratic) by sampling and bisection. */
export function peakStations3(end: number[], segs: Seg3[], L: number): Sa3Station[] {
  const br = [0, L, ...segs.flatMap((g) => (g.kind === "point" ? [g.a] : [g.x1, g.x2]))].filter((x) => x >= 0 && x <= L).sort((a, b) => a - b);
  const xs = [...new Set(br)], out: Sa3Station[] = [];
  for (const g of segs) if (g.kind === "point") out.push(stationOf(end, segs, g.a, -1), stationOf(end, segs, g.a, 1));
  for (const x of xs) out.push(stationOf(end, segs, x));
  for (let i = 0; i + 1 < xs.length; i++) {
    const a = xs[i], b = xs[i + 1];
    if (!(b - a > 1e-9)) continue;
    for (const k of ["Vy", "Vz"] as const) {
      // inside the piece (not on its ends, where a point load's jump sits)
      const v = (x: number) => stationOf(end, segs, x, -1)[k], n = 16;
      let x0 = a + (b - a) * 1e-9, v0 = v(x0);
      for (let s = 1; s <= n; s++) {
        const x1 = s === n ? b - (b - a) * 1e-9 : a + ((b - a) * s) / n, v1 = v(x1);
        if (v1 === 0 && v0 !== 0 && s < n) out.push(stationOf(end, segs, x1)); // an exact zero on a sample point
        else if (v0 * v1 < 0) {
          let lo = x0, hi = x1, vl = v0;
          for (let it = 0; it < 60; it++) { const m = (lo + hi) / 2, vm = v(m); if (vl * vm <= 0) hi = m; else { lo = m; vl = vm; } }
          out.push(stationOf(end, segs, (lo + hi) / 2));
        }
        x0 = x1; v0 = v1;
      }
    }
  }
  return out;
}

/** The equivalent member loads (global) that analyse3 added to F at dof j of node i. */
function memberEqAt(els: { ia: number; ib: number; R: number[][]; p: number[] }[], i: number, j: number): number {
  let s = 0;
  for (const e of els) {
    const o = e.ia === i ? 0 : e.ib === i ? 6 : -1;
    if (o < 0) continue;
    const blk = j < 3 ? o : o + 3;
    s += rotBack(e.R, e.p.slice(blk, blk + 3))[j % 3];
  }
  return s;
}
