// v2.21.0 (SA-08) steel member checks: npx tsx scripts/sa-steel-check.ts must print ALL PASS.
// 1. AISC Design Examples (v14/v15, kips and inches, tabulated properties) as printed.
// 2. The Truss Builder's own AISC check gives the same tension and compression strength for every tube and pipe.
// 3. The portal example: every member checked over every LRFD combination and the governing one is the largest; writes /tmp/sa-steel.json for scripts/sa-steel-check.py (independent Python recalculation).
import { writeFileSync } from "node:fs";
import { checkSteel, chsProps, shsProps, steelProps, type Demand, type SteelProps } from "../lib/sa/steel";
import { steelChecks } from "../lib/sa/design";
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

console.log("2. Same tension and compression strength as the Truss Builder (AISC), K = 1");
let n2 = 0, worst2 = 0;
for (const s of SECTIONS.filter((x) => x.family === "SHS" || x.family === "CHS")) {
  const p = steelProps(s.key)!;
  for (const Lm of [0.5, 1.5, 3, 4.5, 6]) {
    const len = { L: Lm * 1000, kx: 1, Ly: Lm * 1000, Lb: Lm * 1000 }, c = checkSteel(p, len, zero());
    const tc = checkAISC(s, Lm, -10).phiPn * 1000, tt = checkAISC(s, Lm, 10).phiPn * 1000;
    worst2 = Math.max(worst2, Math.abs(c.phiPc - tc) / tc, Math.abs(c.phiPt - tt) / tt); n2++;
  }
}
const good2 = worst2 < 1e-9; if (!good2) fails++;
console.log(`${good2 ? "ok  " : "FAIL"} ${n2} section and length pairs, worst difference ${worst2.toExponential(2)}`);
const shs = shsProps("x", 100, 5, 315, 400, ""), sP = steelProps("SHS100x5")!;
ok("SHS 100×100×5 area from the Truss Builder catalogue", sP.A, shs.A, 1e-12);
ok("Pipe 3\" area from the Truss Builder catalogue", steelProps("CHS88.9x5.5")!.A, chsProps("x", 88.9, 5.5, 290, 400, "").A, 1e-12);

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
  const runs = solveCombos(m, combosFor(m, m.design).filter((c) => c.method === "LRFD"));
  const des = steelChecks(m, runs)!;
  for (const d of des) {
    const top = Math.max(...d.all.map((c) => c.ratio)), good = d.best!.ratio === top && d.all.length === runs.length;
    if (!good) fails++;
    console.log(`${good ? "ok  " : "FAIL"} ${d.id} ${d.props!.name}: governs ${d.best!.combo}, ${d.best!.governs}, ratio ${d.best!.ratio.toFixed(3)} (${d.all.length} combinations)${d.best!.warn.length ? ` · ${d.best!.warn.join("; ")}` : ""}`);
  }
  dump.push(...des.map((d) => ({
    model: label, id: d.id, p: d.props, len: d.len,
    all: d.all.map((c, i) => ({ combo: c.combo, ratio: c.ratio, parts: Object.fromEntries(c.parts.map((x) => [x.key, x.ratio])),
      demand: (() => { const r = runs[i].res; if (!r.ok) return null; const mf = r.members[d.id]; return { end: mf.end, L: mf.L, loads: mf.loads }; })() })),
  })));
}
// the mixed model must reach the branches it was built for
{
  const runs = solveCombos(mix, combosFor(mix, mix.design).filter((c) => c.method === "LRFD")), des = steelChecks(mix, runs)!;
  const steps = (id: string) => des.find((d) => d.id === id)!.all.map((c) => c.steps.join(" | ")).join(" || ");
  const has = (name: string, id: string, txt: string) => { const g = steps(id).includes(txt); if (!g) fails++; console.log(`${g ? "ok  " : "FAIL"} ${name}`); };
  has("W16x31 web slender in compression (E7.2)", "AB", ": slender. With f = Fcr");
  has("W16x31 Qa < 1", "AB", "Qa = Aeff/Ag");
  has("W8x31 A572 flange noncompact in bending (F3)", "BC", "noncompact flange");
  has("Cantilever CE uses Cb = 1.00", "CE", "cantilever with a free end");
  has("BC Lb shorter than the member uses Cb = 1.00", "BC", "Lb shorter than the member");
}
writeFileSync("/tmp/sa-steel.json", JSON.stringify(dump));
console.log(fails ? `${fails} FAILED` : "ALL PASS");
process.exit(fails ? 1 : 0);
