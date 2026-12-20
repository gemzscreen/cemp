"use client";
// v2.25.0 (SA-12): free-vibration (modal) analysis on the Structural Analysis page: periods, frequencies, effective
// modal mass in X and Y with running totals, and the mode shapes. Mass comes from member self-weight and the
// gravity loads of chosen load cases (D at 1.0, L at a factor you pick).
import { useState } from "react";
import { G_MM, type Modal } from "@/lib/sa/modal";
import type { UModel } from "@/lib/sa/ui";
import { hasRC } from "@/lib/sa/cracked";
import { BuckleSvg } from "@/components/SaSecondOrder";

const f = (x: number, d = 3) => (Number.isFinite(x) ? x.toFixed(d) : "–");
const pct = (x: number) => `${(x * 100).toFixed(1)} %`;

export type { ModalUi } from "@/lib/sa/panels";
import type { ModalUi } from "@/lib/sa/panels";

export function ModalTable({ res, className }: { res: Extract<Modal, { ok: true }>; className?: string }) {
  let cx = 0, cy = 0;
  return (
    <table className={className}>
      <thead><tr><th>Mode</th><th>Period T (s)</th><th>Frequency (Hz)</th><th>Mass in X</th><th>Total X</th><th>Mass in Y</th><th>Total Y</th></tr></thead>
      <tbody>{res.modes.map((m) => {
        cx += m.mx; cy += m.my;
        return <tr key={m.n}><td>{m.n}</td><td>{f(m.T, 4)}</td><td>{f(m.f, 3)}</td><td>{pct(m.mx)}</td><td className={cx >= 0.9 ? "sa-ok" : ""}>{pct(cx)}</td><td>{pct(m.my)}</td><td className={cy >= 0.9 ? "sa-ok" : ""}>{pct(cy)}</td></tr>;
      })}</tbody>
    </table>
  );
}

export default function SaModal({ model, ui, setUi, res }: { model: UModel; ui: ModalUi; setUi: (u: ModalUi) => void; res: Modal | null }) {
  const [pick, setPick] = useState(1);
  const sw = ui.sw ?? !!model.selfWeight;
  const shown = res?.ok ? res.modes.find((m) => m.n === pick) ?? res.modes[0] : null;
  const totX = res?.ok ? res.modes.reduce((a, m) => a + m.mx, 0) : 0;
  return (
    <section className="sa-results sa-steel panel">
      <h3 className="sa-h3">Modal analysis (free vibration)</h3>
      <p className="fine">Natural periods and mode shapes of the frame, and how much of its mass each mode moves in X and Y. Member self-weight is spread along each member; the downward part of the loads you pick is turned into mass (weight ÷ g) where it acts. Each member is split into 4 elements.</p>
      <label className="sa-sw"><input type="checkbox" checked={ui.open} onChange={(e) => setUi({ ...ui, open: e.target.checked })} /> Run the modal analysis</label>
      {ui.open && (
        <>
          <label className="sa-sw"><input type="checkbox" checked={sw} onChange={(e) => setUi({ ...ui, sw: e.target.checked })} /> Member self-weight is mass</label>
          <div className="sa-modal-row">
            <label className="sa-pair" title="Every load in case D is mass at full value">Dead load (D) factor <input type="number" value={1} readOnly disabled className="sa-num" /></label>
            <label className="sa-pair" title="NSCP 2015 counts 25 % of floor live load in storage areas in the seismic weight">Live load (L) factor <input type="number" min={0} max={1} step={0.25} value={ui.L} className="sa-num" onChange={(e) => setUi({ ...ui, L: Math.max(0, Math.min(1, +e.target.value || 0)) })} /></label>
            <label className="sa-pair">Modes <input type="number" min={1} max={20} step={1} value={ui.n} className="sa-num" onChange={(e) => setUi({ ...ui, n: Math.max(1, Math.min(20, Math.round(+e.target.value) || 1)) })} /></label>
          </div>
          {!res ? null : !res.ok ? <p className="fine"><span className="sa-err">{res.reason}</span></p> : (
            <>
              <p className="fine">Total mass {f(res.total, 3)} t (weight {f((res.total * G_MM) / 1000, 1)} kN). Mass free to move: {f(res.massX, 3)} t in X, {f(res.massY, 3)} t in Y.</p>
              {hasRC(model) && <p className="fine">RC members are uncracked here (gross I). The seismic panel's Method B period uses cracked RC (0.70Ig columns, 0.35Ig beams, NSCP 208.6.2), so its period is longer than mode 1 here.</p>}
              <div className="tb-table"><ModalTable res={res} /></div>
              {totX < 0.9 && <p className="fine">The modes listed move {pct(totX)} of the mass in X. Dynamic analysis normally takes enough modes to reach 90 %; ask for more modes if you need it.</p>}
              {shown && (
                <div className="sa-pm-wrap">
                  <BuckleSvg model={model} mode={shown.shape} label={`Mode ${shown.n}, T = ${f(shown.T, 4)} s`} />
                  <div className="fine">
                    <p>Mode {shown.n}: T = {f(shown.T, 4)} s, f = {f(shown.f, 3)} Hz, ω = {f(shown.omega, 3)} rad/s. Participation factors Γx = {f(shown.gx, 3)}, Γy = {f(shown.gy, 3)}.</p>
                    <div className="sa-modal-row">{res.modes.map((m) => <button key={m.n} type="button" className={`chip${m.n === shown.n ? " on" : ""}`} onClick={() => setPick(m.n)}>Mode {m.n}</button>)}</div>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
