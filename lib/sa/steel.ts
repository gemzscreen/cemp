// v2.21.0 (SA-08): steel member checks to NSCP 2015 Chapter 5, LRFD. v3.4.0 (SE audit): NSCP 2015 Chapter 5 follows
// AISC 360-05, so the clauses are now cited by their NSCP numbers (504 tension, 505 compression, 506 flexure, 507 shear,
// 508 combined forces, 503 stability); tube and pipe walls use the design thickness 0.93t (NSCP 503.1, p. 5-43); a
// slender square-tube flange uses the effective section modulus (506.7, p. 5-69); Cb ≤ 3.0 (506.1-1, p. 5-62); and with
// the Direct Analysis Method (Appendix A-7, lib/sa/stability.ts) K = 1 and Pe1 uses 0.8τbEI.
// Sections: the W shapes, square tubes and round pipes of the SA library. Properties from nominal plate dimensions with
// fillets and corner radii ignored, as everywhere in CEMP. The formulas use no unit constants, so the check script can
// feed them AISC's worked examples in kips and inches.
// In-plane bending is about the strong axis (x). Members in compression get the B1 (P-δ) amplifier of 503.2.1.2; the
// sway (P-Δ) effect comes from the second-order analysis of the Direct Analysis Method when `dam` is given.
import { SECTIONS as TRUSS } from "@/lib/truss/sections";
import { W_IN, HSS_TDES } from "./library";
import { stationAt, type MemberForces } from "@/lib/sa";

export type SteelGrade = "A36" | "A572-50";
export const W_GRADES: { key: SteelGrade; name: string; Fy: number; Fu: number }[] = [
  { key: "A36", name: "ASTM A36 (Fy 248, Fu 400 MPa)", Fy: 248, Fu: 400 },
  { key: "A572-50", name: "ASTM A572 Gr 50 (Fy 345, Fu 450 MPa)", Fy: 345, Fu: 450 },
];

export type SteelProps = {
  kind: "W" | "SHS" | "CHS"; name: string; grade: string;
  E: number; Fy: number; Fu: number;
  A: number; Ix: number; Iy: number; rx: number; ry: number; Sx: number; Zx: number;
  d?: number; bf?: number; tf?: number; tw?: number; h?: number; J?: number; ho?: number; rts?: number; // W
  B?: number; t?: number; // SHS (outside width, design wall); CHS uses D and t
  D?: number;
  /** Nominal wall of a tube or pipe when t is the design wall 0.93 tnom (NSCP 503.1). */
  tnom?: number;
};

const IN = 25.4;
/** Doubly symmetric I-shape from plate dimensions (same formulas as the CEMP steel calculators). */
export function wProps(name: string, d: number, bf: number, tw: number, tf: number, Fy: number, Fu: number, grade: string, E = 200000): SteelProps {
  const h = d - 2 * tf, A = 2 * bf * tf + h * tw;
  const Ix = (bf * d ** 3 - (bf - tw) * h ** 3) / 12, Iy = (2 * tf * bf ** 3 + h * tw ** 3) / 12;
  const Sx = (2 * Ix) / d, Zx = bf * tf * (d - tf) + (tw * h * h) / 4, ho = d - tf, J = (2 * bf * tf ** 3 + ho * tw ** 3) / 3;
  const Cw = (Iy * ho * ho) / 4, rts = Math.sqrt(Math.sqrt(Iy * Cw) / Sx);
  return { kind: "W", name, grade, E, Fy, Fu, A, Ix, Iy, rx: Math.sqrt(Ix / A), ry: Math.sqrt(Iy / A), Sx, Zx, d, bf, tf, tw, h, J, ho, rts };
}
export function shsProps(name: string, B: number, t: number, Fy: number, Fu: number, grade: string, E = 200000): SteelProps {
  const b = B - 2 * t, A = B * B - b * b, I = (B ** 4 - b ** 4) / 12, r = Math.sqrt(I / A);
  return { kind: "SHS", name, grade, E, Fy, Fu, A, Ix: I, Iy: I, rx: r, ry: r, Sx: I / (B / 2), Zx: (B ** 3 - b ** 3) / 4, B, t };
}
export function chsProps(name: string, D: number, t: number, Fy: number, Fu: number, grade: string, E = 200000): SteelProps {
  const d = D - 2 * t, A = (Math.PI / 4) * (D * D - d * d), I = (Math.PI / 64) * (D ** 4 - d ** 4), r = Math.sqrt(I / A);
  return { kind: "CHS", name, grade, E, Fy, Fu, A, Ix: I, Iy: I, rx: r, ry: r, Sx: I / (D / 2), Zx: (D ** 3 - d ** 3) / 6, D, t };
}

/** Properties for a library section key, or null when it isn't a steel section this check covers. */
export function steelProps(key: string | undefined, wGrade: SteelGrade = "A36"): SteelProps | null {
  if (!key) return null;
  const w = W_IN.find((x) => x[0] === key);
  if (w) {
    const g = W_GRADES.find((x) => x.key === wGrade) ?? W_GRADES[0];
    return wProps(w[0].replace("x", "×"), w[1] * IN, w[2] * IN, w[3] * IN, w[4] * IN, g.Fy, g.Fu, g.key === "A36" ? "A36" : "A572 Gr 50");
  }
  const s = TRUSS.find((x) => x.key === key);
  if (!s) return null;
  const m = /^(SHS|CHS)([\d.]+)x([\d.]+)$/.exec(s.key);
  if (!m) return null;
  // NSCP 2015 Sec. 503.1 (p. 5-43): the design wall thickness of ERW HSS is 0.93 × the nominal thickness. The analysis
  // model keeps the nominal wall (stiffness and self-weight); only the strength checks use the design wall.
  const tn = +m[3], td = HSS_TDES * tn;
  const out = m[1] === "SHS" ? shsProps(s.name, +m[2], td, s.fy, s.fu, s.grade) : chsProps(s.name, +m[2], td, s.fy, s.fu, s.grade);
  return { ...out, tnom: tn };
}

/** Forces in one member for one combination (N, N·mm), all from the same analysis. */
export type Demand = {
  combo: string;
  Nt: number; Nc: number;   // largest tension and largest compression along the member, both ≥ 0
  M: number; V: number;     // largest |M| and |V|
  Ma: number; Mb: number;   // end moments, sagging positive
  Mq: [number, number, number]; // |M| at L/4, L/2, 3L/4
  transverse: boolean;      // loads act across the member between its ends
};
export function demandOf(combo: string, mf: MemberForces): Demand {
  const dg = mf.diagram, L = mf.L, at = (x: number) => stationAt(mf.end, mf.loads, x);
  const absMax = (a: [number, number]) => Math.max(Math.abs(a[0]), Math.abs(a[1]));
  return {
    combo,
    Nt: Math.max(0, dg.max.N[1]), Nc: Math.max(0, -dg.max.N[0]),
    M: absMax(dg.max.M), V: absMax(dg.max.V),
    Ma: at(0).M, Mb: at(L).M,
    Mq: [Math.abs(at(L / 4).M), Math.abs(at(L / 2).M), Math.abs(at((3 * L) / 4).M)],
    transverse: mf.loads.some((l) => Math.abs(l.qy1) > 1e-12 || Math.abs(l.qy2) > 1e-12),
  };
}

/** Design lengths in mm. kx·L buckles in the plane of the frame (strong axis); Ly out of plane (weak axis, K = 1);
 *  Lb between lateral braces of the compression flange. cantilever: one end free (Cb = 1.0, NSCP 506.1). */
export type Lengths = { L: number; kx: number; Ly: number; Lb: number; cantilever?: boolean; Cb?: number };

export type PartKey = "tension" | "compression" | "flexure" | "shear" | "combined";
export type Part = { key: PartKey; label: string; clause: string; demand: number; cap: number; unit: "kN" | "kN·m" | ""; ratio: number };
export type SteelCheck = {
  ratio: number; governs: PartKey; combo: string; parts: Part[]; steps: string[]; warn: string[];
  phiPt: number; phiPc: number; phiMn: number; phiVn: number; Cb: number; B1: number;
};

const fx = (v: number, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : "∞");
const kN = (n: number, k = 1000) => n / k;

/** Compression, E3 with slender elements by E7 (Q factors). */
function compression(p: SteelProps, KLx: number, KLy: number) {
  const { E, Fy, A } = p, steps: string[] = [], warn: string[] = [];
  const slx = KLx / p.rx, sly = KLy / p.ry, sl = Math.max(slx, sly);
  const Fe = (Math.PI ** 2 * E) / sl ** 2;
  const fcr = (Q: number) => (Q * Fy / Fe <= 2.25 ? Q * 0.658 ** ((Q * Fy) / Fe) * Fy : 0.877 * Fe);
  steps.push(p.kind === "W"
    ? `KxLx/rx = ${fx(KLx, 0)}/${fx(p.rx)} = ${fx(slx)}; KyLy/ry = ${fx(KLy, 0)}/${fx(p.ry)} = ${fx(sly)} → KL/r = ${fx(sl)}`
    : `KL/r = ${fx(Math.max(KLx, KLy), 0)}/${fx(p.rx)} = ${fx(sl)}`);
  steps.push(`Fe = π²E/(KL/r)² = π² × ${p.E} / ${fx(sl)}² = ${fx(Fe)} MPa`);
  let Qs = 1, Qa = 1;
  const rt = Math.sqrt(E / Fy);
  if (p.kind === "W") {
    const lf = p.bf! / (2 * p.tf!), lw = p.h! / p.tw!;
    if (lf > 0.56 * rt) {
      Qs = lf <= 1.03 * rt ? 1.415 - 0.74 * lf / rt : (0.69 * E) / (Fy * lf * lf);
      steps.push(`Flange bf/2tf = ${fx(lf, 2)} > 0.56√(E/Fy) = ${fx(0.56 * rt, 2)}: slender, Qs = ${fx(Qs, 3)} (505.7.1)`);
    } else steps.push(`Flange bf/2tf = ${fx(lf, 2)} ≤ 0.56√(E/Fy) = ${fx(0.56 * rt, 2)}: not slender`);
    if (lw > 1.49 * rt) {
      const f = fcr(1), c = Math.sqrt(E / f), be = Math.min(p.h!, 1.92 * p.tw! * c * (1 - (0.34 / lw) * c));
      Qa = (A - (p.h! - be) * p.tw!) / A;
      steps.push(`Web h/tw = ${fx(lw, 1)} > 1.49√(E/Fy) = ${fx(1.49 * rt, 1)}: slender. With f = Fcr(Q = 1) = ${fx(f)} MPa, be = 1.92tw√(E/f)[1 − 0.34/(h/tw)·√(E/f)] = ${fx(be)} mm, Qa = Aeff/Ag = ${fx(Qa, 3)} (505.7.2)`);
    } else steps.push(`Web h/tw = ${fx(lw, 1)} ≤ 1.49√(E/Fy) = ${fx(1.49 * rt, 1)}: not slender`);
  } else if (p.kind === "SHS") {
    const b = p.B! - 3 * p.t!, l = b / p.t!;
    if (l > 1.4 * rt) {
      const f = fcr(1), c = Math.sqrt(E / f), be = Math.min(b, 1.92 * p.t! * c * (1 - (0.38 / l) * c));
      Qa = (A - 4 * (b - be) * p.t!) / A;
      steps.push(`Wall b/t = (B − 3t)/t = ${fx(l, 1)} > 1.40√(E/Fy) = ${fx(1.4 * rt, 1)}: slender, be = 1.92t√(E/f)[1 − 0.38/(b/t)·√(E/f)] = ${fx(be)} mm, Qa = ${fx(Qa, 3)} (505.7-18)`);
    } else steps.push(`Wall b/t = (B − 3t)/t = ${fx(l, 1)} ≤ 1.40√(E/Fy) = ${fx(1.4 * rt, 1)}: not slender`);
  } else {
    const l = p.D! / p.t!;
    if (l > (0.11 * E) / Fy) {
      Qa = (0.038 * E) / (Fy * l) + 2 / 3;
      steps.push(`D/t = ${fx(l, 1)} > 0.11E/Fy = ${fx((0.11 * E) / Fy, 1)}: slender, Q = 0.038E/(Fy·D/t) + 2/3 = ${fx(Qa, 3)} (505.7-19)`);
      if (l > (0.45 * E) / Fy) warn.push(`D/t = ${fx(l, 1)} is over 0.45E/Fy: NSCP 505.7.2(c) doesn't recommend this pipe in compression`);
    } else steps.push(`D/t = ${fx(l, 1)} ≤ 0.11E/Fy = ${fx((0.11 * E) / Fy, 1)}: not slender`);
  }
  const Q = Qs * Qa, Fcr = fcr(Q), phiPn = 0.9 * Fcr * A;
  steps.push(Q * Fy / Fe <= 2.25
    ? `${Q < 1 ? `Q = ${fx(Q, 3)}; ` : ""}QFy/Fe = ${fx((Q * Fy) / Fe, 3)} ≤ 2.25 → Fcr = ${Q < 1 ? "Q·" : ""}0.658^(QFy/Fe)·Fy = ${fx(Fcr)} MPa`
    : `${Q < 1 ? `Q = ${fx(Q, 3)}; ` : ""}QFy/Fe = ${fx((Q * Fy) / Fe, 3)} > 2.25 → Fcr = 0.877Fe = ${fx(Fcr)} MPa`);
  steps.push(`φcPn = 0.90 × ${fx(Fcr)} × ${fx(A, 0)} = ${fx(kN(phiPn))} kN`);
  if (sl > 200) warn.push(`KL/r = ${fx(sl)} is over 200, the recommended limit for compression members`);
  return { phiPn, steps, warn, sl };
}

/** Effective elastic section modulus of a square tube whose compression flange is slender (NSCP 506.7-3/-4): the flat
 *  width b = B − 3t of that flange is cut to be, the neutral axis moves toward the tension flange and S = Ieff/ymax. */
export function shsSeff(B: number, t: number, be: number) {
  const b = B - 3 * t, lost = (b - be) * t;
  const A = B * B - (B - 2 * t) ** 2, I = (B ** 4 - (B - 2 * t) ** 4) / 12;
  const yc = B / 2 - t / 2;                 // compression flange centre, from mid-depth (up +)
  const Ae = A - lost, ybar = (-lost * yc) / Ae; // the neutral axis drops below mid-depth
  const Ie = I + A * ybar * ybar - lost * (t * t / 12 + (yc - ybar) ** 2);
  const ymax = Math.max(B / 2 - ybar, B / 2 + ybar);
  return { b, be, Ae, ybar, Ie, Seff: Ie / ymax };
}

/** Flexure about the strong axis: 506.2/506.3 (W), 506.7 (square HSS), 506.8 (pipe). */
function flexure(p: SteelProps, Lb: number, Cb: number) {
  const { E, Fy } = p, rt = Math.sqrt(E / Fy), Mp = Fy * p.Zx, steps: string[] = [], warn: string[] = [];
  let Mn = Mp;
  steps.push(`Mp = Fy·Zx = ${Fy} × ${fx(p.Zx, 0)} = ${fx(kN(Mp, 1e6), 2)} kN·m`);
  if (p.kind === "W") {
    const lf = p.bf! / (2 * p.tf!), lw = p.h! / p.tw!, lpf = 0.38 * rt, lrf = rt;
    if (lw > 3.76 * rt) warn.push(`Web h/tw = ${fx(lw, 1)} is over 3.76√(E/Fy): noncompact web (506.4), not covered`);
    const Lp = 1.76 * p.ry * rt, jc = p.J! / (p.Sx * p.ho!);
    const Lr = 1.95 * p.rts! * (E / (0.7 * Fy)) * Math.sqrt(jc + Math.sqrt(jc * jc + 6.76 * ((0.7 * Fy) / E) ** 2));
    let Mltb: number;
    if (Lb <= Lp) { Mltb = Mp; steps.push(`Lb = ${fx(Lb, 0)} mm ≤ Lp = 1.76·ry·√(E/Fy) = ${fx(Lp, 0)} mm: no lateral-torsional buckling (506.2.1)`); }
    else if (Lb <= Lr) {
      Mltb = Math.min(Mp, Cb * (Mp - (Mp - 0.7 * Fy * p.Sx) * ((Lb - Lp) / (Lr - Lp))));
      steps.push(`Lp = ${fx(Lp, 0)} < Lb = ${fx(Lb, 0)} ≤ Lr = ${fx(Lr, 0)} mm: inelastic LTB, Mn = Cb[Mp − (Mp − 0.7FySx)(Lb − Lp)/(Lr − Lp)] = ${fx(kN(Mltb, 1e6), 2)} kN·m (Cb = ${fx(Cb, 2)}, 506.2.2)`);
    } else {
      const s = Lb / p.rts!, Fcr = ((Cb * Math.PI ** 2 * E) / (s * s)) * Math.sqrt(1 + 0.078 * jc * s * s);
      Mltb = Math.min(Mp, Fcr * p.Sx);
      steps.push(`Lb = ${fx(Lb, 0)} > Lr = ${fx(Lr, 0)} mm: elastic LTB, Fcr = ${fx(Fcr)} MPa, Mn = Fcr·Sx = ${fx(kN(Mltb, 1e6), 2)} kN·m (Cb = ${fx(Cb, 2)}, 506.2.2)`);
    }
    Mn = Mltb;
    if (lf > lpf) {
      const kc = Math.min(0.76, Math.max(0.35, 4 / Math.sqrt(lw)));
      const Mflb = lf <= lrf ? Mp - (Mp - 0.7 * Fy * p.Sx) * ((lf - lpf) / (lrf - lpf)) : (0.9 * E * kc * p.Sx) / (lf * lf);
      steps.push(`Flange bf/2tf = ${fx(lf, 2)} > 0.38√(E/Fy) = ${fx(lpf, 2)}: ${lf <= lrf ? "noncompact" : "slender"} flange, flange local buckling Mn = ${fx(kN(Mflb, 1e6), 2)} kN·m (506.3.2)`);
      Mn = Math.min(Mn, Mflb);
    } else steps.push(`Flange bf/2tf = ${fx(lf, 2)} ≤ 0.38√(E/Fy) = ${fx(lpf, 2)}: compact`);
  } else if (p.kind === "SHS") {
    const b = p.B! - 3 * p.t!, l = b / p.t!, lp = 1.12 * rt, lr = 1.4 * rt;
    if (l <= lp) steps.push(`b/t = (B − 3t)/t = ${fx(l, 1)} ≤ 1.12√(E/Fy) = ${fx(lp, 1)}: compact, Mn = Mp (506.7.1); a square tube has no lateral-torsional buckling`);
    else if (l <= lr) {
      Mn = Math.min(Mp, Mp - (Mp - Fy * p.Sx) * (3.57 * l / rt - 4.0));
      steps.push(`b/t = ${fx(l, 1)}: noncompact flange, Mn = Mp − (Mp − FyS)(3.57(b/t)√(Fy/E) − 4.0) = ${fx(kN(Mn, 1e6), 2)} kN·m (506.7-2)`);
    } else {
      const be = Math.min(b, 1.92 * p.t! * rt * (1 - (0.38 / l) * rt)), se = shsSeff(p.B!, p.t!, be);
      Mn = Math.min(Mp, Fy * se.Seff);
      steps.push(`b/t = ${fx(l, 1)} > 1.40√(E/Fy) = ${fx(lr, 1)}: slender flange, be = 1.92t√(E/Fy)[1 − 0.38/(b/t)·√(E/Fy)] = ${fx(be)} mm of b = ${fx(b)} mm (506.7-4); without the lost width the neutral axis drops ${fx(-se.ybar, 2)} mm, Ieff = ${fx(se.Ie / 1e6, 3)}×10⁶ mm⁴, Seff = ${fx(se.Seff / 1e3, 2)}×10³ mm³; Mn = Fy·Seff = ${fx(kN(Mn, 1e6), 2)} kN·m (506.7-3)`);
    }
  } else {
    const l = p.D! / p.t!;
    if (l <= (0.07 * E) / Fy) steps.push(`D/t = ${fx(l, 1)} ≤ 0.07E/Fy = ${fx((0.07 * E) / Fy, 1)}: compact, Mn = Mp (506.8.1)`);
    else if (l <= (0.31 * E) / Fy) { Mn = ((0.021 * E) / l + Fy) * p.Sx; steps.push(`D/t = ${fx(l, 1)}: noncompact, Mn = (0.021E/(D/t) + Fy)S = ${fx(kN(Mn, 1e6), 2)} kN·m (506.8-2)`); }
    else { Mn = ((0.33 * E) / l) * p.Sx; steps.push(`D/t = ${fx(l, 1)}: slender wall, Mn = 0.33E/(D/t)·S = ${fx(kN(Mn, 1e6), 2)} kN·m (506.8-4)`); }
  }
  const phiMn = 0.9 * Mn;
  steps.push(`φbMn = 0.90 × ${fx(kN(Mn, 1e6), 2)} = ${fx(kN(phiMn, 1e6), 2)} kN·m`);
  return { phiMn, steps, warn };
}

/** Web shear coefficient Cv, 507.2.1(b), no stiffeners (kv = 5). */
function cv(hOverT: number, E: number, Fy: number) {
  const a = Math.sqrt((5 * E) / Fy);
  return hOverT <= 1.1 * a ? 1 : hOverT <= 1.37 * a ? (1.1 * a) / hOverT : (1.51 * 5 * E) / (hOverT * hOverT * Fy);
}
/** Shear in the plane of the frame: 507.2 (W web), 507.5 (square HSS), 507.6 (pipe). */
function shear(p: SteelProps, L: number) {
  const { E, Fy } = p, steps: string[] = [];
  let phiVn: number;
  if (p.kind === "W") {
    const lw = p.h! / p.tw!, Aw = p.d! * p.tw!;
    if (lw <= 2.24 * Math.sqrt(E / Fy)) {
      phiVn = 1.0 * 0.6 * Fy * Aw;
      steps.push(`h/tw = ${fx(lw, 1)} ≤ 2.24√(E/Fy) = ${fx(2.24 * Math.sqrt(E / Fy), 1)} → φv = 1.00, Cv = 1.0 (507.2.1a)`);
    } else {
      const c = cv(lw, E, Fy); phiVn = 0.9 * 0.6 * Fy * Aw * c;
      steps.push(`h/tw = ${fx(lw, 1)} > 2.24√(E/Fy) → φv = 0.90, kv = 5, Cv = ${fx(c, 3)} (507.2.1b)`);
    }
    steps.push(`φvVn = φv × 0.6Fy·d·tw·Cv = ${fx(kN(phiVn))} kN`);
  } else if (p.kind === "SHS") {
    const h = p.B! - 3 * p.t!, c = cv(h / p.t!, E, Fy), Aw = 2 * h * p.t!;
    phiVn = 0.9 * 0.6 * Fy * Aw * c;
    steps.push(`Aw = 2ht = 2 × ${fx(h)} × ${p.t} = ${fx(Aw, 0)} mm², h/t = ${fx(h / p.t!, 1)}, Cv = ${fx(c, 3)}; φvVn = 0.90 × 0.6 × ${Fy} × ${fx(Aw, 0)} × Cv = ${fx(kN(phiVn))} kN (507.5)`);
  } else {
    const l = p.D! / p.t!, Fcr = Math.min(0.6 * Fy, Math.max((1.6 * E) / (Math.sqrt(L / p.D!) * l ** 1.25), (0.78 * E) / l ** 1.5));
    phiVn = (0.9 * Fcr * p.A) / 2;
    steps.push(`Fcr = max(1.60E/(√(Lv/D)(D/t)^1.25), 0.78E/(D/t)^1.5) ≤ 0.6Fy = ${fx(Fcr)} MPa with Lv = L; φvVn = 0.90·Fcr·Ag/2 = ${fx(kN(phiVn))} kN (507.6)`);
  }
  return { phiVn, steps };
}

/** Cb by NSCP eq. 506.1-1 for the whole member (Lb = L), Rm = 1 (doubly symmetric) and not over 3.0 (p. 5-62);
 *  1.0 for a cantilever or a shorter Lb. */
export const CB_MAX = 3.0;
export function cbOf(d: Demand, whole: boolean, cantilever = false): number {
  if (!whole || cantilever) return 1;
  const [A, Bq, C] = d.Mq, Mmax = d.M;
  return Mmax > 1e-9 ? Math.min(CB_MAX, (12.5 * Mmax) / (2.5 * Mmax + 3 * A + 4 * Bq + 3 * C)) : 1;
}

/** Direct Analysis Method (NSCP Appendix A-7): forces come from a second-order analysis with notional loads and reduced
 *  stiffness, so K = 1 in the plane of the frame (A-7.1) and Pe1 of B1 uses EI* = 0.8τbEI (A-7.3, 503.2.1.2). */
export type DamOpt = { tau: number };

/** One member, one combination: every check, the B1 amplifier and the 508.1 interaction. */
export function checkSteel(p: SteelProps, len: Lengths, d: Demand, dam?: DamOpt): SteelCheck {
  const { E, Fy, Fu, A } = p, steps: string[] = [], warn: string[] = [];
  const kNm = (v: number) => kN(v, 1e6);
  if (p.tnom) steps.push(`Design wall t = 0.93 × ${fx(p.tnom, 1)} = ${fx(p.t!, 3)} mm (ERW, NSCP 503.1); the properties below use it`);
  steps.push(`${p.name} (${p.grade}): A = ${fx(A, 0)} mm², Ix = ${fx(p.Ix / 1e6, 2)}×10⁶ mm⁴, Zx = ${fx(p.Zx / 1e3, 1)}×10³ mm³, rx = ${fx(p.rx)} mm, ry = ${fx(p.ry)} mm; Fy = ${Fy}, Fu = ${Fu}, E = ${E} MPa`);
  steps.push(`Combination ${d.combo}: Nt = ${fx(kN(d.Nt))} kN, Nc = ${fx(kN(d.Nc))} kN, |M| max = ${fx(kNm(d.M), 2)} kN·m, |V| max = ${fx(kN(d.V))} kN`);
  // tension (504.2), Ae = 0.85Ag as in the Truss Builder
  const ty = 0.9 * Fy * A, tr = 0.75 * Fu * 0.85 * A, phiPt = Math.min(ty, tr);
  steps.push(`Tension (504.2): yielding 0.90FyAg = ${fx(kN(ty))} kN; rupture 0.75Fu·Ae with Ae = 0.85Ag = ${fx(kN(tr))} kN → φtPn = ${fx(kN(phiPt))} kN`);
  // compression
  const kx = dam ? 1 : len.kx;
  steps.push(dam
    ? `Compression (505.3, 505.7): Direct Analysis Method, K = 1 in the plane of the frame (A-7.1): KxLx = ${fx(len.L, 0)} mm, KyLy = ${fx(len.Ly, 0)} mm`
    : `Compression (505.3, 505.7): KxLx = ${fx(len.kx, 2)} × ${fx(len.L, 0)} = ${fx(len.kx * len.L, 0)} mm, KyLy = ${fx(len.Ly, 0)} mm`);
  if (dam && Math.abs(len.kx - 1) > 1e-9) warn.push(`K in plane ${fx(len.kx, 2)} was not used: the Direct Analysis Method takes K = 1 (NSCP A-7.1)`);
  const c = compression(p, kx * len.L, len.Ly);
  steps.push(...c.steps); warn.push(...c.warn);
  if (d.Nt > 0 && d.Nc === 0 && Math.max(len.L, len.Ly) / Math.min(p.rx, p.ry) > 300) warn.push("L/r is over 300, the recommended limit for tension members");
  // flexure
  const whole = len.Lb >= len.L - 1e-6;
  const Cb = len.Cb ?? cbOf(d, whole, len.cantilever);
  steps.push(p.kind === "W"
    ? `Flexure (506.2, 506.3): Lb = ${fx(len.Lb, 0)} mm; Cb = ${len.Cb != null ? `${fx(Cb, 2)} (given)` : !whole ? "1.00 (Lb shorter than the member)" : len.cantilever ? "1.00 (cantilever with a free end, 506.1)" : `12.5Mmax/(2.5Mmax + 3MA + 4MB + 3MC) = 12.5 × ${fx(kNm(d.M), 2)}/(2.5 × ${fx(kNm(d.M), 2)} + 3 × ${fx(kNm(d.Mq[0]), 2)} + 4 × ${fx(kNm(d.Mq[1]), 2)} + 3 × ${fx(kNm(d.Mq[2]), 2)}) = ${fx(Cb, 2)}${Cb >= CB_MAX - 1e-12 && len.Cb == null ? " (≤ 3.0, eq. 506.1-1)" : ""}`}`
    : `Flexure (${p.kind === "SHS" ? "506.7" : "506.8"})`);
  const fl = flexure(p, len.Lb, Cb);
  steps.push(...fl.steps); warn.push(...fl.warn);
  // shear
  const sh = shear(p, len.L);
  steps.push(`Shear: ${sh.steps.join("; ")}`);
  // combined, 508.1; B1 by 503.2.1.2 (eq. 503.2-2, Cm 503.2-4, Pe1 503.2-5)
  const EIs = dam ? 0.8 * dam.tau * E * p.Ix : E * p.Ix;
  const Pe1 = (Math.PI ** 2 * EIs) / (kx * len.L) ** 2;
  let B1 = 1, Cm = 1, interT = 0, interC = 0;
  if (d.Nc > 0) {
    const [M1, M2] = Math.abs(d.Ma) <= Math.abs(d.Mb) ? [d.Ma, d.Mb] : [d.Mb, d.Ma];
    const rev = M1 * M2 < 0; // opposite signs in the sagging convention = reverse curvature
    Cm = d.transverse || Math.abs(M2) < 1e-9 ? 1 : 0.6 - 0.4 * (rev ? 1 : -1) * Math.abs(M1 / M2);
    B1 = d.Nc >= Pe1 ? Infinity : Math.max(1, Cm / (1 - d.Nc / Pe1));
    steps.push(`B1 (503.2.1.2, eq. 503.2-2): Pe1 = ${dam ? `π²EI*/L², EI* = 0.8τbEIx with τb = ${fx(dam.tau, 3)} (A-7.3),` : "π²EIx/(KxLx)² ="} ${fx(kN(Pe1))} kN; Cm = ${d.transverse ? "1.0 (loads between the ends)" : `0.6 − 0.4(M1/M2) = ${fx(Cm, 3)}`}; B1 = Cm/(1 − Pr/Pe1) ≥ 1 = ${fx(B1, 3)}`);
    const Mr = B1 * d.M, pr = d.Nc / c.phiPn;
    interC = pr >= 0.2 ? pr + (8 / 9) * (Mr / fl.phiMn) : pr / 2 + Mr / fl.phiMn;
    steps.push(`Compression and bending (508.1.1, eq. 508.1-1${pr >= 0.2 ? "a" : "b"}): Pr/Pc = ${fx(kN(d.Nc))}/${fx(kN(c.phiPn))} = ${fx(pr, 3)}; Mr = B1·M = ${fx(kNm(Mr), 2)} kN·m; ${pr >= 0.2 ? "Pr/Pc + 8/9·Mr/Mc" : "Pr/2Pc + Mr/Mc"} = ${fx(interC, 3)}`);
  }
  if (d.Nt > 0) {
    const pr = d.Nt / phiPt;
    interT = pr >= 0.2 ? pr + (8 / 9) * (d.M / fl.phiMn) : pr / 2 + d.M / fl.phiMn;
    steps.push(`Tension and bending (508.1.2, eq. 508.1-1${pr >= 0.2 ? "a" : "b"}): Pr/Pc = ${fx(pr, 3)}; ${pr >= 0.2 ? "Pr/Pc + 8/9·Mr/Mc" : "Pr/2Pc + Mr/Mc"} = ${fx(interT, 3)}`);
  }
  const parts: Part[] = [
    { key: "tension", label: "Tension", clause: "504.2", demand: kN(d.Nt), cap: kN(phiPt), unit: "kN", ratio: d.Nt / phiPt },
    { key: "compression", label: "Compression", clause: "505.3, 505.7", demand: kN(d.Nc), cap: kN(c.phiPn), unit: "kN", ratio: d.Nc / c.phiPn },
    { key: "flexure", label: "Bending", clause: p.kind === "W" ? "506.2, 506.3" : p.kind === "SHS" ? "506.7" : "506.8", demand: kNm(d.M), cap: kNm(fl.phiMn), unit: "kN·m", ratio: d.M / fl.phiMn },
    { key: "shear", label: "Shear", clause: p.kind === "W" ? "507.2" : p.kind === "SHS" ? "507.5" : "507.6", demand: kN(d.V), cap: kN(sh.phiVn), unit: "kN", ratio: d.V / sh.phiVn },
    { key: "combined", label: "Axial and bending", clause: "508.1", demand: 0, cap: 0, unit: "", ratio: Math.max(interC, interT) },
  ];
  const top = parts.reduce((a, b) => (b.ratio > a.ratio ? b : a));
  steps.push(`Ratio = ${fx(top.ratio, 3)} (${top.label.toLowerCase()}, ${top.clause}) ${top.ratio <= 1 ? "≤ 1.00: OK" : "> 1.00: NOT OK"}`);
  return { ratio: top.ratio, governs: top.key, combo: d.combo, parts, steps, warn, phiPt, phiPc: c.phiPn, phiMn: fl.phiMn, phiVn: sh.phiVn, Cb, B1 };
}

/** Members that end at a node nothing else holds (no support, no other member): cantilevers for Cb. */
export function freeEnds(model: { members: { id: string; a: string; b: string }[]; supports: { node: string }[] }): Set<string> {
  const deg = new Map<string, number>();
  for (const m of model.members) for (const n of [m.a, m.b]) deg.set(n, (deg.get(n) ?? 0) + 1);
  const sup = new Set(model.supports.map((s) => s.node));
  return new Set(model.members.filter((m) => [m.a, m.b].some((n) => deg.get(n) === 1 && !sup.has(n))).map((m) => m.id));
}
