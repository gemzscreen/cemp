// v2.22.0 (SA-09) RC beam design: npx tsx scripts/sa-rc-check.ts must print ALL PASS.
// 1. STRUCTEST's beam cards (flexural capacity and required steel) give the same numbers for a grid of sections.
// 2. The Beam Optimizer: every level, with its opening and best designs, built as an SA model, gives the same Mu and
//    the same φMn and φVn (shear capacity at the same d and spacing; the SA page takes Vu at the member end).
// 3. Designed bars: with nothing given, the bars chosen pass and one bar fewer (or 25 mm wider stirrup spacing) fails.
// 4. A two-storey RC frame and a frame with axial tension: every member over every LRFD combination; writes
//    /tmp/sa-rc.json for scripts/sa-rc-check.py (independent Python recalculation).
import { writeFileSync } from "node:fs";
import type { SaOk } from "../lib/sa";
import { CALCS } from "../lib/calc";
import { BEAM_LEVELS, evaluate, effD, type BeamLevel, type Design } from "../lib/beam";
import { asRequired, checkRc, designBars, dOf, flexure, rcDemandOf, rcOf, shear, type RcDemand } from "../lib/sa/rc";
import { minDepth, rcChecks } from "../lib/sa/design";
import { combosFor, solveCombos } from "../lib/sa/combos";
import { rcRect, memberProps } from "../lib/sa/library";
import { example, type UModel, type UMember } from "../lib/sa/ui";

let fails = 0, n = 0;
const near = (name: string, got: number, want: number, tol: number, quiet = true) => {
  n++;
  const good = Math.abs(got - want) <= tol;
  if (!good) fails++;
  if (!good || !quiet) console.log(`${good ? "ok  " : "FAIL"} ${name}: ${got} vs ${want}`);
};
const yes = (name: string, cond: boolean) => { n++; if (!cond) fails++; console.log(`${cond ? "ok  " : "FAIL"} ${name}`); };
const num = (v: unknown) => Number(v);

console.log("1. STRUCTEST beam cards");
{
  const ana = CALCS["beam-flexure-analysis"], des = CALCS["beam-flexure-design"];
  let k = 0;
  for (const fc of [21, 28, 35]) for (const b of [200, 250, 300, 400]) for (const h of [300, 400, 500, 600]) for (const db of [12, 16, 20, 25]) for (const nb of [2, 3, 4, 6]) {
    const s = rcOf(`RC${b}x${h}-${fc}`)!, f = flexure(s, nb, db, 10);
    const out = ana.compute({ b, d: f.d, nbars: nb, db, fc, fy: 415 } as never);
    const get = (l: string) => num(out.results.find((x) => x.label === l)!.value);
    near(`φMn RC${b}x${h}-${fc} ${nb}-${db}`, +(f.phiMn / 1e6).toFixed(1), get("φMn"), 0.051);
    near(`φ RC${b}x${h}-${fc} ${nb}-${db}`, +f.phi.toFixed(3), get("φ"), 0.0006);
    // required steel for 70% of that capacity
    const Mu = 0.7 * f.phiMn, req = asRequired(s, Mu, f.d), o2 = des.compute({ mu: Mu / 1e6, b, d: f.d, fc, fy: 415, db } as never);
    const r2 = o2.results.find((x) => x.label === "Required As");
    if (req != null && r2) near(`As,req RC${b}x${h}-${fc}`, +Math.max(req, f.asMin).toFixed(1), num(r2.value), 0.051);
    else yes(`As,req both without a solution RC${b}x${h}-${fc}`, req == null && !r2);
    k++;
  }
  console.log(`ok   ${k} sections × bars: φMn, φ and required As match STRUCTEST (${n} comparisons, ${fails} off)`);
}

console.log("2. Beam Optimizer levels");
function levelModel(lv: BeamLevel, x: Design): UModel {
  const sec = rcRect(x.b, x.h, lv.fc), wsw = (24 * x.b * x.h) / 1e6, P = lv.support === "simple" ? lv.L / 2 : lv.L;
  const rc = lv.support === "simple" ? { nb: x.n, db: x.db, nt: 2, dt: 12, ds: x.ds, s: x.s } : { nt: x.n, dt: x.db, nb: 2, db: 12, ds: x.ds, s: x.s };
  const m: UMember = { id: "AB", a: "A", b: "B", ...memberProps(sec), ra: false, rb: false, rc };
  return {
    nodes: [{ id: "A", x: 0, y: 0 }, { id: "B", x: lv.L, y: 0 }], members: [m],
    supports: lv.support === "simple" ? [{ node: "A", kind: "pin" }, { node: "B", kind: "rollerY" }] : [{ node: "A", kind: "fixed" }],
    loads: [],
    mloads: [
      { key: "W1", member: "AB", kind: "dist", dir: "gY", w1: -(lv.wD + wsw), w2: -(lv.wD + wsw), from: 0, to: null },
      { key: "W2", member: "AB", kind: "dist", dir: "gY", w1: -lv.wL, w2: -lv.wL, from: 0, to: null, lc: "L" },
      ...(lv.PD ? [{ key: "P1", member: "AB", kind: "point" as const, dir: "gY" as const, P: -lv.PD, at: P }] : []),
      ...(lv.PL ? [{ key: "P2", member: "AB", kind: "point" as const, dir: "gY" as const, P: -lv.PL, at: P, lc: "L" as const }] : []),
    ],
    selfWeight: false, // the Beam Optimizer uses 24 kN/m³; it is added above as dead load
  };
}
const stepNum = (steps: string[], start: string) => { const t = steps.find((s) => s.startsWith(start))!; return Number(t.slice(t.lastIndexOf("=") + 1).trim().split(" ")[0]); };
for (const lv of BEAM_LEVELS) for (const [tag, x] of [["start", lv.start], ["best", lv.best?.design]] as const) {
  if (!x) continue;
  const bo = evaluate(lv, x), m = levelModel(lv, x), runs = solveCombos(m, combosFor(m).filter((c) => c.method === "LRFD"));
  const rd = rcChecks(m, runs)![0];
  const face = lv.support === "simple" ? "Mpos" : "Mneg";
  const Mu = Math.max(...runs.map((r) => rcDemandOf(r.combo.name, (r.res as SaOk).members["AB"])[face as "Mpos"])) / 1e6;
  near(`L${lv.id} ${tag}: Mu`, Mu, bo.Mu, 1e-6 * bo.Mu, false);
  const fx = flexure(rd.sec, x.n, x.db, x.ds);
  near(`L${lv.id} ${tag}: d`, fx.d, effD(x), 1e-9);
  near(`L${lv.id} ${tag}: φMn`, +(fx.phiMn / 1e6).toFixed(2), stepNum(bo.checks.find((c) => c.key === "flex")!.steps, "φMn ="), 0.0051, false);
  const v = shear(rd.sec, 0, dOf(rd.sec, x.db, x.ds), x.ds, x.s);
  near(`L${lv.id} ${tag}: φVn`, +(v.phiVn / 1e3).toFixed(2), stepNum(bo.checks.find((c) => c.key === "shear")!.steps, "φVn ="), 0.0051, false);
  const part = rd.best.parts.find((p) => p.key === (lv.support === "simple" ? "bottom" : "top"))!;
  near(`L${lv.id} ${tag}: bending ratio uses the same φMn`, part.cap, fx.phiMn / 1e6, 1e-9);
}

console.log("3. Designed bars");
const frame = (): UModel => {
  const col = memberProps(rcRect(300, 300, 28)), bm = memberProps(rcRect(300, 450, 28));
  const M = (id: string, a: string, b: string, p: typeof col): UMember => ({ id, a, b, ...p, ra: false, rb: false });
  return {
    nodes: [{ id: "A", x: 0, y: 0 }, { id: "B", x: 0, y: 3.5 }, { id: "C", x: 6, y: 3.5 }, { id: "D", x: 6, y: 0 }, { id: "E", x: 0, y: 6.5 }, { id: "F", x: 6, y: 6.5 }],
    members: [M("AB", "A", "B", col), M("DC", "D", "C", col), M("BC", "B", "C", bm), M("BE", "B", "E", col), M("CF", "C", "F", col), M("EF", "E", "F", bm)],
    supports: [{ node: "A", kind: "fixed" }, { node: "D", kind: "fixed" }],
    loads: [{ key: "L1", node: "B", Fx: 15, Fy: 0, Mz: 0, lc: "W" }, { key: "L2", node: "E", Fx: 10, Fy: 0, Mz: 0, lc: "W" }],
    mloads: [
      { key: "W1", member: "BC", kind: "dist", dir: "gY", w1: -18, w2: -18, from: 0, to: null },
      { key: "W2", member: "BC", kind: "dist", dir: "gY", w1: -10, w2: -10, from: 0, to: null, lc: "L" },
      { key: "W3", member: "EF", kind: "dist", dir: "gY", w1: -9, w2: -9, from: 0, to: null },
      { key: "W4", member: "EF", kind: "dist", dir: "gY", w1: -3, w2: -3, from: 0, to: null, lc: "Lr" },
      { key: "W5", member: "BC", kind: "point", dir: "gY", P: -25, at: 2, lc: "L" },
    ],
    selfWeight: true,
  };
};
{
  const m = frame(), runs = solveCombos(m, combosFor(m).filter((c) => c.method === "LRFD")), rd = rcChecks(m, runs)!;
  for (const d of rd) {
    const dem = runs.map((r) => rcDemandOf(r.combo.name, (r.res as SaOk).members[d.id]));
    const flexOk = (k: "bottom" | "top") => d.all.every((c) => c.parts.find((p) => p.key === k)!.ratio <= 1);
    yes(`${d.id}: designed ${d.bars.nb}-${d.bars.db} bottom, ${d.bars.nt}-${d.bars.dt} top, ${d.bars.ds} mm @ ${d.bars.s}: bending and shear pass (ratio ${d.best.parts.filter((p) => p.key !== "fit").reduce((a, p) => Math.max(a, p.ratio), 0).toFixed(3)})`,
      flexOk("bottom") && flexOk("top") && d.all.every((c) => c.parts.find((p) => p.key === "shear")!.ratio <= 1));
    const Mp = Math.max(...dem.map((x) => x.Mpos)), Mn = Math.max(...dem.map((x) => x.Mneg));
    if (d.bars.nb > 2 && Mp > 0) { const f = flexure(d.sec, d.bars.nb - 1, d.bars.db, d.bars.ds); yes(`${d.id}: one bottom bar fewer fails`, f.phiMn < Mp || f.As < f.asMin); }
    if (d.bars.nt > 2 && Mn > 0) { const f = flexure(d.sec, d.bars.nt - 1, d.bars.dt, d.bars.ds); yes(`${d.id}: one top bar fewer fails`, f.phiMn < Mn || f.As < f.asMin); }
    if (d.bars.s < 600) {
      const wider = { ...d.bars, s: d.bars.s + 25 };
      yes(`${d.id}: stirrups 25 mm wider fail`, dem.some((x) => checkRc(d.sec, wider, x).parts.find((p) => p.key === "shear")!.ratio > 1));
    }
  }
  // the user's own bars are kept
  const m2 = frame(); m2.members[2].rc = { nb: 5, db: 20, s: 100 };
  const d2 = rcChecks(m2, solveCombos(m2, combosFor(m2).filter((c) => c.method === "LRFD")))!.find((x) => x.id === "BC")!;
  yes("given bars are kept (5-20 bottom, stirrups at 100)", d2.bars.nb === 5 && d2.bars.db === 20 && d2.bars.s === 100);
  yes("the page's RC example is this frame", JSON.stringify(example("rc-two-storey")) === JSON.stringify(frame()));
}

console.log("4. Frames for the Python recalculation");
const tie = (): UModel => {
  const bm = memberProps(rcRect(250, 400, 21));
  return {
    nodes: [{ id: "A", x: 0, y: 0 }, { id: "B", x: 5, y: 0 }, { id: "C", x: 2.5, y: 2 }],
    members: [{ id: "AB", a: "A", b: "B", ...bm, ra: false, rb: false }, { id: "AC", a: "A", b: "C", ...bm, ra: false, rb: false }, { id: "BC", a: "B", b: "C", ...bm, ra: false, rb: false }],
    supports: [{ node: "A", kind: "pin" }, { node: "B", kind: "rollerY" }],
    loads: [{ key: "L1", node: "C", Fx: 0, Fy: -60, Mz: 0, lc: "L" }],
    mloads: [{ key: "W1", member: "AB", kind: "dist", dir: "gY", w1: -6, w2: -6, from: 0, to: null }],
    selfWeight: true,
  };
};
const dump: unknown[] = [];
for (const [name, m] of [["two-storey frame", frame()], ["tied A-frame", tie()]] as const) {
  const runs = solveCombos(m, combosFor(m).filter((c) => c.method === "LRFD")), rd = rcChecks(m, runs)!;
  for (const d of rd) for (const [i, r] of runs.entries()) {
    const dm: RcDemand = rcDemandOf(r.combo.name, (r.res as SaOk).members[d.id]);
    dump.push({ model: name, member: d.id, sec: d.sec, bars: d.bars, dem: dm, ratio: d.all[i].ratio, parts: d.all[i].parts.map((p) => ({ key: p.key, cap: p.cap, ratio: p.ratio })), designed: d.given });
  }
  const worst = rd.reduce((a, c) => (c.best.ratio > a.best.ratio ? c : a));
  console.log(`ok   ${name}: ${rd.length} members × ${runs.length} combinations, worst ${worst.id} ${worst.best.ratio.toFixed(3)} (${worst.best.governs}, ${worst.best.combo})${worst.best.warn.length ? `; warns: ${worst.best.warn.length}` : ""}`);
}
{
  const t = tie(), rd = rcChecks(t, solveCombos(t, combosFor(t).filter((c) => c.method === "LRFD")))!;
  yes("tied A-frame: the tie AB carries tension and Vc drops (422.5.7.1)", rd.find((x) => x.id === "AB")!.best.steps.some((s) => s.includes("tension (422.5.7.1)")));
  yes("tied A-frame: the rafters carry compression (422.5.6.1)", rd.find((x) => x.id === "AC")!.best.steps.some((s) => s.includes("compression (422.5.6.1)")));
}
console.log("5. Minimum beam depth, NSCP 2015 Table 409.3.1.1 (PDF p. 4-62)");
{
  const fyMod = 0.4 + 415 / 700;
  const beam = (spans: number[], h: number, cant = false): UModel => {
    const p = memberProps(rcRect(300, h, 28));
    const xs = spans.reduce<number[]>((a, L) => [...a, a[a.length - 1] + L], [0]);
    const nodes = xs.map((x, i) => ({ id: `N${i}`, x, y: 0 }));
    const members = spans.map((_, i) => ({ id: `B${i}`, a: `N${i}`, b: `N${i + 1}`, ...p, ra: false, rb: false }));
    const supports = cant ? [{ node: "N0", kind: "fixed" as const }] : nodes.map((n, i) => ({ node: n.id, kind: (i === 0 ? "pin" : "rollerY") as "pin" | "rollerY" }));
    return { nodes, members, supports, loads: [], mloads: spans.map((_, i) => ({ key: `W${i}`, member: `B${i}`, kind: "dist" as const, dir: "gY" as const, w1: -10, w2: -10, from: 0, to: null })), selfWeight: true };
  };
  const s1 = minDepth(beam([6], 400), "B0", 400)!;
  yes("simple 6 m beam: L/16", s1.cond === "simple" && s1.div === 16);
  near("simple 6 m: h,min = 6000/16 × (0.4 + 415/700) = 372.3 mm", s1.hmin, (6000 / 16) * fyMod, 1e-9, false);
  yes("simple 6 m, h 400: passes", s1.ok);
  const c2 = beam([6, 6], 400);
  const e = minDepth(c2, "B0", 400)!, e2 = minDepth(c2, "B1", 400)!;
  yes("two equal spans: each is one end continuous (L/18.5)", e.cond === "one" && e2.cond === "one" && e.div === 18.5);
  const c3 = minDepth(beam([6, 6, 6], 300), "B1", 300)!;
  yes("middle of three spans: both ends continuous (L/21)", c3.cond === "both" && c3.div === 21);
  near("both ends 6 m: h,min = 6000/21 × fy factor = 283.7 mm", c3.hmin, (6000 / 21) * fyMod, 1e-9, false);
  const ct = minDepth(beam([2], 300, true), "B0", 300)!;
  yes("2 m cantilever: L/8 = 248 mm, h 300 passes", ct.cond === "cantilever" && ct.div === 8 && ct.ok && Math.abs(ct.hmin - 250 * fyMod) < 1e-9);
  yes("fy 420 MPa: no modifier (409.3.1.1.1)", minDepth(beam([6], 400), "B0", 400, 420)!.fyMod === 1);
  // a shallow 7 m simple beam fails and the design warns
  const m = beam([7], 400), rd = rcChecks(m, solveCombos(m, combosFor(m).filter((c) => c.method === "LRFD")))!;
  yes("simple 7 m, h 400 (min 434 mm): flagged", rd[0].depth!.ok === false && Math.round(rd[0].depth!.hmin) === 434);
  yes("the design warns and points to 409.3.2", rd[0].best.warn.some((w) => w.includes("409.3.1.1") && w.includes("409.3.2")));
  yes("the steps show the minimum depth", rd[0].best.steps.some((s) => s.startsWith("Minimum depth (Table 409.3.1.1")));
  const ok = beam([6], 400), rok = rcChecks(ok, solveCombos(ok, combosFor(ok).filter((c) => c.method === "LRFD")))!;
  yes("simple 6 m, h 400: no depth warning", !rok[0].best.warn.some((w) => w.includes("409.3.1.1")));
  // a frame beam framing only into columns counts as a discontinuous end (simply supported, safe side)
  const f = frame(), fd = rcChecks(f, solveCombos(f, combosFor(f).filter((c) => c.method === "LRFD")))!;
  yes("two-storey frame beams: framing into columns only, taken as simply supported", fd.every((d) => d.depth!.cond === "simple"));
}

writeFileSync("/tmp/sa-rc.json", JSON.stringify(dump));
console.log(`   wrote /tmp/sa-rc.json (${dump.length} member-combination checks)`);
void designBars;
console.log(fails ? `${fails} FAILED of ${n}` : `ALL PASS (${n} comparisons)`);
process.exit(fails ? 1 : 0);
