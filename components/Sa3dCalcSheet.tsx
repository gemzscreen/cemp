"use client";
// v3.10.0 (SA-22): printed calculation sheet for a 3D frame, A4 portrait, in the same style as the 2D sheet
// (components/SaCalcSheet.tsx). Rendered only while printing (Sa3dResults puts it in a box straight under <body> and
// calls window.print()). Sections: 1 method and units, 2 model (drawing and input tables), 3 load combinations,
// 4 results for the loads picked on the page (drawings of the deflected shape and the force diagrams, reactions,
// movements, member forces, equilibrium check), 5 steel checks when members have steel library sections.
// v3.21.0 (SA-32): RC beam and column design (SA-31) and the seismic panel's result (SA-29/30) with the storey drift.
import { useMemo } from "react";
import type { Sa3Model, Sa3Ok } from "@/lib/sa/frame3d";
import { CASE_LABEL, comboText, LOAD_CASES, type Combo, type LoadCase } from "@/lib/sa/combos";
import { solveCombos3, steelChecks3 } from "@/lib/sa/design3d";
import { maxAbs3, Q3_LIST, tiny3, type Q3 } from "@/lib/sa/diagram3d";
import { describeLoad3, DOFS3 } from "@/lib/sa/edit3d";
import { steelProps } from "@/lib/sa/steel";
import { rcChecks3 } from "@/lib/sa/rc3d";
import { DAM3_NOTE, steelChecksDam3 } from "@/lib/sa/dam3d";
import { EXPOSURE, wind3, withoutWind3, type Wind3Ui } from "@/lib/sa/wind3d";
import { rcOf } from "@/lib/sa/rc";
import { seis3Of } from "@/lib/sa/seismic3d";
import type { Seis3Ui } from "@/lib/sa/panels";
import { DriftTable, seisSteps } from "./SaSeismic";
import { Sa3dPicture } from "./Sa3dViewer";

const f = (x: number, d = 2) => (Number.isFinite(x) ? (Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toFixed(d) : "–");
const kN = (n: number) => n / 1000, kNm = (n: number) => n / 1e6;
const big = (p: [number, number]) => (Math.abs(p[0]) > Math.abs(p[1]) ? p[0] : p[1]);

export default function Sa3dCalcSheet({ name, date, version, model, res, label, combos, cases, seisUi, windUi, dam }: {
  name: string; date: string; version: string; model: Sa3Model; res: Sa3Ok; label: string; combos: Combo[]; cases: Set<LoadCase>;
  /** v3.21.0: the 3D seismic panel's settings; its result prints when the panel's seismic part is open. */
  seisUi?: Seis3Ui;
  /** v3.22.0: steel checks by the Direct Analysis Method, as on the page. */
  dam?: boolean;
  /** v3.24.0: the wind panel's settings; its result prints when the panel is open. */
  windUi?: Wind3Ui;
}) {
  const P = new Map(model.nodes.map((n) => [n.id, n]));
  const len = (a: string, b: string) => { const A = P.get(a)!, B = P.get(b)!; return Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z) / 1000; };
  const ml = model.memberLoads ?? [];
  const figs = (["Mz", "My", "Vy", "N"] as Q3[]).filter((q) => maxAbs3(res, q) > tiny3(q));
  const hasSteel = model.members.some((b) => steelProps(b.sec));
  const hasRc = model.members.some((b) => rcOf(b.sec));
  const runs = useMemo(() => ((hasSteel || hasRc) && combos.length ? solveCombos3(model, combos) : null), [model, combos, hasSteel, hasRc]);
  const steel = useMemo(() => (hasSteel && runs ? (dam ? steelChecksDam3(model, combos).checks : steelChecks3(model, runs)) : null), [model, runs, hasSteel, dam, combos]);
  const rc = useMemo(() => (hasRc && runs ? rcChecks3(model, runs) : null), [model, runs, hasRc]);
  const seis = useMemo(() => (seisUi ? seis3Of(model, seisUi) : null), [model, seisUi]);
  const wind = useMemo(() => (windUi?.open ? wind3(withoutWind3(model), windUi.o, windUi.dir) : null), [model, windUi]);
  const sum = res.residual, eq = Math.max(...sum.slice(0, 3).map(Math.abs)) / 1000, eqM = Math.max(...sum.slice(3).map(Math.abs)) / 1e6;
  let n = 0; const sec = () => ++n;
  return (
    <article className="sa-calc">
      <header className="sa-calc-head">
        <div>
          <h1>{name || "Untitled 3D frame"}</h1>
          <p>Structural analysis calculation sheet · 3D frame, stiffness method</p>
        </div>
        <table><tbody>
          <tr><th>Date</th><td>{date}</td></tr>
          <tr><th>Prepared by</th><td className="sa-calc-line" /></tr>
          <tr><th>Checked by</th><td className="sa-calc-line" /></tr>
          <tr><th>Program</th><td>CEMP {version}</td></tr>
        </tbody></table>
      </header>

      <section>
        <h2>{sec()}. Method and units</h2>
        <p>Linear elastic, first-order analysis by the direct stiffness method in three dimensions: six movements at each node (ux, uy, uz, rx, ry, rz), Euler-Bernoulli members bending about both axes with St Venant torsion (warping ignored), shear deformation ignored, small deflections. Truss bars carry axial force only.</p>
        <p>Global axes X right, Y up, Z towards the viewer. Member local x runs from end a to end b; for a member that isn&apos;t vertical, local y lies in the vertical plane through it and points up, and z = x × y; for a vertical member z is global Z. Roll turns y and z about x. Iz is for bending in the local x-y plane, Iy for the x-z plane.</p>
        <p>Units: m, kN, kN/m, kN·m; E and G in MPa, A in mm², I and J in ×10⁶ mm⁴, movements in mm. Member forces on the cut face looking from a to b: N tension positive; Mz positive sagging (tension on −y); My positive with tension on +z. Moment diagrams are drawn on the tension side.</p>
      </section>

      <section>
        <h2>{sec()}. Model</h2>
        <div className="sa-calc-fig"><Sa3dPicture model={model} res={res} /></div>
        <table className="sa-calc-tbl"><caption>Nodes and supports</caption>
          <thead><tr><th>Node</th><th>X (m)</th><th>Y (m)</th><th>Z (m)</th><th>Support holds</th></tr></thead>
          <tbody>{model.nodes.map((q) => {
            const s = model.supports.find((x) => x.node === q.id);
            const held = s ? DOFS3.filter((d) => s[d] != null).map((d) => (typeof s[d] === "number" ? `${d} spring ${f(s[d] as number, 0)}` : d)).join(", ") : "";
            return <tr key={q.id}><td>{q.id}</td><td>{f(q.x / 1000, 3)}</td><td>{f(q.y / 1000, 3)}</td><td>{f(q.z / 1000, 3)}</td><td>{held}</td></tr>;
          })}</tbody>
        </table>
        <table className="sa-calc-tbl"><caption>Members</caption>
          <thead><tr><th>Member</th><th>Nodes</th><th>Section</th><th>L (m)</th><th>E (MPa)</th><th>G (MPa)</th><th>A (mm²)</th><th>Iz</th><th>Iy</th><th>J (×10⁶ mm⁴)</th><th>Roll</th></tr></thead>
          <tbody>{model.members.map((b) => (
            <tr key={b.id}><td>{b.id}{b.truss ? " (truss)" : ""}{b.ra || b.rb ? ` (pinned at ${[b.ra && "a", b.rb && "b"].filter(Boolean).join(" and ")})` : ""}</td><td>{b.a}–{b.b}</td><td>{b.sec ?? "Custom"}</td><td>{f(len(b.a, b.b), 3)}</td><td>{f(b.E, 0)}</td><td>{f(b.G, 0)}</td><td>{f(b.A, 0)}</td>
              <td>{f(b.Iz / 1e6, 2)}</td><td>{f(b.Iy / 1e6, 2)}</td><td>{f(b.J / 1e6, 3)}</td><td>{b.roll ? `${f(b.roll, 0)}°` : ""}</td></tr>))}</tbody>
        </table>
        {(model.loads.length > 0 || ml.length > 0 || model.selfWeight) && (
          <table className="sa-calc-tbl"><caption>Loads, service level</caption>
            <thead><tr><th>Case</th><th>On</th><th>Axes</th><th>Values</th></tr></thead>
            <tbody>
              {model.loads.map((l, i) => <tr key={`n${i}`}><td>{l.lc ?? "D"}</td><td>Node {l.node}</td><td>Global</td>
                <td>{[...(["Fx", "Fy", "Fz"] as const).flatMap((k) => (l[k] ? [`${k} ${f(kN(l[k]!))} kN`] : [])), ...(["Mx", "My", "Mz"] as const).flatMap((k) => (l[k] ? [`${k} ${f(kNm(l[k]!))} kN·m`] : []))].join(", ") || "0"}</td></tr>)}
              {ml.map((l, i) => { const b = model.members.find((x) => x.id === l.member), d = describeLoad3(l, b ? len(b.a, b.b) * 1000 : 0); return (
                <tr key={`m${i}`}><td>{l.lc ?? "D"}</td><td>Member {l.member}, {d.type.toLowerCase()}, {d.where}{d.where === "whole length" ? "" : " m"}</td><td>{l.axes === "global" ? "Global" : "Member"}</td><td>{d.values}</td></tr>); })}
              {model.selfWeight && <tr><td>D</td><td>Every member, self-weight γ·A</td><td>Global</td><td>γ per member (kN/m³): {[...new Set(model.members.map((b) => b.g ?? 77))].join(", ")}; truss bars half at each end</td></tr>}
            </tbody>
          </table>)}
        {cases.size > 0 && <p className="sa-calc-note">Load cases: {LOAD_CASES.filter((k) => cases.has(k)).map((k) => CASE_LABEL[k]).join("; ")}.</p>}
      </section>

      {combos.length > 0 && (
        <section>
          <h2>{sec()}. Load combinations</h2>
          <p>NSCP 2015 basic combinations, Sec. 203.3.1 (LRFD) and Sec. 203.4.1 (ASD), with F, H, T and R taken as zero and lateral loads both ways. Combinations identical for these loads are listed once.</p>
          <table className="sa-calc-tbl sa-calc-combos"><tbody>{combos.map((c) => <tr key={c.id}><td>{c.name}</td><td>{comboText(c, cases)}</td></tr>)}</tbody></table>
        </section>
      )}

      <section className="sa-calc-break">
        <h2>{sec()}. Results: {label}</h2>
        <div className="sa-calc-figs">
          <figure className="sa-calc-fig"><figcaption>Deflected shape</figcaption><Sa3dPicture model={model} res={res} deflected /></figure>
          {figs.map((q) => { const s = Q3_LIST.find((x) => x.key === q)!; return <figure key={q} className="sa-calc-fig"><figcaption>{s.name} ({s.unit})</figcaption><Sa3dPicture model={model} res={res} diagram={q} /></figure>; })}
        </div>
        <p className="sa-calc-note">Drawn in the standard 3D view; the mark at the bottom left of each drawing shows X, Y and Z. Blue is positive and red negative; the largest values are written on the drawing and every member&apos;s largest value is in the tables below.</p>
        <table className="sa-calc-tbl"><caption>Reactions</caption>
          <thead><tr><th>Node</th><th>Fx</th><th>Fy</th><th>Fz (kN)</th><th>Mx</th><th>My</th><th>Mz (kN·m)</th></tr></thead>
          <tbody>{Object.entries(res.reactions).map(([id, r]) => <tr key={id}><td>{id}</td><td>{f(kN(r.Fx))}</td><td>{f(kN(r.Fy))}</td><td>{f(kN(r.Fz))}</td><td>{f(kNm(r.Mx))}</td><td>{f(kNm(r.My))}</td><td>{f(kNm(r.Mz))}</td></tr>)}</tbody>
        </table>
        <p className="sa-calc-note">Equilibrium check: Σ loads + Σ reactions = {f(eq, 4)} kN and {f(eqM, 4)} kN·m at most (should be about zero).</p>
        <table className="sa-calc-tbl"><caption>Node movements</caption>
          <thead><tr><th>Node</th><th>ux</th><th>uy</th><th>uz (mm)</th><th>rx</th><th>ry</th><th>rz (mrad)</th></tr></thead>
          <tbody>{model.nodes.slice(0, 80).map((q) => { const d = res.disp[q.id]; return <tr key={q.id}><td>{q.id}</td><td>{f(d.ux, 3)}</td><td>{f(d.uy, 3)}</td><td>{f(d.uz, 3)}</td><td>{f(d.rx * 1000, 3)}</td><td>{f(d.ry * 1000, 3)}</td><td>{f(d.rz * 1000, 3)}</td></tr>; })}</tbody>
        </table>
        {model.nodes.length > 80 && <p className="sa-calc-note">First 80 of {model.nodes.length} nodes; the Excel workbook lists them all.</p>}
        <table className="sa-calc-tbl"><caption>Member forces, largest along each member</caption>
          <thead><tr><th>Member</th><th>N (kN)</th><th>Vy</th><th>Vz (kN)</th><th>T</th><th>My</th><th>Mz (kN·m)</th></tr></thead>
          <tbody>{Object.entries(res.members).slice(0, 120).map(([id, m]) => <tr key={id}><td>{id}</td><td>{f(kN(big(m.max.N)))}</td><td>{f(kN(big(m.max.Vy)))}</td><td>{f(kN(big(m.max.Vz)))}</td><td>{f(kNm(big(m.max.T)))}</td><td>{f(kNm(big(m.max.My)))}</td><td>{f(kNm(big(m.max.Mz)))}</td></tr>)}</tbody>
        </table>
      </section>

      {steel && steel.some((d) => d.best) && (
        <section>
          <h2>{sec()}. Steel member checks, NSCP 2015 Chapter 5, LRFD</h2>
          <p>Every LRFD combination solved; each member checked about both axes (Sec. 505 compression, 506 flexure including 506.6 weak-axis bending of W shapes, 507 shear, 508.1 combined forces). {dam ? DAM3_NOTE : "First-order forces with B1 for each member's own bulge; sway P-Δ is not in these forces (tick the Direct Analysis Method on the page to include it)."} Torsion is not checked.</p>
          <table className="sa-calc-tbl"><thead><tr><th>Member</th><th>Section</th><th>Ratio</th><th>Governs</th><th>Clause</th><th>Combination</th></tr></thead>
            <tbody>{steel.filter((d) => d.best).map((d) => { const g = d.best!.parts.find((q) => q.key === d.best!.governs); return (
              <tr key={d.id}><td>{d.id}</td><td>{d.props?.name}</td><td>{d.best!.ratio.toFixed(3)} {d.best!.ratio <= 1 ? "OK" : "NOT OK"}</td><td>{g?.label}</td><td>{g?.clause}</td><td>{d.best!.combo}</td></tr>); })}</tbody></table>
        </section>
      )}
      {rc && (rc.beams.length > 0 || rc.cols.length > 0) && (
        <section>
          <h2>{sec()}. RC member design, NSCP 2015 Chapter 4, LRFD</h2>
          <p>Every LRFD combination solved, first-order forces. Section h is along each member&apos;s local y. Beams: flexure at the largest sagging and hogging Mz (422.2, 409.6.1), shear Vy with axial force (422.5, 409.6.3), bar fit (425.2.1), and the torsion threshold φTth = 0.75 × 0.083√f&apos;c (Acp²/pcp) √(1 + Nu/(0.33Ag√f&apos;c)) (422.7.1). Columns: P-M about each axis with its own non-sway magnifier (406.6.4); with both moments, the reciprocal load method at Pu ≥ 0.1 f&apos;c Ag and the straight line Mcx/φMnx + Mcy/φMny ≤ 1 below it (ACI 318-14 R22.4; NSCP 2015 has no clause of its own for biaxial bending); shear Vy and Vz (422.5) and detailing (410.6.1.1, 425.2.3, 425.7.2).</p>
          {rc.beams.length > 0 && <table className="sa-calc-tbl"><caption>RC beams</caption><thead><tr><th>Member</th><th>Section</th><th>Bottom</th><th>Top</th><th>Stirrups</th><th>Ratio</th><th>Governs</th><th>Combination</th></tr></thead>
            <tbody>{rc.beams.map((d) => { const g = d.best.parts.find((q) => q.key === d.best.governs); return <tr key={d.id}><td>{d.id}</td><td>{d.sec.b}×{d.sec.h}, f′c {d.sec.fc}</td><td>{d.bars.nb}–{d.bars.db}</td><td>{d.bars.nt}–{d.bars.dt}</td><td>{d.bars.ds} at {d.bars.s}</td><td>{d.best.ratio.toFixed(3)} {d.best.ratio <= 1 ? "OK" : "NOT OK"}</td><td>{g?.label} ({g?.clause})</td><td>{d.best.combo}</td></tr>; })}</tbody></table>}
          {rc.cols.length > 0 && <table className="sa-calc-tbl"><caption>RC columns</caption><thead><tr><th>Member</th><th>Section</th><th>Bars</th><th>Ties</th><th>Mcz / Mcy / Pu</th><th>Ratio</th><th>Governs</th><th>Combination</th></tr></thead>
            <tbody>{rc.cols.map((d) => { const g = d.best.parts.find((q) => q.key === d.best.governs); return <tr key={d.id}><td>{d.id}</td><td>{d.sec.b}×{d.sec.h}, f′c {d.sec.fc}</td><td>{2 * d.bars.nf + 2 * d.bars.ns}–{d.bars.db}</td><td>{d.bars.ds} at {d.bars.s}</td><td>{f(kNm(d.best.Mcz), 1)} / {f(kNm(d.best.Mcy), 1)} / {f(kN(d.best.Pu), 0)}</td><td>{d.best.ratio.toFixed(3)} {d.best.ratio <= 1 ? "OK" : "NOT OK"}</td><td>{g?.label} ({g?.clause})</td><td>{d.best.combo}</td></tr>; })}</tbody></table>}
          {[...rc.beams, ...rc.cols].flatMap((d) => d.best.warn.map((w) => `${d.id}: ${w}`)).slice(0, 12).map((w) => <p key={w} className="sa-calc-note">{w}</p>)}
        </section>
      )}
      {seis && (
        <section>
          <h2>{sec()}. Seismic lateral forces along {seis.ui.dir}, NSCP 2015 Section 208, {seis.ui.proc === "rsa" ? "response spectrum (208.5.3)" : "static force procedure (208.5.2)"}</h2>
          {!seis.res.ok ? <p>{seis.res.reason}</p> : (<>
            {seis.stat.ok && <ol>{seisSteps(seis.stat as never, seis.ui.o).map((t, i) => <li key={i}>{seis.ui.dir === "Z" ? t.replace("most X mass", "most Z mass") : t}</li>)}</ol>}
            {seis.dyn?.ok && <ol>
              <li>Spectrum, Figure 208-3: Ca = {f(seis.dyn.Ca, 3)}, Cv = {f(seis.dyn.Cv, 3)}, Ts = Cv/2.5Ca = {f(seis.dyn.Cv / (2.5 * seis.dyn.Ca), 3)} s; Sa × I/R with I = {f(seis.dyn.I, 2)}, R = {f(seis.dyn.R, 2)}.</li>
              <li>{seis.dyn.modes.length} modes of the cracked structure (208.6.2) carrying {f(seis.dyn.share * 100, 1)} % of the mass along {seis.ui.dir}; storey shears by CQC, 5 % damping.</li>
              <li>Dynamic base shear {f(seis.dyn.Vdyn, 2)} kN; {seis.ui.frac === 1 ? "100" : "90"} % of the static {f(seis.dyn.Vstatic, 2)} kN is {f(seis.dyn.target, 2)} kN; scale {f(seis.dyn.scale, 3)} (raised only, 208.5.3.5); design V = {f(seis.dyn.V, 2)} kN.</li>
            </ol>}
            <table className="sa-calc-tbl"><thead><tr><th>Level h (m)</th><th>Weight (kN)</th><th>Force F{seis.ui.dir.toLowerCase()} (kN)</th><th>Storey shear (kN)</th></tr></thead>
              <tbody>{(() => { let vs = 0; return seis.res.levels.map((l) => { vs += l.F; return <tr key={l.h}><td>{f(l.h, 3)}</td><td>{f(l.w, 2)}</td><td>{f(l.F, 2)}</td><td>{f(vs, 2)}</td></tr>; }); })()}</tbody></table>
            {seis.res.notes.map((t, i) => <p key={i} className="sa-calc-note">{t}</p>)}
            {seis.drift && <><h3>Storey drift along {seis.ui.dir}, 208.6.4 and 208.6.5 (ΔM = 0.7RΔs, ρ = 1, cracked RC)</h3><DriftTable rows={seis.drift} className="sa-calc-tbl" /></>}
            {seis.orth?.ok && <p>Orthogonal effects (208.7.1): the forces put in as E are 100 % of these along {seis.ui.dir} plus {seis.orth.sign > 0 ? "" : "minus "}30 % of the forces along {seis.orth.other} worked out the same way ({f(0.3 * seis.orth.Vother, 2)} kN of {f(seis.orth.Vother, 2)} kN); ρ = {f(seis.orth.rho, 2)}.</p>}
            <p className="sa-calc-note">Forces act one way along {seis.ui.dir}; the combinations with E take them reversed too. Accidental torsion is the ±5 % option on the page (208.5.1.3).</p>
          </>)}
        </section>
      )}
      {wind && (
        <section>
          <h2>{sec()}. Wind forces on the walls along {wind.ok ? wind.dir : windUi?.dir}, NSCP 2015 Section 207B (directional procedure)</h2>
          {!wind.ok ? <p>{wind.reason}</p> : (<>
            <ol>
              <li>V = {f(wind.o.V, 0)} km/h = {f(wind.o.V / 3.6, 2)} m/s (Figure 207A.5-1); Kd = {f(wind.o.Kd, 2)} (Table 207A.6-1); Kzt = {f(wind.o.Kzt, 2)} (207A.8); G = {f(wind.o.G, 2)} (207A.9.1); exposure {wind.o.exposure}, α = {EXPOSURE[wind.o.exposure].alpha}, zg = {EXPOSURE[wind.o.exposure].zg} m (Table 207A.9-1).</li>
              <li>h = {f(wind.h, 2)} m, B = {f(wind.B, 2)} m, L = {f(wind.L, 2)} m, L/B = {f(wind.LB, 3)}; Kh = {f(wind.Kh, 3)}; qh = 0.613 Kh Kzt Kd V² = {f(wind.qh, 3)} kPa (eq. 207B.3-1).</li>
              <li>Cp windward 0.8 (with qz), leeward {f(wind.cpl, 3)} (with qh), Figure 207B.4-1; internal pressure cancels in the net force.</li>
              <li>Level force = B ∫ (0.8 G qz + G|Cp| qh) dz over its strip; total {f(wind.total, 2)} kN, of which {f(wind.base, 2)} kN goes straight to the supports; minimum 0.77 kPa × B × h = {f(wind.minimum, 2)} kN (207B.4.7){wind.scale > 1 ? `, forces raised by ${f(wind.scale, 3)}` : ""}.</li>
            </ol>
            <table className="sa-calc-tbl"><thead><tr><th>Level z (m)</th><th>Strip (m)</th><th>Kz</th><th>qz (kPa)</th><th>Force (kN)</th></tr></thead>
              <tbody>{wind.levels.map((l) => <tr key={l.y}><td>{f(l.z, 2)}</td><td>{f(l.from, 2)} to {f(l.to, 2)}</td><td>{f(l.Kz, 3)}</td><td>{f(l.qz, 3)}</td><td>{f(l.F, 2)}</td></tr>)}</tbody></table>
            {wind.notes.map((t) => <p key={t} className="sa-calc-note">{t}</p>)}
            <p className="sa-calc-note">Walls only; roof pressures and the eccentric wind cases (Figure 207B.4-8) are not included.</p>
          </>)}
        </section>
      )}
      <p className="sa-calc-note">Check the load factors against your copy of NSCP 2015 Sec. 203 before relying on the combinations.</p>
    </article>
  );
}
