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
import { coefficients, defaultSeis, driftOf, nearSource, nodeWeights, rho20820, rhoFor, seismic, withSeismic, SOILS, SYSTEMS, type Seis, type SeisOpts } from "../lib/sa/seismic";
import { combosFor, solveCombos } from "../lib/sa/combos";
import { crackedRC } from "../lib/sa/cracked";
import { rcRole } from "../lib/sa/design";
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
const tab = { 2: { Ca: [0.16, 0.2, 0.24, 0.28, 0.34], Cv: [0.16, 0.2, 0.32, 0.4, 0.64] }, 4: { Ca: [0.32, 0.4, 0.4, 0.44, 0.44], Cv: [0.32, 0.4, 0.56, 0.64, 0.96] } };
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
  const TA = 0.0853 * 40 ** 0.75, V = (0.64 * 5000) / (8.0 * TA); // steel SMRF R = 8.0 (Table 208-11B, v3.3.0)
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

console.log("6. SE audit fixes (v3.3.0), values read from the NSCP 2015 PDF");
{
  const R = (k: string) => SYSTEMS.find((x) => x.key === k)!.R;
  yes("Table 208-11B p. 2-224: steel SMRF R = 8.0, IMF 4.5, OMF 3.5; Table 208-11A p. 2-223: RC SMRF 8.5, IMRF 5.5, OMRF 3.5",
    R("st-smrf") === 8.0 && R("st-imf") === 4.5 && R("st-omrf") === 3.5 && R("rc-smrf") === 8.5 && R("rc-imrf") === 5.5 && R("rc-omrf") === 3.5);
  near("Table 208-7 p. 2-207: Ca for soil SE in zone 4 = 0.44Na (source A at 5 km, Na = 1.2)", coefficients({ zone: 4, soil: "SE", source: "A", km: 5 }).Ca, 0.44 * 1.2, 1e-12);
  near("Table 208-7: Ca for soil SE in zone 2 stays 0.34", coefficients({ zone: 2, soil: "SE", source: "A", km: 5 }).Ca, 0.34, 1e-12);
  const m = frame([3.5, 3.5, 3.5], [600, 600, 400]);
  for (const k of ["rc-imrf", "rc-omrf", "st-imf", "st-omrf"]) {
    const r = seismic(m, { ...defaultSeis(mass), sys: k });
    yes(`${k} refused in zone 4 (NP in Tables 208-11A/B)`, !r.ok && /not permitted/.test(r.reason));
    yes(`${k} allowed in zone 2`, seismic(m, { ...defaultSeis(mass), zone: 2, sys: k }).ok);
  }
  const s = ok(seismic(m, { ...defaultSeis(mass), km: 5 }));
  near("Ev = 0.5 Ca I: zone 4, SD, Na 1.2, I 1.0 gives 0.264", s.Ev, 0.5 * 0.44 * 1.2 * 1.0, 1e-12);
  near("rho for RC SMRF with no value entered = 1.25 (cap, 208.6.1)", s.rho, 1.25, 1e-12);
  near("rho entered below 1.0 is kept at 1.0", rhoFor({ zone: 4, sys: "rc-smrf", rho: 0.8 }), 1, 1e-12);
  near("rho in zone 2 is 1.0", rhoFor({ zone: 2, sys: "st-smrf" }), 1, 1e-12);
  near("eq. 208-20: rmax 0.3, AB 400 m² gives rho = 2 − 6.1/(0.3 × 20) = 0.9833", rho20820(0.3, 400), 2 - 6.1 / 6, 1e-12);
  const ess = ok(seismic(m, { ...defaultSeis(mass), km: 5, imp: "essential" }));
  near("Ev uses I: essential facility gives 0.5 × 0.528 × 1.5 = 0.396", ess.Ev, 0.396, 1e-12);
  // Steel SMRF base shear goes up by 8.5/8.0 where 2.5CaIW/R or CvIW/(RT) governs (about 6 %).
  const st = ok(seismic(m, { ...defaultSeis(mass), sys: "st-smrf" }));
  near("steel SMRF V uses R = 8.0", st.R, 8.0, 0);
  // Drift, 208.6.4 and 208.6.5: ΔM = 0.7 R Δs; limit 0.025 hs for T < 0.7 s.
  const d = driftOf(m, s); if (!d.ok) throw new Error(d.reason);
  const r = analyse(toEngine(withSeismic(m, s), { E: 1 })) as SaOk, ux = (k: number) => Math.max(r.disp[`L${k}`].ux, r.disp[`R${k}`].ux);
  const want = [1, 2, 3].map((k) => 0.7 * s.R * (ux(k) - (k > 1 ? ux(k - 1) : 0)));
  near("drift storey 1: ΔM = 0.7 R (u1 − 0)", d.rows[2].dm, want[0], 1e-12);
  near("drift storey 3: ΔM = 0.7 R (u3 − u2)", d.rows[0].dm, want[2], 1e-12);
  near(`drift limit: T = ${s.T.toFixed(3)} s < 0.7 s gives 0.025 × 3500 mm`, d.rows[0].lim, 0.025 * 3500, 1e-12);
  yes(`drift check flags: ${d.rows.map((x) => `${x.dm.toFixed(1)}/${x.lim.toFixed(0)} ${x.ok ? "OK" : "NG"}`).join(", ")}`, d.rows.every((x) => x.ok === Math.abs(x.dm) <= x.lim));
  const tall = ok(seismic(frame(Array(10).fill(4), Array(10).fill(500), 200000, 400, 800), { ...defaultSeis(mass), zone: 2, soil: "SE", sys: "st-smrf" }));
  const tallD = driftOf(frame(Array(10).fill(4), Array(10).fill(500), 200000, 400, 800), tall);
  yes("T ≥ 0.7 s uses 0.020 hs", tallD.ok && Math.abs(tallD.rows[0].lim - 0.02 * 4000) < 1e-9);
  yes("ten storeys, 40 m: note that the static procedure needs a regular structure (208.4.8.2)", tall.notes.length === 1 && /regular/.test(tall.notes[0]));
  yes("three storeys, 10.5 m: no note", s.notes.length === 0);
  const t80 = ok(seismic(frame(Array(20).fill(4), Array(20).fill(500), 200000, 400, 800), { ...defaultSeis(mass), zone: 2, soil: "SE", sys: "st-smrf" }));
  yes("80 m: static procedure not allowed (208.4.8.2)", /not allowed/.test(t80.notes[0] ?? ""));
}

console.log("7. Cracked RC stiffness in seismic analysis (208.6.2), v3.3.0");
{
  const um = example("rc-two-storey"), rcm = { ...um, loads: [...um.loads, { key: "e1", node: um.nodes.find((n) => n.y > 0)!.id, Fx: 50, Fy: 0, Mz: 0, lc: "E" as const }] };
  const cs = combosFor(rcm), u5 = cs.find((c) => c.name === "LRFD 5")!, u2 = cs.find((c) => c.name === "LRFD 2")!;
  const runs = solveCombos(rcm, [u5, u2]), cr = crackedRC(rcm);
  const ref5 = analyse(toEngine(cr, u5.f)) as SaOk, ref2 = analyse(toEngine(rcm, u2.f)) as SaOk;
  const dx = (a: SaOk, b: SaOk) => Math.max(...Object.keys(a.disp).map((k) => Math.abs(a.disp[k].ux - b.disp[k].ux)));
  yes("RC columns 0.70 Ig and beams 0.35 Ig in the cracked model", cr.members.every((b, i) => { const o = rcm.members[i]; return Math.abs(b.I / o.I - (rcRole(rcm, b.id) === "column" ? 0.7 : 0.35)) < 1e-12; }));
  near("LRFD 5 (with E) solved on the cracked model", dx(runs[0].res as SaOk, ref5), 0, 1e-12, false);
  near("LRFD 2 (no E) solved on the gross model", dx(runs[1].res as SaOk, ref2), 0, 1e-12, false);
  const off = solveCombos({ ...rcm, design: { f1: 0.5, reverse: true, crackedE: false } }, [u5]);
  near("switched off: LRFD 5 on the gross model", dx(off[0].res as SaOk, analyse(toEngine(rcm, u5.f)) as SaOk), 0, 1e-12, false);
}

writeFileSync("/tmp/sa-seismic.json", JSON.stringify(dump));
console.log(`wrote /tmp/sa-seismic.json (${dump.length} cases)`);
console.log(fails ? `${fails} FAILED of ${n}` : `ALL PASS (${n} checks)`);
process.exit(fails ? 1 : 0);
