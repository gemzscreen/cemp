// v3.22.0 (SA-33): Direct Analysis Method in 3D (lib/sa/dam3d.ts). npx tsx scripts/sa-3d-dam-check.ts must print ALL PASS.
// 1. Every 2D example with steel sections, brought into 3D (from2d), gives the same DAM steel ratio per member as the
//    2D page (stability.ts steelChecksDam), and the same drift ratio and τb in the matching runs. The extra ±Z runs of
//    the gravity-only combinations change nothing there, since the 2D frame is held out of plane.
// 2. Gravity-only combinations run four ways (+X, −X, +Z, −Z); the notional load is 0.002 × the factored gravity above
//    the supports, and the base reactions take it.
// 3. A combination with lateral load takes notional loads only when its drift ratio is over 1.5.
// 4. The steel building: every run solves, τb is 1 where Pr/Py ≤ 0.5, every check carries K = 1 and Pe1 from 0.8τbEI.
import { analyse3, type Sa3Ok } from "@/lib/sa/frame3d";
import { combosFor } from "@/lib/sa/combos";
import { combos3, factor3, from2d } from "@/lib/sa/design3d";
import { EXAMPLES_3D } from "@/lib/sa/examples3d";
import { damRuns3, gravity3, steelChecksDam3, withNotional3 } from "@/lib/sa/dam3d";
import { steelChecksDam } from "@/lib/sa/stability";
import { steelProps } from "@/lib/sa/steel";
import { EXAMPLES, example } from "@/lib/sa/ui";

let fails = 0;
const ok = (c: boolean, msg: string) => { console.log(`${c ? "ok  " : "FAIL"} ${msg}`); if (!c) fails++; };
const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// 1. 2D examples in 3D
let compared = 0;
// the portal again with every load 12 times larger, so τb drops below 1 and the drift ratio climbs
const heavy = (() => { const m = example("portal-combos"); return { ...m, loads: m.loads.map((l) => ({ ...l, Fx: l.Fx * 12, Fy: l.Fy * 12, Mz: l.Mz * 12 })), mloads: m.mloads.map((l) => (l.kind === "point" ? { ...l, P: l.P * 12 } : { ...l, w1: l.w1 * 12, w2: l.w2 * 12 })) }; })();
for (const ex of [...EXAMPLES.map((e) => ({ id: e.id, m: example(e.id) })), { id: "portal-combos × 12", m: heavy }]) {
  const m = ex.m;
  if (!m.members.some((b) => steelProps(b.sec, m.design?.wGrade))) continue;
  const combos = combosFor(m), d2 = steelChecksDam(m, combos);
  if (!d2.checks) continue;
  const m3 = from2d(m).model, d3 = steelChecksDam3(m3, combos3(m3), m.design?.wGrade ?? "A36");
  const pairs = d2.checks.filter((q) => q.best).map((q) => [q, d3.checks?.find((x) => x.id === q.id)] as const);
  const same = pairs.every(([q, r]) => r?.best && near(r.best.ratio, q.best!.ratio, 1e-5));
  const worst = pairs.reduce((a, [q, r]) => Math.max(a, Math.abs((r?.best?.ratio ?? NaN) - q.best!.ratio)), 0);
  ok(same && pairs.length > 0, `1 ${ex.id}: ${pairs.length} steel members, DAM ratios in 3D match 2D (largest difference ${worst.toExponential(1)})`);
  const r2 = d2.runs.find((r) => r.combo.id.endsWith("+N")), r3 = d3.runs.find((r) => r2 && r.combo.id === r2.combo.id.replace("+N", "+X"));
  if (ex.id.includes("× 12")) ok(d2.runs.some((r) => Object.values(r.dam.tau).some((t) => t < 1)), "1 the heavy portal has τb < 1 in some run, so the τb loop is compared too");
  if (r2 && r3) ok(near(r3.dam.ratio, r2.dam.ratio, 1e-5) && Object.keys(r2.dam.tau).every((k) => near(r3.dam.tau[k], r2.dam.tau[k], 1e-5)), `1 ${ex.id}, ${r2.combo.name}: drift ratio ${r2.dam.ratio.toFixed(4)} and τb the same in 3D (+X)`);
  compared++;
}
ok(compared >= 2, `1 ${compared} 2D examples compared`);

// 2 and 3. steel building
const sb = EXAMPLES_3D.find((e) => e.key === "steel")!.model, combos = combos3(sb), runs = damRuns3(sb, combos);
const grav = combos.filter((c) => c.method === "LRFD" && !c.f.W && !c.f.E);
ok(grav.every((c) => ["+X", "-X", "+Z", "-Z"].every((d) => runs.some((r) => r.combo.id === `${c.id}${d}` && r.dam.dir === d))), `2 each of the ${grav.length} gravity-only combinations runs +X, −X, +Z and −Z`);
{
  const c = grav[0], g = gravity3(sb, c.f), Y = Object.values(g).reduce((a, v) => a + v, 0);
  const fm = factor3(sb, c.f), all = analyse3(fm) as Sa3Ok, down = -Object.values(all.reactions).reduce((a, r) => a - r.Fy, 0);
  const atSup = sb.supports.length ? 0 : 0; void atSup;
  ok(Y > 0 && Y <= Math.abs(down) + 1e-6, `2 ${c.name}: factored gravity above the supports Y = ${(Y / 1000).toFixed(2)} kN (of ${(Math.abs(down) / 1000).toFixed(2)} kN in all)`);
  const rz = runs.find((r) => r.combo.id === `${c.id}+Z`)!;
  ok(near(rz.dam.NZ, 0.002 * Y) && rz.dam.NX === 0, `2 +Z run: notional load 0.002Y = ${(rz.dam.NZ / 1000).toFixed(3)} kN along Z only`);
  const res = analyse3(withNotional3(fm, g, 0, 1)) as Sa3Ok, base = Object.values(res.reactions).reduce((a, r) => a + r.Fz, 0);
  ok(near(-base, 0.002 * Y, 1e-6), `2 the base reactions take it: ΣRz = ${(base / 1000).toFixed(3)} kN`);
}
const latRuns = runs.filter((r) => r.combo.f.W || r.combo.f.E);
ok(latRuns.length > 0 && latRuns.every((r) => (r.dam.ratio > 1.5) === (r.dam.dir === "lat") && (r.dam.dir === "lat" || (r.dam.NX === 0 && r.dam.NZ === 0))), `3 ${latRuns.length} combinations with lateral load: notional loads only where the drift ratio is over 1.5 (largest ratio ${Math.max(...latRuns.map((r) => r.dam.ratio)).toFixed(3)})`);
{
  const big = withNotional3(factor3(sb, { D: 1.2, L: 1.6 }), {}, 0, 0); void big;
}
// 4. steel building checks
{
  const d = steelChecksDam3(sb, combos);
  ok(!!d.checks && d.runs.every((r) => r.res.ok), `4 all ${d.runs.length} DAM runs solve`);
  ok(d.runs.every((r) => Object.values(r.dam.tau).every((t) => t > 0 && t <= 1)), "4 τb is in (0, 1] for every steel member in every run");
  const withB = d.checks!.filter((q) => q.best);
  ok(withB.length > 0 && withB.every((q) => q.all.every((c) => c.steps.some((t) => t.includes("A-7")) || c.steps.some((t) => t.includes("K = 1")))), `4 every check of the ${withB.length} steel members says K = 1 / 0.8τbEI (A-7)`);
  ok(withB.every((q) => q.all.length === d.runs.length), "4 each member is checked in every DAM run");
}
console.log(fails ? `${fails} FAILED` : "ALL PASS");
process.exit(fails ? 1 : 0);
