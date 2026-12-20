// v3.17.0 (SA-29): checks modal analysis and the NSCP 208 static force procedure in 3D (lib/sa/modal3d.ts,
// lib/sa/seismic3d.ts): closed-form periods, the 2D panel's numbers for 2D models brought into 3D, forces in X and Z,
// accidental torsion, Ev and ρ in the combinations, drift and saving.
// Run: npx tsx scripts/sa-3d-seismic-check.ts  (must print ALL PASS)
import { analyse3, type Sa3Ok } from "@/lib/sa";
import type { Sa3Model } from "@/lib/sa/frame3d";
import { accTorsion3, combos3, factor3, from2d, member3Props } from "@/lib/sa/design3d";
import { modal3, nodeWeights3 } from "@/lib/sa/modal3d";
import { cracked3, drift3, seismic3, withSeismic3, withoutSeismic3 } from "@/lib/sa/seismic3d";
import { defaultSeis, seismic } from "@/lib/sa/seismic";
import { G_MM } from "@/lib/sa/modal";
import { EXAMPLES_3D } from "@/lib/sa/examples3d";
import { parse3, stored3 } from "@/lib/sa/store3d";
import { sec3Props } from "@/lib/sa/edit3d";
import { example } from "@/lib/sa/ui";

let fails = 0;
const ok = (c: boolean, msg: string) => { console.log(`${c ? "ok  " : "FAIL"} ${msg}`); if (!c) fails++; };
const rel = (a: number, b: number) => Math.abs(a - b) / Math.max(Math.abs(b), 1e-12);
const mass = { selfWeight: false, factors: { D: 1, L: 0 } };

// 1. a cantilever column with a weight on top: T = 2π √(m L³ / 3EI) about each axis
{
  const w = member3Props("W10x33")!, L = 3500, Wt = 200e3, mt = Wt / G_MM;
  const m: Sa3Model = { nodes: [{ id: "A", x: 0, y: 0, z: 0 }, { id: "B", x: 0, y: L, z: 0 }], members: [{ id: "C", a: "A", b: "B", ...w }],
    supports: [{ node: "A", ux: true, uy: true, uz: true, rx: true, ry: true, rz: true }], loads: [{ node: "B", Fy: -Wt }] };
  const md = modal3(m, mass);
  ok(md.ok && rel(md.mass, mt) < 1e-12, `the weight on top becomes ${md.ok ? md.mass.toFixed(4) : "–"} t of mass (W/g)`);
  if (md.ok) {
    const Ts = [w.Iy, w.Iz].map((I) => 2 * Math.PI * Math.sqrt((mt * L ** 3) / (3 * w.E * I))).sort((a, b) => b - a);
    const sway = md.modes.filter((q) => q.dir === "X" || q.dir === "Z").map((q) => q.T).sort((a, b) => b - a);
    ok(rel(sway[0], Ts[0]) < 1e-9 && rel(sway[1], Ts[1]) < 1e-9, `sway periods ${sway[0].toFixed(4)} s and ${sway[1].toFixed(4)} s against 2π√(mL³/3EI) = ${Ts[0].toFixed(4)} and ${Ts[1].toFixed(4)} s`);
    const xs = md.modes.find((q) => q.dir === "X")!;
    ok(rel(xs.mx, 1) < 1e-9 && xs.mz < 1e-9, "a single mass sways with all of its mass in one direction (100 %)");
    const vert = md.modes.find((q) => q.dir === "Y");
    ok(!!vert && rel(vert.T, 2 * Math.PI * Math.sqrt((mt * L) / (w.E * w.A))) < 1e-9, "the vertical mode has T = 2π√(mL/EA)");
  }
}
// 2. self-weight and live share count as mass; upward loads don't
{
  const sb = EXAMPLES_3D.find((e) => e.key === "steel")!.model;
  const w0 = nodeWeights3(sb, { selfWeight: false, factors: { D: 1, L: 0 } }), w1 = nodeWeights3(sb, { selfWeight: true, factors: { D: 1, L: 0.25 } });
  const sum = (o: Record<string, number>) => Object.values(o).reduce((a, v) => a + v, 0);
  const D = analyse3(factor3({ ...sb, supports: sb.nodes.map((n) => ({ node: n.id, uy: true, ux: true, uz: true, rx: true, ry: true, rz: true })) }, { D: 1 })) as Sa3Ok;
  const dTot = Object.values(D.reactions).reduce((a, q) => a + q.Fy, 0);
  ok(rel(sum(w0), dTot) < 1e-9, `dead load only: total weight ${(sum(w0) / 1000).toFixed(2)} kN = the dead load`);
  ok(sum(w1) > sum(w0), `with self-weight and a quarter of the live load: ${(sum(w1) / 1000).toFixed(2)} kN`);
  const up = nodeWeights3({ ...sb, loads: [{ node: "A1-1", Fy: 1e6 }], memberLoads: [] }, mass);
  ok(Object.values(up).every((v) => v === 0), "an upward load carries no mass");
}

// 3. the 2D seismic panel's numbers for 2D models brought into 3D (Method A)
for (const id of ["rc-two-storey", "portal-combos"]) {
  const m2 = example(id), m3 = from2d(m2).model, o = { ...defaultSeis({ selfWeight: true, factors: { D: 1, L: 0 } }), mass: { selfWeight: !!m2.selfWeight, factors: { D: 1, L: 0 } } };
  const s2 = seismic(m2, o), s3 = seismic3(m3, o, "X");
  if (!s2.ok || !s3.ok) { ok(false, `${id}: both procedures run (${s2.ok ? "" : s2.reason} ${s3.ok ? "" : s3.reason})`); continue; }
  const lv = s2.levels.every((l, i) => Math.abs(l.h - s3.levels[i].h) < 1e-9 && rel(s3.levels[i].F, l.F) < 1e-6);
  ok(rel(s3.W, s2.W) < 1e-6 && rel(s3.V, s2.V) < 1e-6 && rel(s3.TA, s2.TA) < 1e-12 && lv && s3.governs === s2.governs,
    `${id}: W ${s3.W.toFixed(2)} kN, TA ${s3.TA.toFixed(4)} s, V ${s3.V.toFixed(2)} kN (${s3.governs}) and every storey force as in 2D`);
}

// 4. the steel building in X and in Z: forces add up to V, along the right axis; accidental torsion; Method B
{
  const sb = EXAMPLES_3D.find((e) => e.key === "steel")!.model, base = withoutSeismic3({ ...sb, loads: sb.loads.filter((l) => l.lc !== "E") });
  const o = { ...defaultSeis({ selfWeight: true, factors: { D: 1, L: 0 } }), sys: "st-smrf" };
  for (const dir of ["X", "Z"] as const) {
    const s = seismic3(base, o, dir);
    if (!s.ok) { ok(false, `steel building ${dir}: ${s.reason}`); continue; }
    const k = dir === "X" ? "Fx" : "Fz", other = dir === "X" ? "Fz" : "Fx", tot = s.loads.reduce((a, l) => a + (l[k] ?? 0), 0);
    ok(rel(tot, s.V * 1000) < 1e-9 && s.loads.every((l) => !l[other] && l.lc === "E" && l.src === "eq"), `steel building, ${dir}: V = ${s.V.toFixed(2)} kN, all of it along ${dir} as load case E`);
    const mE = withSeismic3(base, s), r = analyse3(factor3(mE, { E: 1 })) as Sa3Ok;
    const R = Object.values(r.reactions).reduce((a, q) => a + q[k], 0);
    ok(rel(-R, s.V * 1000) < 1e-9, `steel building, ${dir}: the base reactions carry the base shear`);
    const t = accTorsion3(mE, 1), extra = t.loads.slice(mE.loads.length);
    ok(extra.length > 0 && Math.abs(extra.reduce((a, l) => a + (l[k] ?? 0), 0)) < 1e-6, `steel building, ${dir}: accidental torsion adds forces that sum to zero (a torque only)`);
    const d = drift3(base, s);
    // ΔM = 0.7 R Δs (208-21) against 0.025 hs (T < 0.7 s) or 0.020 hs (208.6.5.1); this frame is weak about Z, so Z may fail
    ok(d.ok && d.rows.length === s.levels.length && d.rows.every((q) => Math.abs(q.dm - 0.7 * s.R * q.ds) < 1e-9 && q.lim === (s.T < 0.7 ? 0.025 : 0.02) * q.hs * 1000 && q.ok === (Math.abs(q.dm) <= q.lim)),
      `steel building, ${dir}: storey drift ΔM ${d.ok ? d.rows.map((q) => q.dm.toFixed(1)).join(", ") : "–"} mm against ${d.ok ? d.rows[0].lim.toFixed(0) : "–"} mm (${d.ok && d.rows.every((q) => q.ok) ? "within" : "over the limit, as expected for the weak way"})`);
    const sB = seismic3(base, { ...o, method: "B" }, dir);
    ok(sB.ok && sB.TB != null && sB.T <= sB.Tcap + 1e-12 && sB.T >= Math.min(sB.TB, sB.Tcap) - 1e-12, `steel building, ${dir}, Method B: modal T = ${sB.ok ? sB.TB?.toFixed(3) : "–"} s, used ${sB.ok ? sB.T.toFixed(3) : "–"} s (cap ${sB.ok ? sB.Tcap.toFixed(3) : "–"} s)`);
  }
  // putting the forces in twice replaces them; Ev and ρ go into the combinations
  const s = seismic3(base, o, "X");
  if (s.ok) {
    const once = withSeismic3(base, s), twice = withSeismic3(once, s);
    ok(twice.loads.length === once.loads.length, "putting the seismic forces in again replaces them");
    const c5 = combos3(once).find((c) => c.id === "U5");
    ok(!!c5 && Math.abs((c5.f.D ?? 0) - (1.2 + s.Ev)) < 1e-12 && Math.abs((c5.f.E ?? 0) - s.rho) < 1e-12, `LRFD 5 becomes (1.2 + ${s.Ev.toFixed(3)})D + ${s.rho.toFixed(2)}E (208.6.1)`);
    const back = parse3(JSON.parse(JSON.stringify(stored3(once))));
    ok(!!back && back.loads.filter((l) => l.src === "eq").length === s.loads.length && back.design?.ev === s.Ev && back.design?.rho === s.rho, "saving keeps the seismic forces' mark and Ev, ρ");
  }
}

// 5. cracked RC for seismic work
{
  const m: Sa3Model = { nodes: [{ id: "A", x: 0, y: 0, z: 0 }, { id: "B", x: 0, y: 3000, z: 0 }, { id: "C", x: 5000, y: 3000, z: 0 }], supports: [], loads: [],
    members: [{ id: "K", a: "A", b: "B", ...sec3Props("RC400x400-28")! }, { id: "G", a: "B", b: "C", ...sec3Props("RC300x600-28")! }, { id: "S", a: "B", b: "C", ...sec3Props("W12x35")! }] };
  const c = cracked3(m), by = (id: string) => [m.members.find((b) => b.id === id)!, c.members.find((b) => b.id === id)!];
  const [k0, k1] = by("K"), [g0, g1] = by("G"), [s0, s1] = by("S");
  ok(rel(k1.Iz, 0.7 * k0.Iz) < 1e-12 && rel(g1.Iy, 0.35 * g0.Iy) < 1e-12 && s1.Iz === s0.Iz, "cracked RC (208.6.2): columns 0.70 Ig, beams 0.35 Ig, steel unchanged");
}

// 6. refusals
{
  const sb = EXAMPLES_3D.find((e) => e.key === "steel")!.model;
  const o = defaultSeis({ selfWeight: false, factors: { D: 1, L: 0 } });
  const none = seismic3({ ...sb, supports: [] }, o, "X"), light = seismic3({ ...sb, loads: [], memberLoads: [], selfWeight: undefined }, o, "X");
  ok(!none.ok && !light.ok, "no supports, or nothing with weight above the base, is refused in plain words");
  const np = seismic3(sb, { ...o, sys: "rc-imrf" }, "X");
  ok(!np.ok, "a system not permitted in zone 4 (RC IMRF, Table 208-11A) is refused");
}

console.log(fails ? `${fails} FAILED` : "ALL PASS");
process.exit(fails ? 1 : 0);
