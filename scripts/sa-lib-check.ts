// v2.18.0: checks the Structural Analysis section library and self-weight.
// Run: npx tsx scripts/sa-lib-check.ts  (must print ALL PASS)
// 1) W shapes: A and Ix computed from nominal plates vs the AISC Shapes Database tabulated values (which include fillets):
//    ours must be at or below the table (fillets ignored) and within 7% (A) and 5% (Ix).
// 2) Self-weight: reactions of every example with self-weight on must sum to Σ γ·A·L.
import { LIBRARY, MATERIALS, selfWeight } from "@/lib/sa/library";
import { analyse } from "@/lib/sa";
import { EXAMPLES, example, toEngine } from "@/lib/sa/ui";
import { materialsUsed, sectionsUsed } from "@/lib/sa/inventory";

const AISC: Record<string, [number, number]> = { // A in², Ix in⁴
  W6x9: [2.68, 16.4], W6x15: [4.43, 29.1], W8x10: [2.96, 30.8], W8x18: [5.26, 61.9], W8x31: [9.13, 110],
  W10x22: [6.49, 118], W10x33: [9.71, 171], W12x26: [7.65, 204], W12x35: [10.3, 285], W14x30: [8.85, 291], W16x31: [9.13, 375],
};
let fails = 0;
const ok = (cond: boolean, msg: string) => { console.log(`${cond ? "ok  " : "FAIL"} ${msg}`); if (!cond) fails++; };
for (const [k, [A, I]] of Object.entries(AISC)) {
  const s = LIBRARY.find((x) => x.key === k);
  if (!s) { ok(false, `${k} missing`); continue; }
  const a = s.A / 25.4 ** 2, i = s.I / 25.4 ** 4;
  ok(a <= A * 1.005 && a >= A * 0.93 && i <= I * 1.005 && i >= I * 0.95, `${k}: A ${a.toFixed(2)} vs ${A} in² (${((a / A - 1) * 100).toFixed(1)}%), Ix ${i.toFixed(1)} vs ${I} in⁴ (${((i / I - 1) * 100).toFixed(1)}%)`);
}
// RC: E = 4700√f'c (NSCP 419.2.2.1)
ok(MATERIALS.find((m) => m.key === "c21")!.E === Math.round(4700 * Math.sqrt(21)), "concrete E 21 MPa = 21,538 MPa");
const rc = LIBRARY.find((s) => s.key === "RC300x600-21")!;
ok(rc.A === 180000 && Math.abs(rc.I - 300 * 600 ** 3 / 12) < 1e-6, "RC 300×600: A = 180,000 mm², I = bh³/12");

for (const e of EXAMPLES) {
  const m = { ...example(e.id), loads: [], mloads: [], selfWeight: true };
  m.members = m.members.map((b) => ({ ...b, g: 77 }));
  const W = m.members.reduce((s, b) => {
    const A = m.nodes.find((n) => n.id === b.a)!, B = m.nodes.find((n) => n.id === b.b)!;
    return s + selfWeight(b.A, 77) * Math.hypot(B.x - A.x, B.y - A.y);
  }, 0);
  const r = analyse(toEngine(m));
  if (!r.ok) { ok(false, `${e.id}: ${r.reason}`); continue; }
  const Ry = Object.values(r.reactions).reduce((s, x) => s + x.Ry, 0) / 1000;
  const Rx = Object.values(r.reactions).reduce((s, x) => s + x.Rx, 0) / 1000;
  ok(Math.abs(Ry - W) <= 1e-6 * Math.max(W, 1) && Math.abs(Rx) < 1e-6, `${e.id}: self-weight ΣRy ${Ry.toFixed(4)} kN = Σ γAL ${W.toFixed(4)} kN, ΣRx ${Rx.toExponential(1)}`);
}
// v3.6.0 (SA-18): Materials and Sections tabs group every member exactly once.
for (const e of EXAMPLES) {
  const m = example(e.id), mats = materialsUsed(m), secs = sectionsUsed(m);
  const ids = (l: { members: string[] }[]) => l.flatMap((u) => u.members).sort().join(",");
  const all = m.members.map((b) => b.id).sort().join(",");
  ok(ids(mats) === all && ids(secs) === all && new Set(mats.map((u) => u.key)).size === mats.length && new Set(secs.map((u) => u.key)).size === secs.length,
    `${e.id}: ${mats.length} material(s), ${secs.length} section(s), every member listed once`);
}
{
  const m = example("rc-two-storey"), mats = materialsUsed(m), secs = sectionsUsed(m);
  ok(mats.length === 1 && mats[0].name === "Concrete f′c 28 MPa" && !mats[0].custom, `rc-two-storey material: ${mats.map((u) => u.name).join(", ")}`);
  ok(secs.length === 2 && secs.every((u) => !u.custom && u.group === "RC rectangle") && secs.find((u) => u.key === "RC300x300-28")?.members.length === 4, `rc-two-storey sections: ${secs.map((u) => `${u.name} × ${u.members.length}`).join(", ")}`);
  const edited = { ...m, members: m.members.map((b) => (b.id === "AB" ? { ...b, E: 20000, sec: undefined } : b)) };
  const em = materialsUsed(edited), es = sectionsUsed(edited);
  ok(em.length === 2 && em.some((u) => u.custom && u.members.join() === "AB") && es.length === 3 && es.some((u) => u.custom && u.members.join() === "AB"), "an edited member becomes a custom material and section of its own");
}
console.log(fails ? `${fails} FAILED` : "ALL PASS");
process.exit(fails ? 1 : 0);
