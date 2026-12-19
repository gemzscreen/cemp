// v2.19.0: checks the Structural Analysis load combinations (SA-06).
// Run: npx tsx scripts/sa-combo-check.ts  (must print ALL PASS)
// 1) The combination table matches NSCP 2015 Sec. 203.3.1 (LRFD) and 203.4.1 (ASD) as written out by hand below.
// 2) Every combination of the portal example, solved as one factored model, equals the factored sum of the separate
//    load-case solves (reactions, node movements, member end forces), and the residual of each solve is ~0.
// 3) The envelope holds every combination: at each station max ≥ the combination's value ≥ min, and the reported
//    extremes are reached by the named combination.
import { analyse, stationAt, type SaOk } from "@/lib/sa";
import { combosFor, combosForCases, comboText, envelope, nscpAlt, nscpTable, solveCombos, EV_DEFAULT, LOAD_CASES, RHO_DEFAULT, type LoadCase } from "@/lib/sa/combos";
import { example, toEngine } from "@/lib/sa/ui";
import { parseModel } from "@/lib/sa/store";

let fails = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "ok  " : "FAIL"} ${m}`); if (!c) fails++; };

const HAND: Record<string, string> = {
  "LRFD 1": "1.4D", "LRFD 2": "1.2D + 1.6L + 0.5Lr", "LRFD 3a": "1.2D + 0.5L + 1.6Lr", "LRFD 3b": "1.2D + 1.6Lr + 0.5W",
  "LRFD 4": "1.2D + 0.5L + 0.5Lr + W", "LRFD 5": "1.2D + 0.5L + E", "LRFD 6": "0.9D + W", "LRFD 7": "0.9D + E",
  "ASD 1": "D", "ASD 2": "D + L", "ASD 3": "D + Lr", "ASD 4": "D + 0.75L + 0.75Lr", "ASD 5a": "D + 0.6W", "ASD 5b": "D + E/1.4",
  "ASD 6a": "D + 0.75L + 0.75Lr + 0.45W", "ASD 6b": "D + 0.75L + 0.75Lr + 0.75(E/1.4)", "ASD 7": "0.6D + 0.6W", "ASD 8": "0.6D + E/1.4",
};
const tbl = nscpTable(0.5);
ok(tbl.length === Object.keys(HAND).length, `table has ${tbl.length} combinations`);
for (const c of tbl) ok(comboText(c) === HAND[c.name], `${c.name}: ${comboText(c)}`);
ok(nscpTable(1).find((c) => c.name === "LRFD 5")!.f.L === 1, "f1 = 1.0 option (public assembly, L > 4.8 kPa, garages) applies to L in LRFD 3a, 4, 5");

// v3.3.0 (SE audit): E = rho Eh + Ev, NSCP 2015 Sec. 208.6.1 eq. 208-18 (p. 2-219); Ev = 0.5 Ca I D, strength design only.
{
  const t = nscpTable(0.5, 0.22, 1.25), g = (n: string) => t.find((c) => c.name === n)!.f;
  ok(Math.abs(g("LRFD 5").D! - 1.42) < 1e-12 && g("LRFD 5").E === 1.25 && g("LRFD 5").L === 0.5, "LRFD 5 with Ev = 0.22D, rho = 1.25: 1.42D + 1.25E + 0.5L");
  ok(Math.abs(g("LRFD 7").D! - 0.68) < 1e-12 && g("LRFD 7").E === 1.25, "LRFD 7 with Ev = 0.22D, rho = 1.25: 0.68D + 1.25E (the auditor's 0.68D ± rho E)");
  ok(g("ASD 5b").D === 1 && Math.abs(g("ASD 5b").E! - 1.25 / 1.4) < 1e-12 && g("ASD 8").D === 0.6, "ASD keeps D (Ev may be zero) and takes rho Eh/1.4");
  ok(g("ASD 6b").Lr === 0.75, "ASD 203-13 with E carries 0.75Lr (p. 2-11)");
  const has = new Set<LoadCase>(["D", "L", "E"]), d = combosForCases(has, { f1: 0.5, reverse: true });
  const u5 = d.find((c) => c.name === "LRFD 5")!.f, u7r = d.find((c) => c.name === "LRFD 7 (−E)")!.f;
  ok(Math.abs(u5.D! - (1.2 + EV_DEFAULT)) < 1e-12 && u5.E === RHO_DEFAULT && u7r.E === -RHO_DEFAULT && Math.abs(u7r.D! - (0.9 - EV_DEFAULT)) < 1e-12,
    `defaults with no seismic site: Ev = ${EV_DEFAULT}D (zone 4, SD), rho = ${RHO_DEFAULT}; the reversed E keeps the Ev on D`);
  const noE = combosForCases(new Set<LoadCase>(["D", "L"]), { f1: 0.5, reverse: true });
  ok(!noE.some((c) => c.f.D && c.f.D !== 1.4 && c.f.D !== 1.2 && c.f.D !== 0.9 && c.f.D !== 1 && c.f.D !== 0.6), "no Ev on D when the model has no E load");
  ok(combosForCases(has, { f1: 0.5, reverse: true, rho: 3 }).find((c) => c.name === "LRFD 5")!.f.E === 1.5 && combosForCases(has, { f1: 0.5, reverse: true, rho: 0.5 }).find((c) => c.name === "LRFD 5")!.f.E === 1, "rho kept between 1.0 and 1.5");
  const alt = nscpAlt(1);
  ok(alt.map((c) => comboText(c)).join("; ") === "D + L + Lr; D + L + 0.6W; D + L + E/1.4", `alternate ASD 203-16 to 203-18: ${alt.map((c) => comboText(c)).join("; ")}`);
  ok(combosForCases(has, { f1: 0.5, reverse: true, alt: true }).some((c) => c.name === "ASD alt 18"), "alternate ASD offered on request");
}

const m = example("portal-combos");
const cases = Object.fromEntries(LOAD_CASES.map((k) => [k, analyse(toEngine(m, { [k]: 1 }))])) as Record<string, ReturnType<typeof analyse>>;
const combos = combosFor(m);
ok(combos.length === 20, `portal (D, L, W, self-weight): ${combos.length} distinct combinations with W reversed`);
const runs = solveCombos(m, combos);
let worst = 0, worstRes = 0;
for (const r of runs) {
  if (!r.res.ok) { ok(false, `${r.combo.name} failed: ${r.res.reason}`); continue; }
  const R = r.res, sumOf = (get: (o: SaOk) => number[]) => {
    const acc = get(R).map(() => 0);
    for (const k of LOAD_CASES) { const f = r.combo.f[k] ?? 0, c = cases[k]; if (!f || !c.ok) continue; get(c).forEach((v, i) => (acc[i] += f * v)); }
    return acc;
  };
  const cmp = (get: (o: SaOk) => number[], scale: number) => {
    const a = get(R), b = sumOf(get);
    a.forEach((v, i) => (worst = Math.max(worst, Math.abs(v - b[i]) / scale)));
  };
  cmp((o) => Object.values(o.reactions).flatMap((x) => [x.Rx, x.Ry, x.Mz / 1000]), 1e3);
  cmp((o) => Object.values(o.disp).flatMap((x) => [x.ux, x.uy, x.rz * 1000]), 1);
  cmp((o) => Object.values(o.members).flatMap((x) => [x.end[0], x.end[1], x.end[2] / 1000, x.end[3], x.end[4], x.end[5] / 1000]), 1e3);
  worstRes = Math.max(worstRes, Math.abs(R.residual[0]), Math.abs(R.residual[1]), Math.abs(R.residual[2]) / 1000);
}
ok(worst < 1e-6, `each factored solve = factored sum of case solves (worst difference ${worst.toExponential(2)} in kN, mm, kN·m)`);
ok(worstRes < 1e-6, `equilibrium residual of every combination ${worstRes.toExponential(2)} N`);
// one combination by hand: LRFD 2 = 1.2D + 1.6L; beam BC sagging moment at midspan
const lrfd2 = runs.find((r) => r.combo.name === "LRFD 2")!.res as SaOk;
const mid = (o: SaOk) => stationAt(o.members.BC.end, o.members.BC.loads, 3000).M;
const D = cases.D as SaOk, Lc = cases.L as SaOk;
ok(Math.abs(mid(lrfd2) - (1.2 * mid(D) + 1.6 * mid(Lc))) < 1, `LRFD 2 beam midspan M = ${(mid(lrfd2) / 1e6).toFixed(2)} kN·m = 1.2 × ${(mid(D) / 1e6).toFixed(2)} + 1.6 × ${(mid(Lc) / 1e6).toFixed(2)}`);

const env = envelope(runs.filter((r) => r.combo.method === "LRFD"))!;
let bad = 0;
for (const [id, e] of Object.entries(env.members)) {
  for (const r of runs.filter((x) => x.combo.method === "LRFD")) {
    const mf = (r.res as SaOk).members[id];
    e.x.forEach((x, i) => {
      const s = stationAt(mf.end, mf.loads, x);
      if (s.M > e.Mmax[i] + 1e-6 * Math.abs(e.Mmax[i]) + 1 && !(i + 1 < e.x.length && e.x[i + 1] === x)) bad++;
      if (s.M < e.Mmin[i] - 1e-6 * Math.abs(e.Mmin[i]) - 1 && !(i + 1 < e.x.length && e.x[i + 1] === x)) bad++;
    });
  }
  const by = runs.find((r) => r.combo.name === e.ext.Mmax.by)!.res as SaOk;
  ok(Math.abs(stationAt(by.members[id].end, by.members[id].loads, e.ext.Mmax.at).M - e.ext.Mmax.v) < 1, `${id}: envelope M+ ${(e.ext.Mmax.v / 1e6).toFixed(2)} kN·m from ${e.ext.Mmax.by}, M− ${(e.ext.Mmin.v / 1e6).toFixed(2)} kN·m from ${e.ext.Mmin.by}`);
}
ok(bad === 0, `envelope holds every LRFD combination at every station (${bad} breaches)`);
// No load case at all except D: only the D-bearing combinations survive
const dOnly = { ...m, loads: [], mloads: m.mloads.filter((l) => !l.lc) };
ok(combosFor(dOnly).map((c) => c.name).join(", ") === "LRFD 1, LRFD 2, LRFD 6, ASD 1, ASD 7", `dead load only: ${combosFor(dOnly).map((c) => c.name).join(", ")}`);

// v3.5.1: design settings survive save, reload and .json files (Ev, ρ, alternate ASD and cracked RC were dropped before).
{
  const dz = { f1: 1 as const, reverse: false, wGrade: "A572-50" as const, ev: 0.18, rho: 1.2, alt: true, crackedE: false };
  const back = parseModel(JSON.parse(JSON.stringify({ format: "cemp-sa/1", model: { ...m, design: dz } })))?.design;
  ok(JSON.stringify(back) === JSON.stringify(dz), `design settings kept by parseModel: ${JSON.stringify(back)}`);
  const bad = parseModel({ ...m, design: { f1: 0.5, reverse: true, ev: 7, rho: 0.4, alt: "yes", crackedE: true } })?.design;
  ok(JSON.stringify(bad) === JSON.stringify({ f1: 0.5, reverse: true }), `out-of-range settings dropped to defaults: ${JSON.stringify(bad)}`);
}

console.log(fails ? `${fails} FAILED` : "ALL PASS");
process.exit(fails ? 1 : 0);
