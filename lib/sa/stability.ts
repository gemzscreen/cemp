// v3.4.0 (SE audit items 35, 65, 66, 67, 106): steel member forces by the Direct Analysis Method.
// NSCP 2015 Chapter 5 (its sections follow AISC 360-05):
// - 503.2.2 (p. 5-49): where the ratio of second-order to first-order drift is over 1.5 the required strengths shall be
//   found by the Direct Analysis Method of Appendix A-7; at 1.5 or less it is one of the permitted methods. It is used
//   here for every frame, so one method covers all cases and K = 1 always.
// - A-7.1 (p. 5-156): nominal compressive strength with K = 1.0, forces from a second-order elastic analysis.
// - A-7.3 item 2 (p. 5-156): notional load Ni = 0.002Yi at each level, in all combinations; where the drift ratio is
//   1.5 or less it may be applied in the gravity-only combinations only. Yi is the factored gravity load at level i.
//   A-7.2: applied in the direction that adds to the destabilising effect. Gravity-only combinations are run both ways.
// - A-7.3 items 3 and 4 (p. 5-157): EI* = 0.8τbEI and EA* = 0.8EA for members that give the frame its lateral
//   stability; τb = 1.0 for αPr/Py ≤ 0.5, otherwise 4(αPr/Py)(1 − αPr/Py), α = 1.0 (LRFD).
// The drift ratio is taken from the unreduced stiffness (A-7.3 user note). RC members keep their cracked stiffness
// (0.70Ig columns, 0.35Ig beams), as in the second-order panel. Custom sections are left as entered.
// The member's own P-δ bulge is left to B1 in the member check, with Pe1 from the reduced stiffness (A-7.3 item 1).
import { pDelta, axialOf, type PDelta } from "./second";
import { crackedRC } from "./cracked";
import { steelProps, type SteelGrade } from "./steel";
import { toEngine, type UModel } from "./ui";
import type { Combo, Run } from "./combos";
import type { SaModel, SaOk } from "./types";
import { steelChecks, type MemberDesign } from "./design";

export const NOTIONAL = 0.002;
export const isGravityOnly = (c: Combo) => !c.f.W && !c.f.E;

/** Factored downward load carried to each node (N): joint loads plus member loads shared to the ends as on a simple span. */
export function gravityAtNodes(e: SaModel): Record<string, number> {
  const g: Record<string, number> = Object.fromEntries(e.nodes.map((n) => [n.id, 0]));
  for (const l of e.loads) g[l.node] -= l.Fy ?? 0;
  const byId = new Map(e.members.map((b) => [b.id, b])), nd = new Map(e.nodes.map((n) => [n.id, n]));
  for (const l of e.memberLoads ?? []) {
    const b = byId.get(l.member); if (!b) continue;
    const A = nd.get(b.a)!, B = nd.get(b.b)!, dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy), c = dx / L, s = dy / L;
    // global Y of a local (x along a→b, y to its left) load is x·s + y·c
    const Y = (x = 0, y = 0) => (l.axes === "global" ? y : x * s + y * c);
    if (l.kind === "point") {
      const P = -Y(l.Px, l.Py), a = Math.min(Math.max(l.at, 0), L);
      g[b.a] += P * (1 - a / L); g[b.b] += P * (a / L);
    } else {
      const s0 = l.from ?? 0, s1 = l.to ?? L, w1 = -Y(l.wx1, l.wy1), w2 = -Y(l.wx2 ?? l.wx1, l.wy2 ?? l.wy1), len = s1 - s0;
      const W = ((w1 + w2) / 2) * len; if (!W || len <= 0) continue;
      const xc = Math.abs(w1 + w2) > 1e-12 ? s0 + (len * (w1 + 2 * w2)) / (3 * (w1 + w2)) : s0 + len / 2;
      g[b.a] += W * (1 - xc / L); g[b.b] += W * (xc / L);
    }
  }
  return g;
}

/** Ni = 0.002Yi as a horizontal joint load at each node, in proportion to the gravity load there (supports left out). */
export function withNotional(e: SaModel, dir: 1 | -1, coef = NOTIONAL): SaModel {
  const g = gravityAtNodes(e), sup = new Set(e.supports.map((s) => s.node));
  const extra = Object.entries(g).filter(([id, y]) => y > 0 && !sup.has(id)).map(([node, y]) => ({ node, Fx: dir * coef * y }));
  return { ...e, loads: [...e.loads, ...extra] };
}

/** Sign of the net horizontal load of a combination (0 when there is none). */
export function lateralSign(e: SaModel): 1 | -1 | 0 {
  let H = 0;
  for (const l of e.loads) H += l.Fx ?? 0;
  const byId = new Map(e.members.map((b) => [b.id, b])), nd = new Map(e.nodes.map((n) => [n.id, n]));
  for (const l of e.memberLoads ?? []) {
    const b = byId.get(l.member); if (!b) continue;
    const A = nd.get(b.a)!, B = nd.get(b.b)!, dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy), c = dx / L, s = dy / L;
    const X = (x = 0, y = 0) => (l.axes === "global" ? x : x * c - y * s);
    if (l.kind === "point") H += X(l.Px, l.Py);
    else H += ((X(l.wx1, l.wy1) + X(l.wx2 ?? l.wx1, l.wy2 ?? l.wy1)) / 2) * ((l.to ?? L) - (l.from ?? 0));
  }
  return Math.abs(H) < 1e-6 ? 0 : H > 0 ? 1 : -1;
}

export const tauB = (Pr: number, Py: number) => { const r = Pr / Py; return r <= 0.5 ? 1 : 4 * r * (1 - r); };

export type DamInfo = {
  /** Second- over first-order drift with the unreduced stiffness, notional loads included. */
  ratio: number;
  /** Direction of the notional loads (+1 right, −1 left) or 0 when none were applied in this combination. */
  dir: 1 | -1 | 0;
  /** Notional load applied (sum over the levels, N). */
  N: number;
  /** τb per steel member (1 for members that aren't steel). */
  tau: Record<string, number>;
  iter: number;
};
export type DamRun = Run & { dam: DamInfo; pd: PDelta };

/** Steel sections in this model and their yield strength (N) from the design area. */
function steelPy(m: UModel, grade: SteelGrade) {
  const out: Record<string, { Py: number }> = {};
  for (const b of m.members) { const p = steelProps(b.sec, grade); if (p) out[b.id] = { Py: p.A * p.Fy }; }
  return out;
}

/** The analysis model of A-7.3: steel members 0.8EA and 0.8τbEI, RC members cracked, others as entered. */
export function damModel(m: UModel, tau: Record<string, number>, grade: SteelGrade = m.design?.wGrade ?? "A36"): UModel {
  const cr = crackedRC(m);
  // E × 0.8 gives 0.8EA and, with I × τb, 0.8τbEI; A itself is kept so the self-weight doesn't change.
  return { ...cr, members: cr.members.map((b) => (steelProps(b.sec, grade) ? { ...b, E: b.E * 0.8, I: b.I * (tau[b.id] ?? 1) } : b)) };
}

/** LRFD runs by the Direct Analysis Method. Gravity-only combinations give two runs (notional loads right, then left). */
export function damRuns(m: UModel, combos: Combo[]): DamRun[] {
  const grade = m.design?.wGrade ?? "A36", py = steelPy(m, grade), out: DamRun[] = [];
  for (const combo of combos.filter((c) => c.method === "LRFD")) {
    const base = toEngine(m, combo.f), grav = isGravityOnly(combo), lat = lateralSign(base);
    // drift ratio on the unreduced (gross, RC cracked) stiffness with the notional loads
    const nominal = toEngine(crackedRC(m), combo.f);
    const ratioOf = (dir: 1 | -1) => { const p = pDelta(withNotional(nominal, dir)); return p.res.ok && Number.isFinite(p.amp) ? Math.abs(p.amp) : Infinity; };
    const dirs: (1 | -1 | 0)[] = grav ? [1, -1] : [lat || 1];
    for (const d0 of dirs) {
      const ratio = ratioOf(d0 === 0 ? 1 : d0);
      const dir: 1 | -1 | 0 = grav || ratio > 1.5 ? (d0 || 1) : 0;
      let tau: Record<string, number> = Object.fromEntries(Object.keys(py).map((k) => [k, 1]));
      let pd!: PDelta, iter = 0;
      for (iter = 1; iter <= 6; iter++) {
        const e = toEngine(damModel(m, tau, grade), combo.f), eN = dir ? withNotional(e, dir) : e;
        pd = pDelta(eN);
        if (!pd.res.ok) break;
        const ax = axialOf(pd.res as SaOk);
        const next = Object.fromEntries(Object.entries(py).map(([id, { Py }]) => [id, tauB(Math.max(0, -ax[id]), Py)]));
        const change = Math.max(0, ...Object.keys(next).map((k) => Math.abs(next[k] - tau[k])));
        tau = next;
        if (change < 1e-4) break;
      }
      const N = dir ? NOTIONAL * Object.entries(gravityAtNodes(base)).filter(([id, y]) => y > 0 && !base.supports.some((s) => s.node === id)).reduce((t, [, y]) => t + y, 0) : 0;
      const name = grav ? `${combo.name} ${d0 === 1 ? "+N" : "−N"}` : dir ? `${combo.name} +N` : combo.name;
      out.push({ combo: { ...combo, id: `${combo.id}${grav ? (d0 === 1 ? "+N" : "-N") : ""}`, name }, res: pd.res, pd, dam: { ratio, dir, N, tau, iter } });
    }
  }
  return out;
}

/** One line per run for the page and the calc sheet. */
export type DamRow = { name: string; ratio: number; dir: 1 | -1 | 0; N: number; tauMin: number; iter: number };
export function damRows(runs: DamRun[]): DamRow[] {
  return runs.map((r) => ({ name: r.combo.name, ratio: r.dam.ratio, dir: r.dam.dir, N: r.dam.N / 1000, tauMin: Math.min(1, ...Object.values(r.dam.tau)), iter: r.dam.iter }));
}
export const DAM_NOTE = "Forces for the steel checks come from the Direct Analysis Method of NSCP 2015 Appendix A-7 (p. 5-156): a second-order (P-Δ) analysis with notional loads Ni = 0.002Yi at each level (both ways in the gravity-only combinations, and in a combination with lateral load when its second- to first-order drift ratio is over 1.5), steel stiffness reduced to 0.8EA and 0.8τbEI, and RC cracked (0.70Ig columns, 0.35Ig beams). K = 1 in the plane of the frame, and B1 uses Pe1 from the reduced stiffness.";

/** True when any member is a steel library section (the only members the Direct Analysis Method runs are for). */
export const hasSteel = (m: UModel) => m.members.some((b) => !!steelProps(b.sec, m.design?.wGrade ?? "A36"));

/** Steel member checks from the Direct Analysis Method runs (null when a combination did not solve). */
export function steelChecksDam(m: UModel, combos: Combo[]): { runs: DamRun[]; checks: MemberDesign[] | null } {
  const runs = damRuns(m, combos);
  return { runs, checks: steelChecks(m, runs) };
}
