// v3.16.0 (SA-28): second-order (P-Δ) analysis and the elastic buckling load factor of a 3D frame, as lib/sa/second.ts
// does for 2D. P-Δ: the frame is solved again with each member's geometric stiffness kG(N) (lib/sa/frame3d.ts geoK3)
// for the axial force N of the previous solve, until N settles; member end forces then include the sway (P-Δ)
// effect, and forces between the ends come from the end forces and the member loads by statics, so each member's
// own bulge (P-δ) stays with the member checks (B1). Buckling: K φ = λ (−KG) φ with KG from the first-order axial
// forces; λ is the factor on the loads at which the frame buckles. Frame members are split into SEG3 elements so a
// member buckling between its ends is found too; truss bars stay one element. Units: N, mm, N·mm, MPa.
import { analyse3, geoK3, localK3, memberAxes, toGlobal, type Sa3Model, type Sa3Ok, type Sa3Result } from "./frame3d";
import { cholesky, generalized } from "./eigen";
import { factor3 } from "./design3d";
import { steelProps } from "./steel";
import { rcOf } from "./rc";
import type { Combo } from "./combos";

/** Average axial force (tension +) in each member, from its end forces. */
export function axialOf3(res: Sa3Ok): Record<string, number> {
  return Object.fromEntries(Object.entries(res.members).map(([id, f]) => [id, (f.end[6] - f.end[0]) / 2]));
}

export type PDelta3 = {
  res: Sa3Result; first: Sa3Result; iter: number; converged: boolean;
  /** Second- over first-order horizontal movement √(ux² + uz²) at the node that moves most sideways in the
   *  first-order solve (1 when nothing sways). */
  amp: number; node: string;
};

/** Second-order elastic (P-Δ) analysis by repeated solves with the geometric stiffness. */
export function pDelta3(model: Sa3Model, maxIter = 50, tol = 1e-7): PDelta3 {
  const first = analyse3(model);
  if (!first.ok) return { res: first, first, iter: 0, converged: false, amp: NaN, node: "" };
  let N = axialOf3(first), res: Sa3Result = first, iter = 0, converged = false;
  const big = Math.max(1, ...Object.values(N).map(Math.abs));
  for (iter = 1; iter <= maxIter; iter++) {
    res = analyse3(model, 11, { axial: N });
    if (!res.ok) {
      const reason = res.code === "mechanism" ? "Under these loads the frame is at or past its buckling load, so the second-order solve has no stable answer." : res.reason;
      return { res: { ok: false, code: res.code, reason }, first, iter, converged: false, amp: Infinity, node: "" };
    }
    const next = axialOf3(res), diff = Math.max(0, ...Object.keys(N).map((k) => Math.abs(next[k] - N[k])));
    N = next;
    if (diff <= tol * big) { converged = true; break; }
  }
  if (!converged) iter = maxIter;
  let node = "", d1 = 0;
  for (const [id, d] of Object.entries(first.disp)) { const h = Math.hypot(d.ux, d.uz); if (h > d1) { d1 = h; node = id; } }
  const r = res as Sa3Ok, amp = d1 > 1e-6 ? Math.hypot(r.disp[node].ux, r.disp[node].uz) / d1 : 1;
  return { res, first, iter, converged, amp, node };
}

export const SEG3 = 2, MAX_BUCKLE_DOF = 1500;
export type Buckle3 = { ok: true; factors: number[]; seg: number; dof: number } | { ok: false; reason: string; none?: boolean };

/** Elastic buckling load factors (smallest first) for the given member axial forces. */
export function buckling3(model: Sa3Model, axial: Record<string, number>, seg = SEG3, nModes = 3): Buckle3 {
  const idx = new Map(model.nodes.map((n, i) => [n.id, i])), P = model.nodes.map((n) => [n.x, n.y, n.z]);
  if (!model.nodes.length || !model.members.length) return { ok: false, reason: "Add nodes and members first." };
  let ndof = 6 * model.nodes.length;
  const els: { dofs: number[]; k: number[][]; g: number[][] }[] = [];
  for (const m of model.members) {
    const ia = idx.get(m.a), ib = idx.get(m.b);
    if (ia === undefined || ib === undefined) return { ok: false, reason: `Member ${m.id} joins a node that does not exist.` };
    const n = m.truss ? 1 : seg, d = P[ib].map((v, i) => v - P[ia][i]), L = Math.hypot(...d), Ls = L / n, R = memberAxes(P[ia], P[ib], m.roll ?? 0);
    const kg = toGlobal(localK3(m, Ls), R), gg = toGlobal(geoK3(axial[m.id] ?? 0, Ls, m), R);
    const nd: number[][] = [[...Array(6).keys()].map((j) => 6 * ia + j)];
    for (let s = 1; s < n; s++) { nd.push([...Array(6).keys()].map((j) => ndof + j)); ndof += 6; }
    nd.push([...Array(6).keys()].map((j) => 6 * ib + j));
    for (let s = 0; s < n; s++) {
      const p = [...nd[s]], q = [...nd[s + 1]];
      // a pinned end: the member's own end rotations about its y and z (global rotations at a node, so the whole
      // rotation block gets its own dofs and torsion is joined back with a stiff link below)
      if (s === 0 && m.ra && !m.truss) for (const j of [3, 4, 5]) p[j] = ndof++;
      if (s === n - 1 && m.rb && !m.truss) for (const j of [3, 4, 5]) q[j] = ndof++;
      els.push({ dofs: [...p, ...q], k: kg, g: gg });
      // keep torsion connected through a pin: a stiff spring on the rotation about the member's own x axis
      for (const [own, node] of [[s === 0 && m.ra && !m.truss ? p : null, nd[0]], [s === n - 1 && m.rb && !m.truss ? q : null, nd[n]]] as const) {
        if (!own) continue;
        const kt = 1e3 * (m.G * m.J) / Ls, ex = R[0], link = Array.from({ length: 6 }, (_, i) => Array.from({ length: 6 }, (_, j) => (i < 3 && j < 3 ? 1 : i >= 3 && j >= 3 ? 1 : -1) * kt * ex[i % 3] * ex[j % 3]));
        els.push({ dofs: [own[3], own[4], own[5], node[3], node[4], node[5]], k: link, g: link.map((r) => r.map(() => 0)) });
      }
    }
  }
  if (ndof > 6 * model.nodes.length + 40000) return { ok: false, reason: "The model is too large for the buckling check here." };
  const K = Array.from({ length: ndof }, () => new Float64Array(ndof)), G = Array.from({ length: ndof }, () => new Float64Array(ndof));
  for (const e of els) { const n = e.dofs.length; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { K[e.dofs[i]][e.dofs[j]] += e.k[i][j]; G[e.dofs[i]][e.dofs[j]] -= e.g[i][j]; } }
  const fixed = new Set<number>(), DOFS = ["ux", "uy", "uz", "rx", "ry", "rz"] as const;
  for (const sp of model.supports) {
    const i = idx.get(sp.node); if (i === undefined) continue;
    DOFS.forEach((c, j) => { const f = sp[c]; if (f === true) fixed.add(6 * i + j); else if (typeof f === "number" && f > 0) K[6 * i + j][6 * i + j] += f; });
  }
  let maxDiag = 0;
  for (let d = 0; d < ndof; d++) maxDiag = Math.max(maxDiag, Math.abs(K[d][d]));
  for (let d = 0; d < ndof; d++) if (Math.abs(K[d][d]) <= 1e-12 * maxDiag) fixed.add(d); // a rotation with nothing attached
  const free = [...Array(ndof).keys()].filter((d) => !fixed.has(d));
  if (free.length > MAX_BUCKLE_DOF) return { ok: false, reason: `The buckling check needs ${free.length} unknowns with each member split in ${seg}, more than the ${MAX_BUCKLE_DOF} it works out here. The P-Δ results still hold.` };
  const Kff = free.map((r) => Float64Array.from(free.map((c) => K[r][c]))), Gff = free.map((r) => Float64Array.from(free.map((c) => G[r][c])));
  const ch = cholesky(Kff);
  if (!ch.ok) return { ok: false, reason: "The frame is unstable even without axial force (a mechanism). Fix the supports or members first." };
  let gMax = 0;
  for (const r of Gff) for (const v of r) gMax = Math.max(gMax, Math.abs(v));
  if (gMax <= 1e-12 * maxDiag) return { ok: false, none: true, reason: "No member carries axial force, so the frame has no buckling load for these loads." };
  const eig = generalized(ch.L, Gff, nModes), top = eig[0]?.mu ?? 0;
  const pos = eig.filter((e) => e.mu > 1e-9 * Math.max(top, 1e-300));
  if (!pos.length) return { ok: false, none: true, reason: "No member is in compression enough to buckle: the loads would have to be reversed." };
  return { ok: true, factors: pos.slice(0, nModes).map((e) => 1 / e.mu), seg, dof: free.length };
}

/** Stiffness reduced as the codes ask for strength checks from a second-order analysis: steel 0.8 E (EA and EI;
 *  NSCP 2015 Appendix A-7.3 / AISC 360 C2.3, τb = 1), RC columns (vertical members) 0.70 Ig and RC beams 0.35 Ig
 *  about both axes (NSCP 406.6.3.1.1), A unchanged. Custom sections are left as entered. */
export function reducedModel3(m: Sa3Model): Sa3Model {
  const P = new Map(m.nodes.map((n) => [n.id, n]));
  return { ...m, members: m.members.map((b) => {
    if (rcOf(b.sec)) {
      const A = P.get(b.a), B = P.get(b.b), vert = !!A && !!B && Math.hypot(B.x - A.x, B.z - A.z) < 1e-6 * Math.max(1, Math.abs(B.y - A.y));
      const k = vert ? 0.7 : 0.35;
      return { ...b, Iy: b.Iy * k, Iz: b.Iz * k };
    }
    if (steelProps(b.sec)) return { ...b, E: b.E * 0.8 };
    return b;
  }) };
}

export type SecondRun3 = { combo: Combo; res: Sa3Result; pd: PDelta3; buckle: Buckle3 };
/** P-Δ and buckling for each combination; res carries the second-order forces. */
export function solveSecond3(m: Sa3Model, combos: Combo[], reduce: boolean): SecondRun3[] {
  const um = reduce ? reducedModel3(m) : m;
  return combos.map((combo) => {
    const fm = factor3(um, combo.f), pd = pDelta3(fm);
    const buckle: Buckle3 = pd.first.ok ? buckling3(fm, axialOf3(pd.first)) : { ok: false, reason: pd.first.reason };
    return { combo, res: pd.res, pd, buckle };
  });
}
