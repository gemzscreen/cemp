// v3.17.0 (SA-29): free vibration (modal analysis) of a 3D frame: periods, frequencies and the effective modal mass in
// X, Y and Z, for NSCP 2015 Section 208 (Method B periods, 208.5.2.2). Mass is lumped at the nodes: each gravity load
// (dead at 1.0, live at the share chosen, self-weight if on) goes to the nodes as the reactions it would make with
// every node held (so a uniform load splits wL/2 to each end, by statics), and acts along X, Y and Z. Rotations carry
// no mass; K φ = ω² M φ is solved as (L⁻¹ M L⁻ᵀ) y = (1/ω²) y with K = L Lᵀ (Cholesky), so they need no condensation.
// Members are not split: with the mass at the nodes the stiffness of each member is exact.
// Units: N, mm, s, so mass is in tonnes (N·s²/mm) and g = 9806.65 mm/s².
import { analyse3, condense3, localK3, memberAxes, toGlobal, type Sa3Model, type Sa3Ok } from "./frame3d";
import { factor3 } from "./design3d";
import { cholesky, generalized } from "./eigen";
import { G_MM } from "./modal";
import type { LoadCase } from "./combos";

export type Mass3Opts = { selfWeight: boolean; factors: Partial<Record<LoadCase, number>> };
export const defaultMass3 = (m: Sa3Model): Mass3Opts => ({ selfWeight: !!m.selfWeight, factors: { D: 1, L: 0 } });
export const MAX_MODAL_DOF = 3000;

/** Weight (N) at each node from the gravity loads of the mass source: the downward reaction at the node with every
 *  node held. A node whose loads push up gets none. */
export function nodeWeights3(m: Sa3Model, o: Mass3Opts): Record<string, number> {
  const held = { ux: true, uy: true, uz: true, rx: true, ry: true, rz: true } as const;
  const base: Sa3Model = { ...factor3({ ...m, selfWeight: o.selfWeight || undefined }, { D: 1, ...o.factors }), supports: m.nodes.map((n) => ({ node: n.id, ...held })) };
  // only the vertical parts carry mass
  const grav: Sa3Model = { ...base, loads: base.loads.map((l) => ({ node: l.node, Fy: l.Fy ?? 0 })), memberLoads: base.memberLoads };
  const r = analyse3(grav);
  if (!r.ok) return {};
  return Object.fromEntries(Object.entries(r.reactions).map(([id, q]) => [id, Math.max(0, q.Fy)]));
}

export type Mode3 = {
  n: number; omega: number; f: number; T: number;      // rad/s, Hz, s
  mx: number; my: number; mz: number;                   // effective modal mass as a share of the mass free to move in X, Y, Z
  dir: "X" | "Y" | "Z" | "twist";                       // the direction with the most effective mass (twist: none above 10 %)
  shape: Record<string, [number, number, number]>;      // node movements, scaled so the largest is 1
};
export type Modal3 =
  | { ok: true; modes: Mode3[]; mass: number; massX: number; massY: number; massZ: number; dof: number; weights: Record<string, number> }
  | { ok: false; reason: string };

export function modal3(model: Sa3Model, o: Mass3Opts, nModes = 12): Modal3 {
  if (!model.nodes.length || !model.members.length) return { ok: false, reason: "Add nodes and members first." };
  const idx = new Map(model.nodes.map((n, i) => [n.id, i])), P = model.nodes.map((n) => [n.x, n.y, n.z]), ndof = 6 * model.nodes.length;
  const wts = nodeWeights3(model, o), mass = new Float64Array(model.nodes.length);
  for (const [id, w] of Object.entries(wts)) { const i = idx.get(id); if (i !== undefined) mass[i] = w / G_MM; }
  const total = mass.reduce((a, v) => a + v, 0);
  if (!(total > 0)) return { ok: false, reason: "The model has no mass: turn on self-weight or add dead loads." };
  const K = Array.from({ length: ndof }, () => new Float64Array(ndof));
  for (const m of model.members) {
    const ia = idx.get(m.a), ib = idx.get(m.b);
    if (ia === undefined || ib === undefined) return { ok: false, reason: `Member ${m.id} joins a node that does not exist.` };
    const L = Math.hypot(P[ib][0] - P[ia][0], P[ib][1] - P[ia][1], P[ib][2] - P[ia][2]);
    if (!(L > 1e-6)) return { ok: false, reason: `Member ${m.id} has zero length.` };
    const rel = m.truss ? [] : [...(m.ra ? [4, 5] : []), ...(m.rb ? [10, 11] : [])];
    const k = toGlobal(condense3(localK3(m, L), Array(12).fill(0), rel).k, memberAxes(P[ia], P[ib], m.roll ?? 0));
    const d = [...[0, 1, 2, 3, 4, 5].map((j) => 6 * ia + j), ...[0, 1, 2, 3, 4, 5].map((j) => 6 * ib + j)];
    for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) K[d[i]][d[j]] += k[i][j];
  }
  const fixed = new Set<number>(), DOFS = ["ux", "uy", "uz", "rx", "ry", "rz"] as const;
  for (const s of model.supports) {
    const i = idx.get(s.node); if (i === undefined) continue;
    DOFS.forEach((c, j) => { const f = s[c]; if (f === true) fixed.add(6 * i + j); else if (typeof f === "number" && f > 0) K[6 * i + j][6 * i + j] += f; });
  }
  let maxDiag = 0;
  for (let d = 0; d < ndof; d++) maxDiag = Math.max(maxDiag, Math.abs(K[d][d]));
  for (let d = 0; d < ndof; d++) if (Math.abs(K[d][d]) <= 1e-12 * maxDiag) fixed.add(d); // a rotation with nothing attached
  const free = [...Array(ndof).keys()].filter((d) => !fixed.has(d));
  if (free.length > MAX_MODAL_DOF) return { ok: false, reason: `The modal analysis needs ${free.length} unknowns, more than the ${MAX_MODAL_DOF} it works out here.` };
  const Kff = free.map((r) => Float64Array.from(free.map((c) => K[r][c])));
  const ch = cholesky(Kff);
  if (!ch.ok) return { ok: false, reason: "The frame is unstable (a mechanism). Fix the supports or members first." };
  const mOf = (d: number) => (d % 6 < 3 ? mass[Math.floor(d / 6)] : 0);
  const M = free.map((r, i) => { const row = new Float64Array(free.length); row[i] = mOf(r); return row; });
  // mass free to move in each direction
  const freeMass = [0, 1, 2].map((dir) => free.reduce((a, d) => a + (d % 6 === dir ? mOf(d) : 0), 0));
  // only as many modes as there are free movements with mass; anything past that is round-off (T ≈ 0)
  const massive = free.filter((d) => mOf(d) > 0).length, raw = generalized(ch.L, M, Math.min(nModes, massive)), top = raw[0]?.mu ?? 0;
  const eig = raw.filter((e) => e.mu > 1e-9 * top);
  const modes: Mode3[] = eig.map((e, n) => {
    const phi = e.phi, omega = 1 / Math.sqrt(e.mu);
    let mphi = 0; const L3 = [0, 0, 0];
    free.forEach((d, i) => { const mm = mOf(d); mphi += mm * phi[i] * phi[i]; if (d % 6 < 3) L3[d % 6] += mm * phi[i]; });
    const eff = L3.map((l, j) => (freeMass[j] > 0 ? (l * l) / mphi / freeMass[j] : 0));
    const best = eff.indexOf(Math.max(...eff)), dir = eff[best] < 0.1 ? "twist" as const : (["X", "Y", "Z"] as const)[best];
    const u = new Float64Array(ndof);
    free.forEach((d, i) => (u[d] = phi[i]));
    let big = 0;
    for (let i = 0; i < model.nodes.length; i++) big = Math.max(big, Math.hypot(u[6 * i], u[6 * i + 1], u[6 * i + 2]));
    const sc = big > 0 ? 1 / big : 1;
    const shape = Object.fromEntries(model.nodes.map((nd, i) => [nd.id, [u[6 * i] * sc, u[6 * i + 1] * sc, u[6 * i + 2] * sc] as [number, number, number]]));
    return { n: n + 1, omega, f: omega / (2 * Math.PI), T: (2 * Math.PI) / omega, mx: eff[0], my: eff[1], mz: eff[2], dir, shape };
  });
  return { ok: true, modes, mass: total, massX: freeMass[0], massY: freeMass[1], massZ: freeMass[2], dof: free.length, weights: wts };
}

/** Results of a static solve, for checks. */
export type { Sa3Ok };
