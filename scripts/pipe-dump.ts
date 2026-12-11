// Dumps Pipe Puzzle levels, the engine's optimum and evaluations of random designs as JSON for scripts/pipe-check.py.
// Run: npx tsx scripts/pipe-dump.ts | python3 scripts/pipe-check.py
import { PIPE_LEVELS, SIZES, elements, joinOf, evaluate, optimum, type Design } from "@/lib/pipe";

let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];
const out = PIPE_LEVELS.map((lv) => {
  const opt = optimum(lv)!;
  const samples = Array.from({ length: 3000 }, (_, n) => {
    const x: Design = { size: {}, slope: {}, fit: {} };
    if (n % 2) { // half the samples: the optimum with a few random size/slope/fitting changes (exercises passing designs)
      Object.assign(x, JSON.parse(JSON.stringify(opt.design)));
      for (const e of elements(lv)) if (rnd() < 0.2) { const i = SIZES.indexOf(x.size[e.id]); x.size[e.id] = SIZES[Math.max(0, Math.min(5, i + (rnd() < 0.6 ? 1 : -1)))]; }
      for (const e of elements(lv)) if (joinOf(lv, e.id) && rnd() < 0.1) x.fit[e.id] = x.fit[e.id] === "tee" ? "wye" : "tee";
      lv.segs.forEach((s) => { if (s.dir === "h" && rnd() < 0.1) x.slope[s.id] = x.slope[s.id] === 2 ? 1 : 2; });
    } else {
      for (const e of elements(lv)) { x.size[e.id] = pick(SIZES.slice(rnd() < 0.7 ? 1 : 0, rnd() < 0.8 ? 5 : 6)); if (joinOf(lv, e.id)) x.fit[e.id] = rnd() < 0.5 ? "tee" : "wye"; }
      lv.segs.forEach((s) => { if (s.dir === "h") x.slope[s.id] = rnd() < 0.7 ? 2 : 1; });
    }
    const r = evaluate(lv, x);
    return { x, pass: r.pass, cost: r.cost.total, fails: r.checks.filter((c) => !c.ok).map((c) => c.key).sort() };
  });
  return { lv, opt, samples };
});
process.stdout.write(JSON.stringify(out));
