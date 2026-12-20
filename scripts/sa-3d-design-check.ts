// v3.2.0: checks the 3D load cases, combinations, envelopes and steel checks (SA-17).
// Run: npx tsx scripts/sa-3d-design-check.ts  (must print ALL PASS)
// 1) Every 2D built-in model the 3D engine can carry, built in 3D with from2d(), gives the same reactions, movements
//    and largest member forces as the 2D engine. The portal with dead, live and wind gives the same combinations, the same
//    answers for each, the same envelope and the same steel ratios (the acceptance test for SA-17).
// 2) A 3D combination equals the factored sum of its load cases solved one at a time.
// 3) Closed forms: the propped cantilever's sagging peak 9wL²/128 between stations, and W12x35 weak-axis values against
//    the AISC Manual (Zy = 11.5 in³), with the biaxial interaction worked by hand.
// 4) The steel building example: every combination solves, columns bend about both axes, every member passes.
import { analyse, analyse3, type SaOk, type Sa3Ok, type Sa3Model } from "@/lib/sa";
import { combosFor, envelope, solveCombos } from "@/lib/sa/combos";
import { steelChecks } from "@/lib/sa/design";
import { accTorsion3, checkSteel3, combos3, demandOf3, envelope3, factor3, from2d, member3Props, solveCombos3, steelChecks3 } from "@/lib/sa/design3d";
import { EXAMPLES_3D } from "@/lib/sa/examples3d";
import { steelProps } from "@/lib/sa/steel";
import { SA_CASES } from "@/lib/sa/cases";
import { EXAMPLES, example, fromEngine, toEngine } from "@/lib/sa/ui";

let fails = 0, worst = 0;
const ok = (c: boolean, m: string) => { if (!c) { console.log(`FAIL ${m}`); fails++; } else console.log(`ok   ${m}`); };
const near = (a: number, b: number, scale: number, tol = 1e-6) => { const e = Math.abs(a - b) / Math.max(scale, 1e-9); worst = Math.max(worst, e); return e <= tol; };
const big = (p: [number, number]) => Math.max(Math.abs(p[0]), Math.abs(p[1]));

/** Compare one 2D result with its 3D twin; returns the number of values that differ. */
function same(r2: SaOk, r3: Sa3Ok): number {
  let bad = 0;
  const F = Math.max(1, ...Object.values(r2.reactions).flatMap((r) => [Math.abs(r.Rx), Math.abs(r.Ry)]));
  const M = Math.max(1, ...Object.values(r2.members).map((m) => big(m.diagram.max.M)), ...Object.values(r2.reactions).map((r) => Math.abs(r.Mz)));
  const U = Math.max(1e-9, ...Object.values(r2.disp).flatMap((d) => [Math.abs(d.ux), Math.abs(d.uy)]));
  for (const [n, r] of Object.entries(r2.reactions)) {
    const q = r3.reactions[n];
    if (!q || !near(r.Rx, q.Fx, F) || !near(r.Ry, q.Fy, F) || !near(r.Mz, q.Mz, M)) bad++;
  }
  for (const [n, d] of Object.entries(r2.disp)) { const q = r3.disp[n]; if (!near(d.ux, q.ux, U) || !near(d.uy, q.uy, U)) bad++; }
  for (const [id, m] of Object.entries(r2.members)) {
    const q = r3.members[id], dg = m.diagram.max;
    // the 2D shear is dM/dx; the 3D Vy is the force on the cut face along +y, the opposite sign
    const vy: [number, number] = [-q.max.Vy[1], -q.max.Vy[0]];
    for (const [a, b, s] of [[dg.N, q.max.N, F], [dg.V, vy, F], [dg.M, q.max.Mz, M]] as const) if (!near(a[0], b[0], s) || !near(a[1], b[1], s)) bad++;
    if (big(q.max.My) > 1e-6 * M || big(q.max.Vz) > 1e-6 * F) bad++;
  }
  return bad;
}

// 1a) every 2D example the 3D engine can carry, all loads at 1.0
let carried = 0;
for (const e of EXAMPLES) {
  const m = example(e.id), t = from2d(m);
  if (t.unsupported.length) { console.log(`skip ${e.name}: ${t.unsupported.join("; ")}`); continue; }
  const r2 = analyse(toEngine(m)), r3 = analyse3(t.model);
  ok(r2.ok && r3.ok && same(r2, r3) === 0, `${e.name}: 2D and 3D give the same reactions, movements and member forces`);
  carried++;
}
ok(carried === EXAMPLES.length, `${carried} of ${EXAMPLES.length} built-in 2D models carried into 3D (v3.12.0: all, with hinges, point and partial loads and self-weight)`);
// the 2D validation cases (lib/sa/cases.ts) the same way
let vc = 0, vcSkip = 0;
for (const c of SA_CASES) {
  if (c.mechanism || c.inputError || c.model.supports.some((s) => Object.values(s).some((v) => typeof v === "number"))) continue; // springs aren't in the 2D editor model
  const m = fromEngine(c.model), t = from2d(m);
  if (t.unsupported.length) { vcSkip++; continue; }
  const r2 = analyse(toEngine(m)), r3 = analyse3(t.model);
  ok(r2.ok && r3.ok && same(r2, r3) === 0, `validation case ${c.id}: 2D and 3D agree`);
  vc++;
}
ok(vc >= 17 && vcSkip === 0, `${vc} 2D validation cases carried into 3D, none skipped (v3.12.0)`);

// 1b) the portal with dead, live and wind: combinations, each answer, envelope, steel ratios
const pm = example("portal-combos"), pt = from2d(pm);
const c2 = combosFor(pm), c3 = combos3(pt.model);
ok(c2.length === c3.length && c2.every((c, i) => c.name === c3[i].name && JSON.stringify(c.f) === JSON.stringify(c3[i].f)), `portal: the same ${c3.length} combinations (names and factors)`);
const runs2 = solveCombos(pm, c2), runs3 = solveCombos3(pt.model, c3);
let diff = 0;
runs2.forEach((r, i) => { const q = runs3[i].res; if (!r.res.ok || !q.ok) diff++; else diff += same(r.res, q); });
ok(diff === 0, `portal: every combination gives the same reactions, movements and member forces in 2D and 3D`);
const e2 = envelope(runs2)!, e3 = envelope3(runs3)!;
let envBad = 0;
for (const [id, m] of Object.entries(e2.members)) {
  const q = e3.members[id], s = Math.max(Math.abs(m.ext.Mmax.v), Math.abs(m.ext.Mmin.v), 1);
  if (!near(m.ext.Mmax.v, q.Mz.max.v, s) || m.ext.Mmax.by !== q.Mz.max.by || !near(m.ext.Mmin.v, q.Mz.min.v, s) || m.ext.Mmin.by !== q.Mz.min.by) envBad++;
  if (!near(m.ext.Nmax.v, q.N.max.v, 1e5) || !near(m.ext.Nmin.v, q.N.min.v, 1e5)) envBad++;
}
for (const [n, r] of Object.entries(e2.reactions)) {
  const q = e3.reactions[n];
  if (!near(r.Ry[0].v, q.Fy.min.v, 1e5) || !near(r.Ry[1].v, q.Fy.max.v, 1e5) || r.Ry[1].by !== q.Fy.max.by || !near(r.Mz[1].v, q.Mz.max.v, 1e8)) envBad++;
}
ok(envBad === 0, `portal: envelope extremes and the combinations that give them match`);
const s2 = steelChecks(pm, runs2)!, s3 = steelChecks3(pt.model, runs3)!;
let stBad = 0;
for (const d of s2) {
  const q = s3.find((x) => x.id === d.id)!;
  if (!d.best || !q.best || !near(d.best.ratio, q.best.ratio, 1, 1e-6) || d.best.combo !== q.best.combo) stBad++;
  d.all.forEach((c, i) => { if (!near(c.ratio, q.all[i].ratio, 1, 1e-6)) stBad++; });
  console.log(`     ${d.id}: 2D ratio ${d.best?.ratio.toFixed(4)} (${d.best?.combo}), 3D ${q.best?.ratio.toFixed(4)} (${q.best?.combo})`);
}
ok(stBad === 0, `portal: steel ratios match for every member and every LRFD combination`);

// 2) superposition on the steel building
const sb = EXAMPLES_3D.find((x) => x.key === "steel")!.model, sc = combos3(sb);
const cases = Object.fromEntries(["D", "L", "Lr", "W", "E"].map((k) => [k, analyse3(factor3(sb, { [k]: 1 }))])) as Record<string, ReturnType<typeof analyse3>>;
let supBad = 0;
for (const c of sc) {
  const r = analyse3(factor3(sb, c.f));
  if (!r.ok) { supBad++; continue; }
  for (const [n, d] of Object.entries(r.disp)) for (const k of ["ux", "uy", "uz", "rx", "ry", "rz"] as const) {
    const sum = Object.entries(c.f).reduce((s, [lc, f]) => { const q = cases[lc]; return s + (q?.ok ? (f ?? 0) * q.disp[n][k] : 0); }, 0);
    if (!near(d[k], sum, 10, 1e-8)) supBad++;
  }
  for (const [id, mf] of Object.entries(r.members)) mf.end.forEach((v, i) => {
    const sum = Object.entries(c.f).reduce((s, [lc, f]) => { const q = cases[lc]; return s + (q?.ok ? (f ?? 0) * q.members[id].end[i] : 0); }, 0);
    if (!near(v, sum, i % 6 < 3 ? 1e5 : 1e8, 1e-8)) supBad++;
  });
}
ok(sc.length > 20 && supBad === 0, `steel building: each of the ${sc.length} combinations equals the factored sum of its cases`);

// 3a) propped cantilever, peak between stations: 9wL²/128 at 5L/8
{
  const L = 7000, w = -12, P = member3Props("W12x35")!;
  const m: Sa3Model = { nodes: [{ id: "A", x: 0, y: 0, z: 0 }, { id: "B", x: L, y: 0, z: 0 }], members: [{ id: "AB", a: "A", b: "B", ...P }],
    supports: [{ node: "A", ux: true, uy: true, uz: true, rx: true, ry: true, rz: true }, { node: "B", uy: true, uz: true }], loads: [], memberLoads: [{ member: "AB", wy: w }] };
  const r = analyse3(m) as Sa3Ok, mz = r.members.AB.max.Mz;
  ok(near(mz[1], (9 * -w * L * L) / 128, 1e8, 1e-9), `propped cantilever: sagging peak ${(mz[1] / 1e6).toFixed(3)} kN·m = 9wL²/128 = ${((9 * -w * L * L) / 128 / 1e6).toFixed(3)} (between stations)`);
  ok(near(mz[0], -(-w * L * L) / 8, 1e8, 1e-9), `propped cantilever: fixed-end moment −wL²/8`);
}

// 3b) W12x35 weak axis and the biaxial interaction, simply supported with uniform loads in both directions
{
  const p = steelProps("W12x35")!, IN3 = 25.4 ** 3;
  ok(Math.abs(p.Iy / 25.4 ** 4 / 24.5 - 1) < 0.03, `W12x35 Iy = ${(p.Iy / 25.4 ** 4).toFixed(1)} in⁴ (Manual 24.5)`);
  const L = 6000, wy = -8, wz = 1.5, P = member3Props("W12x35")!;
  const m: Sa3Model = { nodes: [{ id: "A", x: 0, y: 0, z: 0 }, { id: "B", x: L, y: 0, z: 0 }], members: [{ id: "AB", a: "A", b: "B", ...P, lb: 1500 }],
    supports: [{ node: "A", ux: true, uy: true, uz: true, rx: true }, { node: "B", uy: true, uz: true }], loads: [], memberLoads: [{ member: "AB", wy, wz }] };
  const r = analyse3(m) as Sa3Ok, d = demandOf3("hand", r.members.AB);
  ok(near(d.M, (-wy * L * L) / 8, 1e8, 1e-9) && near(d.My, (wz * L * L) / 8, 1e8, 1e-9), `beam: Mz = wyL²/8 = ${(d.M / 1e6).toFixed(2)} and My = wzL²/8 = ${(d.My / 1e6).toFixed(2)} kN·m`);
  const c = checkSteel3(p, { L, kx: 1, Ly: L, Lb: 1500 }, d);
  const Zy = 2 * (p.tf! * p.bf! ** 2) / 4 + ((p.d! - 2 * p.tf!) * p.tw! ** 2) / 4;
  ok(Math.abs(Zy / IN3 / 11.5 - 1) < 0.03, `W12x35 Zy = ${(Zy / IN3).toFixed(2)} in³ (Manual 11.5, fillets left out)`);
  const phiMny = 0.9 * Math.min(p.Fy * Zy, 1.6 * p.Fy * ((2 * p.Iy) / p.bf!)); // bf/2tf = 6.3 < 0.38√(E/Fy) = 10.8: compact
  ok(near(c.phiMny, phiMny, 1e8, 1e-9), `φMny = 0.9·min(FyZy, 1.6FySy) = ${(phiMny / 1e6).toFixed(2)} kN·m`);
  const phiVz = 0.9 * 0.6 * p.Fy * 2 * p.bf! * p.tf!;
  ok(near(c.phiVnz, phiVz, 1e5, 1e-9), `φVnz = 0.9·0.6Fy·2bftf = ${(phiVz / 1e3).toFixed(1)} kN (Cv2 = 1)`);
  const mx = c.parts.find((q) => q.key === "flexure-z")!, comb = c.parts.find((q) => q.key === "combined")!;
  const hand = d.M / (mx.cap * 1e6) + d.My / phiMny; // H1-1b with Pr = 0
  ok(near(comb.ratio, hand, 1, 1e-9), `biaxial H1-1b with no axial load: Mz/φMnx + My/φMny = ${hand.toFixed(4)}`);
  // the same beam with My = 0 is the 2D check
  const d0 = { ...d, My: 0, Vz: 0 }, c0 = checkSteel3(p, { L, kx: 1, Ly: L, Lb: 1500 }, d0);
  ok(near(c0.ratio, d.M / (mx.cap * 1e6), 1, 1e-12), `with no weak-axis moment the ratio is the strong-axis bending ratio`);
}

// 4) the steel building example
{
  const runs = solveCombos3(sb, sc), env = envelope3(runs)!, des = steelChecks3(sb, runs)!;
  ok(runs.every((r) => r.res.ok), `steel building: all ${runs.length} combinations solve`);
  const cols = des.filter((x) => x.id.startsWith("C")), beams = des.filter((x) => x.id.startsWith("B"));
  ok(cols.every((x) => x.best && x.all.some((c) => c.parts.find((q) => q.key === "flexure-y")!.ratio > 0.02)), `steel building: every column bends about its weak axis in some combination`);
  const mx = Math.max(...des.map((x) => x.best?.ratio ?? 0));
  ok(des.every((x) => x.best) && mx <= 1, `steel building: ${cols.length} columns and ${beams.length} beams checked, highest ratio ${mx.toFixed(3)} ≤ 1`);
  let envBad2 = 0;
  for (const r of runs) if (r.res.ok) for (const [id, mf] of Object.entries(r.res.members)) {
    const e = env.members[id];
    for (const k of ["N", "Mz", "My"] as const) if (mf.max[k][1] > e[k].max.v + 1e-6 || mf.max[k][0] < e[k].min.v - 1e-6) envBad2++;
  }
  ok(envBad2 === 0, `steel building: the envelope holds every combination`);
}

// v3.3.0: accidental torsion, NSCP 2015 Sec. 208.5.1.3 (5 % of the plan dimension), p. 2-213.
{
  const bm = EXAMPLES_3D.find((e) => e.key === "steel")!.model, tm = accTorsion3(bm, 1);
  const added = tm.loads.slice(bm.loads.length), byY = new Map<number, { F: number; dF: number; T: number; B: number }>();
  for (const n of bm.nodes) byY.set(n.y, byY.get(n.y) ?? { F: 0, dF: 0, T: 0, B: 0 });
  const xs = (y: number) => bm.nodes.filter((n) => n.y === y).map((n) => n.x);
  for (const l of bm.loads) if (l.lc === "E") { const y = bm.nodes.find((n) => n.id === l.node)!.y; byY.get(y)!.F += l.Fz ?? 0; }
  for (const l of added) {
    const nd = bm.nodes.find((n) => n.id === l.node)!, e = byY.get(nd.y)!, x0 = xs(nd.y).reduce((a, v) => a + v, 0) / xs(nd.y).length;
    e.dF += l.Fz ?? 0; e.T += (l.Fz ?? 0) * (nd.x - x0);
  }
  let good = added.length > 0;
  for (const [y, e] of byY) if (e.F) { const B = Math.max(...xs(y)) - Math.min(...xs(y)); good &&= Math.abs(e.dF) < 1e-6 * e.F && Math.abs(e.T - 0.05 * B * e.F) < 1e-9 * Math.abs(0.05 * B * e.F); }
  ok(good, `accidental torsion: added E forces sum to zero at each level and their moment is 0.05 B F (${added.length} forces)`);
  const r0 = analyse3(factor3(bm, { E: 1 })), r1 = analyse3(factor3(tm, { E: 1 })), r2 = analyse3(factor3(accTorsion3(bm, -1), { E: 1 }));
  if (r0.ok && r1.ok && r2.ok) {
    const twist = (r: Sa3Ok) => Math.max(...Object.values(r.disp).map((d) => Math.abs(d.ry)));
    ok(twist(r1) > twist(r0) && Math.abs(twist(r1) - twist(r2)) < 1e-9 * twist(r1) + 1e-15, `torsion twists the floors (ry ${twist(r0).toExponential(2)} → ${twist(r1).toExponential(2)}), the same both ways for a symmetric frame`);
  } else ok(false, "torsion models solve");
}

console.log(`largest relative difference ${worst.toExponential(2)}`);
console.log(fails ? `${fails} FAILED` : "ALL PASS");
process.exit(fails ? 1 : 0);
