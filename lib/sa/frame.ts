// 2D frame analysis by the direct stiffness method (SA-01). Pure TypeScript, no DOM, no dependencies.
// Each node has 3 degrees of freedom (ux, uy, rz); members are Euler-Bernoulli beam-columns, rigidly connected.
// Units: N, mm, N·mm, MPa. X right, Y up, rotations and moments counterclockwise positive.
import { cholSolve } from "./linalg";
import type { Fix, Mat, MemberForces, MemberStep, NodeDisp, NodeReaction, SaModel, SaResult, Vec3 } from "./types";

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

export type AnalyseOpts = { steps?: boolean };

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

  const n = nodes.length, dof = 3 * n;
  const K = Array.from({ length: dof }, () => new Float64Array(dof));
  const steps: MemberStep[] = [];
  const geo = new Map<string, { L: number; c: number; s: number; k: Mat; T: Mat; dofs: number[] }>();
  for (const m of members) {
    const A = nodes[idx.get(m.a)!], B = nodes[idx.get(m.b)!];
    const dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy);
    if (!(L > 1e-9)) return bad(`Member ${m.id} has zero length: nodes ${m.a} and ${m.b} are at the same point.`);
    const c = dx / L, s = dy / L, k = localK(m.E, m.A, m.I, L), T = transform(c, s), kg = globalK(k, T);
    const ia = 3 * idx.get(m.a)!, ib = 3 * idx.get(m.b)!;
    const dofs = [ia, ia + 1, ia + 2, ib, ib + 1, ib + 2];
    for (let p = 0; p < 6; p++) for (let q = 0; q < 6; q++) K[dofs[p]][dofs[q]] += kg[p][q];
    geo.set(m.id, { L, c, s, k, T, dofs });
    if (opts.steps) steps.push({ id: m.id, L, c, s, k, T, kg, dofs });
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
  const Kfree = K.map((r) => Float64Array.from(r)); // K plus springs, used for the solve
  for (const [d, k] of springs) Kfree[d][d] += k;

  const F = new Float64Array(dof);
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
  for (const d of fixed) { let s = -F[d]; for (let j = 0; j < dof; j++) s += K[d][j] * u[j]; touch(d, s); }
  for (const [d, k] of springs) touch(d, -k * u[d]);

  const disp: Record<string, NodeDisp> = {};
  nodes.forEach((nd, i) => (disp[nd.id] = { ux: u[3 * i], uy: u[3 * i + 1], rz: u[3 * i + 2] }));

  const memberOut: Record<string, MemberForces> = {};
  for (const m of members) {
    const g = geo.get(m.id)!;
    const ue = g.dofs.map((d) => u[d]);
    const ul = g.T.map((row) => row.reduce((s, v, j) => s + v * ue[j], 0));
    const end = g.k.map((row) => row.reduce((s, v, j) => s + v * ul[j], 0));
    memberOut[m.id] = { end, N: end[3], L: g.L };
  }

  // Global equilibrium check: Σ applied + Σ reactions = 0 (forces, and moments about the origin).
  const residual: Vec3 = [0, 0, 0];
  const addForce = (x: number, y: number, fx: number, fy: number, mz: number) => {
    residual[0] += fx; residual[1] += fy; residual[2] += mz + x * fy - y * fx;
  };
  for (const l of loads) { const nd = nodes[idx.get(l.node)!]; addForce(nd.x, nd.y, l.Fx ?? 0, l.Fy ?? 0, l.Mz ?? 0); }
  for (const [id, r] of Object.entries(reactions)) { const nd = nodes[idx.get(id)!]; addForce(nd.x, nd.y, r.Rx, r.Ry, r.Mz); }

  return { ok: true, dof, free, fixed, disp, reactions, members: memberOut, residual, ...(opts.steps ? { steps } : {}) };
}
