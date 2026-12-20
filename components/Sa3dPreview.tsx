"use client";
// v3.0.0 (SA-15): preview of the 3D frame engine on the Structural Analysis page. Built-in models only; a 3D
// editor comes later. Everything runs in the browser.
// v3.1.0 (SA-16): the drawing is the rotating viewer (components/Sa3dViewer.tsx): pick a member there or in the
// table to see its forces; colour members by a result.
// v3.9.0 (SA-21): the built-in models moved into the 3D editor (components/Sa3dEditor.tsx); this file keeps the
// results panel, Sa3dResults, which the editor shows under its tables.
// v3.2.0 (SA-17): loads carry a load case; pick one case, an NSCP combination or all loads, and open the design part
// for the combinations, the envelope and the steel checks about both axes (lib/sa/design3d.ts).
// v3.10.0 (SA-22): force diagrams on the members, a printed calc sheet (components/Sa3dCalcSheet.tsx) and an Excel
// workbook (lib/sa/xlsx3d.ts) for the loads shown.
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { APP_VERSION } from "@/lib/modules";
import { maxAbs3, Q3_LIST, tiny3 } from "@/lib/sa/diagram3d";
import Sa3dCalcSheet from "./Sa3dCalcSheet";
import { analyse3, type Sa3MemberForces } from "@/lib/sa";
import type { Sa3Model } from "@/lib/sa/frame3d";
import { CASE_LABEL, comboText, LOAD_CASES } from "@/lib/sa/combos";
import { accTorsionAx3, cases3, combos3, envelope3, factor3, solveCombos3, steelChecks3, type MemberDesign3, type Run3 } from "@/lib/sa/design3d";
import { SEG3, solveSecond3, type SecondRun3 } from "@/lib/sa/second3";
import { rcChecks3 } from "@/lib/sa/rc3d";
import { DAM3_NOTE, steelChecksDam3 } from "@/lib/sa/dam3d";
import { steelProps } from "@/lib/sa/steel";
import { seis3Of } from "@/lib/sa/seismic3d";
import type { Seis3Ui } from "@/lib/sa/panels";
import { wind3, withoutWind3, type Wind3Ui } from "@/lib/sa/wind3d";
import Sa3dViewer, { COLOUR_BY, type ColourBy, type Diagram } from "./Sa3dViewer";

const f = (x: number, d = 2) => (Number.isFinite(x) ? (Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toFixed(d) : "–");
const kN = (v: number) => v / 1000, kNm = (v: number) => v / 1e6;
const big = (p: [number, number]) => (Math.abs(p[0]) > Math.abs(p[1]) ? p[0] : p[1]);

/** v3.9.0 (SA-21): the results part of the 3D panel (load picker, viewer, tables, design), for any 3D model: the
 *  built-in previews and the 3D editor both use it. */
export function Sa3dResults({ model, name, seisUi, windUi }: { model: Sa3Model; name?: string; seisUi?: Seis3Ui; windUi?: Wind3Ui }) {
  const [diagram, setDiagram] = useState<Diagram>("none"), [printing, setPrinting] = useState(false), [busy, setBusy] = useState(false), [note, setNote] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null), [colourBy, setColourBy] = useState<ColourBy>("Mz"), [deflected, setDeflected] = useState(true);
  const [load, setLoad] = useState("all"), [design, setDesign] = useState(false), [tors, setTors] = useState<0 | 1 | -1>(0);
  // v3.22.0 (SA-33): steel checks by the Direct Analysis Method, on by default up to 120 members (it runs each
  // combination several times over), and used by the calc sheet and the workbook too
  const [damPick, setDam] = useState<boolean | null>(null), dam = damPick ?? model.members.length <= 120;
  // v3.23.0 (SA-34): the ±5 % accidental torsion is amplified by Ax (eq. 208-7) at torsionally irregular levels
  const ex = useMemo(() => (tors ? accTorsionAx3(model, tors) : { model, levels: [] }), [model, tors]);
  const has = useMemo(() => cases3(ex.model), [ex]), combos = useMemo(() => combos3(ex.model), [ex]);
  const res = useMemo(() => {
    const c = combos.find((x) => x.id === load);
    return analyse3(c ? factor3(ex.model, c.f) : LOAD_CASES.includes(load as never) ? factor3(ex.model, { [load]: 1 }) : ex.model);
  }, [ex, load, combos]);
  // an edit can remove the case or combination being shown: fall back to all loads
  useEffect(() => { if (load !== "all" && !has.has(load as never) && !combos.some((c) => c.id === load)) setLoad("all"); }, [has, combos, load]);
  const label = load === "all" ? "All loads at 1.0" : LOAD_CASES.includes(load as never) ? CASE_LABEL[load as keyof typeof CASE_LABEL]
    : (() => { const c = combos.find((x) => x.id === load); return c ? `${c.name}: ${comboText(c, has)}` : load; })();
  const amplified = ex.levels.some((l) => l.Ax > 1);
  const fullLabel = tors ? `${label}, accidental torsion ${tors > 0 ? "+" : "−"}5 %${amplified ? " × Ax" : ""}` : label;
  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(false);
    window.addEventListener("afterprint", done);
    const t = setTimeout(() => window.print(), 200); // let the sheet render first
    return () => { clearTimeout(t); window.removeEventListener("afterprint", done); };
  }, [printing]);
  const longDate = () => new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const exportXlsx = async () => {
    if (!res?.ok) return;
    setBusy(true); setNote(null);
    try {
      const [{ default: ExcelJS }, { buildSa3Workbook }] = await Promise.all([import("exceljs"), import("@/lib/sa/xlsx3d")]);
      const caseRes = Object.fromEntries([...has].flatMap((k) => { const r = analyse3(factor3(ex.model, { [k]: 1 })); return r.ok ? [[k, r]] : []; }));
      const runs = solveCombos3(ex.model, combos), comboRes = Object.fromEntries(runs.flatMap((r) => (r.res.ok ? [[r.combo.id, r.res]] : [])));
      // v3.21.0 (SA-32): the design and the seismic panel's result go in too (first-order design, as the calc sheet)
      const steel = dam ? steelChecksDam3(ex.model, combos).checks : steelChecks3(ex.model, runs), rc = ex.model.members.some((b) => /^RC\d+x\d+-\d+$/.test(b.sec ?? "")) ? rcChecks3(ex.model, runs) : null, seis = seisUi ? seis3Of(ex.model, seisUi) : null;
      const wind = windUi?.open ? wind3(withoutWind3(ex.model), windUi.o, windUi.dir) : null;
      const nm = name?.trim() || "Untitled 3D frame";
      const buf = await buildSa3Workbook({ name: nm, date: longDate(), version: APP_VERSION, model: ex.model, cases: has, caseRes, combos, comboRes, shown: { label: fullLabel, res }, steel, rc, seis, wind }, ExcelJS);
      const url = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })), a = document.createElement("a");
      a.href = url; a.download = `${nm.replace(/[^\w\- ]+/g, "").trim() || "frame3d"}.xlsx`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) { setNote(`Couldn't make the workbook: ${(e as Error).message}`); }
    finally { setBusy(false); }
  };
  const top = res?.ok ? Object.entries(res.disp).map(([id, d]) => ({ id, d, t: Math.hypot(d.ux, d.uy, d.uz) })).sort((p, q) => q.t - p.t).slice(0, 8) : [];
  return (
    <>
      <label className="fine">Loads <select value={load} onChange={(e) => setLoad(e.target.value)}>
        <option value="all">All loads at 1.0</option>
        <optgroup label="One load case">{LOAD_CASES.filter((k) => has.has(k)).map((k) => <option key={k} value={k}>{CASE_LABEL[k]}</option>)}</optgroup>
        <optgroup label="NSCP 2015 combinations">{combos.map((c) => <option key={c.id} value={c.id}>{c.name}: {comboText(c, has)}</option>)}</optgroup>
      </select></label>
      {has.has("E") && <label className="fine">Accidental torsion (Sec. 208.5.1.3) <select value={tors} onChange={(e) => setTors(+e.target.value as 0 | 1 | -1)}>
        <option value={0}>None</option><option value={1}>Mass moved +5 %</option><option value={-1}>Mass moved −5 %</option>
      </select></label>}
      {tors !== 0 && ex.levels.length > 0 && (
        <div className="tb-table">
          <table><thead><tr><th>Level (m)</th><th>Force along</th><th>Storey drift at the ends (mm)</th><th>δmax / δavg</th><th>Ax</th></tr></thead>
            <tbody>{ex.levels.map((l) => <tr key={`${l.y}${l.dir}`}><td>{f(l.y / 1000, 2)}</td><td>{l.dir}</td><td>{f(l.dA, 3)} and {f(l.dB, 3)}</td><td className={l.irregular ? "err" : ""}>{f(l.davg > 0 ? l.dmax / l.davg : 1, 3)}</td><td>{f(l.Ax, 3)}</td></tr>)}</tbody></table>
          <p className="fine">Torsional irregularity (Table 208-10, type 1): the larger end drift is more than 1.2 times the average of the two ends, from load case E with the 5 % torsion. There the torsion is multiplied by Ax = (δmax / 1.2δavg)², between 1 and 3.0 (eq. 208-7, 208.5.1.4). {amplified ? "Ax is applied above 1 at the levels marked." : "No level is torsionally irregular, so Ax = 1."} Check the equation number and the irregularity table against your code copy.</p>
        </div>
      )}
      {res && !res.ok && <p className="err">{res.reason}</p>}
      {res?.ok && (
        <>
          <div className="sa-3d-opts">
            <label className="fine">Colour <select value={colourBy} onChange={(e) => setColourBy(e.target.value as ColourBy)}>{COLOUR_BY.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}</select></label>
            <label className="fine">Diagram <select value={diagram} onChange={(e) => setDiagram(e.target.value as Diagram)}>
              <option value="none">None</option>{Q3_LIST.map((q) => <option key={q.key} value={q.key}>{q.name}</option>)}</select></label>
            <label className="fine"><input type="checkbox" checked={deflected && diagram === "none"} disabled={diagram !== "none"} onChange={(e) => setDeflected(e.target.checked)} /> Deflected shape</label>
            {name !== undefined && <>
              <button type="button" className="chip" onClick={() => setPrinting(true)}>Print calc sheet</button>
              <button type="button" className="chip" disabled={busy} onClick={exportXlsx}>{busy ? "Making workbook…" : "Excel"}</button>
            </>}
          </div>
          {note && <p className="err">{note}</p>}
          <Sa3dViewer model={ex.model} res={res} sel={sel} onSelect={setSel} colourBy={colourBy} deflected={deflected && diagram === "none"} diagram={diagram} />
          {diagram !== "none" && maxAbs3(res, diagram) <= tiny3(diagram) && <p className="fine">There is no {Q3_LIST.find((q) => q.key === diagram)!.name.toLowerCase()} in any member under these loads, so there is nothing to draw.</p>}
          {diagram !== "none" && maxAbs3(res, diagram) > tiny3(diagram) && <p className="fine">{Q3_LIST.find((q) => q.key === diagram)!.name} in {Q3_LIST.find((q) => q.key === diagram)!.unit}, drawn {diagram === "Mz" || diagram === "My" ? "on the tension side, " : ""}in the member&apos;s {Q3_LIST.find((q) => q.key === diagram)!.plane === "y" ? "x-y" : "x-z"} plane. Tick Labels for each member&apos;s largest value, or pick a member.</p>}
          {printing && typeof document !== "undefined" && createPortal(
            <div className="sa3-print"><Sa3dCalcSheet name={name ?? ""} date={longDate()} version={APP_VERSION} model={ex.model} res={res} label={fullLabel} combos={combos} cases={has} seisUi={seisUi} windUi={windUi} dam={dam} /></div>, document.body)}
          <p className="fine">Drag to turn the model (one finger on a phone), pinch or scroll to zoom, and click or tap a member to see its forces.</p>
          {sel && res.members[sel] && <MemberCard id={sel} m={res.members[sel]} onClose={() => setSel(null)} />}
          <p className="fine">{ex.model.nodes.length} nodes, {ex.model.members.length} members, {res.free} unknowns; band {res.band.used} wide after renumbering ({res.band.given} as entered); solved in {res.ms} ms.{res.auto.length ? ` ${res.auto.length} rotations at truss joints held automatically.` : ""}</p>
          <div className="sa-res-grid">
            <div className="tb-table">
              <h3 className="sa-h3">Reactions</h3>
              <table><thead><tr><th>Node</th><th>Fx</th><th>Fy</th><th>Fz (kN)</th><th>Mx</th><th>My</th><th>Mz (kN·m)</th></tr></thead>
                <tbody>{Object.entries(res.reactions).map(([id, r]) => <tr key={id}><td>{id}</td><td>{f(kN(r.Fx))}</td><td>{f(kN(r.Fy))}</td><td>{f(kN(r.Fz))}</td><td>{f(kNm(r.Mx))}</td><td>{f(kNm(r.My))}</td><td>{f(kNm(r.Mz))}</td></tr>)}</tbody></table>
            </div>
            <div className="tb-table">
              <h3 className="sa-h3">Largest node movements</h3>
              <table><thead><tr><th>Node</th><th>ux</th><th>uy</th><th>uz (mm)</th><th>Twist rx (mrad)</th></tr></thead>
                <tbody>{top.map(({ id, d }) => <tr key={id}><td>{id}</td><td>{f(d.ux, 3)}</td><td>{f(d.uy, 3)}</td><td>{f(d.uz, 3)}</td><td>{f(d.rx * 1000, 3)}</td></tr>)}</tbody></table>
            </div>
          </div>
          <div className="tb-table">
            <h3 className="sa-h3">Members, largest values</h3>
            <table><thead><tr><th>Member</th><th>N (kN)</th><th>Vy</th><th>Vz (kN)</th><th>Torsion T</th><th>My</th><th>Mz (kN·m)</th></tr></thead>
              <tbody>{Object.entries(res.members).slice(0, 40).map(([id, m]) => <tr key={id} className={sel === id ? "on" : ""} onClick={() => setSel(id)}><td>{id}</td><td>{f(kN(big(m.max.N)))}</td><td>{f(kN(big(m.max.Vy)))}</td><td>{f(kN(big(m.max.Vz)))}</td><td>{f(kNm(big(m.max.T)))}</td><td>{f(kNm(big(m.max.My)))}</td><td>{f(kNm(big(m.max.Mz)))}</td></tr>)}</tbody></table>
            {Object.keys(res.members).length > 40 && <p className="fine">First 40 of {Object.keys(res.members).length} members shown.</p>}
            <p className="fine">N is tension positive. My and Mz are moments about the member&apos;s own y and z axes: for a beam, Mz is the usual vertical bending (sagging positive) and My is sideways bending. Each value is the one with the largest size along the member.</p>
          </div>
          <details className="sa-3d-design" open={design} onToggle={(e) => setDesign((e.target as HTMLDetailsElement).open)}>
            <summary className="sa-h3">Combinations, envelope and steel checks</summary>
            {design && <Design3 model={ex.model} has={has} combos={combos} sel={sel} onSelect={setSel} dam={dam} setDam={setDam} />}
          </details>
        </>
      )}
    </>
  );
}

function MemberCard({ id, m, onClose }: { id: string; m: Sa3MemberForces; onClose: () => void }) {
  const e = m.end, ax = (v: number[]) => `(${v.map((c) => f(c, 3)).join(", ")})`;
  const rows: [string, number, number, (v: number) => number, string][] = [
    ["Axial N, tension +", -e[0], e[6], kN, "kN"], ["Shear Vy", -e[1], e[7], kN, "kN"], ["Shear Vz", -e[2], e[8], kN, "kN"],
    ["Torsion T", -e[3], e[9], kNm, "kN·m"], ["Moment My", -e[4], e[10], kNm, "kN·m"], ["Moment Mz", -e[5], e[11], kNm, "kN·m"],
  ];
  return (
    <div className="tb-table sa-3d-card">
      <h3 className="sa-h3">Member {id} <button type="button" className="chip" onClick={onClose}>Close</button></h3>
      <p className="fine">Length {f(m.L / 1000, 3)} m. Local x {ax(m.axes[0])}, y {ax(m.axes[1])}, z {ax(m.axes[2])} in global X, Y, Z.</p>
      <table><thead><tr><th>Internal force</th><th>At end a</th><th>At end b</th><th>Smallest</th><th>Largest</th></tr></thead>
        <tbody>{rows.map(([name, a, b, u, unit], i) => {
          const k = (["N", "Vy", "Vz", "T", "My", "Mz"] as const)[i];
          return <tr key={name}><td>{name} ({unit})</td><td>{f(u(a))}</td><td>{f(u(b))}</td><td>{f(u(m.max[k][0]))}</td><td>{f(u(m.max[k][1]))}</td></tr>;
        })}</tbody></table>
      <p className="fine">Values are the forces on the cut face looking from end a towards end b, as in the table below.</p>
    </div>
  );
}

const kNs = (v: number) => f(kN(v)), kNms = (v: number) => f(kNm(v));

/** v3.2.0 (SA-17): every combination solved, the envelope and the steel checks. */
export function Design3({ model, has, combos, sel, onSelect, dam = false, setDam }: { model: Parameters<typeof cases3>[0]; has: ReturnType<typeof cases3>; combos: ReturnType<typeof combos3>; sel: string | null; onSelect: (id: string) => void; dam?: boolean; setDam?: (b: boolean) => void }) {
  const first = useMemo(() => solveCombos3(model, combos), [model, combos]);
  // v3.16.0 (SA-28): second-order (P-Δ) runs and buckling for the LRFD combinations, only while switched on
  const [so, setSo] = useState({ open: false, reduce: true, use: false });
  const lrfd = useMemo(() => combos.filter((c) => c.method === "LRFD"), [combos]);
  const second = useMemo(() => (so.open && lrfd.length ? solveSecond3(model, lrfd, so.reduce) : null), [so.open, so.reduce, model, lrfd]);
  const runs: Run3[] = useMemo(() => {
    if (!so.use || !second) return first;
    const by = new Map(second.map((r) => [r.combo.id, r]));
    return first.map((r) => by.get(r.combo.id) ?? r);
  }, [first, second, so.use]);
  const hasSteelSec = useMemo(() => model.members.some((b) => !!steelProps(b.sec)), [model]);
  const damRes = useMemo(() => (dam && hasSteelSec ? steelChecksDam3(model, combos) : null), [dam, hasSteelSec, model, combos]);
  const damFail = damRes?.runs.find((r) => !r.res.ok);
  const env = useMemo(() => envelope3(runs), [runs]), des = useMemo(() => (damRes ? damRes.checks : steelChecks3(model, runs)), [damRes, model, runs]);
  const failed = runs.filter((r) => !r.res.ok);
  const steel = (des ?? []).filter((d): d is MemberDesign3 & { best: NonNullable<MemberDesign3["best"]> } => !!d.best);
  const pick = sel ? steel.find((d) => d.id === sel) : undefined;
  // v3.20.0 (SA-31): RC beams and columns, from the same runs (second order when ticked above)
  const rc = useMemo(() => (model.members.some((b) => /^RC\d+x\d+-\d+$/.test(b.sec ?? "")) ? rcChecks3(model, runs, so.use && !!second) : undefined), [model, runs, so.use, second]);
  return (
    <>
      <p className="fine">Load cases in this model: {LOAD_CASES.filter((k) => has.has(k)).map((k) => CASE_LABEL[k]).join(", ")}. {combos.length} NSCP 2015 combinations (203.3.1 LRFD and 203.4.1 ASD, lateral loads both ways), each solved as its own factored model.</p>
      <Second3 so={so} setSo={setSo} runs={second} />
      {failed.length > 0 && <p className="err">{failed.length} combination{failed.length > 1 ? "s" : ""} did not solve: {failed[0].res.ok ? "" : failed[0].res.reason}</p>}
      {env && (
        <div className="tb-table">
          <h3 className="sa-h3">Envelope over all combinations</h3>
          <table><thead><tr><th>Member</th><th>N min / max (kN)</th><th>Mz min / max (kN·m)</th><th>My largest (kN·m)</th><th>From</th></tr></thead>
            <tbody>{Object.entries(env.members).slice(0, 40).map(([id, e]) => {
              const my = Math.abs(e.My.min.v) > Math.abs(e.My.max.v) ? e.My.min : e.My.max, mz = Math.abs(e.Mz.min.v) > Math.abs(e.Mz.max.v) ? e.Mz.min : e.Mz.max;
              return <tr key={id} className={sel === id ? "on" : ""} onClick={() => onSelect(id)}><td>{id}</td><td>{kNs(e.N.min.v)} / {kNs(e.N.max.v)}</td><td>{kNms(e.Mz.min.v)} / {kNms(e.Mz.max.v)}</td><td>{kNms(my.v)}</td><td>{mz.by}</td></tr>;
            })}</tbody></table>
          <p className="fine">From: the combination that gives the largest Mz. Click a row to see the member.</p>
        </div>
      )}
      {hasSteelSec && setDam && <label className="sa-sw"><input type="checkbox" checked={dam} onChange={(e) => setDam(e.target.checked)} /> Steel checks by the Direct Analysis Method (NSCP 2015 Appendix A-7)</label>}
      {damRes && <p className="fine">{DAM3_NOTE} {damRes.runs.length} runs; largest second- to first-order drift ratio {Math.max(...damRes.runs.map((r) => (Number.isFinite(r.dam.ratio) ? r.dam.ratio : 0))).toFixed(3)}; least τb {Math.min(1, ...damRes.runs.flatMap((r) => Object.values(r.dam.tau))).toFixed(3)}.</p>}
      {des === null ? <p className="fine">{damFail && !damFail.res.ok ? `The steel checks by the Direct Analysis Method need every run to solve, and ${damFail.combo.name} did not: ${damFail.res.reason} Untick the Direct Analysis Method to see the first-order checks.` : "The steel checks need every LRFD combination to solve."}</p> : steel.length === 0 ? (rc ? null : <p className="fine">No member in this model has a steel or RC library section, so there are no design checks.</p>) : (
        <div className="tb-table">
          <h3 className="sa-h3">Steel checks, NSCP 2015 Chapter 5, LRFD</h3>
          <table><thead><tr><th>Member</th><th>Section</th><th>Ratio</th><th>Governs</th><th>Combination</th></tr></thead>
            <tbody>{steel.map((d) => <tr key={d.id} className={sel === d.id ? "on" : ""} onClick={() => onSelect(d.id)}><td>{d.id}</td><td>{d.props?.name}</td><td className={d.best.ratio > 1 ? "err" : ""}>{d.best.ratio.toFixed(3)} {d.best.ratio <= 1 ? "OK" : "NOT OK"}</td><td>{d.best.parts.find((q) => q.key === d.best.governs)?.label}</td><td>{d.best.combo}</td></tr>)}</tbody></table>
          <p className="fine">Each member is checked about its strong axis (Mz, the 2D checks) and its weak axis (My: 506.6 for W shapes), with 508.1 taking both moments together. {damRes ? "These forces are from the Direct Analysis Method runs above, so the sway (P-Δ) effect is in them and K = 1." : so.use && second ? "The LRFD forces here are second order (P-Δ, above), with the stiffness you chose there; B1 still covers each member's own bulge (P-δ)." : "These 3D forces are first order: B1 covers each member's own bulge, but the sway (P-Δ) effect isn't in them unless you tick the Direct Analysis Method or Use the second-order forces above."} Torsion is shown but not checked. Design lengths are the member length unless set on the member.</p>
          {pick && (
            <div className="sa-3d-card">
              <h3 className="sa-h3">{pick.id}: {pick.props?.name}, {pick.best.combo}</h3>
              <table><thead><tr><th>Check</th><th>Clause</th><th>Demand</th><th>Capacity</th><th>Ratio</th></tr></thead>
                <tbody>{pick.best.parts.map((q) => <tr key={q.key}><td>{q.label}</td><td>{q.clause}</td><td>{q.unit ? `${f(q.demand)} ${q.unit}` : ""}</td><td>{q.unit ? f(q.cap) : ""}</td><td>{q.ratio.toFixed(3)}</td></tr>)}</tbody></table>
              <details><summary className="fine">Working</summary><ol className="fine">{pick.best.steps.map((t, i) => <li key={i}>{t}</li>)}</ol></details>
              {pick.best.warn.map((w) => <p key={w} className="fine">{w}</p>)}
            </div>
          )}
        </div>
      )}
      {rc === null ? <p className="fine">The RC design needs every LRFD combination to solve.</p> : rc && <Rc3Tables rc={rc} sel={sel} onSelect={onSelect} second={so.use && !!second} />}
    </>
  );
}

/** v3.20.0 (SA-31): RC beam and column design in 3D (lib/sa/rc3d.ts). */
function Rc3Tables({ rc, sel, onSelect, second }: { rc: NonNullable<ReturnType<typeof rcChecks3>>; sel: string | null; onSelect: (id: string) => void; second: boolean }) {
  const pick = sel ? rc.beams.find((d) => d.id === sel) ?? rc.cols.find((d) => d.id === sel) : undefined;
  const ok = (r: number) => <td className={r > 1 ? "err" : ""}>{r.toFixed(3)} {r <= 1 ? "OK" : "NOT OK"}</td>;
  const METHOD = { "uniaxial-z": "Mz only", "uniaxial-y": "My only", bresler: "Both: reciprocal load", linear: "Both: straight line" } as const;
  return (
    <div className="tb-table">
      {rc.beams.length > 0 && (<>
        <h3 className="sa-h3">RC beam design, NSCP 2015 Chapter 4, LRFD</h3>
        <table><thead><tr><th>Member</th><th>Section</th><th>Bottom</th><th>Top</th><th>Stirrups</th><th>Ratio</th><th>Governs</th></tr></thead>
          <tbody>{rc.beams.map((d) => <tr key={d.id} className={sel === d.id ? "on" : ""} onClick={() => onSelect(d.id)}><td>{d.id}</td><td>{d.sec.b}×{d.sec.h}, f′c {d.sec.fc}</td><td>{d.bars.nb}–{d.bars.db} mm</td><td>{d.bars.nt}–{d.bars.dt} mm</td><td>{d.bars.ds} mm at {d.bars.s}</td>{ok(d.best.ratio)}<td>{d.best.parts.find((q) => q.key === d.best.governs)?.label}</td></tr>)}</tbody></table>
        <p className="fine">Beams are designed for Mz and Vy, as on the 2D page (h along the member&apos;s local y). Torsion is compared with the threshold of 422.7.1; above it, torsion bars are needed and aren&apos;t designed here. Weak-axis bending My is not designed; a warning shows when it is more than 10 % of φMn.</p>
      </>)}
      {rc.cols.length > 0 && (<>
        <h3 className="sa-h3">RC column design, NSCP 2015 Chapter 4, LRFD, both axes</h3>
        <table><thead><tr><th>Member</th><th>Section</th><th>Bars</th><th>Ties</th><th>Bending</th><th>Ratio</th><th>Governs</th></tr></thead>
          <tbody>{rc.cols.map((d) => <tr key={d.id} className={sel === d.id ? "on" : ""} onClick={() => onSelect(d.id)}><td>{d.id}</td><td>{d.sec.b}×{d.sec.h}, f′c {d.sec.fc}</td><td>{2 * d.bars.nf + 2 * d.bars.ns}–{d.bars.db} mm</td><td>{d.bars.ds} mm at {d.bars.s}</td><td>{METHOD[d.best.method]}</td>{ok(d.best.ratio)}<td>{d.best.parts.find((q) => q.key === d.best.governs)?.label}</td></tr>)}</tbody></table>
        <p className="fine">Each axis gets its own moment magnifier (406.6.4). With both moments: at Pu ≥ 0.1 f′c Ag the reciprocal load method (1/φPni = 1/φPnx + 1/φPny − 1/φPo), below it the straight line Mcx/φMnx + Mcy/φMny ≤ 1. NSCP 2015 has no clause of its own for biaxial bending; both are the usual methods (ACI 318-14 commentary R22.4). {second ? "The forces are second order (P-Δ, above)." : "The forces are first order; for a sway frame tick Use the second-order forces above."} Bars are designed: the least steel that passes with ρg ≥ 1 %.</p>
      </>)}
      {pick && (
        <div className="sa-3d-card">
          <h3 className="sa-h3">{pick.id}: RC {pick.sec.b}×{pick.sec.h}, {pick.best.combo}</h3>
          <table><thead><tr><th>Check</th><th>Clause</th><th>Demand</th><th>Capacity</th><th>Ratio</th></tr></thead>
            <tbody>{pick.best.parts.map((q) => <tr key={q.key}><td>{q.label}</td><td>{q.clause}</td><td>{q.unit ? `${f(q.demand)} ${q.unit}` : ""}</td><td>{q.unit ? f(q.cap) : ""}</td><td>{q.ratio.toFixed(3)}</td></tr>)}</tbody></table>
          <details><summary className="fine">Working</summary><ol className="fine">{pick.best.steps.map((t, i) => <li key={i}>{t}</li>)}</ol></details>
          {pick.best.warn.map((w) => <p key={w} className="fine">{w}</p>)}
        </div>
      )}
    </div>
  );
}

/** v3.16.0 (SA-28): second-order (P-Δ) analysis and buckling in 3D, as the 2D panel (components/SaSecondOrder.tsx). */
function Second3({ so, setSo, runs }: { so: { open: boolean; reduce: boolean; use: boolean }; setSo: (s: { open: boolean; reduce: boolean; use: boolean }) => void; runs: SecondRun3[] | null }) {
  const set = (p: Partial<typeof so>) => setSo({ ...so, ...p });
  const lams = runs?.flatMap((r) => (r.buckle.ok ? [r.buckle.factors[0]] : [])) ?? [], low = lams.length ? Math.min(...lams) : NaN;
  const bad = runs?.some((r) => !r.res.ok || (r.buckle.ok && r.buckle.factors[0] < 1)) ?? false;
  return (
    <div className="sa3-second">
      <h3 className="sa-h3">Second-order (P-Δ) analysis and buckling</h3>
      <p className="fine">For every LRFD combination: the frame solved again with the stiffness lost to axial compression (sway in X and Z) until the forces settle, and the elastic buckling load factor λ (the loads times λ make the frame buckle). Each member&apos;s own bulge (P-δ) stays with the member checks (B1). Torsional and lateral-torsional buckling are in the member checks, not here. Notional loads and out-of-plumb aren&apos;t added.</p>
      <label className="sa-sw"><input type="checkbox" checked={so.open} onChange={(e) => set({ open: e.target.checked })} /> Run the second-order analysis and buckling</label>
      {so.open && (<>
        <label className="sa-sw"><input type="checkbox" checked={so.reduce} onChange={(e) => set({ reduce: e.target.checked })} /> Reduce stiffness as the codes ask for strength design (steel 0.8 EA and EI, AISC 360 C2.3; RC columns 0.70 Ig and RC beams 0.35 Ig, NSCP 406.6.3.1.1)</label>
        <label className="sa-sw"><input type="checkbox" checked={so.use} onChange={(e) => set({ use: e.target.checked })} /> Use the second-order forces in the envelope and steel checks</label>
        {!runs ? <p className="fine">This model has no LRFD combinations.</p> : (<>
          <div className="tb-table"><table>
            <thead><tr><th>Combination</th><th title="Load factor at which the frame buckles">Buckling factor λ</th><th title="Second- over first-order sideways movement at the node that moves most">Sway amplification</th><th title="The classic estimate of the amplification from λ">1 / (1 − 1/λ)</th><th>Solves</th></tr></thead>
            <tbody>{runs.map((r) => {
              const lam = r.buckle.ok ? r.buckle.factors[0] : NaN, under = lam < 1;
              return (
                <tr key={r.combo.id}>
                  <td>{r.combo.name}</td>
                  <td className={under ? "err" : ""}>{r.buckle.ok ? f(lam, 3) : <small>{r.buckle.reason}</small>}{under ? " Buckles" : ""}</td>
                  <td>{r.res.ok ? (r.pd.amp === 1 ? "No sway" : `${f(r.pd.amp, 3)} at node ${r.pd.node}`) : <span className="err">{r.res.reason}</span>}</td>
                  <td>{r.buckle.ok && r.res.ok && r.pd.amp !== 1 ? f(lam > 1 ? 1 / (1 - 1 / lam) : Infinity, 3) : "–"}</td>
                  <td>{r.pd.iter}{r.res.ok && !r.pd.converged ? " (not settled)" : ""}</td>
                </tr>);
            })}</tbody>
          </table></div>
          {bad && <p className="err">At least one combination is at or above the frame&apos;s buckling load. Make the members stiffer or brace the frame.</p>}
          {Number.isFinite(low) && <p className="fine">Lowest λ = {f(low, 3)}. A λ below 10 means second-order effects matter (amplification above 1.1); NSCP 406.6.4.6.1 and AISC Appendix 7 use limits like this. For buckling each frame member is split into {SEG3} elements, so a member buckling between its ends is found within about 1 %.</p>}
        </>)}
      </>)}
    </div>
  );
}
