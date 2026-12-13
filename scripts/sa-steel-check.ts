// v2.21.0 (SA-08) steel member checks: npx tsx scripts/sa-steel-check.ts must print ALL PASS.
// 1. AISC Design Examples (v14/v15, kips and inches, tabulated properties) as printed.
// 2. The Truss Builder's own AISC check gives the same tension and compression strength for every tube and pipe, once its
//    area and r are worked out with the design wall 0.93t (v3.4.0, NSCP 503.1, p. 5-43).
// 3. The portal example: every member checked over every LRFD combination of the Direct Analysis Method and the governing
//    one is the largest; writes /tmp/sa-steel.json for scripts/sa-steel-check.py (independent Python recalculation).
// 4. v3.4.0 SE audit fixes: Cb ≤ 3.0 (506.1-1), Seff of a slender tube flange (506.7-3/-4), notional loads and τb of the
//    Direct Analysis Method (Appendix A-7), K = 1 and Pe1 from 0.8τbEI.
import { writeFileSync } from "node:fs";
import { checkSteel, chsProps, shsProps, steelProps, type Demand, type SteelProps } from "../lib/sa/steel";
import { steelChecks } from "../lib/sa/design";
import { cbOf, CB_MAX, shsSeff } from "../lib/sa/steel";
import { damModel, damRuns, gravityAtNodes, isGravityOnly, NOTIONAL, steelChecksDam, tauB, withNotional } from "../lib/sa/stability";
import { analyse } from "../lib/sa";
import { toEngine } from "../lib/sa/ui";
import { HSS_TDES } from "../lib/sa/library";
import { combosFor, solveCombos } from "../lib/sa/combos";
import { example, type UModel } from "../lib/sa/ui";
import { memberProps, sectionBy } from "../lib/sa/library";
import { checkAISC } from "../lib/truss";
import { SECTIONS } from "../lib/truss/sections";

let fails = 0;
const ok = (name: string, got: number, want: number, tol = 0.005) => {
  const good = Math.abs(got - want) <= tol * Math.abs(want);
  if (!good) fails++;
  console.log(`${good ? "ok  " : "FAIL"} ${name}: ${got.toFixed(3)} vs ${want} (${(((got - want) / want) * 100).toFixed(2)}%)`);
};
const zero = (combo = "test"): Demand => ({ combo, Nt: 0, Nc: 0, M: 0, V: 0, Ma: 0, Mb: 0, Mq: [0, 0, 0], transverse: false });
// AISC Manual tabulated properties (kips, in, ksi). Unused ones are left out by the check being tested.
const W = (o: Partial<SteelProps>): SteelProps => ({ kind: "W", name: "", grade: "A992", E: 29000, Fy: 50, Fu: 65, A: 0, Ix: 0, Iy: 0, rx: 1, ry: 1, Sx: 1, Zx: 1, J: 1, ho: 1, rts: 1, ...o });

console.log("1. AISC Design Examples");
const w14 = W({ name: "W14x132", A: 38.8, rx: 6.28, ry: 3.76, d: 14.7, bf: 14.7, tf: 1.03, tw: 0.645, h: 17.7 * 0.645, Ix: 1530, Sx: 209, Zx: 234, J: 12.3, ho: 13.7, rts: 4.23 });
ok("E.1A W14x132, KL = 30 ft: φcPn (kips), Manual Table 4-1a", checkSteel(w14, { L: 360, kx: 1, Ly: 360, Lb: 360 }, zero()).phiPc, 893);
const w18 = W({ name: "W18x50", A: 14.7, d: 18.0, bf: 7.50, tf: 0.570, tw: 0.355, h: 45.2 * 0.355, Ix: 800, Sx: 88.9, Zx: 101, rx: 7.38, ry: 1.65, J: 1.24, ho: 17.4, rts: 1.98 });
ok("F.1-1A W18x50 braced: φbMn (kip-ft)", checkSteel(w18, { L: 420, kx: 1, Ly: 420, Lb: 1, Cb: 1 }, zero()).phiMn / 12, 379);
ok("F.1-2B W18x50, Lb = 11.67 ft, Cb = 1.01: Mn (kip-ft)", checkSteel(w18, { L: 420, kx: 1, Ly: 140, Lb: 140, Cb: 1.01 }, zero()).phiMn / 0.9 / 12, 339);
const w24 = W({ name: "W24x62", d: 23.7, tw: 0.430, h: 50.1 * 0.430, A: 18.2, bf: 7.04, tf: 0.590 });
ok("G.1A W24x62: φvVn (kips)", checkSteel(w24, { L: 240, kx: 1, Ly: 240, Lb: 240 }, zero()).phiVn, 306);
// combined H1-1 by hand: Pr/Pc = 0.5, Mr/Mc = 0.45 → 0.5 + 8/9 × 0.45 = 0.9; and Pr/Pc = 0.1, Mr/Mc = 0.6 → 0.05 + 0.6 = 0.65
{
  const p = steelProps("W10x33")!, len = { L: 3000, kx: 1, Ly: 3000, Lb: 3000, Cb: 1 }, base = checkSteel(p, len, zero());
  const d1 = { ...zero(), Nt: 0.5 * base.phiPt, M: 0.45 * base.phiMn, Mq: [1, 1, 1] as [number, number, number] };
  ok("H1-1a by hand (tension)", checkSteel(p, len, d1).parts.find((x) => x.key === "combined")!.ratio, 0.9, 1e-9);
  const d2 = { ...zero(), Nt: 0.1 * base.phiPt, M: 0.6 * base.phiMn };
  ok("H1-1b by hand (tension)", checkSteel(p, len, d2).parts.find((x) => x.key === "combined")!.ratio, 0.65, 1e-9);
}

console.log("2. Same tension and compression strength as the Truss Builder (AISC), K = 1, design wall 0.93t");
let n2 = 0, worst2 = 0;
for (const s0 of SECTIONS.filter((x) => x.family === "SHS" || x.family === "CHS")) {
  const p = steelProps(s0.key)!, s = { ...s0, A: p.A, rmin: p.rx };
  for (const Lm of [0.5, 1.5, 3, 4.5, 6]) {
    const len = { L: Lm * 1000, kx: 1, Ly: Lm * 1000, Lb: Lm * 1000 }, c = checkSteel(p, len, zero());
    const tc = checkAISC(s, Lm, -10).phiPn * 1000, tt = checkAISC(s, Lm, 10).phiPn * 1000;
    worst2 = Math.max(worst2, Math.abs(c.phiPc - tc) / tc, Math.abs(c.phiPt - tt) / tt); n2++;
  }
}
const good2 = worst2 < 1e-9; if (!good2) fails++;
console.log(`${good2 ? "ok  " : "FAIL"} ${n2} section and length pairs, worst difference ${worst2.toExponential(2)}`);
const shs = shsProps("x", 100, 0.93 * 5, 315, 400, ""), sP = steelProps("SHS100x5")!;
ok("SHS 100×100×5 design wall t = 0.93 × 5 (NSCP 503.1)", sP.t!, 4.65, 1e-12);
ok("SHS 100×100×5 nominal wall kept", sP.tnom!, 5, 1e-12);
ok("SHS 100×100×5 area with the design wall", sP.A, shs.A, 1e-12);
ok("SHS 100×100×5 area by hand: 100² − (100 − 2 × 4.65)²", sP.A, 100 * 100 - (100 - 9.3) ** 2, 1e-12);
ok("Pipe 3\" area with the design wall", steelProps("CHS88.9x5.5")!.A, chsProps("x", 88.9, 0.93 * 5.5, 290, 400, "").A, 1e-12);
ok("HSS_TDES = 0.93", HSS_TDES, 0.93, 1e-12);
{
  const steps = checkSteel(sP, { L: 3000, kx: 1, Ly: 3000, Lb: 3000 }, zero()).steps.join(" | "), g = steps.includes("Design wall t = 0.93 × 5.0 = 4.650 mm");
  if (!g) fails++; console.log(`${g ? "ok  " : "FAIL"} design wall shown in the steps`);
}

// A second model that reaches the other branches: A572 Gr 50 (W8x31 flange noncompact in bending), a W16x31 column with a
// slender web in compression, K and brace lengths set, a cantilever (Cb = 1), and a square tube and a pipe in bending.
const P = (k: string) => memberProps(sectionBy(k)!);
const mix: UModel = {
  nodes: [{ id: "A", x: 0, y: 0 }, { id: "B", x: 0, y: 5 }, { id: "C", x: 7, y: 5 }, { id: "D", x: 7, y: 0 }, { id: "E", x: 9, y: 5 }, { id: "F", x: 3.5, y: 7 }],
  members: [
    { id: "AB", a: "A", b: "B", ...P("W16x31"), ra: false, rb: false, kx: 1.2, ly: 2.5 },
    { id: "BC", a: "B", b: "C", ...P("W8x31"), ra: false, rb: false, lb: 3.5 },
    { id: "DC", a: "D", b: "C", ...P("W14x30"), ra: false, rb: false },
    { id: "CE", a: "C", b: "E", ...P("W6x9"), ra: false, rb: false },
    { id: "BF", a: "B", b: "F", ...P("SHS100x5"), ra: false, rb: false },
    { id: "FC", a: "F", b: "C", ...P("CHS88.9x5.5"), ra: false, rb: false },
  ],
  supports: [{ node: "A", kind: "fixed" }, { node: "D", kind: "pin" }],
  loads: [{ key: "L1", node: "B", Fx: 20, Fy: -150, Mz: 0, lc: "W" }, { key: "L2", node: "E", Fx: 0, Fy: -12, Mz: 0, lc: "L" }],
  mloads: [
    { key: "W1", member: "BC", kind: "dist", dir: "gY", w1: -12, w2: -12, from: 0, to: null },
    { key: "W2", member: "BC", kind: "dist", dir: "gY", w1: -6, w2: -10, from: 1, to: 6, lc: "L" },
    { key: "W3", member: "BF", kind: "point", dir: "ly", P: -8, at: 1.5 },
    { key: "W4", member: "FC", kind: "dist", dir: "gY", w1: -3, w2: -3, from: 0, to: null, lc: "Lr" },
    { key: "W5", member: "AB", kind: "dist", dir: "ly", w1: -3, w2: -3, from: 0, to: null, lc: "W" },
  ],
  selfWeight: true, design: { f1: 0.5, reverse: true, wGrade: "A572-50" },
};
const dump: unknown[] = [];
for (const [label, m] of [["Portal frame example", example("portal-combos")], ["Mixed frame (A572 Gr 50, tubes, cantilever)", mix]] as const) {
  console.log(`3. ${label}, every LRFD combination`);
  const { runs, checks } = steelChecksDam(m, combosFor(m, m.design).filter((c) => c.method === "LRFD"));
  const des = checks!;
  for (const d of des) {
    const top = Math.max(...d.all.map((c) => c.ratio)), good = d.best!.ratio === top && d.all.length === runs.length;
    if (!good) fails++;
    console.log(`${good ? "ok  " : "FAIL"} ${d.id} ${d.props!.name}: governs ${d.best!.combo}, ${d.best!.governs}, ratio ${d.best!.ratio.toFixed(3)} (${d.all.length} combinations)${d.best!.warn.length ? ` · ${d.best!.warn.join("; ")}` : ""}`);
  }
  dump.push(...des.map((d) => ({
    model: label, id: d.id, p: d.props, len: d.len,
    all: d.all.map((c, i) => ({ combo: c.combo, ratio: c.ratio, tau: runs[i].dam.tau[d.id] ?? 1, parts: Object.fromEntries(c.parts.map((x) => [x.key, x.ratio])),
      demand: (() => { const r = runs[i].res; if (!r.ok) return null; const mf = r.members[d.id]; return { end: mf.end, L: mf.L, loads: mf.loads }; })() })),
  })));
}
// the mixed model must reach the branches it was built for
{
  const des = steelChecksDam(mix, combosFor(mix, mix.design).filter((c) => c.method === "LRFD")).checks!;
  const steps = (id: string) => des.find((d) => d.id === id)!.all.map((c) => c.steps.join(" | ")).join(" || ");
  const has = (name: string, id: string, txt: string) => { const g = steps(id).includes(txt); if (!g) fails++; console.log(`${g ? "ok  " : "FAIL"} ${name}`); };
  has("W16x31 web slender in compression (505.7.2)", "AB", ": slender. With f = Fcr");
  has("W16x31 Qa < 1", "AB", "Qa = Aeff/Ag");
  has("W8x31 A572 flange noncompact in bending (506.3)", "BC", "noncompact flange");
  has("AB K = 1.2 not used under the Direct Analysis Method", "AB", "KxLx = 5000 mm");
  const warnAB = des.find((d) => d.id === "AB")!.best!.warn.some((w) => w.includes("K in plane 1.20 was not used")); if (!warnAB) fails++;
  console.log(`${warnAB ? "ok  " : "FAIL"} AB warns that its K = 1.2 was replaced by 1.0`);
  has("Pe1 from 0.8τbEI (A-7.3)", "AB", "EI* = 0.8τbEIx");
  has("Clauses cited by NSCP number (508.1.1)", "AB", "508.1.1, eq. 508.1-1");
  has("Cantilever CE uses Cb = 1.00", "CE", "cantilever with a free end");
  has("BC Lb shorter than the member uses Cb = 1.00", "BC", "Lb shorter than the member");
}

console.log("4. SE audit fixes (v3.4.0)");
// Cb ≤ 3.0: a member bent in reverse curvature with no moment at the quarter points gives 12.5/2.5 = 5 uncapped
{
  const d = { ...zero(), M: 100, Mq: [0, 0, 0] as [number, number, number] };
  ok("Cb capped at 3.0 (eq. 506.1-1, p. 5-62)", cbOf(d, true), 3.0, 1e-12);
  ok("CB_MAX = 3.0", CB_MAX, 3, 1e-12);
  ok("Cb uniform moment = 1.0", cbOf({ ...zero(), M: 100, Mq: [100, 100, 100] }, true), 1.0, 1e-12);
  ok("Cb simple span UDL = 1.136", cbOf({ ...zero(), M: 1, Mq: [0.75, 1, 0.75] }, true), 12.5 / 11, 1e-12);
}
// Seff of a slender tube flange (506.7-3, -4): 200×200×4 design wall, Fy 315; independent sum over four plates
const unit: unknown[] = [];
{
  const B = 200, t = 4, Fy = 315, p = shsProps("SHS 200×200×4", B, t, Fy, 400, "test"), rt = Math.sqrt(200000 / Fy);
  const b = B - 3 * t, l = b / t, be = 1.92 * t * rt * (1 - (0.38 / l) * rt);
  // plates: bottom flange B×t, two webs t×(B − 2t), top flange B×t less a hole (b − be) wide at its middle
  const plates = [[B * t, -(B - t) / 2, (B * t ** 3) / 12], [2 * t * (B - 2 * t), 0, (2 * t * (B - 2 * t) ** 3) / 12], [(B - (b - be)) * t, (B - t) / 2, ((B - (b - be)) * t ** 3) / 12]];
  const Ae = plates.reduce((a, q) => a + q[0], 0), y = plates.reduce((a, q) => a + q[0] * q[1], 0) / Ae;
  const Ie = plates.reduce((a, q) => a + q[2] + q[0] * (q[1] - y) ** 2, 0), Seff = Ie / Math.max(B / 2 - y, B / 2 + y);
  const se = shsSeff(B, t, be);
  ok("be by eq. 506.7-4 (hand)", se.be, be, 1e-12);
  ok("Ieff by summing plates", se.Ie, Ie, 1e-9);
  ok("Seff by summing plates", se.Seff, Seff, 1e-9);
  const c = checkSteel(p, { L: 3000, kx: 1, Ly: 3000, Lb: 3000, Cb: 1 }, zero());
  ok("φbMn = 0.9·Fy·Seff for a slender flange (506.7-3)", c.phiMn, 0.9 * Fy * Seff, 1e-9);
  const g = l > 1.4 * rt && c.steps.join(" ").includes("506.7-3") && !c.warn.some((w) => w.includes("0.8·Fy·S"));
  if (!g) fails++; console.log(`${g ? "ok  " : "FAIL"} slender flange branch reached, no more 0.8FyS stand-in`);
  ok("Seff < S (the lost width lowers the modulus)", se.Seff < p.Sx ? 1 : 0, 1, 1e-12);
  unit.push({ B, t, Fy, phiMn: c.phiMn });
}
// τb (A-7-2)
ok("τb at αPr/Py = 0.3 is 1.0", tauB(0.3, 1), 1, 1e-12);
ok("τb at αPr/Py = 0.5 is 1.0", tauB(0.5, 1), 1, 1e-12);
ok("τb at αPr/Py = 0.75 is 4 × 0.75 × 0.25 = 0.75", tauB(0.75, 1), 0.75, 1e-12);
// notional loads: Σ Yi = Σ vertical reactions, Σ Ni = 0.002 Σ Yi over the nodes that aren't supports
for (const [label, m] of [["portal", example("portal-combos")], ["mixed", mix]] as const) {
  const combos = combosFor(m, m.design).filter((c) => c.method === "LRFD"), c1 = combos.find(isGravityOnly)!;
  const e = toEngine(m, c1.f), g = gravityAtNodes(e), r = analyse(e);
  const sumY = Object.values(g).reduce((a, v) => a + v, 0), sumR = r.ok ? Object.values(r.reactions).reduce((a, v) => a + v.Ry, 0) : NaN;
  ok(`${label} ${c1.name}: Σ gravity at the nodes = Σ vertical reactions`, sumY, sumR, 1e-9);
  const sup = new Set(e.supports.map((s) => s.node)), above = Object.entries(g).filter(([id, v]) => v > 0 && !sup.has(id)).reduce((a, [, v]) => a + v, 0);
  const extra = withNotional(e, 1).loads.slice(e.loads.length), sumN = extra.reduce((a, l) => a + (l.Fx ?? 0), 0);
  ok(`${label} ${c1.name}: Σ Ni = 0.002 Σ Yi (A-7.3)`, sumN, NOTIONAL * above, 1e-12);
  const left = withNotional(e, -1).loads.slice(e.loads.length).reduce((a, l) => a + (l.Fx ?? 0), 0);
  ok(`${label} ${c1.name}: the −N run pushes the other way`, left, -NOTIONAL * above, 1e-12);
  const runs = damRuns(m, combos), nGrav = combos.filter(isGravityOnly).length;
  ok(`${label}: runs = LRFD combinations + one more per gravity-only combination`, runs.length, combos.length + nGrav, 1e-12);
  const names = runs.filter((x) => x.combo.name.endsWith("+N") || x.combo.name.endsWith("−N")).length;
  const gN = names >= 2 * nGrav; if (!gN) fails++; console.log(`${gN ? "ok  " : "FAIL"} ${label}: gravity-only runs named +N and −N`);
  const lat = runs.filter((x) => !isGravityOnly(x.combo));
  const gl = lat.every((x) => (x.dam.ratio > 1.5) === (x.dam.dir !== 0)); if (!gl) fails++;
  console.log(`${gl ? "ok  " : "FAIL"} ${label}: lateral combinations get notional loads only when the drift ratio is over 1.5 (ratios ${lat.map((x) => x.dam.ratio.toFixed(3)).join(", ")})`);
  // reduced stiffness: steel E × 0.8 and I × τb, A unchanged (so the self-weight is unchanged)
  const tau = Object.fromEntries(m.members.map((b) => [b.id, 0.6])), dm = damModel(m, tau);
  const stl = m.members.filter((b) => steelProps(b.sec, m.design?.wGrade ?? "A36"));
  const gs = stl.every((b) => { const x = dm.members.find((y) => y.id === b.id)!; return Math.abs(x.E - 0.8 * b.E) < 1e-9 && Math.abs(x.I - 0.6 * b.I) < 1e-12 && x.A === b.A; });
  if (!gs) fails++; console.log(`${gs ? "ok  " : "FAIL"} ${label}: steel members at 0.8EA and 0.8τbEI, A kept`);
}
// sway check by hand: a 4 m pinned-base flagpole (W10x33, fixed base) with P and H. Second-order base moment against
// the amplified first-order moment H·L/(1 − P/Pe), Pe = π²(0.8EI)/(2L)² (K = 2), within 3 %
{
  const sec = memberProps(sectionBy("W10x33")!);
  const m: UModel = { nodes: [{ id: "A", x: 0, y: 0 }, { id: "B", x: 0, y: 4 }], members: [{ id: "AB", a: "A", b: "B", ...sec, ra: false, rb: false }],
    supports: [{ node: "A", kind: "fixed" }], loads: [{ key: "P", node: "B", Fx: 10, Fy: -400, Mz: 0, lc: "W" }], mloads: [], selfWeight: false };
  const combos = combosFor(m).filter((c) => c.method === "LRFD");
  const runs = damRuns(m, combos), run = runs.find((r) => r.combo.f.W && !r.combo.f.E && r.dam.dir !== 0) ?? runs.find((r) => r.combo.f.W)!;
  const res = run.res; if (!res.ok) { fails++; console.log("FAIL flagpole didn't solve"); }
  else {
    const P = 400e3 * run.combo.f.W!, H = 10e3 * run.combo.f.W! + (run.dam.dir ? run.dam.N * run.dam.dir : 0);
    const tau = run.dam.tau.AB, EI = 0.8 * tau * 200000 * sec.I * 1e6, Pe = (Math.PI ** 2 * EI) / (2 * 4000) ** 2;
    const want = (H * 4000) / (1 - P / Pe), got = Math.abs(res.members.AB.end[2]);
    ok(`flagpole base moment by P-Δ vs H·L/(1 − P/Pe) (run ${run.combo.name}, τb ${tau.toFixed(3)})`, got, want, 0.03);
  }
}
writeFileSync("/tmp/sa-steel-unit.json", JSON.stringify(unit));
writeFileSync("/tmp/sa-steel.json", JSON.stringify(dump));
console.log(fails ? `${fails} FAILED` : "ALL PASS");
process.exit(fails ? 1 : 0);
