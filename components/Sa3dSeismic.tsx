"use client";
// v3.17.0 (SA-29): modal analysis and the NSCP 2015 Section 208 static lateral forces for the 3D editor. The modal
// part lists periods and the effective mass in X, Y and Z; the seismic part works out the base shear and storey forces
// in X or Z, the storey drift, and puts the forces in as load case E (replacing the ones it put in before), with Ev and
// ρ for the earthquake combinations. The maths is in lib/sa/modal3d.ts and lib/sa/seismic3d.ts; the 2D panel's tables
// and working text are reused (components/SaSeismic.tsx).
import { useMemo, useState } from "react";
import type { Sa3Model } from "@/lib/sa/frame3d";
import { modal3 } from "@/lib/sa/modal3d";
import { drift3, seismic3, withSeismic3, withoutSeismic3, type SeisDir } from "@/lib/sa/seismic3d";
import { IMPORTANCE, SOILS, SOIL_LABEL, SYSTEMS, defaultSeis, type SeisOpts, type Soil, type Source } from "@/lib/sa/seismic";
import { DriftTable, SeisTable, seisSteps } from "./SaSeismic";

const f = (x: number, d = 3) => (Number.isFinite(x) ? x.toFixed(d) : "–");
const pct = (x: number) => `${(x * 100).toFixed(1)} %`;

export default function Sa3dSeismic({ model, edit, say }: { model: Sa3Model; edit: (fn: (m: Sa3Model) => Sa3Model) => void; say: (msg: string) => void }) {
  const [o, setO] = useState<SeisOpts>(() => defaultSeis({ selfWeight: !!model.selfWeight, factors: { D: 1, L: 0 } }));
  const [dir, setDir] = useState<SeisDir>("X"), [showModal, setShowModal] = useState(false), [showSeis, setShowSeis] = useState(false);
  const set = (p: Partial<SeisOpts>) => setO((q) => ({ ...q, ...p }));
  const sys = SYSTEMS.find((s) => s.key === o.sys);
  // the panel's own forces are left out while working out new ones
  const clean = useMemo(() => withoutSeismic3(model), [model]);
  const md = useMemo(() => (showModal ? modal3(clean, o.mass, 12) : null), [showModal, clean, o.mass]);
  const res = useMemo(() => (showSeis ? seismic3(clean, o, dir) : null), [showSeis, clean, o, dir]);
  const drift = useMemo(() => { if (!res?.ok) return null; const d = drift3(clean, res); return d.ok ? d.rows : null; }, [res, clean]);
  const mine = model.loads.filter((l) => l.src === "eq"), applied = !!res?.ok && mine.length === res.loads.length
    && res.loads.every((l) => mine.some((x) => x.node === l.node && Math.abs((x.Fx ?? 0) - (l.Fx ?? 0)) < 1e-6 && Math.abs((x.Fz ?? 0) - (l.Fz ?? 0)) < 1e-6));
  let cx = 0, cy = 0, cz = 0;
  return (
    <div className="sa3-seis">
      <p className="fine">Mass comes from the dead loads, the share of live load below and, if ticked, the members&apos; self-weight, lumped at the nodes and free to move in X, Y and Z. The same mass gives the seismic weight W.</p>
      <div className="sa-modal-row">
        <label className="sa-sw"><input type="checkbox" checked={o.mass.selfWeight} onChange={(e) => set({ mass: { ...o.mass, selfWeight: e.target.checked } })} /> Member self-weight counts</label>
        <label className="sa-pair">Live load (L) share <input className="sa-num" type="number" min={0} max={1} step={0.25} value={o.mass.factors.L ?? 0} onChange={(e) => set({ mass: { ...o.mass, factors: { ...o.mass.factors, L: Math.max(0, Math.min(1, +e.target.value || 0)) } } })} /></label>
      </div>

      <label className="sa-sw"><input type="checkbox" checked={showModal} onChange={(e) => setShowModal(e.target.checked)} /> Run the modal analysis</label>
      {md && !md.ok && <p className="err">{md.reason}</p>}
      {md?.ok && (<>
        <div className="tb-table"><table>
          <thead><tr><th>Mode</th><th>Period T (s)</th><th>Frequency (Hz)</th><th>Mainly</th><th>Mass in X</th><th>Total X</th><th>Mass in Z</th><th>Total Z</th><th>Mass in Y</th><th>Total Y</th></tr></thead>
          <tbody>{md.modes.map((q) => {
            cx += q.mx; cy += q.my; cz += q.mz;
            return <tr key={q.n}><td>{q.n}</td><td>{f(q.T, 4)}</td><td>{f(q.f, 3)}</td><td>{q.dir === "twist" ? "twist" : q.dir}</td><td>{pct(q.mx)}</td><td className={cx >= 0.9 ? "sa-ok" : ""}>{pct(cx)}</td><td>{pct(q.mz)}</td><td className={cz >= 0.9 ? "sa-ok" : ""}>{pct(cz)}</td><td>{pct(q.my)}</td><td>{pct(cy)}</td></tr>;
          })}</tbody>
        </table></div>
        <p className="fine">Total mass {f(md.mass, 3)} t ({f((md.mass * 9.80665), 2)} kN). Effective mass is the share of the mass free to move that way; 208.5.3 asks for modes that together reach 90 % in each direction for a dynamic analysis. Twist: no direction above 10 %. Stiffness is as entered (gross); Method B below cracks RC members (208.6.2).</p>
      </>)}

      <label className="sa-sw"><input type="checkbox" checked={showSeis} onChange={(e) => setShowSeis(e.target.checked)} /> Work out the seismic forces (static procedure, Sec. 208.5.2)</label>
      {showSeis && (<>
        <div className="sa-modal-row">
          <label className="sa-pair">Direction <select value={dir} onChange={(e) => setDir(e.target.value as SeisDir)}><option value="X">Along X</option><option value="Z">Along Z</option></select></label>
          <label className="sa-pair">Zone <select value={o.zone} onChange={(e) => set({ zone: +e.target.value as 2 | 4 })}><option value={4}>4 (Z = 0.40)</option><option value={2}>2 (Z = 0.20)</option></select></label>
          <label className="sa-pair">Soil <select value={o.soil} onChange={(e) => set({ soil: e.target.value as Soil })}>{SOILS.map((s) => <option key={s} value={s}>{SOIL_LABEL[s]}</option>)}</select></label>
          {o.zone === 4 && <>
            <label className="sa-pair">Source type <select value={o.source} onChange={(e) => set({ source: e.target.value as Source })}>{(["A", "B", "C"] as Source[]).map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
            <label className="sa-pair">Distance to the fault (km) <input className="sa-num" type="number" min={0} step={0.5} value={o.km} onChange={(e) => set({ km: Math.max(0, +e.target.value || 0) })} /></label>
          </>}
        </div>
        <div className="sa-modal-row">
          <label className="sa-pair">Occupancy <select value={o.imp} onChange={(e) => set({ imp: e.target.value })}>{IMPORTANCE.map((x) => <option key={x.key} value={x.key}>{x.name} (I = {x.I})</option>)}</select></label>
          <label className="sa-pair">System <select value={o.sys} onChange={(e) => set({ sys: e.target.value })}>{SYSTEMS.map((x) => <option key={x.key} value={x.key}>{x.name}, R = {x.R}{x.np4 && o.zone === 4 ? " (not permitted in zone 4)" : ""}</option>)}<option value="custom">Other (enter R and Ct)</option></select></label>
          {!sys && <>
            <label className="sa-pair">R <input className="sa-num" type="number" min={1} step={0.1} value={o.R ?? 3.5} onChange={(e) => set({ R: +e.target.value || 0 })} /></label>
            <label className="sa-pair">Ct <input className="sa-num" type="number" min={0.01} step={0.0001} value={o.Ct ?? 0.0488} onChange={(e) => set({ Ct: +e.target.value || 0 })} /></label>
          </>}
          {o.zone === 4 && <label className="sa-pair">ρ, eq. 208-20 (blank: {sys?.rhoMax ?? 1.5}) <input className="sa-num" type="number" min={1} max={1.5} step={0.01} value={o.rho ?? ""} onChange={(e) => set({ rho: e.target.value === "" ? undefined : +e.target.value })} /></label>}
          <label className="sa-pair">Period <select value={o.method} onChange={(e) => set({ method: e.target.value as "A" | "B" })}><option value="A">Method A (Ct hn^¾)</option><option value="B">Method B (modal analysis, capped)</option></select></label>
        </div>
        {res && !res.ok && <p className="err">{res.reason}</p>}
        {res?.ok && (<>
          <ul className="sa-steel-steps">{seisSteps(res as never, o).map((t, i) => <li key={i}>{dir === "Z" ? t.replace("most X mass", "most Z mass") : t}</li>)}</ul>
          <div className="tb-table"><SeisTable s={res as never} /></div>
          {res.notes.map((t, i) => <p key={i} className="err">{t}</p>)}
          {drift && <>
            <h3 className="sa-h3">Storey drift along {dir} (Sec. 208.6.4 and 208.6.5)</h3>
            <div className="tb-table"><DriftTable rows={drift} /></div>
            <p className="fine">Δs from the design forces alone with ρ = 1 and cracked RC stiffness (208.6.2), the largest movement along {dir} at each level; ΔM = 0.7RΔs (208-21); limit {res.T < 0.7 ? "0.025" : "0.020"} × storey height because T {res.T < 0.7 ? "<" : "≥"} 0.7 s. P-Δ is not added to these drifts.</p>
          </>}
          {res.skipped > 0 && <p className="fine">{f(res.skipped, 2)} kN of weight sits at the base level and is left out of W.</p>}
          <div className="sa-modal-row">
            <button type="button" className="chip on" onClick={() => { const s = res; edit((m) => withSeismic3(m, s)); say(`Put in ${f(s.V, 2)} kN of seismic force along ${dir} as load case E, at ${s.loads.length} nodes, with Ev = ${f(s.Ev, 3)} and ρ = ${f(s.rho, 2)} for the earthquake combinations.`); }}>{applied ? "Put them in again" : "Put these in as load case E"}</button>
            {mine.length > 0 && <button type="button" className="chip" onClick={() => { edit(withoutSeismic3); say(`Took out the ${mine.length} seismic forces the panel put in.`); }}>Take the seismic forces out</button>}
            <span className="fine">{applied ? "The model's seismic forces are these." : mine.length ? `The model has ${mine.length} seismic forces from before; putting these in replaces them.` : "This adds one force per node in load case E, so the combinations with E pick them up."} Forces go one way, along {dir}; the combinations add the reverse. For the other direction, work it out along {dir === "X" ? "Z" : "X"} and check it separately. Accidental torsion is the ±5 % option above the results (208.5.1.3).</span>
          </div>
        </>)}
      </>)}
    </div>
  );
}
