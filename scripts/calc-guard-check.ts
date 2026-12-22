// v3.25.0: calculator input guard (runCalc) and strain-compatible flexure. Run: npx tsx scripts/calc-guard-check.ts
import { CALCS, defaults, runCalc, flexure, type Inputs } from "../lib/calc";
import { QTY_LEVELS, levelData } from "../lib/qty";
let fails = 0, n = 0;
const ok = (name: string, pass: boolean, detail = "") => { n++; if (!pass) { fails++; console.log(`FAIL ${name} ${detail}`); } };
const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const bad = (x: unknown) => (typeof x === "number" ? !Number.isFinite(x) : /\b(NaN|Infinity)\b/.test(String(x)));

for (const [k, c] of Object.entries(CALCS)) {
  const d = defaults(c), base = runCalc(c, d);
  ok(`${k} defaults run`, !!base.out, base.problem ?? "");
  ok(`${k} defaults unchanged by the guard`, JSON.stringify(base.out) === JSON.stringify(c.compute(d)));
  for (const f of c.fields) if (f.type === "number") {
    for (const v of ["", "  ", "abc", "1,500", -1]) ok(`${k}.${f.key}=${JSON.stringify(v)} is refused`, !!runCalc(c, { ...d, [f.key]: v }).problem);
    for (const v of [0, 1e9]) { const r = runCalc(c, { ...d, [f.key]: v }); ok(`${k}.${f.key}=${v} never shows NaN or Infinity`, !r.out || !r.out.results.some((x) => bad(x.value))); }
  }
}
for (const lv of QTY_LEVELS) ok(`quantity game level ${lv.id} still runs`, !!levelData(lv));

// flexure: yielding case = the textbook formula; non-yielding case = force equilibrium with the steel at Es·εt
const y = flexure(1256.637, 300, 450, 21, 415);
ok("yielding: Mn = As·fy·(d − a/2)", y.yields && near(y.Mn, 1256.637 * 415 * (450 - (1256.637 * 415) / (0.85 * 21 * 300) / 2)));
for (const [As, b, d, fc, fy] of [[3927, 300, 450, 21, 415], [6000, 250, 400, 28, 415], [5000, 300, 500, 21, 520]]) {
  const s = flexure(As, b, d, fc, fy);
  ok(`As ${As}: steel below yield`, !s.yields && s.fs < fy);
  ok(`As ${As}: C = T`, near(0.85 * fc * b * s.a, As * s.fs));
  ok(`As ${As}: plane sections`, near(s.et / (d - s.c), 0.003 / s.c));
  ok(`As ${As}: below the fy answer`, s.Mn < As * fy * (d - (As * fy) / (0.85 * fc * b) / 2));
}
// continuous at the balanced steel area
const fy = 415, d = 450, cb = (0.003 * d) / (0.003 + fy / 200000), Asb = (0.85 * 21 * 300 * 0.85 * cb) / fy;
ok("continuous at balance", near(flexure(Asb * 0.9999, 300, d, 21, fy).Mn, flexure(Asb * 1.0001, 300, d, 21, fy).Mn, 1e-3));
const an = CALCS["beam-flexure-analysis"], over: Inputs = { ...defaults(an), nbars: 8, db: 25 };
ok("over-reinforced beam says the steel doesn't yield", !!runCalc(an, over).out?.checks.some((c) => c.label === "Tension steel yields" && !c.ok));
console.log(fails ? `${fails} of ${n} FAILED` : `ALL PASS (${n} checks)`);
process.exit(fails ? 1 : 0);
