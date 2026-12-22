// v3.31.0: dumps the plumbing estimators (est-sanitary, est-water-line) on random inputs for scripts/plumbing-check.py.
// Run: npx tsx scripts/plumbing-dump.ts | python3 scripts/plumbing-check.py
import { CALCS, type Inputs } from "@/lib/calc";
import { runCalc } from "@/lib/calc/core";

let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
const cnt = (hi: number) => (rnd() < 0.35 ? 0 : Math.floor(rnd() * (hi + 1)));
const run = (key: string, v: Inputs) => { const o = runCalc(CALCS[key], v); return o.out ? { v, results: o.out.results, checks: o.out.checks.map((c) => [c.label, c.ok]), materials: o.out.materials } : { v, problem: o.problem }; };
const defaults = (key: string) => Object.fromEntries(CALCS[key].fields.map((f) => [f.key, f.default])) as Inputs;

const san = [run("est-sanitary", defaults("est-sanitary"))];
for (let k = 0; k < 4000; k++) {
  const v = defaults("est-sanitary");
  for (const p of ["g", "u"]) for (const f of ["wc", "lav", "shower", "tub", "sink", "washer", "fd", "ltub"]) v[`${p}_${f}`] = cnt(k % 5 === 0 ? 40 : f === "wc" ? 4 : 3);
  Object.assign(v, { nUp: pick([0, 1, 2, 3, 6]), storeyH: pick([2.8, 3, 3.5]), arm: pick([0.5, 0.75, 1, 1.2, 1.6, 2, 3.2]), brG: pick([0, 4, 6, 12]), brU: pick([0, 3, 8]), drain: pick([5, 12, 15, 31.5, 46]), slope: pick(["1", "2"]), stock: pick([3, 6]), waste: pick([0, 5, 10]) });
  san.push(run("est-sanitary", v));
}
const ws = [run("est-water-line", defaults("est-water-line"))];
for (let k = 0; k < 4000; k++) {
  const v = defaults("est-water-line");
  for (const f of ["wc", "lav", "shower", "tub", "sink", "washer", "lsink", "hb"]) v[f] = cnt(k % 4 === 0 ? 6 : 3);
  Object.assign(v, { kPa: pick([150, 210, 280, 310, 312, 317, 350, 414, 450, 600]), rise: pick([0, 3, 6, 9.5]), run: pick([8, 12.19, 15, 24.38, 25, 40, 60, 61, 70]), bsup: pick([0, 6, 10]), main: pick([0, 12, 20]), branch: pick([0, 1, 1.5, 2.5]), stock: pick([3, 4]), waste: pick([0, 5]) });
  ws.push(run("est-water-line", v));
}
process.stdout.write(JSON.stringify({ san, ws }));
