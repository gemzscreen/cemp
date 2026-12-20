// v3.20.0 (SA-31): RC design in 3D (lib/sa/rc3d.ts). npx tsx scripts/sa-3d-rc-check.ts must print ALL PASS.
// 1. The 2D RC frame built in 3D (from2d): every RC beam and column gets the same bars and the same governing ratio as
//    the 2D page (rcChecks, colChecks), because My = 0 and the 3D checks then reduce to the 2D ones.
// 2. Torsion threshold by hand (422.7.1): 300 × 500, f'c 28, Nu = 0.
// 3. Turned section: a square column with the same bars both ways has the same P-M ratio for Mz alone and My alone.
// 4. Biaxial: the ratio is above each uniaxial ratio, falls back towards the uniaxial one as My → 0 (Bresler branch and
//    straight-line branch), and Bresler gives 1/φPni = 1/φPnx + 1/φPny − 1/φPo exactly.
// 5. The 3D RC building example: every beam and column designed, columns bending both ways, ρg ≥ 1 %, all ratios ≤ 1,
//    bars set on a member are kept, and a column made a beam by role is designed as a beam.
// 6. Bars set on members come back through a 3D save.
import { combosFor, solveCombos } from "@/lib/sa/combos";
import { colChecks, rcChecks, rcRole } from "@/lib/sa/design";
import { combos3, from2d, solveCombos3 } from "@/lib/sa/design3d";
import { EXAMPLES_3D } from "@/lib/sa/examples3d";
import { biaxialRatio, rcChecks3, rcRole3, torsionThreshold, turned, turnedBars } from "@/lib/sa/rc3d";
import { rcOf } from "@/lib/sa/rc";
import { detailing, layers, pmRatio, type ColBarsFull } from "@/lib/sa/rccol";
import { parse3, stored3 } from "@/lib/sa/store3d";
import { example } from "@/lib/sa/ui";

let fails = 0;
const ok = (c: boolean, msg: string) => { console.log(`${c ? "ok  " : "FAIL"} ${msg}`); if (!c) fails++; };
const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// 1. 2D frame in 3D
{
  const m = example("rc-two-storey");
  const runs = solveCombos(m, combosFor(m).filter((c) => c.method === "LRFD"));
  const b2 = rcChecks(m, runs)!, c2 = colChecks(m, runs)!;
  const m3 = from2d(m).model, role = Object.fromEntries(m.members.filter((b) => rcOf(b.sec)).map((b) => [b.id, rcRole(m, b.id)]));
  const d3 = rcChecks3(m3, solveCombos3(m3, combos3(m3)), false, role)!;
  ok(b2.length > 0 && b2.length === d3.beams.length, `1 the same RC beams in 2D and 3D (${b2.length})`);
  ok(c2.length > 0 && c2.length === d3.cols.length, `1 the same RC columns in 2D and 3D (${c2.length})`);
  for (const b of b2) {
    const q = d3.beams.find((x) => x.id === b.id);
    ok(!!q && same(q.bars, b.bars) && near(q.best.ratio, b.best.ratio, 1e-6) && q.best.combo === b.best.combo, `1 beam ${b.id}: bars ${b.bars.nb}T${b.bars.db} / ${b.bars.nt}T${b.bars.dt}, stirrups at ${b.bars.s}, ratio ${b.best.ratio.toFixed(4)} (${b.best.combo}) in both`);
  }
  for (const c of c2) {
    const q = d3.cols.find((x) => x.id === c.id);
    ok(!!q && same(q.bars, c.bars) && near(q.best.ratio, c.best.ratio, 1e-6) && q.best.combo === c.best.combo && q.best.method === "uniaxial-z", `1 column ${c.id}: ${2 * c.bars.nf + 2 * c.bars.ns}T${c.bars.db}, ties at ${c.bars.s}, ratio ${c.best.ratio.toFixed(4)} (${c.best.combo}) in both, uniaxial in 3D`);
  }
}
// 2. torsion threshold
{
  const t = torsionThreshold({ key: "RC300x500-28", b: 300, h: 500, fc: 28 });
  const want = 0.083 * Math.sqrt(28) * (150000 ** 2) / 1600;
  ok(near(t.Tth, want) && near(t.Tth / 1e6, 6.176, 1e-3) && near(t.phiTth, 0.75 * want), `2 Tth = 0.083√28 × 150000²/1600 = ${(t.Tth / 1e6).toFixed(3)} kN·m, φTth = ${(t.phiTth / 1e6).toFixed(3)} kN·m`);
  const tc = torsionThreshold({ key: "", b: 300, h: 500, fc: 28 }, 500e3);
  ok(near(tc.Tth, want * Math.sqrt(1 + 500e3 / (0.33 * 150000 * Math.sqrt(28)))), "2 with 500 kN compression the threshold grows by √(1 + Nu/(0.33Ag√f'c))");
}
// 3 and 4. turned section, biaxial
{
  const s = rcOf("RC400x400-28")!, x: ColBarsFull = { nf: 3, ns: 1, db: 20, ds: 10, s: 150 };
  ok(same(turnedBars(x), x) && same(turned(s), s), "3 a square section with 3 per face and 1 per side looks the same from both axes");
  const P = 1200e3, M = 120e6;
  const rz = biaxialRatio(s, x, M, 0, P), ry = biaxialRatio(s, x, 0, M, P), r2d = pmRatio(s, layers(s, x), M, P).ratio;
  ok(rz.method === "uniaxial-z" && ry.method === "uniaxial-y" && near(rz.ratio, ry.ratio, 1e-9) && near(rz.ratio, r2d, 1e-9), `3 Mz alone, My alone and the 2D check all give ${rz.ratio.toFixed(4)}`);
  const xr: ColBarsFull = { nf: 4, ns: 0, db: 20, ds: 10, s: 150 }, sr = rcOf("RC300x600-28")!;
  const tY = biaxialRatio(sr, xr, 0, 60e6, P), byHand = pmRatio(turned(sr), layers(turned(sr), turnedBars(xr)), 60e6, P).ratio;
  ok(near(tY.ratio, byHand, 1e-9) && same(turnedBars(xr), { ...xr, nf: 2, ns: 2 }), `3 300 × 600 with 4 per face: about y it is 600 wide, 300 deep with 2 per face and 2 per side (ratio ${tY.ratio.toFixed(4)})`);
  const bi = biaxialRatio(s, x, M, M, P);
  ok(bi.method === "bresler" && bi.ratio > rz.ratio && near(bi.ratio, bi.rz + bi.ry - bi.r0!, 1e-12), `4 Pu = 1200 kN ≥ 0.1f'cAg: Bresler, ${bi.ratio.toFixed(4)} = ${bi.rz.toFixed(4)} + ${bi.ry.toFixed(4)} − ${bi.r0!.toFixed(4)}, above the uniaxial ${rz.ratio.toFixed(4)}`);
  const tiny = biaxialRatio(s, x, M, 1e-4 * M, P);
  ok(tiny.method === "bresler" && Math.abs(tiny.ratio - rz.ratio) < 2e-3, `4 Bresler with My = 0.0001 Mz is within 0.002 of the uniaxial ratio (${tiny.ratio.toFixed(4)})`);
  const Pl = 200e3, lo = biaxialRatio(s, x, M, M, Pl), loZ = biaxialRatio(s, x, M, 0, Pl);
  ok(lo.method === "linear" && near(lo.ratio, lo.rz + lo.ry, 1e-6) && lo.ratio > loZ.ratio, `4 Pu = 200 kN < 0.1f'cAg: straight line ${lo.rz.toFixed(4)} + ${lo.ry.toFixed(4)} = ${lo.ratio.toFixed(4)}, above uniaxial ${loZ.ratio.toFixed(4)}`);
  const loTiny = biaxialRatio(s, x, M, 1e-4 * M, Pl);
  ok(Math.abs(loTiny.ratio - loZ.ratio) < 2e-3, `4 the straight line with My → 0 is within 0.002 of the uniaxial check (${loTiny.ratio.toFixed(4)} vs ${loZ.ratio.toFixed(4)})`);
  const ten = biaxialRatio(s, x, 30e6, 30e6, -100e3);
  ok(ten.method === "linear" && Number.isFinite(ten.ratio) && ten.ratio > 0, `4 in tension the straight line is used (${ten.ratio.toFixed(4)})`);
}
// 5. RC building
{
  const m = EXAMPLES_3D.find((e) => e.key === "rc")!.model, runs = solveCombos3(m, combos3(m)), d = rcChecks3(m, runs)!;
  ok(d.beams.length === m.members.filter((b) => b.id.startsWith("B")).length && d.cols.length === m.members.filter((b) => b.id.startsWith("C")).length, `5 ${d.beams.length} beams and ${d.cols.length} columns designed`);
  ok(d.cols.every((c) => c.all.some((q) => q.method === "bresler" || q.method === "linear")), "5 every column bends both ways in some combination");
  ok(d.cols.every((c) => detailing(c.sec, c.bars).rho >= 0.01) && [...d.beams, ...d.cols].every((q) => q.best.ratio <= 1 + 1e-9), `5 every designed member passes: largest ratio ${Math.max(...[...d.beams, ...d.cols].map((q) => q.best.ratio)).toFixed(3)}, ρg ≥ 1 %`);
  ok(d.cols.every((c) => c.all.every((q) => q.parts.some((p) => p.key === "shear-z") && q.parts.some((p) => p.key === "torsion"))), "5 columns check Vy, Vz and the torsion threshold");
  const c0 = d.cols[0].id, b0 = d.beams[0].id;
  const set = { ...m, members: m.members.map((b) => (b.id === c0 ? { ...b, col: { nf: 4, ns: 2, db: 25 } } : b.id === b0 ? { ...b, rc: { nb: 4, db: 20 } } : b)) };
  const d2 = rcChecks3(set, solveCombos3(set, combos3(set)))!;
  const c2 = d2.cols.find((c) => c.id === c0)!, bb = d2.beams.find((b) => b.id === b0)!;
  ok(c2.bars.nf === 4 && c2.bars.ns === 2 && c2.bars.db === 25 && bb.bars.nb === 4 && bb.bars.db === 20, "5 bars set on a column (4 + 2 per side, 25 mm) and a beam (4T20 bottom) are kept");
  ok(rcRole3(m, c0) === "column" && !!rcChecks3(m, runs, false, { [c0]: "beam" })!.beams.find((b) => b.id === c0), "5 a column given the beam role is designed as a beam");
  ok(d.cols.every((c) => c.all.every((q) => q.steps.some((t) => t.startsWith("About z")) && q.steps.some((t) => t.startsWith("About y")))), "5 each column shows a magnifier about each axis (406.6.4)");
  // 6. save
  const back = parse3(JSON.parse(JSON.stringify(stored3(set))))!;
  const mb = back.members.find((b) => b.id === c0), mbb = back.members.find((b) => b.id === b0);
  ok(same(mb?.col, { nf: 4, ns: 2, db: 25 }) && same(mbb?.rc, { nb: 4, db: 20 }), "6 bars set on members come back through a 3D save");
  const bad = parse3(JSON.parse(JSON.stringify(stored3({ ...m, members: m.members.map((b, i) => (i === 0 ? { ...b, col: { nf: 9, db: 13, s: 5 } as never } : b)) }))))!;
  ok(bad.members[0].col === undefined, "6 bar values that aren't in the lists are dropped");
}
console.log(fails ? `${fails} FAILED` : "ALL PASS");
process.exit(fails ? 1 : 0);
