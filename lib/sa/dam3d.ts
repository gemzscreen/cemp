// v3.22.0 (SA-33): steel member forces in 3D by the Direct Analysis Method, NSCP 2015 Appendix A-7 (p. 5-156), as the
// 2D page does (lib/sa/stability.ts):
// - A-7.1: K = 1 and forces from a second-order elastic analysis (pDelta3, with the geometric stiffness about both axes).
// - A-7.3 item 2: notional loads Ni = 0.002Yi at every node above the supports, Yi the factored gravity load carried
//   there (the downward reaction with every node held). A-7.2: in the direction that adds to the destabilising effect.
//   In 3D that may be X or Z, so each gravity-only combination is run four times (notional loads +X, −X, +Z, −Z). A
//   combination with lateral load takes them along its lateral load (X, Z or both, with its sign) when its second- to
//   first-order drift ratio is over 1.5 (503.2.2, A-7.3 item 2); otherwise none.
// - A-7.3 items 3 and 4: steel members 0.8EA and 0.8τbEI about both axes, τb = 1 for Pr/Py ≤ 0.5, else 4(Pr/Py)(1 − Pr/Py),
//   found by repeating the analysis until τb settles. RC members cracked (0.70Ig columns, 0.35Ig beams, 208.6.2/406.6.3).
// The drift ratio uses the unreduced stiffness (A-7.3 user note). B1 for each member's own bulge uses Pe1 from the reduced
// stiffness about each axis.
import { factor3, lengths3, demandOf3, checkSteel3, type MemberDesign3, type Run3 } from "./design3d";
import { cracked3 } from "./seismic3d";
import { nodeWeights3 } from "./modal3d";
import { axialOf3, pDelta3, type PDelta3 } from "./second3";
import { freeEnds, steelProps, type SteelGrade } from "./steel";
import { NOTIONAL, isGravityOnly, tauB } from "./stability";
import type { Combo } from "./combos";
import type { Sa3Model, Sa3Result } from "./frame3d";

type Ok3 = Extract<Sa3Result, { ok: true }>;
export type NotionalDir = "+X" | "-X" | "+Z" | "-Z" | "lat" | "none";
export type Dam3Info = { ratio: number; dir: NotionalDir; NX: number; NZ: number; tau: Record<string, number>; iter: number };
export type Dam3Run = Run3 & { dam: Dam3Info; pd: PDelta3 };

/** Factored gravity load at each node not held vertically (N): joint loads plus member loads shared to the ends as on
 *  a simple span (every member pinned at both ends and every node held, as the 2D page shares them). */
export function gravity3(m: Sa3Model, f: Combo["f"]): Record<string, number> {
  const simple: Sa3Model = { ...m, members: m.members.map((b) => ({ ...b, ra: true, rb: true })) };
  const w = nodeWeights3(simple, { selfWeight: !!m.selfWeight, factors: f }), sup = new Set(m.supports.filter((s) => s.uy).map((s) => s.node)); // held vertically
  return Object.fromEntries(Object.entries(w).filter(([id, y]) => y > 0 && !sup.has(id)));
}

/** Net horizontal load of a factored model along X and Z (N): joint loads plus global member loads. */
export function lateral3(fm: Sa3Model): { X: number; Z: number } {
  let X = 0, Z = 0;
  for (const l of fm.loads) { X += l.Fx ?? 0; Z += l.Fz ?? 0; }
  const nd = new Map(fm.nodes.map((n) => [n.id, n]));
  for (const l of fm.memberLoads ?? []) {
    if (l.axes !== "global") continue; // local loads on sloping members are left out of the sign; they are rare
    const b = fm.members.find((x) => x.id === l.member); if (!b) continue;
    const A = nd.get(b.a)!, B = nd.get(b.b)!, L = Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z);
    if (l.kind === "point") { X += l.Px ?? 0; Z += l.Pz ?? 0; continue; }
    const len = (l.to ?? L) - (l.from ?? 0);
    X += (((l.wx ?? 0) + (l.wx2 ?? l.wx ?? 0)) / 2) * len; Z += (((l.wz ?? 0) + (l.wz2 ?? l.wz ?? 0)) / 2) * len;
  }
  return { X, Z };
}

/** The model with Ni = coef·Yi added along X and/or Z (sx, sz = +1, −1 or 0). */
export function withNotional3(fm: Sa3Model, g: Record<string, number>, sx: number, sz: number, coef = NOTIONAL): Sa3Model {
  const extra = Object.entries(g).map(([node, y]) => ({ node, ...(sx ? { Fx: sx * coef * y } : {}), ...(sz ? { Fz: sz * coef * y } : {}) }));
  return { ...fm, loads: [...fm.loads, ...extra] };
}

/** A-7.3: steel 0.8E (so 0.8EA and 0.8EI) and I × τb about both axes; RC cracked; others as entered. */
export function damModel3(m: Sa3Model, tau: Record<string, number>, grade: SteelGrade = "A36"): Sa3Model {
  const cr = cracked3(m);
  return { ...cr, members: cr.members.map((b) => (steelProps(b.sec, grade) ? { ...b, E: b.E * 0.8, Iy: b.Iy * (tau[b.id] ?? 1), Iz: b.Iz * (tau[b.id] ?? 1) } : b)) };
}

const SIGNS: Record<Exclude<NotionalDir, "lat" | "none">, [number, number]> = { "+X": [1, 0], "-X": [-1, 0], "+Z": [0, 1], "-Z": [0, -1] };

/** LRFD runs by the Direct Analysis Method. */
export function damRuns3(m: Sa3Model, combos: Combo[], grade: SteelGrade = "A36"): Dam3Run[] {
  const py: Record<string, number> = {};
  for (const b of m.members) { const p = steelProps(b.sec, grade); if (p) py[b.id] = p.A * p.Fy; }
  const out: Dam3Run[] = [], crk = cracked3(m);
  for (const combo of combos.filter((c) => c.method === "LRFD")) {
    const g = gravity3(m, combo.f), Y = Object.values(g).reduce((a, v) => a + v, 0);
    const grav = isGravityOnly(combo), lat = lateral3(factor3(m, combo.f));
    const sgn = (v: number) => (Math.abs(v) < 1e-6 ? 0 : v > 0 ? 1 : -1);
    const cases: { dir: NotionalDir; sx: number; sz: number }[] = grav
      ? (["+X", "-X", "+Z", "-Z"] as const).map((d) => ({ dir: d, sx: SIGNS[d][0], sz: SIGNS[d][1] }))
      : [{ dir: "lat", sx: sgn(lat.X) || (sgn(lat.Z) ? 0 : 1), sz: sgn(lat.Z) }];
    for (const c of cases) {
      const nominal = withNotional3(factor3(crk, combo.f), g, c.sx, c.sz), p0 = pDelta3(nominal);
      const ratio = p0.res.ok && Number.isFinite(p0.amp) ? Math.abs(p0.amp) : Infinity;
      const use = grav || ratio > 1.5;
      let tau: Record<string, number> = Object.fromEntries(Object.keys(py).map((k) => [k, 1]));
      let pd!: PDelta3, iter = 0;
      for (iter = 1; iter <= 6; iter++) {
        const fm = factor3(damModel3(m, tau, grade), combo.f);
        pd = pDelta3(use ? withNotional3(fm, g, c.sx, c.sz) : fm);
        if (!pd.res.ok) break;
        const ax = axialOf3(pd.res as Ok3);
        const next = Object.fromEntries(Object.entries(py).map(([id, P]) => [id, tauB(Math.max(0, -ax[id]), P)]));
        const change = Math.max(0, ...Object.keys(next).map((k) => Math.abs(next[k] - tau[k])));
        tau = next;
        if (change < 1e-4) break;
      }
      const dir: NotionalDir = use ? c.dir : "none";
      const name = grav ? `${combo.name}, N ${c.dir.replace("-", "−")}` : use ? `${combo.name}, N with the lateral load` : combo.name;
      out.push({ combo: { ...combo, id: `${combo.id}${grav ? c.dir : ""}`, name }, res: pd.res, pd,
        dam: { ratio, dir, NX: use ? NOTIONAL * Y * Math.abs(c.sx) : 0, NZ: use ? NOTIONAL * Y * Math.abs(c.sz) : 0, tau, iter } });
    }
  }
  return out;
}

/** Steel checks from the DAM runs (K = 1, Pe1 from the reduced stiffness); null when any run failed to solve. */
export function steelChecksDam3(m: Sa3Model, combos: Combo[], grade: SteelGrade = "A36"): { runs: Dam3Run[]; checks: MemberDesign3[] | null } {
  const runs = damRuns3(m, combos, grade);
  if (!runs.length || runs.some((r) => !r.res.ok)) return { runs, checks: runs.length ? null : [] };
  const free = freeEnds(m);
  const checks = m.members.map((b) => {
    const props = steelProps(b.sec, grade), first = (runs[0].res as Ok3).members[b.id];
    if (!props || !first) return { id: b.id, secKey: b.sec, props, all: [] };
    const len = lengths3(b, first.L, free.has(b.id));
    const all = runs.map((r) => checkSteel3(props, len, demandOf3(r.combo.name, (r.res as Ok3).members[b.id]), { tau: r.dam.tau[b.id] ?? 1 }));
    return { id: b.id, secKey: b.sec, props, len, all, best: all.reduce((a, q) => (q.ratio > a.ratio ? q : a)) };
  });
  return { runs, checks };
}

export const DAM3_NOTE = "Steel forces by the Direct Analysis Method, NSCP 2015 Appendix A-7: second-order (P-Δ) analysis about both axes, notional loads Ni = 0.002Yi (+X, −X, +Z and −Z in the gravity-only combinations; along the lateral load when the drift ratio is over 1.5), steel 0.8EA and 0.8τbEI about both axes, RC cracked, K = 1, and B1 for each member's bulge from the reduced stiffness.";
