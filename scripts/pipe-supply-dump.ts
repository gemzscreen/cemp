// v3.28.0: dumps the Pipe Puzzle water-supply levels, the engine's optimum and verdicts on random designs for
// scripts/pipe-supply-check.py. Run: npx tsx scripts/pipe-supply-dump.ts | python3 scripts/pipe-supply-check.py
import { SUPPLY_LEVELS, WSIZES, selements, sevaluate, soptimum, type SDesign } from "@/lib/pipe/supply";

let seed = 11;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const out = SUPPLY_LEVELS.map((lv) => {
  const opt = soptimum(lv)!;
  const samples = Array.from({ length: 3000 }, (_, n) => {
    const x: SDesign = { size: {} };
    for (const e of selements(lv)) {
      const i = WSIZES.indexOf(opt.design.size[e.id]);
      x.size[e.id] = n % 2 ? (rnd() < 0.25 ? WSIZES[Math.max(0, Math.min(4, i + (rnd() < 0.5 ? 1 : -1)))] : opt.design.size[e.id]) : WSIZES[Math.floor(rnd() * 5)];
    }
    const r = sevaluate(lv, x);
    return { x, pass: r.pass, cost: r.cost.total, fails: r.checks.filter((c) => !c.ok).map((c) => c.key).sort() };
  });
  return { lv, opt, samples };
});
process.stdout.write(JSON.stringify(out));
