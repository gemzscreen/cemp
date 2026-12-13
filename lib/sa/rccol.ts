// v2.23.0 (SA-10): RC column design to NSCP 2015 Vol. 1 (ACI 318-14 numbering with a leading 4), LRFD.
// Rectangular tied columns bending in the plane of the frame: P-M interaction by strain compatibility (422.2,
// εcu = 0.003, Whitney block with β1, 421.2.2 φ from 0.65 to 0.90), φPn,max = 0.65 × 0.80 Po (422.4.2.1), the
// non-sway moment magnifier δns with (EI)eff = 0.4 Ec Ig/(1 + βdns) (406.6.4.4.4a, p. 4-40) and M2,min (406.6.4), shear with axial compression (422.5)
// and the detailing limits on ρg (410.6.1.1), bar spacing (425.2.3) and ties (425.7.2.1).
// Bars: nf on each of the two faces across the bending plane, plus ns intermediate bars on each side face, all one size;
// the same fy 415 MPa, fyt 275 MPa and 40 mm cover to ties as the RC beams (SA-09) and STRUCTEST's column card.
// Sway: with first-order forces δs is not applied (warning when k ℓu/r > 22); with the SA-11 second-order forces the
// sway effect is in the moments. Not included: biaxial bending, spiral columns, seismic detailing.
import { COVER, DAGG, ES, FY, barArea, beta1, phiFlex } from "@/lib/beam";
import { shear, type RcSection } from "./rc";

export type ColBars = { nf?: number; ns?: number; db?: number; ds?: number; s?: number };
export type ColBarsFull = Required<ColBars>;
export const COL_BAR_SIZES = [16, 20, 25, 28, 32] as const;
/** Bar layouts in order of bar count: [bars per face, intermediate bars per side]. */
export const LAYOUTS: [number, number][] = [[2, 0], [2, 1], [3, 0], [3, 1], [4, 1], [3, 2], [4, 2], [5, 2], [5, 3], [6, 3], [6, 4]];

export type Layer = { y: number; A: number }; // y from the compression face, mm
export function layers(s: RcSection, x: ColBarsFull): Layer[] {
  const dp = COVER + x.ds + x.db / 2, Ab = barArea(x.db), out: Layer[] = [{ y: dp, A: x.nf * Ab }];
  for (let i = 1; i <= x.ns; i++) out.push({ y: dp + (i * (s.h - 2 * dp)) / (x.ns + 1), A: 2 * Ab });
  out.push({ y: s.h - dp, A: x.nf * Ab });
  return out;
}

/** Nominal and design strength for a neutral axis depth c (mm from the compression face). Pn compression +, N; Mn N·mm. */
export function pointAt(s: RcSection, L: Layer[], c: number) {
  const fc = s.fc, a = Math.min(beta1(fc) * c, s.h), Cc = 0.85 * fc * a * s.b;
  let Pn = Cc, Mn = Cc * (s.h / 2 - a / 2);
  for (const l of L) {
    const eps = (0.003 * (c - l.y)) / c, fs = Math.max(-FY, Math.min(FY, ES * eps)) - (l.y < a ? 0.85 * fc : 0);
    Pn += l.A * fs; Mn += l.A * fs * (s.h / 2 - l.y);
  }
  const dt = L[L.length - 1].y, et = (0.003 * (dt - c)) / c, phi = phiFlex(et);
  return { c, Pn, Mn, et, phi, phiPn: phi * Pn, phiMn: phi * Mn };
}

export function capacities(s: RcSection, L: Layer[]) {
  const Ag = s.b * s.h, Ast = L.reduce((t, l) => t + l.A, 0);
  const Po = 0.85 * s.fc * (Ag - Ast) + FY * Ast, phiPmax = 0.65 * 0.8 * Po, phiPt = 0.9 * FY * Ast;
  return { Ag, Ast, Po, phiPmax, phiPt };
}

/** The φPn-φMn curve (M ≥ 0 side; the bars are symmetric), capped at φPn,max, for drawing. */
export function curve(s: RcSection, L: Layer[], n = 80) {
  const { phiPmax, phiPt } = capacities(s, L), pts: { M: number; P: number }[] = [{ M: 0, P: phiPmax }];
  for (let i = 0; i <= n; i++) {
    const c = s.h * 10 ** (1.3 - (i * 4.3) / n); // 20h down to 0.001h
    const p = pointAt(s, L, c);
    pts.push({ M: p.phiMn, P: Math.min(p.phiPn, phiPmax) });
  }
  pts.push({ M: 0, P: -phiPt });
  return pts;
}

/** Capacity ratio of (Mu ≥ 0, Pu compression +): 1/t where t·(Mu, Pu) lies on the capped φ diagram. */
export function pmRatio(s: RcSection, L: Layer[], Mu: number, Pu: number) {
  const { phiPmax } = capacities(s, L);
  if (Mu <= 0 && Pu === 0) return { ratio: 0, c: NaN, phi: NaN, capM: 0, capP: 0 };
  const th = Math.atan2(Mu, Pu); // 0 = pure compression, π = pure tension
  let lo = 1e-9 * s.h, hi = 1e3 * s.h; // angle(lo) ≈ π, angle(hi) ≈ 0
  const ang = (c: number) => { const p = pointAt(s, L, c); return Math.atan2(p.phiMn, p.phiPn); };
  for (let i = 0; i < 200 && hi / lo > 1 + 1e-12; i++) { const m = Math.sqrt(lo * hi); if (ang(m) > th) lo = m; else hi = m; }
  const p = pointAt(s, L, Math.sqrt(lo * hi));
  let rB = Math.hypot(p.phiMn, p.phiPn), cap = { M: p.phiMn, P: p.phiPn };
  if (Pu > 0) { const rCap = phiPmax / (Pu / Math.hypot(Mu, Pu)); if (rCap < rB) { rB = rCap; cap = { M: (rCap * Mu) / Math.hypot(Mu, Pu), P: phiPmax }; } }
  return { ratio: Math.hypot(Mu, Pu) / rB, c: p.c, phi: p.phi, capM: cap.M, capP: cap.P };
}

/** Demand of one combination: largest compression Pu, largest tension Pt, the least compressive force Nmax (tension +,
 *  used for shear), end moments (sagging sign), largest moment and shear. */
export type ColDemand = { combo: string; Pu: number; Pt: number; Nmax: number; Ma: number; Mb: number; Mmax: number; V: number; transverse: boolean; second?: boolean;
  /** βdns = factored sustained (dead) axial load / Pu in the same combination (406.6.4.4.4); missing = 0.6, which gives the old 0.25 Ec Ig. */
  bdns?: number };

/** βdns used when a demand carries none: 0.4/(1 + 0.6) = 0.25, the value before v3.4.1. */
export const BDNS_DEFAULT = 0.6;

/** Non-sway moment magnification (406.6.4) with k ℓu from the member length.
 *  v3.4.1 (audit item 54): (EI)eff = 0.4 Ec Ig/(1 + βdns), NSCP 2015 eq. 406.6.4.4.4a, p. 4-40 (PDF 388). The fixed
 *  0.25 Ec Ig used before is that equation with βdns = 0.6 and was too stiff where dead load is more than 60 % of Pu,
 *  as in 1.4D (βdns = 1, (EI)eff = 0.2 Ec Ig). */
export function magnify(s: RcSection, d: ColDemand, kLu: number) {
  const bdns = Math.min(1, Math.max(0, d.bdns ?? BDNS_DEFAULT));
  const Ec = 4700 * Math.sqrt(s.fc), Ig = (s.b * s.h ** 3) / 12, EI = (0.4 * Ec * Ig) / (1 + bdns), Pc = (Math.PI ** 2 * EI) / kLu ** 2;
  const M2 = Math.max(Math.abs(d.Ma), Math.abs(d.Mb)), M1 = Math.min(Math.abs(d.Ma), Math.abs(d.Mb));
  const single = d.Ma * d.Mb >= 0; // sagging-sign end moments of the same sign: single curvature
  const r = M2 > 0 ? (single ? -1 : 1) * (M1 / M2) : -1;
  const Cm = d.transverse ? 1 : 0.6 - 0.4 * r;
  const M2min = d.Pu * (15 + 0.03 * s.h);
  const den = 1 - d.Pu / (0.75 * Pc), dns = den <= 0 ? Infinity : Math.max(1, Cm / den);
  const Mc = Math.max(dns * Math.max(M2, M2min), d.Mmax);
  return { Ec, EI, Pc, bdns, M1, M2, r, Cm, M2min, dns, Mc, slender: (kLu / (0.3 * s.h)), limit: Math.min(40, 34 - 12 * r) };
}

export type ColPartKey = "pm" | "shear" | "detail";
export type ColPart = { key: ColPartKey; label: string; clause: string; demand: number; cap: number; unit: "kN" | "kN·m" | ""; ratio: number };
export type ColCheck = { ratio: number; governs: ColPartKey; combo: string; parts: ColPart[]; steps: string[]; warn: string[]; Mc: number; Pu: number; dns: number };

const rr = (x: number, p = 2) => (Number.isFinite(x) ? (Math.round(x * 10 ** p) / 10 ** p).toString() : "∞");

/** Least tie bar, NSCP 2015 425.7.2.2, p. 4-170 (PDF 518): 10 mm around bars up to 32 mm, 12 mm around 36 mm and larger. */
export const tieMin = (db: number) => (db >= 36 ? 12 : 10);

/** Detailing ratio: ρg in 1 % to 8 %, clear spacing on the faces, tie spacing, tie size. */
export function detailing(s: RcSection, x: ColBarsFull) {
  const L = layers(s, x), { Ag, Ast } = capacities(s, L), rho = Ast / Ag;
  const clearF = x.nf > 1 ? (s.b - 2 * COVER - 2 * x.ds - x.nf * x.db) / (x.nf - 1) : Infinity;
  const clearS = (s.h - 2 * (COVER + x.ds) - (x.ns + 2) * x.db) / (x.ns + 1);
  const clearMin = Math.max(40, 1.5 * x.db, (4 / 3) * DAGG);
  const sTie = Math.min(16 * x.db, 48 * x.ds, Math.min(s.b, s.h));
  const dsMin = tieMin(x.db);
  const ratio = Math.max(0.01 / rho, rho / 0.08, clearMin / Math.max(Math.min(clearF, clearS), 0.01), x.s / sTie, x.ds >= dsMin ? 0 : dsMin / x.ds); // tie size is pass or fail, so a tie at the minimum does not show as 1.0
  return { rho, clearF, clearS, clearMin, sTie, dsMin, ratio, Ast };
}

export function checkColumn(s: RcSection, x: ColBarsFull, d: ColDemand, kLu: number): ColCheck {
  const steps: string[] = [], warn: string[] = [], L = layers(s, x), cap = capacities(s, L);
  steps.push(`RC column ${s.b} × ${s.h} mm (h = ${s.h} in the plane of the frame), f'c = ${s.fc} MPa, fy = ${FY} MPa, cover ${COVER} mm to ties, β1 = ${rr(beta1(s.fc), 3)}`);
  steps.push(`Bars: ${x.nf} per face × 2 faces + ${x.ns} per side × 2 sides = ${2 * x.nf + 2 * x.ns} × ${x.db} mm, Ast = ${rr(cap.Ast, 1)} mm²; ties ${x.ds} mm at ${x.s} mm`);
  steps.push(`Bar layers from the compression face: ${L.map((l) => `${rr(l.A, 0)} mm² at ${rr(l.y, 1)} mm`).join("; ")}`);
  steps.push(`${d.combo}: Pu = ${rr(d.Pu / 1e3)} kN${d.Pt > 0 ? ` (tension up to ${rr(d.Pt / 1e3)} kN)` : ""}, end moments ${rr(d.Ma / 1e6)} and ${rr(d.Mb / 1e6)} kN·m, largest ${rr(d.Mmax / 1e6)} kN·m, Vu = ${rr(d.V / 1e3)} kN`);
  steps.push(`Po = 0.85 f'c (Ag − Ast) + fy Ast = ${rr(cap.Po / 1e3)} kN; φPn,max = 0.65 × 0.80 × Po = ${rr(cap.phiPmax / 1e3)} kN (422.4.2.1)`);

  const m = magnify(s, d, kLu);
  steps.push(`Slenderness: k ℓu / r = ${rr(kLu, 0)} / (0.3 × ${s.h}) = ${rr(m.slender, 1)}; non-sway limit 34 − 12(M1/M2) ≤ 40 = ${rr(m.limit, 1)} (406.2.5)`);
  steps.push(`Magnifier: βdns = ${d.bdns == null ? `${BDNS_DEFAULT} (assumed)` : `Pu,D/Pu = ${rr(m.bdns, 3)}`} (dead load taken as the sustained load); (EI)eff = 0.4 Ec Ig/(1 + βdns) = ${rr(m.EI / 1e9, 1)} kN·m² (406.6.4.4.4a); Pc = π²(EI)eff/(k ℓu)² = ${rr(m.Pc / 1e3, 1)} kN; Cm = ${d.transverse ? "1.0 (load along the member)" : `0.6 − 0.4(M1/M2) = 0.6 − 0.4 × ${rr(m.r, 3)} = ${rr(m.Cm, 3)}`}`);
  steps.push(`δns = Cm/(1 − Pu/(0.75 Pc)) ≥ 1 = ${rr(m.dns, 3)}; M2,min = Pu(15 + 0.03h) = ${rr(m.M2min / 1e6)} kN·m; Mc = max(δns × max(M2, M2,min), largest moment) = ${rr(m.Mc / 1e6)} kN·m`);
  if (!Number.isFinite(m.dns)) warn.push(`Pu is above 0.75 Pc: the column buckles. Make it larger.`);
  if (d.second) steps.push(`Moments come from a second-order (P-Δ) analysis, so sway effects are already in them and δs is not applied (406.7); δns above covers the member's own bulge (P-δ)`);
  else if (m.slender > 22) warn.push(`k ℓu / r = ${rr(m.slender, 1)} > 22: in an unbraced (sway) frame the sway magnifier δs is needed, which comes with P-Δ analysis in a later version. Only the non-sway magnifier is applied here.`);
  if (m.slender > 100) warn.push(`k ℓu / r = ${rr(m.slender, 1)} > 100: NSCP 406.2.6 requires a second-order analysis.`);

  // P-M: tension demands (no compression in the combination) are checked at the tension force with the largest moment.
  const P = d.Pu > 0 ? d.Pu : -d.Pt;
  const pm = pmRatio(s, L, m.Mc, P);
  steps.push(`P-M: the point (Mc, Pu) = (${rr(m.Mc / 1e6)} kN·m, ${rr(P / 1e3)} kN) scaled onto the φ diagram meets it at (${rr(pm.capM / 1e6)} kN·m, ${rr(pm.capP / 1e3)} kN)${Number.isFinite(pm.c) && pm.capP < cap.phiPmax - 1 ? `, c = ${rr(pm.c, 1)} mm, φ = ${rr(pm.phi, 3)}` : " on the φPn,max cap"}: ratio ${rr(pm.ratio, 3)}`);
  const pPM: ColPart = { key: "pm", label: "Axial and bending (P-M)", clause: "422.2, 422.4, 406.6.4", demand: m.Mc / 1e6, cap: pm.capM / 1e6, unit: "kN·m", ratio: pm.ratio };

  const dd = L[L.length - 1].y, v = shear(s, d.V, dd, x.ds, x.s, d.Nmax);
  steps.push(`Shear: d = ${rr(dd, 1)} mm; Vc = ${rr(v.Vc / 1e3)} kN (${v.how === "compression" ? "with Nu in compression, 422.5.6.1" : v.how === "tension" ? "with Nu in tension, 422.5.7.1" : "422.5.5.1"}); Vs = ${rr(v.Vs / 1e3)} kN; φVn = ${rr(v.phiVn / 1e3)} kN vs Vu = ${rr(d.V / 1e3)} kN; s,max ${rr(v.sMax, 0)} mm, Av,min ${rr(v.avMin, 1)} mm²`);
  const pS: ColPart = { key: "shear", label: "Shear", clause: "422.5, 409.6.3", demand: d.V / 1e3, cap: v.phiVn / 1e3, unit: "kN", ratio: Math.max(d.V / v.phiVn, v.VsReq / v.VsMax, x.s / v.sMax, v.avMin / v.Av) };

  const dt = detailing(s, x);
  steps.push(`Detailing: ρg = ${rr(dt.rho * 100, 2)} % (1 % to 8 %, 410.6.1.1); clear gap ${rr(Math.min(dt.clearF, dt.clearS), 1)} mm ≥ max(40, 1.5db, 4/3 agg) = ${rr(dt.clearMin, 1)} mm (425.2.3); ties at ${x.s} ≤ min(16db, 48dtie, least side) = ${rr(dt.sTie, 0)} mm (425.7.2.1); tie ${x.ds} mm ≥ ${dt.dsMin} mm (425.7.2.2)`);
  if (dt.rho < 0.01) warn.push(`ρg = ${rr(dt.rho * 100, 2)} % is below the 1 % minimum.`);
  if (dt.rho > 0.04) warn.push(`ρg = ${rr(dt.rho * 100, 2)} % is above 4 %: lapped bars would crowd the section.`);
  const pD: ColPart = { key: "detail", label: "Bar and tie detailing", clause: "410.6.1.1, 425.2.3, 425.7.2.1, 425.7.2.2", demand: 0, cap: 0, unit: "", ratio: dt.ratio };

  const parts = [pPM, pS, pD], top = parts.reduce((a, c) => (c.ratio > a.ratio ? c : a));
  steps.push(`Ratio = ${rr(top.ratio, 3)} (${top.label.toLowerCase()}, ${top.clause}) ${top.ratio <= 1 ? "≤ 1.00: OK" : "> 1.00: NOT OK"}`);
  return { ratio: top.ratio, governs: top.key, combo: d.combo, parts, steps, warn, Mc: m.Mc, Pu: P, dns: m.dns };
}

/** Bars and ties for what the user left blank: the least steel (layout × size) that passes P-M with ρg ≥ 1 % and fits
 *  (when none passes, the most steel that fits, so the ratio shows how far off the section is); ties at the widest 25 mm step within 425.7.2.1 that passes shear. */
export function designColumn(s: RcSection, given: ColBars, dem: ColDemand[], kLu: number): ColBarsFull {
  const sizes = given.db ? [given.db] : COL_BAR_SIZES;
  const lays = LAYOUTS.filter(([nf, ns]) => (given.nf == null || nf === given.nf) && (given.ns == null || ns === given.ns));
  const tieOf = (db: number) => given.ds ?? (db >= 32 ? 12 : 10);
  let best: ColBarsFull | null = null, bestA = Infinity, fallback: ColBarsFull | null = null;
  for (const db of sizes) for (const [nf, ns] of lays) {
    const ds = tieOf(db), x: ColBarsFull = { nf, ns, db, ds, s: given.s ?? 75 };
    const dt = detailing(s, x), fits = dt.rho >= 0.01 && dt.rho <= 0.08 && Math.min(dt.clearF, dt.clearS) >= dt.clearMin;
    if (fits && (!fallback || dt.Ast > detailing(s, fallback).Ast)) fallback = x; // nothing passes: the most steel that fits
    if (!fits || dt.Ast >= bestA) continue;
    const L = layers(s, x);
    if (dem.every((d) => pmRatio(s, L, magnify(s, d, kLu).Mc, d.Pu > 0 ? d.Pu : -d.Pt).ratio <= 1)) { best = x; bestA = dt.Ast; }
  }
  const x = best ?? fallback ?? { nf: lays[0]?.[0] ?? 2, ns: lays[0]?.[1] ?? 0, db: sizes[0], ds: tieOf(sizes[0]), s: given.s ?? 75 };
  if (given.s == null) {
    const sTie = Math.min(16 * x.db, 48 * x.ds, Math.min(s.b, s.h)), dd = layers(s, x).slice(-1)[0].y;
    x.s = 75;
    for (let t = Math.floor(sTie / 25) * 25; t >= 75; t -= 25) {
      if (dem.every((d) => { const v = shear(s, d.V, dd, x.ds, t, d.Nmax); return v.phiVn >= d.V && t <= v.sMax && v.Av >= v.avMin; })) { x.s = t; break; }
    }
  }
  return x;
}
