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
import { bandAdd, bandNew, bandSolve, rcm } from "./linalg";
import type { Fix, Mat } from "./types";
import type { LoadCase } from "./combos";

export type Sa3Node = { id: string; x: number; y: number; z: number };
export type Sa3Member = { id: string; a: string; b: string; E: number; G: number; A: number; Iy: number; Iz: number; J: number; roll?: number; truss?: boolean;
  /** v3.2.0 (SA-17), design only: library section key and steel design lengths in mm (missing = member length, kx = 1). */
  sec?: string; kx?: number; ly?: number; lb?: number };
export type Sa3Support = { node: string; ux?: Fix; uy?: Fix; uz?: Fix; rx?: Fix; ry?: Fix; rz?: Fix };
/** `lc` (v3.2.0, SA-17): the load case, default D. analyse3 applies every load at 1.0; lib/sa/design3d.ts factors them. */
export type Sa3Load = { node: string; Fx?: number; Fy?: number; Fz?: number; Mx?: number; My?: number; Mz?: number; lc?: LoadCase };
/** Uniform load per mm over the whole member, in local (x, y, z) or global (X, Y, Z) axes. */
export type Sa3MemberLoad = { member: string; axes?: "local" | "global"; wx?: number; wy?: number; wz?: number; lc?: LoadCase };
export type Sa3Model = { nodes: Sa3Node[]; members: Sa3Member[]; supports: Sa3Support[]; loads: Sa3Load[]; memberLoads?: Sa3MemberLoad[] };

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
  /** v3.2.0: the uniform load on the member in local axes (N/mm), so stationAt3 can find the forces anywhere. */
  w: number[];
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

/** Equivalent nodal loads (local) of a uniform load (wx, wy, wz) per mm over the length L. */
export function equivalent3(w: number[], L: number): number[] {
  const [wx, wy, wz] = w, h = L / 2, q = (L * L) / 12;
  return [wx * h, wy * h, wz * h, 0, -wz * q, wy * q, wx * h, wy * h, wz * h, 0, wz * q, -wy * q];
}

/** kg = Tᵀ k T with T = diag(R, R, R, R), R the 3×3 rows of local axes. Works on 3×3 blocks. */
function toGlobal(k: Mat, R: number[][]): Mat {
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

/** Internal forces at x from end a, from the end forces at a and the uniform local load w (equilibrium of the piece a–x). */
function stationOf(end: number[], w: number[], x: number): Sa3Station {
  const Fi = [-(end[0] + w[0] * x), -(end[1] + w[1] * x), -(end[2] + w[2] * x)];
  const Mi = [-end[3], -(end[4] + x * end[2] + (w[2] * x * x) / 2), -(end[5] - x * end[1] - (w[1] * x * x) / 2)];
  return { x, N: Fi[0], Vy: Fi[1], Vz: Fi[2], T: Mi[0], My: Mi[1], Mz: Mi[2] };
}
/** Internal forces anywhere along a solved member (v3.2.0). */
export const stationAt3 = (mf: Sa3MemberForces, x: number): Sa3Station => stationOf(mf.end, mf.w, x);

export function analyse3(model: Sa3Model, stations = 11): Sa3Result {
  const t0 = Date.now();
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
  type El = { m: Sa3Member; ia: number; ib: number; L: number; R: number[][]; k: Mat; kg: Mat; p: number[] };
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
    const R = memberAxes(P[ia], P[ib], m.roll ?? 0), k = localK3(m, L);
    els.push({ m, ia, ib, L, R, k, kg: toGlobal(k, R), p: Array(12).fill(0) });
    adj[ia].push(ib); adj[ib].push(ia);
  }
  const elBy = new Map(els.map((e) => [e.m.id, e]));
  for (const ml of model.memberLoads ?? []) {
    const e = elBy.get(ml.member);
    if (!e) return bad(`A member load is on member ${ml.member}, which does not exist.`);
    const w = [ml.wx ?? 0, ml.wy ?? 0, ml.wz ?? 0];
    if (!w.every(Number.isFinite)) return bad(`The load on member ${ml.member} needs numeric values.`);
    const wl = ml.axes === "global" ? rotVec(e.R, w) : w;
    if (e.m.truss && (wl[1] || wl[2])) return bad(`Member ${ml.member} is a truss bar and cannot carry a load across its length.`);
    equivalent3(wl, e.L).forEach((v, i) => (e.p[i] += v));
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
      if (F[g]) return { ok: false, code: "mechanism", reason: `Node ${model.nodes[i].id} carries a moment about ${"XYZ"[j - 3]} but nothing there resists rotation (only truss bars meet there).` };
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
    const w = equivalentW(e, model.memberLoads ?? []), st: Sa3Station[] = [];
    for (let s = 0; s < stations; s++) {
      st.push(stationOf(end, w, (e.L * s) / (stations - 1)));
    }
    const peaks = [...st];
    for (const [k, wk] of [[1, w[1]], [2, w[2]]]) { const x = -end[k] / wk; if (wk && x > 0 && x < e.L) peaks.push(stationOf(end, w, x)); }
    const mm = (k: keyof Sa3Station): [number, number] => [Math.min(...peaks.map((r) => r[k])), Math.max(...peaks.map((r) => r[k]))];
    members[e.m.id] = { L: e.L, axes: e.R as [number[], number[], number[]], end, N: end[6], T: end[9], w, stations: st,
      max: { N: mm("N"), Vy: mm("Vy"), Vz: mm("Vz"), T: mm("T"), My: mm("My"), Mz: mm("Mz") } };
    // member load resultants for the residual
    const W = rotBack(e.R, w).map((v) => v * e.L), mid = P[e.ia].map((v, i) => (v + P[e.ib][i]) / 2), mo = cross(mid, W);
    for (let i = 0; i < 3; i++) { resid[i] += W[i]; resid[3 + i] += mo[i]; }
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

/** Uniform load of an element in local axes (sum of its member loads). */
function equivalentW(e: { m: Sa3Member; R: number[][] }, loads: Sa3MemberLoad[]): number[] {
  const w = [0, 0, 0];
  for (const ml of loads) if (ml.member === e.m.id) {
    const v = [ml.wx ?? 0, ml.wy ?? 0, ml.wz ?? 0], wl = ml.axes === "global" ? rotVec(e.R, v) : v;
    for (let i = 0; i < 3; i++) w[i] += wl[i];
  }
  return w;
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
