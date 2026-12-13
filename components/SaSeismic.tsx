"use client";
// v2.26.0 (SA-13): NSCP 2015 Section 208 static lateral forces on the Structural Analysis page: site and system
// inputs, the base shear with its limits, the storey forces, and a button that puts them in as load case E.
import { IMPORTANCE, SOILS, SOIL_LABEL, SYSTEMS, type DriftRow, type Seis, type SeisOpts, type Soil, type Source } from "@/lib/sa/seismic";

const f = (x: number, d = 3) => (Number.isFinite(x) ? x.toFixed(d) : "–");

export function SeisTable({ s, className }: { s: Extract<Seis, { ok: true }>; className?: string }) {
  return (
    <table className={className}>
      <thead><tr><th>Level h (m)</th><th>Weight w (kN)</th><th>w·h (kN·m)</th><th>Force Fx (kN)</th><th>Storey shear (kN)</th></tr></thead>
      <tbody>{(() => { let vs = 0; return s.levels.map((l) => { vs += l.F; return <tr key={l.h}><td>{f(l.h, 3)}</td><td>{f(l.w, 2)}</td><td>{f(l.w * l.h, 2)}</td><td>{f(l.F, 2)}</td><td>{f(vs, 2)}</td></tr>; }); })()}</tbody>
    </table>
  );
}

/** The working: coefficients, period and base shear, as lines of text (shared with the calc sheet). */
export function seisSteps(s: Extract<Seis, { ok: true }>, o: SeisOpts): string[] {
  const out = [
    `Z = ${s.Z}${o.zone === 4 ? `, source type ${o.source} at ${o.km} km: Na = ${f(s.Na, 3)}, Nv = ${f(s.Nv, 3)} (Tables 208-5, 208-6)` : ""}; soil ${o.soil}: Ca = ${f(s.Ca, 3)}, Cv = ${f(s.Cv, 3)} (Tables 208-7, 208-8)`,
    `I = ${s.I}, R = ${s.R}; hn = ${f(s.hn, 3)} m; Method A: T = Ct hn^¾ = ${s.Ct} × ${f(s.hn, 3)}^0.75 = ${f(s.TA, 4)} s`,
  ];
  if (s.TB != null) out.push(`Method B (modal, mode with the most X mass): T = ${f(s.TB, 4)} s, capped at ${o.zone === 4 ? "1.3" : "1.4"} × TA = ${f(s.Tcap, 4)} s; T used = ${f(s.T, 4)} s`);
  out.push(
    `W = ${f(s.W, 2)} kN (weight above the base)`,
    `V = Cv I W / (R T) = ${f(s.V1, 2)} kN (208-8); not more than 2.5 Ca I W / R = ${f(s.Vmax, 2)} kN (208-9); not less than 0.11 Ca I W = ${f(s.Vmin, 2)} kN (208-10)${s.V4 != null ? `; zone 4, not less than 0.8 Z Nv I W / R = ${f(s.V4, 2)} kN (208-11)` : ""}`,
    `Design base shear V = ${f(s.V, 2)} kN (${s.governs}) = ${f(s.V / s.W, 4)} W`,
    s.Ft ? `T > 0.7 s: Ft = 0.07 T V = ${f(s.Ft, 2)} kN (not more than 0.25 V) at the top level` : `T ≤ 0.7 s: Ft = 0`,
    `Fx = (V − Ft) wx hx / Σ wi hi (208-15), shared among the nodes of each level by their weight`,
    `E = ρEh + Ev (208-18): Ev = 0.5 Ca I D = ${f(s.Ev, 3)}D in strength design; ρ = ${f(s.rho, 2)}${o.zone === 2 ? " (zone 2)" : o.rho == null ? " (cap for the system; enter ρ from eq. 208-20 to use less)" : " (eq. 208-20)"}`,
  );
  return out;
}

export function DriftTable({ rows, className }: { rows: DriftRow[]; className?: string }) {
  return (
    <table className={className}>
      <thead><tr><th>Level h (m)</th><th>Storey height (m)</th><th>Δs (mm)</th><th>ΔM = 0.7RΔs (mm)</th><th>Limit (mm)</th><th>Check</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.h}><td>{f(r.h, 3)}</td><td>{f(r.hs, 3)}</td><td>{f(r.ds, 3)}</td><td>{f(r.dm, 2)}</td><td>{f(r.lim, 1)}</td><td className={r.ok ? "" : "sa-err"}>{r.ok ? "OK" : "Too much"}</td></tr>)}</tbody>
    </table>
  );
}

export default function SaSeismic({ o, setO, open, setOpen, res, apply, applied, drift }: {
  o: SeisOpts; setO: (o: SeisOpts) => void; open: boolean; setOpen: (b: boolean) => void; res: Seis | null; apply: () => void; applied: boolean;
  drift?: DriftRow[] | null;
}) {
  const set = (p: Partial<SeisOpts>) => setO({ ...o, ...p });
  const sys = SYSTEMS.find((s) => s.key === o.sys);
  return (
    <section className="sa-results sa-steel panel">
      <h3 className="sa-h3">Seismic lateral forces (NSCP 2015 Section 208, static)</h3>
      <p className="fine">The static force procedure: base shear from the site, the system and the period, spread up the height by weight × height, with Ft at the top when T is above 0.7 s. The weight is the same as the modal analysis mass (self-weight, dead loads and the live share). Forces act in +X; the load combinations add the reverse. When you put the forces in, the load combinations take E = ρEh + Ev with the ρ and Ev below (Sec. 208.6.1). Accidental torsion isn&apos;t included in this 2D procedure.</p>
      <label className="sa-sw"><input type="checkbox" checked={open} onChange={(e) => setOpen(e.target.checked)} /> Work out the seismic forces</label>
      {open && (
        <>
          <div className="sa-modal-row">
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
          <div className="sa-modal-row">
            <label className="sa-sw"><input type="checkbox" checked={o.mass.selfWeight} onChange={(e) => set({ mass: { ...o.mass, selfWeight: e.target.checked } })} /> Member self-weight counts</label>
            <label className="sa-pair">Live load (L) share <input className="sa-num" type="number" min={0} max={1} step={0.25} value={o.mass.factors.L ?? 0} onChange={(e) => set({ mass: { ...o.mass, factors: { ...o.mass.factors, L: Math.max(0, Math.min(1, +e.target.value || 0)) } } })} /></label>
          </div>
          {res && !res.ok && <p className="fine"><span className="sa-err">{res.reason}</span></p>}
          {res && res.ok && (
            <>
              <ul className="sa-steel-steps">{seisSteps(res, o).map((t, i) => <li key={i}>{t}</li>)}</ul>
              <div className="tb-table"><SeisTable s={res} /></div>
              {res.notes.map((t, i) => <p key={i} className="fine"><span className="sa-err">{t}</span></p>)}
              {drift && <>
                <h3 className="sa-h3">Storey drift (Sec. 208.6.4 and 208.6.5)</h3>
                <div className="tb-table"><DriftTable rows={drift} /></div>
                <p className="fine">Δs from the design forces alone with ρ = 1 and cracked RC stiffness (208.6.2); ΔM = 0.7RΔs (208-21); limit {res.T < 0.7 ? "0.025" : "0.020"} × storey height because T {res.T < 0.7 ? "<" : "≥"} 0.7 s. P-Δ is not added to these drifts.</p>
              </>}
              {res.skipped > 0 && <p className="fine">{f(res.skipped, 2)} kN of weight sits at the base level and is left out of W.</p>}
              <div className="sa-modal-row">
                <button type="button" className="chip on" onClick={apply}>{applied ? "Update the E loads" : "Put these in as load case E"}</button>
                <span className="fine">{applied ? "The model's E loads are these forces. The LRFD 5 and 7 combinations use them." : "This adds one joint load per node in load case E (replacing earlier seismic loads), so the combinations with E pick them up."}</span>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
