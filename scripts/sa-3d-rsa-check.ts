// v3.18.0 (SA-30): checks the 3D response spectrum analysis (lib/sa/seismic3d.ts rsa3) and the 3D seismic panel
// settings kept with the model (lib/sa/panels.ts Seis3Ui, lib/sa/store3d.ts parse3).
// Run: npx tsx scripts/sa-3d-rsa-check.ts  (must print ALL PASS)
import { analyse3, type Sa3Ok } from "@/lib/sa";
import type { Sa3Model } from "@/lib/sa/frame3d";
import { factor3, member3Props } from "@/lib/sa/design3d";
import { modal3 } from "@/lib/sa/modal3d";
import { cqc, cqcRho, cracked3, drift3, rsa3, seismic3, spectrum, withSeismic3 } from "@/lib/sa/seismic3d";
import { coefficients, defaultSeis } from "@/lib/sa/seismic";
import { EXAMPLES_3D } from "@/lib/sa/examples3d";
import { parseSeis3Ui, seis3Default, seis3ToSave } from "@/lib/sa/panels";
import { parse3, stored3 } from "@/lib/sa/store3d";

let fails = 0;
const ok = (c: boolean, msg: string) => { console.log(`${c ? "ok  " : "FAIL"} ${msg}`); if (!c) fails++; };
const rel = (a: number, b: number) => Math.abs(a - b) / Math.max(Math.abs(b), 1e-12);

// 1. the Figure 208-3 spectrum, zone 4 soil SD at 10 km from a type A source (Na = Nv… from the tables)
{
  const c = coefficients({ zone: 4, soil: "SD", source: "A", km: 10 }), Ts = c.Cv / (2.5 * c.Ca), T0 = 0.2 * Ts;
  ok(rel(spectrum(c.Ca, c.Cv, 0), c.Ca) < 1e-12, `Sa(0) = Ca = ${c.Ca.toFixed(3)}`);
  ok(rel(spectrum(c.Ca, c.Cv, T0), 2.5 * c.Ca) < 1e-12 && rel(spectrum(c.Ca, c.Cv, Ts), 2.5 * c.Ca) < 1e-12, `plateau 2.5Ca = ${(2.5 * c.Ca).toFixed(3)} from T0 = ${T0.toFixed(3)} s to Ts = ${Ts.toFixed(3)} s`);
  ok(rel(spectrum(c.Ca, c.Cv, 2 * Ts), c.Cv / (2 * Ts)) < 1e-12 && rel(spectrum(c.Ca, c.Cv, T0 / 2), 1.75 * c.Ca) < 1e-12, "Cv/T beyond Ts, and straight from Ca to 2.5Ca below T0");
}
// 2. CQC: a mode with itself correlates fully, far-apart modes hardly at all, and CQC of well-separated modes ≈ SRSS
{
  ok(rel(cqcRho(10, 10), 1) < 1e-12, "ρ = 1 for equal frequencies");
  ok(cqcRho(10, 30) < 0.01, `ρ = ${cqcRho(10, 30).toFixed(4)} for frequencies 3 times apart`);
  const r = [3, -4], w = [5, 50];
  ok(rel(cqc(r, w), 5) < 0.001, `CQC of 3 and −4 at far-apart modes = ${cqc(r, w).toFixed(4)} ≈ SRSS 5`);
  ok(rel(cqc([3, 4], [10, 10]), 7) < 1e-12, "CQC of two modes at the same frequency adds them (7)");
}
const o0 = { ...defaultSeis({ selfWeight: false, factors: { D: 1, L: 0 } }), sys: "st-smrf" };

// 3. a single weight on a cantilever column: V = W · Sa(T) · I / R exactly (one mode carries all the mass)
{
  const w = member3Props("W10x33")!, L = 3500, Wt = 300e3;
  const m: Sa3Model = { nodes: [{ id: "A", x: 0, y: 0, z: 0 }, { id: "B", x: 0, y: L, z: 0 }], members: [{ id: "C", a: "A", b: "B", ...w }],
    supports: [{ node: "A", ux: true, uy: true, uz: true, rx: true, ry: true, rz: true }], loads: [{ node: "B", Fy: -Wt }] };
  const r = rsa3(m, o0, "X", 0.9), md = modal3(cracked3(m), o0.mass, 30);
  if (!r.ok || !md.ok) ok(false, `cantilever: ${r.ok ? "" : r.reason}`);
  else {
    const T = md.modes.find((q) => q.dir === "X")!.T, c = coefficients(o0), want = (Wt / 1000) * spectrum(c.Ca, c.Cv, T) * r.I / r.R;
    ok(rel(r.Vdyn, want) < 1e-9, `cantilever: dynamic base shear ${r.Vdyn.toFixed(3)} kN = W·Sa(T = ${T.toFixed(3)} s)·I/R = ${want.toFixed(3)} kN`);
    ok(rel(r.share, 1) < 1e-9, "cantilever: the modes carry all of the mass along X");
    ok(r.V >= r.target - 1e-9 && rel(r.V, Math.max(r.Vdyn, 0.9 * r.Vstatic)) < 1e-12, `scaled to at least 90 % of the static ${r.Vstatic.toFixed(2)} kN: V = ${r.V.toFixed(2)} kN (scale ${r.scale.toFixed(3)})`);
  }
}

// 4. the steel building, both ways: mass share, forces adding up to V, base reactions, drift, 100 % for irregular
{
  const sb = EXAMPLES_3D.find((e) => e.key === "steel")!.model, base = { ...sb, loads: sb.loads.filter((l) => l.lc !== "E") };
  for (const dir of ["X", "Z"] as const) {
    const r = rsa3(base, o0, dir, 0.9), st = seismic3(base, o0, dir);
    if (!r.ok || !st.ok) { ok(false, `steel building ${dir}: ${r.ok ? "" : r.reason}`); continue; }
    const k = dir === "X" ? "Fx" : "Fz", tot = r.loads.reduce((a, l) => a + (l[k] ?? 0), 0) / 1000;
    ok(r.share >= 0.9, `steel building, ${dir}: ${r.modes.length} modes carry ${(r.share * 100).toFixed(1)} % of the mass along ${dir}`);
    ok(rel(tot, r.V) < 1e-9 && r.levels.every((l) => l.F >= 0), `steel building, ${dir}: storey forces add up to V = ${r.V.toFixed(2)} kN (dynamic ${r.Vdyn.toFixed(2)}, static ${r.Vstatic.toFixed(2)})`);
    const R = (analyse3(factor3(withSeismic3(base, r), { E: 1 })) as Sa3Ok).reactions, sum = Object.values(R).reduce((a, q) => a + q[k], 0) / 1000;
    ok(rel(-sum, r.V) < 1e-9, `steel building, ${dir}: the base reactions carry V`);
    const d = drift3(base, r);
    ok(d.ok && d.rows.length === r.levels.length, `steel building, ${dir}: drift worked out for ${d.ok ? d.rows.length : 0} storeys (ΔM ${d.ok ? d.rows.map((q) => q.dm.toFixed(1)).join(", ") : "–"} mm)`);
    const r1 = rsa3(base, o0, dir, 1);
    ok(r1.ok && r1.V >= st.V - 1e-9, `steel building, ${dir}: irregular, scaled to 100 %: V = ${r1.ok ? r1.V.toFixed(2) : "–"} kN ≥ static ${st.V.toFixed(2)} kN`);
    ok(r.V <= st.V * 1.0000001 || r.scale === 1, `steel building, ${dir}: the dynamic shear is only ever raised, never lowered`);
  }
}

// 5. settings kept with the model
{
  const d = seis3Default();
  ok(seis3ToSave(d) === undefined, "default settings add nothing to the saved model");
  const u = { ...d, modal: true, open: true, dir: "Z" as const, proc: "rsa" as const, frac: 1 as const, o: { ...d.o, soil: "SC" as const, sys: "st-smrf", method: "B" as const, rho: 1.1 } };
  const sb = EXAMPLES_3D.find((e) => e.key === "steel")!.model, back = parse3(JSON.parse(JSON.stringify(stored3({ ...sb, seis: u }))));
  ok(!!back?.seis && JSON.stringify(back.seis) === JSON.stringify(u), "a save and reopen brings back the procedure, direction, regular or irregular, and every seismic input");
  const bad = parseSeis3Ui({ modal: "x", dir: "Q", proc: "spectrum", frac: 0.5, o: { zone: 7, soil: "SZ", rho: 3 } });
  ok(bad.dir === "X" && bad.proc === "static" && bad.frac === 0.9 && bad.o.zone === 4 && bad.o.soil === "SD" && bad.o.rho == null && bad.modal === false, "unreadable settings fall back to the defaults");
  ok(!!parse3(JSON.parse(JSON.stringify(stored3(sb)))) && !parse3(JSON.parse(JSON.stringify(stored3(sb))))!.seis, "a model saved before this version opens without settings");
}

console.log(fails ? `${fails} FAILED` : "ALL PASS");
process.exit(fails ? 1 : 0);
