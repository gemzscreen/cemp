// v3.20.0 (SA-31): RC beam and column design in 3D, NSCP 2015 Vol. 1 (ACI 318-14 numbering with a leading 4), LRFD.
// Members with an RC rectangle from the SA library ("RCbxh-fc"). In 3D the section's h runs along the member's local
// y axis (Iz = bh³/12, lib/sa/edit3d.ts), so Mz and Vy are the "in the plane" actions of the 2D design, and My and Vz act
// about and along the other axis, where the depth is b.
// Beams (members closer to horizontal): the 2D beam design (lib/sa/rc.ts) with Mz and Vy, which gives the same bars and
// ratios as the 2D page when My = 0. Also: the torsion threshold of 422.7.1 (Tu ≤ φTth lets torsion be neglected; above
// it, torsion reinforcement is needed, which this app does not design) and a warning when |My| is more than 10 % of φMn.
// Columns (members closer to vertical): the 2D column design (lib/sa/rccol.ts) about each axis, each axis with its own
// non-sway magnifier (406.6.4) and k ℓu, then biaxial bending:
//   - when one moment is zero, the uniaxial P-M check, exactly as the 2D page;
//   - Pu ≥ 0.1 f'c Ag: the reciprocal load method (Bresler), 1/φPni = 1/φPnx + 1/φPny − 1/φPo, with φPo = 0.65 Po,
//     and Pu ≤ φPn,max (422.4.2.1);
//   - Pu < 0.1 f'c Ag or tension: the straight-line interaction Mcx/φMnx + Mcy/φMny ≤ 1 (the load contour method with
//     α = 1, which is on the safe side), with the demand scaled to the surface as the uniaxial check does, so it meets
//     the uniaxial ratio as My → 0.
// NSCP 2015 has no clause for biaxial bending of columns; both methods are the usual ones (ACI 318-14 R22.4, PCA Notes).
// Gemz to check that these are what he wants used. Shear Vy and Vz are each checked on their own (422.5).
import { COVER } from "@/lib/beam";
import { factor3, type Run3 } from "./design3d";
import { analyse3, stationAt3, type Sa3MemberForces, type Sa3Model, type Sa3Result } from "./frame3d";
import { checkRc, designBars, rcOf, shear, type RcBars, type RcBarsFull, type RcCheck, type RcDemand, type RcSection } from "./rc";
import { BDNS_DEFAULT, COL_BAR_SIZES, LAYOUTS, capacities, detailing, layers, magnify, pointAt, type ColBars, type ColBarsFull, type ColDemand, type Layer } from "./rccol";

const rr = (x: number, p = 2) => (Number.isFinite(x) ? (Math.round(x * 10 ** p) / 10 ** p).toString() : "∞");
const absMax = (p: [number, number]) => Math.max(Math.abs(p[0]), Math.abs(p[1]));
type Ok3 = Extract<Sa3Result, { ok: true }>;

/** Beam or column, by the member's direction (columns are closer to vertical, Y up). */
export function rcRole3(m: Sa3Model, id: string): "beam" | "column" {
  const b = m.members.find((x) => x.id === id)!, A = m.nodes.find((n) => n.id === b.a), B = m.nodes.find((n) => n.id === b.b);
  return A && B && Math.abs(B.y - A.y) > Math.hypot(B.x - A.x, B.z - A.z) ? "column" : "beam";
}

/** The section turned a quarter turn: depth b, width h (bending about the local y axis). */
export const turned = (s: RcSection): RcSection => ({ ...s, b: s.h, h: s.b });
/** The same bars seen from the other axis: the side faces become the faces (with the corner bars). */
export const turnedBars = (x: ColBarsFull): ColBarsFull => ({ ...x, nf: x.ns + 2, ns: x.nf - 2 });

/** Torsion threshold, 422.7.1 and Table 422.7.4.1(a) (nonprestressed, with axial force): Tth = 0.083λ√f'c (Acp²/pcp)
 *  √(1 + Nu/(0.33 Ag λ√f'c)), Nu compression +; φ = 0.75 (421.2.1). Torsion may be neglected when Tu < φTth. */
export function torsionThreshold(s: RcSection, Nu = 0) {
  const Acp = s.b * s.h, pcp = 2 * (s.b + s.h), r = Math.sqrt(s.fc), k = Math.max(0, 1 + Nu / (0.33 * Acp * r));
  const Tth = 0.083 * r * (Acp * Acp) / pcp * Math.sqrt(k);
  return { Acp, pcp, Tth, phiTth: 0.75 * Tth, k };
}

// ---------------------------------------------------------------- beams

export type RcPart3 = { key: string; label: string; clause: string; demand: number; cap: number; unit: "kN" | "kN·m" | ""; ratio: number };
export type RcBeam3Check = Omit<RcCheck, "parts" | "governs"> & { parts: RcPart3[]; governs: string; My: number; T: number };
export type RcBeam3 = { id: string; sec: RcSection; bars: RcBarsFull; best: RcBeam3Check; all: RcBeam3Check[] };

/** Strong-axis demand from Mz (sagging +) and Vy, plus the weak-axis moment and torsion. */
export function rcDemand3(combo: string, mf: Sa3MemberForces): RcDemand & { My: number; T: number; Nc: number } {
  return { combo, Mpos: Math.max(0, mf.max.Mz[1]), Mneg: Math.max(0, -mf.max.Mz[0]), V: absMax(mf.max.Vy), Nmin: mf.max.N[0], Nmax: mf.max.N[1], My: absMax(mf.max.My), T: absMax(mf.max.T), Nc: Math.max(0, -mf.max.N[0]) };
}

export function checkRcBeam3(s: RcSection, x: RcBarsFull, d: ReturnType<typeof rcDemand3>): RcBeam3Check {
  const c = checkRc(s, x, d);
  const steps = c.steps.slice(0, -1), warn = [...c.warn];
  // Tension makes the threshold smaller, so the beam is taken at its least compression (largest tension) here.
  const tt = torsionThreshold(s, -d.Nmax); // at the least compression (most tension), which gives the smallest threshold
  steps.push(`Torsion (422.7.1, Table 422.7.4.1a): Acp = ${rr(tt.Acp, 0)} mm², pcp = ${rr(tt.pcp, 0)} mm; Tth = 0.083√f'c Acp²/pcp${tt.k !== 1 ? ` × √(1 + Nu/(0.33Ag√f'c)) = … × ${rr(Math.sqrt(tt.k), 3)}` : ""} = ${rr(tt.Tth / 1e6, 2)} kN·m; φTth = 0.75 × Tth = ${rr(tt.phiTth / 1e6, 2)} kN·m vs |Tu| = ${rr(d.T / 1e6, 2)} kN·m${d.T <= tt.phiTth ? ": torsion may be neglected" : ": torsion reinforcement is needed (422.7.6), which this app does not design"}`);
  const flexCap = c.parts.filter((q) => q.key === "bottom" || q.key === "top").reduce((a, q) => Math.max(a, q.cap), 0) * 1e6;
  if (d.My > 0.1 * flexCap && d.My > 1e6) warn.push(`Weak-axis bending |My| = ${rr(d.My / 1e6)} kN·m is more than 10 % of φMn about the strong axis. RC beams are designed here for Mz only; check My by hand or brace the beam.`);
  if (d.T > tt.phiTth) warn.push(`Torsion |Tu| = ${rr(d.T / 1e6)} kN·m is above the threshold φTth = ${rr(tt.phiTth / 1e6)} kN·m (422.7.1). Closed stirrups and longitudinal torsion bars are needed (422.7.6); this app does not design them.`);
  const parts: RcPart3[] = [...c.parts, { key: "torsion", label: "Torsion below threshold", clause: "422.7.1", demand: d.T / 1e6, cap: tt.phiTth / 1e6, unit: "kN·m", ratio: d.T / tt.phiTth }];
  const top = parts.reduce((a, q) => (q.ratio > a.ratio ? q : a));
  steps.push(`Ratio = ${rr(top.ratio, 3)} (${top.label.toLowerCase()}, ${top.clause}) ${top.ratio <= 1 ? "≤ 1.00: OK" : "> 1.00: NOT OK"}`);
  return { ...c, parts, governs: top.key, ratio: top.ratio, steps, warn, My: d.My, T: d.T };
}

// ---------------------------------------------------------------- columns

export type ColDemand3 = { combo: string; z: ColDemand; y: ColDemand; Vz: number; T: number; Nc: number };
export type ColCheck3 = { ratio: number; governs: string; combo: string; parts: RcPart3[]; steps: string[]; warn: string[]; method: "uniaxial-z" | "uniaxial-y" | "bresler" | "linear"; Mcz: number; Mcy: number; Pu: number };
export type RcCol3 = { id: string; sec: RcSection; bars: ColBarsFull; kLuz: number; kLuy: number; best: ColCheck3; all: ColCheck3[]; dem: ColDemand3[] };

export function colDemand3(combo: string, mf: Sa3MemberForces, second = false, bdns?: number): ColDemand3 {
  const s0 = stationAt3(mf, 0), s1 = stationAt3(mf, mf.L); // internal moments at the ends, as demandOf3
  const at0 = (k: "Mz" | "My") => s0[k], at1 = (k: "Mz" | "My") => s1[k];
  const Pu = Math.max(0, -mf.max.N[0]), Pt = Math.max(0, mf.max.N[1]);
  const base = { combo, Pu, Pt, Nmax: mf.max.N[1], second: second || undefined, ...(bdns == null ? {} : { bdns }) };
  return {
    combo, Vz: absMax(mf.max.Vz), T: absMax(mf.max.T), Nc: Pu,
    z: { ...base, Ma: at0("Mz"), Mb: at1("Mz"), Mmax: absMax(mf.max.Mz), V: absMax(mf.max.Vy), transverse: Math.abs(mf.w[1]) > 1e-12 },
    y: { ...base, Ma: at0("My"), Mb: at1("My"), Mmax: absMax(mf.max.My), V: absMax(mf.max.Vz), transverse: Math.abs(mf.w[2]) > 1e-12 },
  };
}

/** Ratio of the ray from (0, 0) through (M, P) to the φ diagram, without the φPn,max cap. */
function rayRatio(s: RcSection, L: Layer[], M: number, P: number) {
  if (M <= 0 && P === 0) return 0;
  const th = Math.atan2(M, P), ang = (c: number) => { const p = pointAt(s, L, c); return Math.atan2(p.phiMn, p.phiPn); };
  let lo = 1e-9 * s.h, hi = 1e3 * s.h;
  for (let i = 0; i < 200 && hi / lo > 1 + 1e-12; i++) { const mid = Math.sqrt(lo * hi); if (ang(mid) > th) lo = mid; else hi = mid; }
  const p = pointAt(s, L, Math.sqrt(lo * hi));
  return Math.hypot(M, P) / Math.hypot(p.phiMn, p.phiPn);
}
/** φMn at the axial force P (compression +): the moment where the φ diagram crosses P. */
function phiMnAt(s: RcSection, L: Layer[], P: number) {
  let lo = 1e-9 * s.h, hi = 1e3 * s.h; // φPn rises with c
  for (let i = 0; i < 200 && hi / lo > 1 + 1e-12; i++) { const mid = Math.sqrt(lo * hi); if (pointAt(s, L, mid).phiPn < P) lo = mid; else hi = mid; }
  return pointAt(s, L, Math.sqrt(lo * hi)).phiMn;
}

/** The biaxial P-M ratio for magnified moments Mcz, Mcy at Pu (compression +, tension −). */
export function biaxialRatio(s: RcSection, x: ColBarsFull, Mcz: number, Mcy: number, P: number) {
  const Lz = layers(s, x), sy = turned(s), Ly = layers(sy, turnedBars(x)), cap = capacities(s, Lz);
  const capR = P > 0 ? P / cap.phiPmax : 0;
  if (Mcy <= 1e-9 * Math.max(1, Mcz)) return { method: "uniaxial-z" as const, ratio: Math.max(rayRatio(s, Lz, Mcz, P), capR), cap, rz: NaN, ry: NaN };
  if (Mcz <= 1e-9 * Math.max(1, Mcy)) return { method: "uniaxial-y" as const, ratio: Math.max(rayRatio(sy, Ly, Mcy, P), capR), cap, rz: NaN, ry: NaN };
  if (P >= 0.1 * s.fc * s.b * s.h) {
    const rz = rayRatio(s, Lz, Mcz, P), ry = rayRatio(sy, Ly, Mcy, P), r0 = P / (0.65 * cap.Po); // r = Pu/φPn on each ray
    return { method: "bresler" as const, ratio: Math.max(rz + ry - r0, capR), cap, rz, ry, r0 };
  }
  // Scaled with the demand, as the uniaxial check is: find r so that (Mcz, Mcy, Pu)/r lies on the plane
  // Mz/φMnx + My/φMny = 1 taken at the axial force Pu/r. With My → 0 this is the uniaxial ratio, so there is no jump.
  const g = (r: number) => Mcz / (r * phiMnAt(s, Lz, P / r)) + Mcy / (r * phiMnAt(sy, Ly, P / r));
  let lo = 1e-6, hi = 1e6; // g falls as r grows
  for (let i = 0; i < 200 && hi / lo > 1 + 1e-12; i++) { const mid = Math.sqrt(lo * hi); if (g(mid) > 1) lo = mid; else hi = mid; }
  const r = Math.sqrt(lo * hi), mz = phiMnAt(s, Lz, P / r), my = phiMnAt(sy, Ly, P / r);
  return { method: "linear" as const, ratio: Math.max(r, capR), cap, rz: Mcz / mz, ry: Mcy / my, mz, my };
}

export function checkColumn3(s: RcSection, x: ColBarsFull, d: ColDemand3, kLuz: number, kLuy: number): ColCheck3 {
  const steps: string[] = [], warn: string[] = [], L = layers(s, x), cap = capacities(s, L), sy = turned(s), xy = turnedBars(x);
  steps.push(`RC column ${s.b} × ${s.h} mm: h = ${s.h} mm along local y (bending Mz), b = ${s.b} mm along local z (bending My); f'c = ${s.fc} MPa, cover ${COVER} mm to ties`);
  steps.push(`Bars: ${x.nf} per face on the b faces + ${x.ns} per side on the h faces = ${2 * x.nf + 2 * x.ns} × ${x.db} mm, Ast = ${rr(cap.Ast, 1)} mm²; about the other axis that is ${xy.nf} per face + ${xy.ns} per side; ties ${x.ds} mm at ${x.s} mm`);
  steps.push(`${d.combo}: Pu = ${rr(d.z.Pu / 1e3)} kN${d.z.Pt > 0 ? ` (tension up to ${rr(d.z.Pt / 1e3)} kN)` : ""}; Mz at the ends ${rr(d.z.Ma / 1e6)} and ${rr(d.z.Mb / 1e6)} kN·m; My at the ends ${rr(d.y.Ma / 1e6)} and ${rr(d.y.Mb / 1e6)} kN·m; Vy = ${rr(d.z.V / 1e3)} kN, Vz = ${rr(d.Vz / 1e3)} kN`);
  steps.push(`Po = 0.85 f'c (Ag − Ast) + fy Ast = ${rr(cap.Po / 1e3)} kN; φPn,max = 0.65 × 0.80 × Po = ${rr(cap.phiPmax / 1e3)} kN (422.4.2.1)`);
  const mz = magnify(s, d.z, kLuz), my = magnify(sy, d.y, kLuy);
  for (const [ax, m, kLu, h] of [["z", mz, kLuz, s.h], ["y", my, kLuy, s.b]] as const) {
    steps.push(`About ${ax} (h = ${h} mm): k ℓu / r = ${rr(kLu, 0)} / (0.3 × ${h}) = ${rr(m.slender, 1)}; βdns = ${d.z.bdns == null ? `${BDNS_DEFAULT} (assumed)` : rr(m.bdns, 3)}; (EI)eff = ${rr(m.EI / 1e9, 1)} kN·m²; Pc = ${rr(m.Pc / 1e3, 1)} kN; Cm = ${rr(m.Cm, 3)}; δns = ${rr(m.dns, 3)}; M2,min = ${rr(m.M2min / 1e6)} kN·m; Mc${ax} = ${rr(m.Mc / 1e6)} kN·m (406.6.4)`);
    if (!Number.isFinite(m.dns)) warn.push(`About ${ax}: Pu is above 0.75 Pc, so the column buckles. Make it larger.`);
    else if (!d.z.second && m.slender > 22) warn.push(`About ${ax}: k ℓu / r = ${rr(m.slender, 1)} > 22. In a sway frame tick Use the second-order forces in the P-Δ section, so the sway effect is in the moments.`);
    if (m.slender > 100) warn.push(`About ${ax}: k ℓu / r = ${rr(m.slender, 1)} > 100, which NSCP 406.2.6 allows only with a second-order analysis.`);
  }
  // M2,min applies about each axis separately (406.6.4.5); with biaxial bending only the larger moment of the two is
  // taken at its minimum, as is usual, so a column with no My is not checked as if it had one.
  const useZ = mz.Mc, useY = d.y.Mmax > 0 || Math.abs(d.y.Ma) + Math.abs(d.y.Mb) > 0 ? my.Mc : 0;
  const P = d.z.Pu > 0 ? d.z.Pu : -d.z.Pt;
  const b = biaxialRatio(s, x, useZ, useY, P);
  const how = b.method === "uniaxial-z" ? "uniaxial about z (My = 0): the point (Mcz, Pu) on the φ diagram, as the 2D page" : b.method === "uniaxial-y" ? "uniaxial about y (Mz = 0): the point (Mcy, Pu) on the φ diagram of the turned section"
    : b.method === "bresler" ? `Pu ≥ 0.1 f'c Ag = ${rr((0.1 * s.fc * s.b * s.h) / 1e3)} kN, so the reciprocal load method: Pu/φPnx = ${rr(b.rz, 3)}, Pu/φPny = ${rr(b.ry, 3)}, Pu/φPo = Pu/(0.65 Po) = ${rr(b.r0!, 3)}; Pu/φPni = ${rr(b.rz + b.ry - b.r0!, 3)}`
    : `Pu < 0.1 f'c Ag, so the straight line Mcz/φMnx + Mcy/φMny = ratio, with φMnx and φMny taken at the axial force Pu/ratio (the demand scaled to the surface, as the uniaxial check): φMnx = ${rr(b.mz! / 1e6)} kN·m, φMny = ${rr(b.my! / 1e6)} kN·m; ${rr(b.rz, 3)} + ${rr(b.ry, 3)}`;
  steps.push(`Biaxial P-M (Mcz = ${rr(useZ / 1e6)} kN·m, Mcy = ${rr(useY / 1e6)} kN·m, Pu = ${rr(P / 1e3)} kN): ${how}; with Pu/φPn,max = ${rr(P > 0 ? P / cap.phiPmax : 0, 3)}: ratio ${rr(b.ratio, 3)}`);
  const pPM: RcPart3 = { key: "pm", label: b.method === "bresler" ? "Axial and biaxial bending (reciprocal load)" : b.method === "linear" ? "Axial and biaxial bending (straight line)" : "Axial and bending (P-M)", clause: "422.2, 422.4, 406.6.4", demand: Math.hypot(useZ, useY) / 1e6, cap: 0, unit: "", ratio: b.ratio };

  const dz = L[L.length - 1].y, dy = layers(sy, xy).slice(-1)[0].y;
  const vz = shear(s, d.z.V, dz, x.ds, x.s, d.z.Nmax), vy = shear(sy, d.Vz, dy, x.ds, x.s, d.z.Nmax);
  steps.push(`Shear Vy (d = ${rr(dz, 1)} mm, width ${s.b} mm): φVn = ${rr(vz.phiVn / 1e3)} kN vs ${rr(d.z.V / 1e3)} kN; shear Vz (d = ${rr(dy, 1)} mm, width ${s.h} mm): φVn = ${rr(vy.phiVn / 1e3)} kN vs ${rr(d.Vz / 1e3)} kN (422.5, 409.6.3); each checked on its own`);
  const pVy: RcPart3 = { key: "shear-y", label: "Shear Vy", clause: "422.5, 409.6.3", demand: d.z.V / 1e3, cap: vz.phiVn / 1e3, unit: "kN", ratio: Math.max(d.z.V / vz.phiVn, vz.VsReq / vz.VsMax, x.s / vz.sMax, vz.avMin / vz.Av) };
  const pVz: RcPart3 = { key: "shear-z", label: "Shear Vz", clause: "422.5, 409.6.3", demand: d.Vz / 1e3, cap: vy.phiVn / 1e3, unit: "kN", ratio: Math.max(d.Vz / vy.phiVn, vy.VsReq / vy.VsMax, x.s / vy.sMax, vy.avMin / vy.Av) };

  const tt = torsionThreshold(s, d.Nc);
  steps.push(`Torsion threshold (422.7.1): φTth = ${rr(tt.phiTth / 1e6, 2)} kN·m vs |Tu| = ${rr(d.T / 1e6, 2)} kN·m`);
  if (d.T > tt.phiTth) warn.push(`Torsion |Tu| = ${rr(d.T / 1e6)} kN·m is above φTth = ${rr(tt.phiTth / 1e6)} kN·m (422.7.1); torsion reinforcement is needed and isn't designed here.`);
  const pT: RcPart3 = { key: "torsion", label: "Torsion below threshold", clause: "422.7.1", demand: d.T / 1e6, cap: tt.phiTth / 1e6, unit: "kN·m", ratio: d.T / tt.phiTth };

  const dt = detailing(s, x);
  steps.push(`Detailing: ρg = ${rr(dt.rho * 100, 2)} % (1 % to 8 %, 410.6.1.1); clear gap ${rr(Math.min(dt.clearF, dt.clearS), 1)} mm ≥ ${rr(dt.clearMin, 1)} mm (425.2.3); ties at ${x.s} ≤ ${rr(dt.sTie, 0)} mm (425.7.2.1); tie ${x.ds} mm ≥ ${dt.dsMin} mm (425.7.2.2)`);
  if (dt.rho < 0.01) warn.push(`ρg = ${rr(dt.rho * 100, 2)} % is below the 1 % minimum.`);
  const pD: RcPart3 = { key: "detail", label: "Bar and tie detailing", clause: "410.6.1.1, 425.2.3, 425.7.2.1, 425.7.2.2", demand: 0, cap: 0, unit: "", ratio: dt.ratio };

  const parts = [pPM, pVy, pVz, pT, pD], top = parts.reduce((a, q) => (q.ratio > a.ratio ? q : a));
  steps.push(`Ratio = ${rr(top.ratio, 3)} (${top.label.toLowerCase()}, ${top.clause}) ${top.ratio <= 1 ? "≤ 1.00: OK" : "> 1.00: NOT OK"}`);
  return { ratio: top.ratio, governs: top.key, combo: d.combo, parts, steps, warn, method: b.method, Mcz: useZ, Mcy: useY, Pu: P };
}

/** The least steel (layout × size) that passes biaxial P-M with ρg ≥ 1 % and fits, as designColumn does in 2D; ties
 *  at the widest 25 mm step within 425.7.2.1 that passes shear both ways. */
export function designColumn3(s: RcSection, given: ColBars, dem: ColDemand3[], kLuz: number, kLuy: number): ColBarsFull {
  const sizes = given.db ? [given.db] : COL_BAR_SIZES;
  const lays = LAYOUTS.filter(([nf, ns]) => (given.nf == null || nf === given.nf) && (given.ns == null || ns === given.ns));
  const tieOf = (db: number) => given.ds ?? (db >= 32 ? 12 : 10);
  let best: ColBarsFull | null = null, bestA = Infinity, fallback: ColBarsFull | null = null;
  const pm = (x: ColBarsFull, d: ColDemand3) => {
    const mz = magnify(s, d.z, kLuz).Mc, my = d.y.Mmax > 0 || Math.abs(d.y.Ma) + Math.abs(d.y.Mb) > 0 ? magnify(turned(s), d.y, kLuy).Mc : 0;
    return biaxialRatio(s, x, mz, my, d.z.Pu > 0 ? d.z.Pu : -d.z.Pt).ratio;
  };
  for (const db of sizes) for (const [nf, ns] of lays) {
    const x: ColBarsFull = { nf, ns, db, ds: tieOf(db), s: given.s ?? 75 };
    const dt = detailing(s, x), fits = dt.rho >= 0.01 && dt.rho <= 0.08 && Math.min(dt.clearF, dt.clearS) >= dt.clearMin;
    if (fits && (!fallback || dt.Ast > detailing(s, fallback).Ast)) fallback = x;
    if (!fits || dt.Ast >= bestA) continue;
    if (dem.every((d) => pm(x, d) <= 1)) { best = x; bestA = dt.Ast; }
  }
  const x = best ?? fallback ?? { nf: lays[0]?.[0] ?? 2, ns: lays[0]?.[1] ?? 0, db: sizes[0], ds: tieOf(sizes[0]), s: given.s ?? 75 };
  if (given.s == null) {
    const sTie = Math.min(16 * x.db, 48 * x.ds, Math.min(s.b, s.h)), dz = layers(s, x).slice(-1)[0].y, sy = turned(s), dy = layers(sy, turnedBars(x)).slice(-1)[0].y;
    x.s = 75;
    for (let t = Math.floor(sTie / 25) * 25; t >= 75; t -= 25) {
      const ok = dem.every((d) => [[s, d.z.V, dz], [sy, d.Vz, dy]].every(([sec, V, dd]) => { const v = shear(sec as RcSection, V as number, dd as number, x.ds, t, d.z.Nmax); return v.phiVn >= (V as number) && t <= v.sMax && v.Av >= v.avMin; }));
      if (ok) { x.s = t; break; }
    }
  }
  return x;
}

// ---------------------------------------------------------------- all members

export type RcDesign3 = { beams: RcBeam3[]; cols: RcCol3[] };

/** The dead load of each LRFD combination alone (its D factor), for βdns (406.6.4.4.4); null where it has no D. */
function deadRuns3(m: Sa3Model, ok: Run3[]): (Ok3 | null)[] {
  return ok.map((r) => {
    const fD = r.combo.f.D ?? 0;
    if (!fD) return null;
    const res = analyse3(factor3(m, { D: fD }));
    return res.ok ? res : null;
  });
}

/** RC beams and columns over the LRFD runs (first or second order); null when any LRFD combination failed to solve.
 *  Bars set on a member (`rc` for a beam, `col` for a column) are kept; the rest is designed. `role` can make a member
 *  a beam or a column whatever its direction (the 2D page's rcRole). */
export function rcChecks3(m: Sa3Model, runs: Run3[], second = false, role: Record<string, "beam" | "column"> = {}): RcDesign3 | null {
  const lr = runs.filter((r) => r.combo.method === "LRFD"), ok = lr.filter((r) => r.res.ok);
  if (!ok.length || ok.length !== lr.length) return null;
  const beams: RcBeam3[] = [], cols: RcCol3[] = [];
  const rcMembers = m.members.filter((b) => rcOf(b.sec));
  const roleOf = (id: string) => role[id] ?? rcRole3(m, id);
  const dead = rcMembers.some((b) => roleOf(b.id) === "column") ? deadRuns3(m, ok) : [];
  for (const b of rcMembers) {
    const sec = rcOf(b.sec)!;
    const forces = ok.map((r) => (r.res as Ok3).members[b.id]);
    if (roleOf(b.id) === "beam") {
      const dem = forces.map((mf, i) => rcDemand3(ok[i].combo.name, mf));
      const bars = designBars(sec, b.rc ?? {}, dem);
      const all = dem.map((d) => checkRcBeam3(sec, bars, d));
      beams.push({ id: b.id, sec, bars, all, best: all.reduce((a, c) => (c.ratio > a.ratio ? c : a)) });
    } else {
      const L = forces[0].L, kLuz = (b.kx ?? 1) * L, kLuy = b.ly ?? L;
      const dem = forces.map((mf, i) => {
        const dz = dead[i]?.members[b.id], Pu = Math.max(0, -mf.max.N[0]);
        const bdns = Pu > 0 ? Math.min(1, (dz ? Math.max(0, -dz.max.N[0]) : 0) / Pu) : 0;
        return colDemand3(ok[i].combo.name, mf, second, bdns);
      });
      const bars = designColumn3(sec, b.col ?? {}, dem, kLuz, kLuy);
      const all = dem.map((d) => checkColumn3(sec, bars, d, kLuz, kLuy));
      cols.push({ id: b.id, sec, bars, kLuz, kLuy, dem, all, best: all.reduce((a, c) => (c.ratio > a.ratio ? c : a)) });
    }
  }
  return { beams, cols };
}
