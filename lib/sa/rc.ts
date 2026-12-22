// v2.22.0 (SA-09): RC beam design to NSCP 2015 Vol. 1 (ACI 318-14 numbering with a leading 4), LRFD.
// For every member with an RC rectangle from the SA library: bending at the largest sagging and hogging moments
// (422.2, 421.2.2, 409.3.3, 409.6.1), shear with axial force (422.5, 409.6.3, 409.7.6.2.2) and bar fit (425.2.1,
// 424.3.2). Same material constants, cover and formulas as the Beam Optimizer (lib/beam), so the same beam gives the
// same φMn and φVn there and in STRUCTEST's beam cards.
// Assumptions (stated on the page): singly reinforced on each face (compression bars ignored), one layer of bars per
// face, 2-leg stirrups at one spacing over the member, shear taken at the member end (not at d from the support face),
// deflection not checked here (the frame analysis already gives deflections with the gross section).
// Faces: "bottom" is the local −y side, in tension under sagging (positive) moment; for a beam drawn left to right
// that is the underside. A member drawn right to left has its faces the other way round.
import { COVER, DAGG, FY, FYT, barArea, beta1, phiFlex } from "@/lib/beam";
import { flexure as section } from "@/lib/calc/core";
import type { MemberForces } from "@/lib/sa";

export type RcSection = { key: string; b: number; h: number; fc: number };
const RC_RE = /^RC(\d+)x(\d+)-(\d+)$/;
export function rcOf(key: string | undefined): RcSection | null {
  const m = key ? RC_RE.exec(key) : null;
  return m ? { key: key!, b: +m[1], h: +m[2], fc: +m[3] } : null;
}

/** Reinforcement of one member. Missing values are designed (see `designBars`). */
export type RcBars = { nb?: number; db?: number; nt?: number; dt?: number; ds?: number; s?: number };
export type RcBarsFull = Required<RcBars>;
export const BAR_SIZES = [10, 12, 16, 20, 25, 28, 32] as const;
export const STIRRUP_SIZES = [10, 12] as const;
export const DEFAULT_DB = 16, DEFAULT_DS = 10, N_MAX = 10;

/** Demands of one LRFD combination, N mm (moments N·mm). Mpos sagging (bottom in tension), Mneg hogging (top). */
export type RcDemand = { combo: string; Mpos: number; Mneg: number; V: number; Nmin: number; Nmax: number };
export function rcDemandOf(combo: string, mf: MemberForces): RcDemand {
  const g = mf.diagram.max;
  return { combo, Mpos: Math.max(0, g.M[1]), Mneg: Math.max(0, -g.M[0]), V: Math.max(Math.abs(g.V[0]), Math.abs(g.V[1])), Nmin: g.N[0], Nmax: g.N[1] };
}

const r = (x: number, p = 2) => (Number.isFinite(x) ? (Math.round(x * 10 ** p) / 10 ** p).toString() : "∞");
const asMinOf = (s: RcSection, d: number) => Math.max((0.25 * Math.sqrt(s.fc)) / FY, 1.4 / FY) * s.b * d;
export const dOf = (s: RcSection, db: number, ds: number) => s.h - COVER - ds - db / 2;

/** Flexural strength of one face, singly reinforced (as the Beam Optimizer and STRUCTEST). fs < fy when the steel doesn't yield (v3.25.0). */
export function flexure(s: RcSection, n: number, db: number, ds: number) {
  const d = dOf(s, db, ds), As = n * barArea(db), { a, c, et, fs, yields, Mn } = section(As, s.b, d, s.fc, FY), phi = phiFlex(et);
  return { d, As, a, c, et, fs, yields, phi, Mn, phiMn: phi * Mn, asMin: asMinOf(s, d) };
}

/** Required tension steel for Mu (N·mm) with φ = 0.9 (STRUCTEST's beam design card); null if no real solution. */
export function asRequired(s: RcSection, Mu: number, d: number) {
  const Rn = Mu / (0.9 * s.b * d * d), disc = 1 - (2 * Rn) / (0.85 * s.fc);
  return disc < 0 ? null : ((0.85 * s.fc) / FY) * (1 - Math.sqrt(disc)) * s.b * d;
}

/** Concrete shear strength with axial force Nu (N, tension positive): 422.5.5.1, 422.5.6.1 and 422.5.7.1. */
export function vcOf(s: RcSection, d: number, Nu = 0) {
  const sf = Math.sqrt(s.fc), Ag = s.b * s.h, base = 0.17 * sf * s.b * d;
  if (Nu < 0) return { Vc: base * (1 + -Nu / (14 * Ag)), how: "compression" as const };
  if (Nu > 0) return { Vc: Math.max(0, base * (1 - (0.29 * Nu) / Ag)), how: "tension" as const };
  return { Vc: base, how: "none" as const };
}

/** Shear strength and the limits of 422.5.1.2, 409.7.6.2.2 and 409.6.3.3 (as the Beam Optimizer, with axial force). */
export function shear(s: RcSection, Vu: number, d: number, ds: number, sp: number, Nu = 0) {
  const sf = Math.sqrt(s.fc), Av = 2 * barArea(ds), { Vc, how } = vcOf(s, d, Nu);
  const Vs = (Av * FYT * d) / sp, phiVn = 0.75 * (Vc + Vs);
  const VsReq = Math.max(0, Vu / 0.75 - Vc), VsMax = 0.66 * sf * s.b * d, Vlim = 0.33 * sf * s.b * d;
  const sMax = VsReq > Vlim ? Math.min(d / 4, 300) : Math.min(d / 2, 600);
  const avMin = (Math.max(0.062 * sf, 0.35) * s.b * sp) / FYT;
  return { Av, Vc, how, Vs, phiVn, VsReq, VsMax, Vlim, sMax, avMin };
}

/** One layer of n bars of db between stirrups of ds: clear gap (425.2.1) and crack-control spacing (424.3.2). */
export function fit(s: RcSection, n: number, db: number, ds: number) {
  const clear = n > 1 ? (s.b - 2 * COVER - 2 * ds - n * db) / (n - 1) : Infinity, clearMin = Math.max(25, db, (4 / 3) * DAGG);
  const cc = COVER + ds, fs = (2 / 3) * FY, sCrack = Math.min(380 * (280 / fs) - 2.5 * cc, 300 * (280 / fs));
  const sBars = n > 1 ? (s.b - 2 * COVER - 2 * ds - db) / (n - 1) : 0;
  return { clear, clearMin, sBars, sCrack, ratio: Math.max(clearMin / Math.max(clear, 0.01), sBars / sCrack) };
}

/** Bars for the worst demands over the combinations, for what the user left blank. The fewest bars (2 to 10) of the
 *  chosen size with φMn ≥ Mu and As ≥ As,min (2 if no moment on that face, as hangers); stirrups at the largest
 *  25 mm step that meets strength, s,max and Av,min, not below 75 mm. */
export function designBars(s: RcSection, given: RcBars, dem: RcDemand[]): RcBarsFull {
  const db = given.db ?? DEFAULT_DB, dt = given.dt ?? DEFAULT_DB, ds = given.ds ?? DEFAULT_DS;
  const Mpos = Math.max(0, ...dem.map((x) => x.Mpos)), Mneg = Math.max(0, ...dem.map((x) => x.Mneg));
  const count = (Mu: number, dbar: number) => {
    if (Mu <= 0) return 2;
    for (let n = 2; n <= N_MAX; n++) { const f = flexure(s, n, dbar, ds); if (f.phiMn >= Mu && f.As >= f.asMin) return n; }
    return N_MAX;
  };
  const nb = given.nb ?? count(Mpos, db), nt = given.nt ?? count(Mneg, dt);
  let sp = given.s;
  if (sp == null) {
    const d = Math.min(dOf(s, db, ds), dOf(s, dt, ds));
    sp = 75;
    for (let t = 600; t >= 75; t -= 25) if (dem.every((x) => { const v = shear(s, x.V, d, ds, t, x.Nmax); return v.phiVn >= x.V && t <= v.sMax && v.Av >= v.avMin; })) { sp = t; break; }
  }
  return { nb, db, nt, dt, ds, s: sp };
}

export type RcPartKey = "bottom" | "top" | "shear" | "fit";
export type RcPart = { key: RcPartKey; label: string; clause: string; demand: number; cap: number; unit: "kN" | "kN·m" | ""; ratio: number };
export type RcCheck = { ratio: number; governs: RcPartKey; combo: string; parts: RcPart[]; steps: string[]; warn: string[] };

/** All checks of one combination with the given bars. */
export function checkRc(s: RcSection, x: RcBarsFull, dm: RcDemand): RcCheck {
  const steps: string[] = [], warn: string[] = [], Ag = s.b * s.h;
  steps.push(`RC ${s.b} × ${s.h} mm, f'c = ${s.fc} MPa, fy = ${FY} MPa, fyt = ${FYT} MPa, cover ${COVER} mm to stirrups, β1 = ${r(beta1(s.fc), 3)}`);
  steps.push(`Bars: bottom ${x.nb} × ${x.db} mm, top ${x.nt} × ${x.dt} mm, stirrups 2 legs of ${x.ds} mm at ${x.s} mm`);
  steps.push(`${dm.combo}: Mu sagging = ${r(dm.Mpos / 1e6)} kN·m, Mu hogging = ${r(dm.Mneg / 1e6)} kN·m, Vu = ${r(dm.V / 1e3)} kN at the member end, N from ${r(dm.Nmin / 1e3)} to ${r(dm.Nmax / 1e3)} kN (tension +)`);

  const face = (key: "bottom" | "top", n: number, db: number, Mu: number): RcPart => {
    const f = flexure(s, n, db, x.ds), name = key === "bottom" ? "Bottom" : "Top";
    steps.push(`${name}: d = ${s.h} − ${COVER} − ${x.ds} − ${db}/2 = ${r(f.d, 1)} mm; As = ${n} × π·${db}²/4 = ${r(f.As, 1)} mm²`);
    steps.push(`${name}: ${f.yields ? `a = As fy/(0.85 f'c b) = ${r(f.a)} mm, c = a/β1 = ${r(f.c)} mm` : `the steel doesn't yield, so from strain compatibility c = ${r(f.c)} mm, a = β1c = ${r(f.a)} mm, fs = 600(d − c)/c = ${r(f.fs, 1)} MPa`}, εt = 0.003(d − c)/c = ${r(f.et, 5)} → φ = ${r(f.phi, 3)}`);
    steps.push(`${name}: φMn = φ As ${f.yields ? "fy" : "fs"} (d − a/2) = ${r(f.phiMn / 1e6)} kN·m vs Mu = ${r(Mu / 1e6)} kN·m`);
    let ratio = Mu / f.phiMn;
    if (Mu > 0) {
      steps.push(`${name}: As,min = max(0.25√f'c/fy, 1.4/fy) b d = ${r(f.asMin, 1)} mm² (provided ${r(f.As, 1)}); εt ≥ 0.004 (409.3.3)`);
      ratio = Math.max(ratio, f.asMin / f.As, 0.004 / Math.max(f.et, 1e-6));
      if (f.et < 0.004) warn.push(`${name} bars: εt = ${r(f.et, 4)} < 0.004, over-reinforced for a beam. Make the section deeper or wider.`);
      if (f.As < f.asMin) warn.push(`${name} bars: As below As,min = ${r(f.asMin, 0)} mm².`);
    }
    return { key, label: key === "bottom" ? "Bending, sagging" : "Bending, hogging", clause: "422.2, 409.3.3, 409.6.1", demand: Mu / 1e6, cap: f.phiMn / 1e6, unit: "kN·m", ratio };
  };
  const pB = face("bottom", x.nb, x.db, dm.Mpos), pT = face("top", x.nt, x.dt, dm.Mneg);

  // Shear: the smaller d of the two faces; the least compressive (most tensile) axial force of the combination.
  const d = Math.min(dOf(s, x.db, x.ds), dOf(s, x.dt, x.ds)), Nu = dm.Nmax;
  const v = shear(s, dm.V, d, x.ds, x.s, Nu);
  const vcText = v.how === "compression" ? `Vc = 0.17(1 + Nu/(14Ag))√f'c b d with Nu = ${r(-Nu / 1e3)} kN compression (422.5.6.1)`
    : v.how === "tension" ? `Vc = 0.17(1 − 0.29Nu/Ag)√f'c b d ≥ 0 with Nu = ${r(Nu / 1e3)} kN tension (422.5.7.1)` : `Vc = 0.17 λ √f'c b d (422.5.5.1)`;
  steps.push(`Shear: d = ${r(d, 1)} mm; ${vcText} = ${r(v.Vc / 1e3)} kN`);
  steps.push(`Shear: Vs = Av fyt d/s = ${r(v.Av, 1)} × ${FYT} × ${r(d, 1)}/${x.s} = ${r(v.Vs / 1e3)} kN; φVn = 0.75(Vc + Vs) = ${r(v.phiVn / 1e3)} kN vs Vu = ${r(dm.V / 1e3)} kN`);
  steps.push(`Shear: Vs needed = Vu/φ − Vc = ${r(v.VsReq / 1e3)} kN ≤ 0.66√f'c b d = ${r(v.VsMax / 1e3)} kN; s,max = ${v.VsReq > v.Vlim ? "d/4 ≤ 300" : "d/2 ≤ 600"} = ${r(v.sMax, 0)} mm; Av,min = max(0.062√f'c, 0.35) b s/fyt = ${r(v.avMin, 1)} mm² (provided ${r(v.Av, 1)})`);
  const sRatio = Math.max(dm.V / v.phiVn, v.VsReq / v.VsMax, x.s / v.sMax, v.avMin / v.Av);
  if (v.VsReq > v.VsMax) warn.push(`Shear: the stirrups would need Vs = ${r(v.VsReq / 1e3, 1)} kN, more than 0.66√f'c b d = ${r(v.VsMax / 1e3, 1)} kN. The section is too small.`);
  const pS: RcPart = { key: "shear", label: "Shear", clause: "422.5, 409.6.3, 409.7.6.2.2", demand: dm.V / 1e3, cap: v.phiVn / 1e3, unit: "kN", ratio: sRatio };

  const fb = fit(s, x.nb, x.db, x.ds), ft = fit(s, x.nt, x.dt, x.ds);
  steps.push(`Bar fit: clear gap bottom ${r(fb.clear, 1)} mm, top ${r(ft.clear, 1)} mm ≥ max(25, db, 4/3 × ${DAGG}) = ${r(Math.max(fb.clearMin, ft.clearMin), 1)} mm; spacing bottom ${r(fb.sBars, 0)} mm, top ${r(ft.sBars, 0)} mm ≤ crack-control ${r(fb.sCrack, 0)} mm`);
  const pF: RcPart = { key: "fit", label: "Bars fit in one layer", clause: "425.2.1, 424.3.2", demand: 0, cap: 0, unit: "", ratio: Math.max(fb.ratio, ft.ratio) };
  if (Math.max(fb.ratio, ft.ratio) > 1) warn.push("The bars don't fit in one layer with the clear gap and crack-control spacing: use fewer, bigger bars or a wider section.");

  if (-dm.Nmin > 0.1 * s.fc * Ag) warn.push(`Axial compression ${r(-dm.Nmin / 1e3, 1)} kN is more than 0.10 f'c Ag = ${r((0.1 * s.fc * Ag) / 1e3, 1)} kN: design this member as a column (409.5.2.1), not as a beam.`);
  if (dm.Nmax > 0) warn.push(`The member carries axial tension (${r(dm.Nmax / 1e3, 1)} kN), which the bending check ignores. Check the tension bars for it.`);

  const parts = [pB, pT, pS, pF], top = parts.reduce((a, c) => (c.ratio > a.ratio ? c : a));
  steps.push(`Ratio = ${r(top.ratio, 3)} (${top.label.toLowerCase()}, ${top.clause}) ${top.ratio <= 1 ? "≤ 1.00: OK" : "> 1.00: NOT OK"}`);
  return { ratio: top.ratio, governs: top.key, combo: dm.combo, parts, steps, warn };
}
