// v2.23.0 (SA-10) RC column design: npx tsx scripts/sa-col-check.ts must print ALL PASS.
// 1. Po and φPn,max equal STRUCTEST's column card for a grid of sections and bars.
// 2. Hand values: pure tension, the balanced point, and the magnifier for a worked case.
// 3. The ratio is 1.00 on the φ diagram and scales with the demand; the cap at φPn,max governs near pure compression.
// 4. Designed bars pass and every lighter layout fails; given bars are kept; default roles by direction.
// 5. Columns of the two-storey RC example and a slender frame: writes /tmp/sa-col.json for scripts/sa-col-check.py.
import { writeFileSync } from "node:fs";
import { CALCS } from "../lib/calc";
import { ES, FY, barArea, beta1 } from "../lib/beam";
import { rcOf } from "../lib/sa/rc";
import { LAYOUTS, capacities, checkColumn, curve, detailing, layers, magnify, pmRatio, pointAt, tieMin, type ColBarsFull, type ColDemand } from "../lib/sa/rccol";
import { colChecks, rcChecks, rcRole } from "../lib/sa/design";
import { combosFor, solveCombos } from "../lib/sa/combos";
import { memberProps, rcRect } from "../lib/sa/library";
import { example, type UModel } from "../lib/sa/ui";

let fails = 0, n = 0;
const near = (name: string, got: number, want: number, tol: number, show = false) => {
  n++; const good = Math.abs(got - want) <= tol; if (!good) fails++;
  if (!good || show) console.log(`${good ? "ok  " : "FAIL"} ${name}: ${got} vs ${want}`);
};
const yes = (name: string, c: boolean) => { n++; if (!c) fails++; console.log(`${c ? "ok  " : "FAIL"} ${name}`); };

console.log("1. STRUCTEST column card");
{
  const card = CALCS["column-axial-max"]; let k = 0;
  for (const fc of [21, 28, 35]) for (const [b, h] of [[300, 300], [400, 400], [300, 450], [500, 500]]) for (const db of [16, 20, 25, 28]) for (const [nf, ns] of LAYOUTS) {
    const s = rcOf(`RC${b}x${h}-${fc}`)!, x: ColBarsFull = { nf, ns, db, ds: 10, s: 150 }, c = capacities(s, layers(s, x));
    const out = card.compute({ type: "tied", b, h, nbars: 2 * nf + 2 * ns, db, fc, fy: 415 } as never);
    const get = (l: string) => Number(out.results.find((r) => r.label === l)!.value);
    near(`Po ${b}x${h} ${nf}/${ns}-${db}`, +(c.Po / 1e3).toFixed(1), get("Po"), 0.051);
    near(`φPn,max ${b}x${h} ${nf}/${ns}-${db}`, +(c.phiPmax / 1e3).toFixed(1), get("φPn,max"), 0.051);
    k++;
  }
  console.log(`ok   ${k} sections × layouts: Po and φPn,max match STRUCTEST`);
}

console.log("2. Hand values");
{
  const s = rcOf("RC400x400-28")!, x: ColBarsFull = { nf: 3, ns: 1, db: 20, ds: 10, s: 200 }, L = layers(s, x);
  const Ast = 8 * barArea(20), dp = 40 + 10 + 10, d = 400 - dp;
  near("Ast = 8 × 314.16", capacities(s, L).Ast, Ast, 1e-9, true);
  near("pure tension φPnt = 0.9 fy Ast (kN)", pmRatio(s, L, 0, -1000).capP / 1e3, (-0.9 * FY * Ast) / 1e3, 1e-3, true);
  // balanced point by hand: c = 0.003 d / (0.003 + fy/Es); face bars yield, side bars at mid-depth have zero strain
  const cb = (0.003 * d) / (0.003 + FY / ES), a = beta1(28) * cb, As = 3 * barArea(20);
  const esc = (0.003 * (cb - dp)) / cb, fsc = Math.min(FY, ES * esc) - 0.85 * 28;
  const ysd = 200, fsd = ES * ((0.003 * (cb - ysd)) / cb); // side bars at mid-depth
  const Pb = 0.85 * 28 * a * 400 + As * fsc - As * FY + 2 * barArea(20) * (fsd - (ysd < a ? 0.85 * 28 : 0));
  const Mb = 0.85 * 28 * a * 400 * (200 - a / 2) + As * fsc * (200 - dp) + As * FY * (200 - dp);
  const pb = pointAt(s, L, cb);
  near("balanced Pn (kN)", pb.Pn / 1e3, Pb / 1e3, 1e-6, true);
  near("balanced Mn (kN·m)", pb.Mn / 1e6, Mb / 1e6, 1e-6, true);
  near("balanced φ = 0.65", pb.phi, 0.65, 1e-9, true);
  // magnifier: 400 × 400, f'c 28, k ℓu = 3500, Pu 1500 kN, end moments 60 and −30 kN·m (sagging sign: double curvature)
  const dm: ColDemand = { combo: "hand", Pu: 1.5e6, Pt: 0, Nmax: -1.5e6, Ma: 60e6, Mb: -30e6, Mmax: 60e6, V: 0, transverse: false };
  const m = magnify(s, dm, 3500), Ec = 4700 * Math.sqrt(28), Pc = (Math.PI ** 2 * 0.25 * Ec * (400 ** 4 / 12)) / 3500 ** 2;
  near("Pc (kN)", m.Pc / 1e3, Pc / 1e3, 1e-6, true);
  near("Cm (double curvature, M1/M2 = +0.5) = 0.4", m.Cm, 0.4, 1e-12, true);
  near("δns = max(1, 0.4/(1 − Pu/0.75Pc)) = 1", m.dns, 1, 1e-12, true);
  near("Mc = max(M2, Pu(15 + 0.03h)) = max(60, 40.5) kN·m", m.Mc / 1e6, 60, 1e-9, true);
  const m2 = magnify(s, { ...dm, Mb: 30e6 }, 3500);
  near("Cm (single curvature) = 0.8", m2.Cm, 0.8, 1e-12, true);
  near("δns single curvature", m2.dns, Math.max(1, 0.8 / (1 - 1.5e6 / (0.75 * Pc))), 1e-12, true);
  const m3 = magnify(s, { ...dm, Ma: 5e6, Mb: 5e6, Mmax: 5e6 }, 3500);
  near("M2,min = Pu(15 + 0.03h) governs (kN·m)", m3.Mc / 1e6, m3.dns * 1.5e6 * (15 + 12) / 1e6, 1e-9, true);
  // v3.4.1, audit item 54: (EI)eff = 0.4 Ec Ig/(1 + βdns), NSCP 2015 eq. 406.6.4.4.4a, p. 4-40
  const Ig = 400 ** 4 / 12;
  near("βdns missing: 0.4/(1 + 0.6) = 0.25 Ec Ig (kN·m²)", m.EI / 1e9, (0.25 * Ec * Ig) / 1e9, 1e-9, true);
  near("βdns = 1 (1.4D): (EI)eff = 0.2 Ec Ig (kN·m²)", magnify(s, { ...dm, bdns: 1 }, 3500).EI / 1e9, (0.2 * Ec * Ig) / 1e9, 1e-9, true);
  near("βdns = 0: (EI)eff = 0.4 Ec Ig (kN·m²)", magnify(s, { ...dm, bdns: 0 }, 3500).EI / 1e9, (0.4 * Ec * Ig) / 1e9, 1e-9, true);
  near("βdns = 0.45: Pc by hand (kN)", magnify(s, { ...dm, bdns: 0.45 }, 3500).Pc / 1e3, (Math.PI ** 2 * ((0.4 * Ec * Ig) / 1.45)) / 3500 ** 2 / 1e3, 1e-9, true);
  yes("βdns = 1 magnifies more than the old 0.25 Ec Ig", magnify(s, { ...dm, Mb: 30e6, bdns: 1 }, 3500).dns > m2.dns);
  yes("the step names 406.6.4.4.4a and βdns", checkColumn(s, x, { ...dm, bdns: 0.5 }, 3500).steps.some((t) => t.includes("406.6.4.4.4a") && t.includes("Pu,D/Pu = 0.5")));
  // 425.7.2.2, p. 4-170: tie at least 10 mm around bars up to 32 mm, 12 mm around 36 mm and larger
  yes("tieMin: 10 mm for 16 to 32 mm bars, 12 mm for 36 mm", [16, 20, 25, 28, 32].every((db) => tieMin(db) === 10) && tieMin(36) === 12);
  yes("an 8 mm tie fails the detailing check", detailing(s, { ...x, ds: 8 }).ratio >= 10 / 8 - 1e-12);
}

console.log("3. Ratios on the φ diagram");
{
  const s = rcOf("RC300x450-21")!, x: ColBarsFull = { nf: 3, ns: 1, db: 20, ds: 10, s: 200 }, L = layers(s, x), { phiPmax } = capacities(s, L);
  let worst = 0, cnt = 0;
  for (const c of [5, 20, 50, 90, 130, 180, 230, 300, 380, 450, 800]) {
    const p = pointAt(s, L, c); if (p.phiPn >= phiPmax || p.phiMn <= 0) continue;
    const r1 = pmRatio(s, L, p.phiMn, p.phiPn).ratio, r2 = pmRatio(s, L, 0.5 * p.phiMn, 0.5 * p.phiPn).ratio;
    worst = Math.max(worst, Math.abs(r1 - 1), Math.abs(r2 - 0.5)); cnt++;
  }
  near(`${cnt} points on the curve give ratio 1.000 (and 0.500 at half)`, worst, 0, 1e-6, true);
  near("near pure compression the cap governs: ratio = Pu/φPn,max", pmRatio(s, L, 1e5, 0.9 * phiPmax).ratio, 0.9, 1e-6, true);
  const cv = curve(s, L);
  yes("the drawn curve starts at the cap and ends at pure tension", cv[0].P === phiPmax && cv[cv.length - 1].P < 0 && cv.every((p) => p.P <= phiPmax));
}

console.log("4. Designed bars and roles");
const asBeams = (m: UModel): UModel => m;
void asBeams;
const slender = (): UModel => {
  const col = memberProps(rcRect(300, 300, 21)), bm = memberProps(rcRect(250, 500, 21));
  return {
    nodes: [{ id: "A", x: 0, y: 0 }, { id: "B", x: 0, y: 6 }, { id: "C", x: 8, y: 6 }, { id: "D", x: 8, y: 0 }],
    members: [{ id: "AB", a: "A", b: "B", ...col, ra: false, rb: false, kx: 1.2 }, { id: "BC", a: "B", b: "C", ...bm, ra: false, rb: false }, { id: "DC", a: "D", b: "C", ...col, ra: false, rb: false }],
    supports: [{ node: "A", kind: "pin" }, { node: "D", kind: "pin" }],
    loads: [{ key: "L1", node: "B", Fx: 8, Fy: 0, Mz: 0, lc: "W" }, { key: "L2", node: "B", Fx: 0, Fy: -250, Mz: 0 }, { key: "L3", node: "C", Fx: 0, Fy: -250, Mz: 0, lc: "L" }],
    mloads: [{ key: "W1", member: "BC", kind: "dist", dir: "gY", w1: -20, w2: -20, from: 0, to: null }, { key: "W2", member: "BC", kind: "dist", dir: "gY", w1: -12, w2: -12, from: 0, to: null, lc: "L" }],
    selfWeight: true,
  };
};
{
  const m = example("rc-two-storey");
  yes("default roles: verticals are columns, BC and EF beams", ["AB", "DC", "BE", "CF"].every((id) => rcRole(m, id) === "column") && ["BC", "EF"].every((id) => rcRole(m, id) === "beam"));
  const runs = solveCombos(m, combosFor(m).filter((c) => c.method === "LRFD")), cd = colChecks(m, runs)!;
  yes("RC beam design lists only the beams", rcChecks(m, runs)!.map((d) => d.id).join() === "BC,EF");
  for (const d of cd) {
    const x = d.bars, A = detailing(d.sec, x).Ast;
    yes(`${d.id}: designed ${2 * x.nf + 2 * x.ns}-${x.db} (${x.nf}/face + ${x.ns}/side), ties ${x.ds} @ ${x.s}: ratio ${d.best.ratio.toFixed(3)} ≤ 1`, d.best.ratio <= 1);
    let lighter = 0, lighterPass = 0;
    for (const db of [16, 20, 25, 28, 32]) for (const [nf, ns] of LAYOUTS) {
      const y: ColBarsFull = { nf, ns, db, ds: x.ds, s: x.s }, dt = detailing(d.sec, y);
      if (dt.Ast >= A - 1e-9) continue;
      lighter++;
      if (dt.ratio <= 1 && d.dem.every((dm) => checkColumn(d.sec, y, dm, d.kLu).parts[0].ratio <= 1)) lighterPass++;
    }
    yes(`${d.id}: none of the ${lighter} lighter layouts passes`, lighterPass === 0);
    if (x.s + 25 <= Math.min(16 * x.db, 48 * x.ds, 300)) yes(`${d.id}: ties 25 mm wider fail`, d.dem.some((dm) => checkColumn(d.sec, { ...x, s: x.s + 25 }, dm, d.kLu).parts.find((p) => p.key === "shear")!.ratio > 1));
  }
  // βdns from each combination's own dead load: 1.4D gives 1, combinations with live load give PuD/Pu < 1
  for (const d of cd) for (const [i, dm] of d.dem.entries()) {
    const c = runs[i].combo, only = Object.entries(c.f).filter(([, v]) => v).map(([k]) => k);
    if (dm.Pu > 0 && only.length === 1 && only[0] === "D") near(`${d.id} ${c.name}: βdns = 1`, dm.bdns!, 1, 1e-9, true);
    yes(`${d.id} ${c.name}: 0 ≤ βdns ≤ 1`, dm.bdns! >= 0 && dm.bdns! <= 1);
  }
  {
    const one = cd[0], i = runs.findIndex((r) => r.combo.f.D === 1.2 && r.combo.f.L === 1.6);
    if (i >= 0) {
      const dRun = solveCombos(m, [{ id: "d", name: "1.2D", method: "LRFD", f: { D: 1.2 } }])[0];
      const PuD = -(dRun.res as Extract<typeof dRun.res, { ok: true }>).members[one.id].diagram.max.N[0];
      near(`${one.id} 1.2D + 1.6L: βdns = Pu(1.2D)/Pu by a separate solve`, one.dem[i].bdns!, PuD / one.dem[i].Pu, 1e-9, true);
    }
  }
  const m2 = example("rc-two-storey"); m2.members[0].col = { nf: 3, ns: 1, db: 20 }; m2.members[2].rcRole = "beam";
  const c2 = colChecks(m2, solveCombos(m2, combosFor(m2).filter((c) => c.method === "LRFD")))!;
  yes("given bars are kept and a column set to beam leaves the column list", c2[0].bars.nf === 3 && c2[0].bars.ns === 1 && c2[0].bars.db === 20 && !c2.some((d) => d.id === "BC"));
}

console.log("5. Frames for the Python recalculation");
const dump: unknown[] = [];
for (const [name, m] of [["two-storey RC frame", example("rc-two-storey")], ["slender pinned portal", slender()]] as const) {
  const runs = solveCombos(m, combosFor(m).filter((c) => c.method === "LRFD")), cd = colChecks(m, runs)!;
  for (const d of cd) for (const [i, c] of d.all.entries()) dump.push({ model: name, member: d.id, sec: d.sec, bars: d.bars, kLu: d.kLu, dem: d.dem[i], Mc: c.Mc, dns: c.dns, ratio: c.ratio, parts: c.parts.map((p) => ({ key: p.key, ratio: p.ratio })) });
  const w = cd.reduce((a, c) => (c.best.ratio > a.best.ratio ? c : a));
  console.log(`ok   ${name}: ${cd.length} columns × ${runs.length} combinations, worst ${w.id} ${w.best.ratio.toFixed(3)} (${w.best.governs}, ${w.best.combo}), δns up to ${Math.max(...cd.flatMap((d) => d.all.map((c) => c.dns))).toFixed(3)}${w.best.warn.length ? `; ${w.best.warn.length} warning(s)` : ""}`);
}
// sample points of a few curves for the fibre recalculation
const pts: unknown[] = [];
for (const [key, x] of [["RC300x300-28", { nf: 2, ns: 0, db: 16, ds: 10, s: 150 }], ["RC400x400-21", { nf: 3, ns: 1, db: 25, ds: 10, s: 200 }], ["RC300x450-35", { nf: 4, ns: 2, db: 20, ds: 12, s: 150 }]] as const) {
  const s = rcOf(key)!, L = layers(s, x);
  for (const c of [10, 40, 80, 120, 160, 200, 260, 320, 400, 520, 900]) { const p = pointAt(s, L, c); pts.push({ sec: s, bars: x, c, Pn: p.Pn, Mn: p.Mn, phi: p.phi }); }
}
writeFileSync("/tmp/sa-col.json", JSON.stringify({ checks: dump, points: pts }));
console.log(`   wrote /tmp/sa-col.json (${dump.length} column-combination checks, ${pts.length} curve points)`);
console.log(fails ? `${fails} FAILED of ${n}` : `ALL PASS (${n} comparisons)`);
process.exit(fails ? 1 : 0);
