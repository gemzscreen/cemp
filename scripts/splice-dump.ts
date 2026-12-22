// Splice Zone: levels, best layouts and 400 random layouts per level with the engine's verdict, as JSON for scripts/splice-check.py.
import { SPLICE_LEVELS, evaluate, optimum, lapNeeded, starsOf, HOOPS, STEP, type Design } from "../lib/splice";
let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
console.log(JSON.stringify(SPLICE_LEVELS.map((lv) => {
  const best = optimum(lv);
  const near = (at: number) => Math.round((at + (rnd() - 0.5) * 1500) / STEP) * STEP;
  const designs: Design[] = Array.from({ length: 400 }, (_, k) => Object.fromEntries(lv.runs.map((r) => {
    const base = best!.design[r.id];
    return [r.id, k % 2 ? base.map((l) => ({ at: rnd() < 0.5 ? l.at : near(l.at), len: l.len + (rnd() < 0.7 ? 0 : -STEP), hoop: rnd() < 0.8 ? l.hoop : HOOPS[Math.floor(rnd() * 4)] }))
      : Array.from({ length: Math.floor(rnd() * 5) }, () => ({ at: Math.round((rnd() * lv.length) / STEP) * STEP, len: 400 + Math.floor(rnd() * 20) * STEP, hoop: HOOPS[Math.floor(rnd() * 4)] }))];
  })));
  return { ...lv, best, need: Object.fromEntries(lv.runs.map((r) => [r.id, lapNeeded(lv, r)])), stars: starsOf(lv, evaluate(lv, best!.design)),
    tests: designs.map((d) => { const e = evaluate(lv, d); return { d, pass: e.pass, cost: e.cost, fail: e.checks.filter((c) => !c.ok).map((c) => c.key).sort() }; }) };
})));
