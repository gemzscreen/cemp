// v2.26.0 (SA-13) NSCP 2015 Section 208 static lateral forces: npx tsx scripts/sa-seismic-check.ts must print ALL PASS.
// 1. Table values: Ca and Cv for every soil in zones 2 and 4; Na and Nv at the table distances and between them.
// 2. A three-storey RC frame worked by hand (zone 4, SD, source A at 5 km): T, the four base shear limits, which one
//    governs, and the storey forces.
// 3. A ten-storey steel frame in zone 2 (T > 0.7 s): Ft = 0.07 T V at the top, and the 0.25 V cap.
// 4. Method B: the modal period is used below 1.3 TA and capped above it.
// 5. The forces as load case E: the base shear reaction equals V, a second "put in" replaces them, the E
//    combinations pick them up; the weight equals the modal analysis mass; refusals.
// Writes /tmp/sa-seismic.json for scripts/sa-seismic-check.py (an independent recalculation).
import { writeFileSync } from "node:fs";
import { analyse, type SaOk } from "../lib/sa";
import { G_MM, modalOf } from "../lib/sa/modal";
import { coefficients, defaultSeis, nearSource, nodeWeights, seismic, withSeismic, SOILS, type Seis, type SeisOpts } from "../lib/sa/seismic";
import { combosFor } from "../lib/sa/combos";
import { EXAMPLES, example, toEngine, type UModel } from "../lib/sa/ui";

let fails = 0, n = 0;
const near = (name: string, got: number, want: number, rel: number, show = true) => {
  n++; const good = Math.abs(got - want) <= rel * Math.max(Math.abs(want), 1e-12); if (!good) fails++;
  if (!good || show) console.log(`${good ? "ok  " : "FAIL"} ${name}: ${+got.toPrecision(7)} vs ${+want.toPrecision(7)}`);
};
const yes = (name: string, c: boolean) => { n++; if (!c) fails++; console.log(`${c ? "ok  " : "FAIL"} ${name}`); };
const ok = (s: Seis) => { if (!s.ok) throw new Error(s.reason); return s; };
const dump: { name: string; o: SeisOpts; w: { h: number; w: number }[]; TB: number | null; V: number; Ft: number; T: number; F: number[] }[] = [];
const keep = (name: string, m: UModel, o: SeisOpts, s: Extract<Seis, { ok: true }>) => {
  const wN = nodeWeights(m, o.mass);
  dump.push({ name, o, w: m.nodes.map((nd) => ({ h: nd.y - s.base, w: wN[nd.id] ?? 0 })), TB: s.TB, V: s.V, Ft: s.Ft, T: s.T, F: s.levels.map((l) => l.F) });
};

console.log("1. Tables");
const tab = { 2: { Ca: [0.16, 0.2, 0.24, 0.28, 0.34], Cv: [0.16, 0.2, 0.32, 0.4, 0.64] }, 4: { Ca: [0.32, 0.4, 0.4, 0.44, 0.36], Cv: [0.32, 0.4, 0.56, 0.64, 0.96] } };
for (const zone of [2, 4] as const) SOILS.forEach((soil, i) => {
  const c = coefficients({ zone, soil, source: "C", km: 20 });
  yes(`zone ${zone}, ${soil}: Ca = ${c.Ca}, Cv = ${c.Cv}`, Math.abs(c.Ca - tab[zone].Ca[i]) < 1e-12 && Math.abs(c.Cv - tab[zone].Cv[i]) < 1e-12);
});
for (const [s, km, Na, Nv] of [["A", 0, 1.5, 2.0], ["A", 2, 1.5, 2.0], ["A", 3.5, 1.35, 1.8], ["A", 5, 1.2, 1.6], ["A", 7.5, 1.1, 1.4], ["A", 10, 1.0, 1.2], ["A", 12.5, 1.0, 1.1], ["A", 30, 1.0, 1.0], ["B", 2, 1.3, 1.6], ["B", 5, 1.0, 1.2], ["B", 10, 1.0, 1.0], ["C", 1, 1.0, 1.0]] as ["A" | "B" | "C", number, number, number][]) {
  const r = nearSource(s, km);
  yes(`source ${s} at ${km} km: Na = ${r.Na.toFixed(3)}, Nv = ${r.Nv.toFixed(3)}`, Math.abs(r.Na - Na) < 1e-12 && Math.abs(r.Nv - Nv) < 1e-12);
}

// A frame of `storeys` levels, two columns, floor weights as D joint loads (kN) and no member weight.
const frame = (h: number[], w: number[], E = 25000, Ic = 2133, Ib = 3125): UModel => {
  const nodes = [{ id: "L0", x: 0, y: 0 }, { id: "R0", x: 6, y: 0 }], members = [], loads = [];
  let y = 0;
  for (let j = 1; j <= h.length; j++) {
    y += h[j - 1];
    nodes.push({ id: `L${j}`, x: 0, y }, { id: `R${j}`, x: 6, y });
    members.push({ id: `CL${j}`, a: `L${j - 1}`, b: `L${j}`, E, A: 160000, I: Ic, ra: false, rb: false, g: 0 }, { id: `CR${j}`, a: `R${j - 1}`, b: `R${j}`, E, A: 160000, I: Ic, ra: false, rb: false, g: 0 }, { id: `B${j}`, a: `L${j}`, b: `R${j}`, E, A: 150000, I: Ib, ra: false, rb: false, g: 0 });
    loads.push({ key: `wl${j}`, node: `L${j}`, Fx: 0, Fy: -w[j - 1] / 2, Mz: 0, lc: "D" as const }, { key: `wr${j}`, node: `R${j}`, Fx: 0, Fy: -w[j - 1] / 2, Mz: 0, lc: "D" as const });
  }
  return { nodes, members, supports: [{ node: "L0", kind: "fixed" }, { node: "R0", kind: "fixed" }], loads, mloads: [], selfWeight: false };
};
const mass = { selfWeight: false, factors: { D: 1, L: 0 } };

console.log("2. Three-storey RC frame by hand");
{
  const m = frame([3.5, 3.5, 3.5], [600, 600, 400]), o: SeisOpts = { ...defaultSeis(mass), km: 5 };
  const s = ok(seismic(m, o));
  keep("three-storey", m, o, s);
  // Hand working: Na = 1.2, Nv = 1.6; Ca = 0.44 × 1.2 = 0.528; Cv = 0.64 × 1.6 = 1.024; hn = 10.5 m;
  // TA = 0.0731 × 10.5^0.75 = 0.42639 s; W = 1600 kN.
  const TA = 0.0731 * Math.exp(0.75 * Math.log(10.5));
  near("TA (s)", s.TA, 0.426392, 1e-5);
  near("W (kN)", s.W, 1600, 1e-12);
  near("V by 208-8 = 1.024 × 1600 / (8.5 × TA)", s.V1, 1638.4 / (8.5 * TA), 1e-12);
  near("Vmax by 208-9 = 2.5 × 0.528 × 1600 / 8.5 = 248.47", s.Vmax, 248.4705882, 1e-9);
  near("Vmin by 208-10 = 0.11 × 0.528 × 1600 = 92.93", s.Vmin, 92.928, 1e-9);
  near("zone 4 minimum by 208-11 = 0.8 × 0.4 × 1.6 × 1600 / 8.5 = 96.38", s.V4!, 96.37647059, 1e-9);
  yes(`208-9 governs (${s.governs}), T ≤ 0.7 s so Ft = 0`, s.governs === "208-9" && s.Ft === 0);
  // w·h = 2100, 4200, 4200 (Σ 10500): F = 0.2 V, 0.4 V, 0.4 V.
  near("roof force = 0.4 V", s.levels[0].F, 0.4 * 248.4705882, 1e-9);
  near("level 2 force = 0.4 V", s.levels[1].F, 0.4 * 248.4705882, 1e-9);
  near("level 1 force = 0.2 V", s.levels[2].F, 0.2 * 248.4705882, 1e-9);
  yes("each level's force is split equally between its two nodes", s.levels.every((l) => Math.abs(l.nodes[0].F - l.nodes[1].F) < 1e-9));
  const imp = ok(seismic(m, { ...o, imp: "essential" }));
  near("essential facility: V × 1.5", imp.V, 1.5 * s.V, 1e-12);
}

console.log("3. Ten-storey steel frame, zone 2, soft soil");
{
  const m = frame(Array(10).fill(4), Array(10).fill(500), 200000, 400, 800), o: SeisOpts = { ...defaultSeis(mass), zone: 2, soil: "SE", sys: "st-smrf" };
  const s = ok(seismic(m, o));
  keep("ten-storey", m, o, s);
  const TA = 0.0853 * 40 ** 0.75, V = (0.64 * 5000) / (8.5 * TA);
  near("TA = 0.0853 × 40^0.75", s.T, TA, 1e-12);
  near("V by 208-8 governs", s.V, V, 1e-12);
  yes(`governs: ${s.governs}`, s.governs === "208-8");
  near("Ft = 0.07 T V", s.Ft, 0.07 * TA * V, 1e-12);
  near("storey forces add up to V", s.levels.reduce((a, l) => a + l.F, 0), s.V, 1e-12);
  near("roof force = Ft + (V − Ft) × 500 × 40 / Σ wh", s.levels[0].F, 0.07 * TA * V + ((V - 0.07 * TA * V) * 20000) / (500 * 4 * 55), 1e-12);
  const c = ok(seismic(m, { ...o, sys: "custom", R: 8.5, Ct: 0.25 }));
  near("with T = 0.25 × 40^0.75 = 3.98 s, Ft is capped at 0.25 V", c.Ft, 0.25 * c.V, 1e-12);
  keep("ten-storey custom", m, { ...o, sys: "custom", R: 8.5, Ct: 0.25 }, c);
}

console.log("4. Method B");
{
  const stiff = frame([3.5, 3.5, 3.5], [600, 600, 400], 25000, 20000, 30000), soft = frame([3.5, 3.5, 3.5], [600, 600, 400], 25000, 300, 500);
  for (const [name, m] of [["stiff", stiff], ["flexible", soft]] as [string, UModel][]) {
    const o: SeisOpts = { ...defaultSeis(mass), method: "B" }, s = ok(seismic(m, o));
    const md = modalOf(m, mass, 12); if (!md.ok) throw new Error(md.reason);
    const TB = md.modes.reduce((a, x) => (x.mx > a.mx ? x : a)).T;
    near(`${name}: TB from the modal analysis`, s.TB!, TB, 1e-12);
    near(`${name}: T used = min(TB, 1.3 TA)`, s.T, Math.min(TB, 1.3 * s.TA), 1e-12);
    yes(`${name}: ${TB < 1.3 * s.TA ? "TB is used" : "capped at 1.3 TA"}`, name === "stiff" ? TB < 1.3 * s.TA : TB > 1.3 * s.TA);
    keep(`method B ${name}`, m, o, s);
  }
}

console.log("5. As load case E");
{
  const m = frame([3.5, 3.5, 3.5], [600, 600, 400]), o: SeisOpts = { ...defaultSeis(mass), km: 5 }, s = ok(seismic(m, o));
  const m2 = withSeismic(m, s), r = analyse(toEngine(m2, { E: 1 })) as SaOk;
  near("E alone: the base reactions add up to −V", Object.values(r.reactions).reduce((a, x) => a + x.Rx, 0) / 1000, -s.V, 1e-9);
  const m3 = withSeismic(m2, ok(seismic(m2, o)));
  yes("putting them in again replaces them (6 seismic loads, not 12) and the E loads add no weight", m3.loads.filter((l) => l.key.startsWith("eq-")).length === 6 && Math.abs(ok(seismic(m3, o)).W - s.W) < 1e-9);
  const cs = combosFor(m2).map((c) => c.id);
  yes(`the combinations take E both ways (${cs.filter((x) => x.includes("U5") || x.includes("U7")).join(", ")})`, ["U5", "U5-E", "U7", "U7-E"].every((x) => cs.includes(x)));
  for (const e of EXAMPLES) {
    const um = example(e.id), mo = { selfWeight: true, factors: { D: 1, L: 0.25 } }, sw = nodeWeights(um, mo), md = modalOf(um, mo, 2);
    if (md.ok) near(`${e.name}: node weights add up to the modal mass × g`, Object.values(sw).reduce((a, v) => a + v, 0), (md.total * G_MM) / 1000, 1e-9, false);
    const sr = seismic(um, defaultSeis(mo));
    yes(`${e.name}: ${sr.ok ? `V = ${sr.V.toFixed(2)} kN on W = ${sr.W.toFixed(1)} kN` : sr.reason}`, sr.ok || /base level|no height/.test(sr.reason));
  }
  yes("no supports is refused", !seismic({ ...m, supports: [] }, o).ok);
  yes("a weightless frame is refused", !seismic({ ...m, loads: [] }, o).ok);
}

writeFileSync("/tmp/sa-seismic.json", JSON.stringify(dump));
console.log(`wrote /tmp/sa-seismic.json (${dump.length} cases)`);
console.log(fails ? `${fails} FAILED of ${n}` : `ALL PASS (${n} checks)`);
process.exit(fails ? 1 : 0);
