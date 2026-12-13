// v2.24.0 (SA-11): second-order (P-Δ) analysis and the elastic buckling load factor of a 2D frame.
// P-Δ: the solve is repeated with each member's geometric stiffness kG(N) (lib/sa/frame.ts geoK) for the axial force
// N found in the previous solve, until N settles. Member end forces then include the sway (P-Δ) effect and the
// stiffness loss of members in compression; moments between the ends are found from the end forces by statics, so
// the local P-δ bulge of a member is left to the member design (B1 for steel, δns for RC columns).
// Buckling: K φ = λ (−KG) φ with KG built from the first-order axial forces; λ is the factor on the loads at which the
// frame buckles. Each member is split into SEG beam-column elements so a single member buckling between its ends
// (a pinned column, say) is found within 0.1 %; a released (hinged) member end gets its own rotation.
// Units: N, mm, N·mm, MPa, as the rest of lib/sa.
import { analyse, geoK, localK, transform } from "./frame";
import { cholesky, generalized } from "./eigen";
import type { Fix, SaModel, SaOk, SaResult } from "./types";
import { toEngine, type UModel } from "./ui";
import { crackedFor, type Combo, type Run } from "./combos";
import { rcOf } from "./rc";
import { steelProps } from "./steel";
import { rcRole } from "./design";


/** Average axial force (tension +) along each member, from its end forces. */
export function axialOf(res: SaOk): Record<string, number> {
  return Object.fromEntries(Object.entries(res.members).map(([id, f]) => [id, (f.end[3] - f.end[0]) / 2]));
}

export type PDelta = {
  res: SaResult; first: SaResult; iter: number; converged: boolean;
  /** Sway amplification: second- over first-order horizontal translation at the node that sways most in the
   *  first-order solve (1 when nothing sways). */
  amp: number; node: string;
};

/** Second-order elastic (P-Δ) analysis by repeated solves with the geometric stiffness. */
export function pDelta(model: SaModel, maxIter = 50, tol = 1e-7): PDelta {
  const first = analyse(model);
  if (!first.ok) return { res: first, first, iter: 0, converged: false, amp: NaN, node: "" };
  let N = axialOf(first), res: SaResult = first, iter = 0, converged = false;
  const big = Math.max(1, ...Object.values(N).map(Math.abs));
  for (iter = 1; iter <= maxIter; iter++) {
    res = analyse(model, { axial: N });
    if (!res.ok) return { res, first, iter, converged: false, amp: Infinity, node: "" };
    const next = axialOf(res);
    const diff = Math.max(0, ...Object.keys(N).map((k) => Math.abs(next[k] - N[k])));
    N = next;
    if (diff <= tol * big) { converged = true; break; }
  }
  if (!converged) iter = maxIter;
  let node = "", d1 = 0;
  for (const [id, d] of Object.entries(first.disp)) if (Math.abs(d.ux) > d1) { d1 = Math.abs(d.ux); node = id; }
  const r = res as SaOk, amp = d1 > 1e-6 ? r.disp[node].ux / first.disp[node].ux : 1;
  return { res, first, iter, converged, amp, node };
}

export const SEG = 4;
export type ModeShape = { factor: number; members: Record<string, { x: number; y: number; ux: number; uy: number }[]> };
export type Buckle =
  | { ok: true; factors: number[]; modes: ModeShape[]; seg: number; dof: number }
  | { ok: false; reason: string; none?: boolean };

/** Elastic buckling load factors (smallest first) and mode shapes for the given member axial forces. */
export function buckling(model: SaModel, axial: Record<string, number>, seg = SEG, nModes = 3): Buckle {
  const idx = new Map(model.nodes.map((n, i) => [n.id, i]));
  if (!model.nodes.length || !model.members.length) return { ok: false, reason: "Add nodes and members first." };
  // Degrees of freedom: 3 per original node, 3 per internal node, plus 1 rotation per released member end.
  let ndof = 3 * model.nodes.length;
  type El = { dofs: number[]; k: number[][]; g: number[][] };
  const els: El[] = [];
  const pts: Record<string, { x: number; y: number; dx: number; dy: number; dofs: number[] }[]> = {};
  for (const m of model.members) {
    const A = model.nodes[idx.get(m.a)!], B = model.nodes[idx.get(m.b)!];
    if (!A || !B) return { ok: false, reason: `Member ${m.id} joins a node that does not exist.` };
    const dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy), c = dx / L, s = dy / L, Ls = L / seg, N = axial[m.id] ?? 0;
    const T = transform(c, s), kL = localK(m.E, m.A, m.I, Ls), gL = geoK(N, Ls);
    const toG = (k: number[][]) => {
      const kT = k.map((row) => T[0].map((_, j) => row.reduce((acc, v, r) => acc + v * T[r][j], 0)));
      return T[0].map((_, i) => T[0].map((_, j) => T.reduce((acc, row, r) => acc + row[i] * kT[r][j], 0)));
    };
    const kg = toG(kL), gg = toG(gL);
    const ia = 3 * idx.get(m.a)!, ib = 3 * idx.get(m.b)!;
    const nd: number[][] = [[ia, ia + 1, ia + 2]];
    for (let j = 1; j < seg; j++) { nd.push([ndof, ndof + 1, ndof + 2]); ndof += 3; }
    nd.push([ib, ib + 1, ib + 2]);
    pts[m.id] = nd.map((d, j) => ({ x: A.x + (dx * j) / seg, y: A.y + (dy * j) / seg, dx, dy, dofs: d }));
    for (let j = 0; j < seg; j++) {
      const p = [...nd[j]], q = [...nd[j + 1]];
      if (j === 0 && m.releaseA) p[2] = ndof++;          // the member's own end rotation at a hinge
      if (j === seg - 1 && m.releaseB) q[2] = ndof++;
      els.push({ dofs: [...p, ...q], k: kg, g: gg });
    }
  }
  const K = Array.from({ length: ndof }, () => new Float64Array(ndof)), G = Array.from({ length: ndof }, () => new Float64Array(ndof));
  for (const e of els) for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { K[e.dofs[i]][e.dofs[j]] += e.k[i][j]; G[e.dofs[i]][e.dofs[j]] -= e.g[i][j]; }
  const fixed = new Set<number>();
  for (const sp of model.supports) {
    const base = 3 * idx.get(sp.node)!;
    ([sp.ux, sp.uy, sp.rz] as (Fix | undefined)[]).forEach((f, j) => {
      if (f === true) fixed.add(base + j);
      else if (typeof f === "number" && f > 0) K[base + j][base + j] += f;
    });
  }
  let maxDiag = 0;
  for (let d = 0; d < ndof; d++) maxDiag = Math.max(maxDiag, Math.abs(K[d][d]));
  for (let d = 0; d < ndof; d++) if (Math.abs(K[d][d]) <= 1e-12 * maxDiag) fixed.add(d); // rotation with nothing attached
  const free = [...Array(ndof).keys()].filter((d) => !fixed.has(d));
  const Kff = free.map((r) => Float64Array.from(free.map((c) => K[r][c]))), Gff = free.map((r) => Float64Array.from(free.map((c) => G[r][c])));
  const ch = cholesky(Kff);
  if (!ch.ok) return { ok: false, reason: "The frame is unstable even without axial force (a mechanism). Fix the supports or members first." };
  let gMax = 0;
  for (const r of Gff) for (const v of r) gMax = Math.max(gMax, Math.abs(v));
  if (gMax <= 1e-12 * maxDiag) return { ok: false, none: true, reason: "No member carries axial force, so the frame has no buckling load for these loads." };
  const eig = generalized(ch.L, Gff, nModes), top = eig[0]?.mu ?? 0;
  const pos = eig.filter((e) => e.mu > 1e-9 * Math.max(top, 1e-300));
  if (!pos.length) return { ok: false, none: true, reason: "No member is in compression enough to buckle: the loads would have to be reversed." };
  const modes: ModeShape[] = pos.slice(0, nModes).map((e) => {
    const u = new Float64Array(ndof);
    free.forEach((d, i) => (u[d] = e.phi[i]));
    let big = 0;
    for (const list of Object.values(pts)) for (const p of list) big = Math.max(big, Math.hypot(u[p.dofs[0]], u[p.dofs[1]]));
    const sc = big > 0 ? 1 / big : 1;
    return { factor: 1 / e.mu, members: Object.fromEntries(Object.entries(pts).map(([id, list]) => [id, list.map((p) => ({ x: p.x, y: p.y, ux: u[p.dofs[0]] * sc, uy: u[p.dofs[1]] * sc }))])) };
  });
  return { ok: true, factors: modes.map((m) => m.factor), modes, seg, dof: free.length };
}

// ---- Frame-level runs for the Structural Analysis page ----

/** Stiffness reduced as the design codes ask for strength checks from a second-order analysis: steel 0.8 EA and EI
 *  (NSCP 2015 Appendix A-7.3, p. 5-157, with τb = 1), RC columns 0.70 Ig and RC beams 0.35 Ig (NSCP 406.6.3.1.1, with A unchanged). Custom
 *  sections are left as entered. */
export function reducedModel(m: UModel): UModel {
  return { ...m, members: m.members.map((b) => {
    if (rcOf(b.sec)) return { ...b, I: b.I * (rcRole(m, b.id) === "column" ? 0.7 : 0.35) };
    if (steelProps(b.sec)) return { ...b, E: b.E * 0.8 };
    return b;
  }) };
}

export type SecondRun = Run & { pd: PDelta; buckle: Buckle };
/** P-Δ and buckling for each combination (the design runs carry the second-order results). */
export function solveSecond(m: UModel, combos: Combo[], reduce: boolean): SecondRun[] {
  const um = reduce ? reducedModel(m) : m, cr = reduce ? null : crackedFor(m);
  return combos.map((combo) => {
    const eng = toEngine(cr && combo.f.E ? cr : um, combo.f), pd = pDelta(eng);
    const buckle: Buckle = pd.first.ok ? buckling(eng, axialOf(pd.first)) : { ok: false, reason: pd.first.reason };
    return { combo, res: pd.res, pd, buckle };
  });
}
