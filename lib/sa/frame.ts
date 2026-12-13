// 2D frame analysis by the direct stiffness method (SA-01, member loads and releases SA-02).
// Pure TypeScript, no DOM, no dependencies. Each node has 3 degrees of freedom (ux, uy, rz); members are
// Euler-Bernoulli beam-columns, rigidly connected unless an end is released (moment hinge).
// Units: N, mm, N·mm, MPa. X right, Y up, rotations and moments counterclockwise positive.
import { cholSolve } from "./linalg";
import { condense, diagram, equivalentLoads, releasedRotations, toLocal } from "./member";
import type { Fix, LocalLoad, Mat, MemberForces, MemberStep, NodeDisp, NodeReaction, SaModel, SaResult, Vec3 } from "./types";

const DIR = ["X (ux)", "Y (uy)", "rotation (rz)"] as const;

/** 6×6 local stiffness of a plane frame member, local dofs [u1, v1, θ1, u2, v2, θ2]. */
export function localK(E: number, A: number, I: number, L: number): Mat {
  const a = (E * A) / L, b = (12 * E * I) / L ** 3, c = (6 * E * I) / L ** 2, d = (4 * E * I) / L, e = (2 * E * I) / L;
  return [
    [a, 0, 0, -a, 0, 0],
    [0, b, c, 0, -b, c],
    [0, c, d, 0, -c, e],
    [-a, 0, 0, a, 0, 0],
    [0, -b, -c, 0, b, -c],
    [0, c, e, 0, -c, d],
  ];
}

/** v2.24.0 (SA-11): 6×6 local geometric stiffness of a beam-column carrying axial force N (tension +), consistent
 *  with the cubic displacement field. Added to the elastic k it gives the second-order (P-Δ) stiffness; compression
 *  lowers the stiffness, tension raises it. */
export function geoK(N: number, L: number): Mat {
  const a = N / L, b = (6 / 5) * a, c = N / 10, d = (2 * N * L) / 15, e = (N * L) / 30;
  return [
    [0, 0, 0, 0, 0, 0],
    [0, b, c, 0, -b, c],
    [0, c, d, 0, -c, -e],
    [0, 0, 0, 0, 0, 0],
    [0, -b, -c, 0, b, -c],
    [0, c, -e, 0, -c, d],
  ];
}

/** 6×6 transformation from global to local axes for a member at direction cosines (c, s). */
export function transform(c: number, s: number): Mat {
  const T: Mat = Array.from({ length: 6 }, () => Array(6).fill(0));
  for (const o of [0, 3]) { T[o][o] = c; T[o][o + 1] = s; T[o + 1][o] = -s; T[o + 1][o + 1] = c; T[o + 2][o + 2] = 1; }
  return T;
}

/** kg = Tᵀ k T, written out for speed. */
function globalK(k: Mat, T: Mat): Mat {
  const kT = k.map((row) => T[0].map((_, j) => row.reduce((s, v, m) => s + v * T[m][j], 0)));
  return T[0].map((_, i) => T[0].map((_, j) => T.reduce((s, row, m) => s + row[i] * kT[m][j], 0)));
}

const springOf = (f: Fix | undefined): number | null => (typeof f === "number" && f > 0 ? f : null);
const isFixed = (f: Fix | undefined) => f === true;

/** steps: keep the working. axial (SA-11): axial force N (tension +, N) in each member for the geometric stiffness,
 *  which makes the solve second order for those forces (one step of the P-Δ iteration in lib/sa/second.ts). */
export type AnalyseOpts = { steps?: boolean; axial?: Record<string, number> };

export function analyse(model: SaModel, opts: AnalyseOpts = {}): SaResult {
  const bad = (reason: string): SaResult => ({ ok: false, code: "input", reason });
  const { nodes, members, supports, loads } = model;
  if (!nodes.length) return bad("Add at least two nodes.");
  if (!members.length) return bad("Add at least one member.");
  const idx = new Map<string, number>();
  for (const n of nodes) {
    if (idx.has(n.id)) return bad(`Node ${n.id} is defined twice.`);
    if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) return bad(`Node ${n.id} has a coordinate that is not a number.`);
    idx.set(n.id, idx.size);
  }
  const seenM = new Set<string>();
  for (const m of members) {
    if (seenM.has(m.id)) return bad(`Member ${m.id} is defined twice.`);
    seenM.add(m.id);
    if (!idx.has(m.a) || !idx.has(m.b)) return bad(`Member ${m.id} joins a node that does not exist.`);
    if (m.a === m.b) return bad(`Member ${m.id} starts and ends at the same node.`);
    for (const [k, v] of [["E", m.E], ["A", m.A], ["I", m.I]] as const)
      if (!(Number.isFinite(v) && v > 0)) return bad(`Member ${m.id} needs a positive ${k}.`);
  }
  for (const s of supports) if (!idx.has(s.node)) return bad(`A support is placed on node ${s.node}, which does not exist.`);
  for (const l of loads) if (!idx.has(l.node)) return bad(`A load is placed on node ${l.node}, which does not exist.`);
  const memberLoads = model.memberLoads ?? [];
  for (const ml of memberLoads) if (!seenM.has(ml.member)) return bad(`A load is placed on member ${ml.member}, which does not exist.`);

  const n = nodes.length, dof = 3 * n;
  const K = Array.from({ length: dof }, () => new Float64Array(dof));
  const F = new Float64Array(dof);
  const steps: MemberStep[] = [];
  type Geo = { L: number; c: number; s: number; k0: Mat; p0: number[]; k: Mat; p: number[]; T: Mat; dofs: number[]; R: number[]; loads: LocalLoad[]; EI: number };
  const geo = new Map<string, Geo>();
  for (const m of members) {
    const A = nodes[idx.get(m.a)!], B = nodes[idx.get(m.b)!];
    const dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy);
    if (!(L > 1e-9)) return bad(`Member ${m.id} has zero length: nodes ${m.a} and ${m.b} are at the same point.`);
    const c = dx / L, s = dy / L, T = transform(c, s), Nax = opts.axial?.[m.id] ?? 0;
    const kE = localK(m.E, m.A, m.I, L), kG = Nax ? geoK(Nax, L) : null, k0 = kG ? kE.map((r, i) => r.map((v, j) => v + kG[i][j])) : kE;
    const loadsHere: LocalLoad[] = [];
    for (const ml of memberLoads) {
      if (ml.member !== m.id) continue;
      const ll = toLocal(ml, L, c, s);
      if (typeof ll === "string") return bad(ll);
      loadsHere.push(ll);
    }
    const p0 = equivalentLoads(loadsHere, L);
    const R = [...(m.releaseA ? [2] : []), ...(m.releaseB ? [5] : [])];
    const { k, p } = condense(k0, p0, R);
    const kg = globalK(k, T);
    const pg = T[0].map((_, i) => T.reduce((acc, row, r) => acc + row[i] * p[r], 0)); // Tᵀ p
    const ia = 3 * idx.get(m.a)!, ib = 3 * idx.get(m.b)!;
    const dofs = [ia, ia + 1, ia + 2, ib, ib + 1, ib + 2];
    for (let i = 0; i < 6; i++) { F[dofs[i]] += pg[i]; for (let j = 0; j < 6; j++) K[dofs[i]][dofs[j]] += kg[i][j]; }
    geo.set(m.id, { L, c, s, k0, p0, k, p, T, dofs, R, loads: loadsHere, EI: m.E * m.I });
    if (opts.steps) steps.push({ id: m.id, L, c, s, k, T, kg, dofs, fef: p.map((v) => -v), released: R });
  }

  // Supports: true = fixed (dof removed), number = elastic spring on the diagonal (dof stays free).
  const fixedSet = new Set<number>();
  const springs = new Map<number, number>();
  for (const sp of supports) {
    const base = 3 * idx.get(sp.node)!;
    ([sp.ux, sp.uy, sp.rz] as (Fix | undefined)[]).forEach((f, j) => {
      if (isFixed(f)) fixedSet.add(base + j);
      else { const k = springOf(f); if (k !== null) springs.set(base + j, (springs.get(base + j) ?? 0) + k); }
    });
  }
  // A node where every member is released has no rotational stiffness: restrain that rotation automatically
  // (it does not affect anything), unless a moment is applied there, which nothing could resist.
  let maxDiag = 0;
  for (let d = 0; d < dof; d++) maxDiag = Math.max(maxDiag, Math.abs(K[d][d]));
  const hinged: string[] = [];
  const auto = new Set<number>();
  for (let i = 0; i < n; i++) {
    const d = 3 * i + 2;
    if (fixedSet.has(d) || springs.has(d) || Math.abs(K[d][d]) > 1e-12 * maxDiag) continue;
    if (loads.some((l) => l.node === nodes[i].id && (l.Mz ?? 0) !== 0))
      return bad(`Node ${nodes[i].id} carries a moment, but every member there is pinned, so nothing can resist it.`);
    if (!members.some((m) => m.a === nodes[i].id || m.b === nodes[i].id)) continue; // a loose node is reported as unstable below
    auto.add(d); fixedSet.add(d); hinged.push(nodes[i].id);
  }

  const Kfree = K.map((r) => Float64Array.from(r)); // K plus springs, used for the solve
  for (const [d, k] of springs) Kfree[d][d] += k;

  for (const l of loads) {
    const base = 3 * idx.get(l.node)!;
    F[base] += l.Fx ?? 0; F[base + 1] += l.Fy ?? 0; F[base + 2] += l.Mz ?? 0;
  }

  const free = [...Array(dof).keys()].filter((d) => !fixedSet.has(d));
  const fixed = [...fixedSet].sort((a, b) => a - b);
  const u = new Float64Array(dof);
  if (free.length) {
    const Kff = free.map((r) => Float64Array.from(free.map((c) => Kfree[r][c])));
    const Ff = Float64Array.from(free.map((d) => F[d]));
    const sol = cholSolve(Kff, Ff);
    if (!sol.ok) {
      const d = free[sol.row], node = nodes[Math.floor(d / 3)].id;
      if (opts.axial) return { ok: false, code: "buckling", reason: `The frame buckles under these loads: with the axial forces it carries, it has no stiffness left at node ${node} in ${DIR[d % 3]}. The loads are above its buckling load.` };
      return { ok: false, code: "mechanism", reason: `The frame is unstable: node ${node} can move in ${DIR[d % 3]} without any member or support resisting it. Add a support or a member there.` };
    }
    free.forEach((d, i) => (u[d] = sol.x[i]));
  }

  // Reactions on the structure: rigid supports R = (K u − F) at the dof, springs R = −k u.
  const reactions: Record<string, NodeReaction> = {};
  const touch = (d: number, v: number) => {
    const id = nodes[Math.floor(d / 3)].id;
    const r = (reactions[id] ??= { Rx: 0, Ry: 0, Mz: 0 });
    if (d % 3 === 0) r.Rx += v; else if (d % 3 === 1) r.Ry += v; else r.Mz += v;
  };
  for (const d of fixed) { if (auto.has(d)) continue; let s = -F[d]; for (let j = 0; j < dof; j++) s += K[d][j] * u[j]; touch(d, s); }
  for (const [d, k] of springs) touch(d, -k * u[d]);

  const disp: Record<string, NodeDisp> = {};
  nodes.forEach((nd, i) => (disp[nd.id] = { ux: u[3 * i], uy: u[3 * i + 1], rz: u[3 * i + 2] }));

  const memberOut: Record<string, MemberForces> = {};
  for (const m of members) {
    const g = geo.get(m.id)!;
    const ue = g.dofs.map((d) => u[d]);
    const ul = g.T.map((row) => row.reduce((acc, v, j) => acc + v * ue[j], 0));
    const end = g.k.map((row, i) => row.reduce((acc, v, j) => acc + v * ul[j], 0) - g.p[i]); // k d − p (on the member)
    const dl = releasedRotations(g.k0, g.p0, ul, g.R);
    memberOut[m.id] = { end, N: end[3], L: g.L, dl, loads: g.loads, diagram: diagram(end, g.loads, g.L, g.EI, dl) };
  }

  // Global equilibrium check: Σ applied + Σ reactions = 0 (forces, and moments about the origin).
  const residual: Vec3 = [0, 0, 0];
  const addForce = (x: number, y: number, fx: number, fy: number, mz: number) => {
    residual[0] += fx; residual[1] += fy; residual[2] += mz + x * fy - y * fx;
  };
  for (const l of loads) { const nd = nodes[idx.get(l.node)!]; addForce(nd.x, nd.y, l.Fx ?? 0, l.Fy ?? 0, l.Mz ?? 0); }
  for (const [id, r] of Object.entries(reactions)) { const nd = nodes[idx.get(id)!]; addForce(nd.x, nd.y, r.Rx, r.Ry, r.Mz); }
  for (const m of members) {
    // Resultant of each member load: force and its line of action, back in global axes.
    const g = geo.get(m.id)!, A = nodes[idx.get(m.a)!];
    for (const ld of g.loads) {
      const len = ld.e - ld.s, ky = ld.point ? 0 : (ld.qy2 - ld.qy1) / len;
      const fx = ld.point ? ld.qx1 : ((ld.qx1 + ld.qx2) / 2) * len, fy = ld.point ? ld.qy1 : ((ld.qy1 + ld.qy2) / 2) * len;
      // Moment of the transverse load about end a: ∫ qy ξ dξ (axial load acts along the member line).
      const Sy = ld.point ? ld.qy1 * ld.s
        : (ld.qy1 * (ld.e ** 2 - ld.s ** 2)) / 2 + ky * ((ld.e ** 3 - ld.s ** 3) / 3 - (ld.s * (ld.e ** 2 - ld.s ** 2)) / 2);
      addForce(A.x, A.y, g.c * fx - g.s * fy, g.s * fx + g.c * fy, Sy);
    }
  }

  const system = opts.steps ? { K: Kfree.map((r) => Array.from(r)), F: Array.from(F), auto: [...auto] } : undefined;
  return { ok: true, dof, free, fixed, disp, reactions, members: memberOut, hinged, residual, ...(opts.steps ? { steps, system } : {}) };
}
