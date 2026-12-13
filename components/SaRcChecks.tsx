"use client";
// v2.22.0 (SA-09): RC beam design on the Structural Analysis page. Every member with an RC rectangle is designed and
// checked to NSCP 2015 Vol. 1 for every LRFD combination; the table shows the bars and the governing combination.
import { Fragment, useState } from "react";
import type { RcDesign } from "@/lib/sa/design";
import { BAR_SIZES, N_MAX, STIRRUP_SIZES, type RcBars } from "@/lib/sa/rc";
import type { UModel } from "@/lib/sa/ui";

const f = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : "∞");

/** Blank count = designed (the placeholder shows the designed value). */
function Count({ v, set, ph, label, min = 2, max = N_MAX, step = 1 }: { v?: number; set: (n: number | undefined) => void; ph: number; label: string; min?: number; max?: number; step?: number }) {
  const [t, setT] = useState(v == null ? "" : String(v));
  return (
    <input className="sa-num" type="number" inputMode="numeric" step={step} min={min} max={max} value={t} placeholder={String(ph)} aria-label={label} style={{ width: "3.8em" }}
      onChange={(e) => { setT(e.target.value); const n = Math.round(Number(e.target.value)); set(e.target.value.trim() === "" || !Number.isFinite(n) || n < min || n > max ? undefined : n); }} />
  );
}
function Size({ v, set, sizes, auto, label }: { v?: number; set: (n: number | undefined) => void; sizes: readonly number[]; auto: number; label: string }) {
  return (
    <select value={v ?? ""} aria-label={label} onChange={(e) => set(e.target.value ? Number(e.target.value) : undefined)}>
      <option value="">{auto} mm</option>
      {sizes.map((s) => <option key={s} value={s}>{s} mm</option>)}
    </select>
  );
}

export default function SaRcChecks({ model, design, setBars, setRole, sel, setSel }: {
  model: UModel; design: RcDesign[] | null; setBars: (id: string, rc: RcBars) => void; setRole?: (id: string, role: "beam" | "column") => void;
  sel: { kind: "node" | "member"; id: string } | null; setSel: (s: { kind: "member"; id: string } | null) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <section className="sa-results sa-steel sa-rc panel">
      <h3 className="sa-h3">RC beam design</h3>
      <p className="fine">NSCP 2015 Vol. 1, LRFD: bending for the largest sagging and hogging moments (singly reinforced, one layer per face), shear with axial force, and bar fit, for every LRFD combination. fy 415 MPa, stirrups fyt 275 MPa, 40 mm cover, as the Beam Optimizer. Shear is taken at the member end, not at d from the support face, which is on the safe side. Blank boxes are designed for you; type a value to set it. Bottom bars resist sagging moment; for a member drawn right to left, bottom and top swap. Deflection isn&apos;t checked here.</p>
      {!design ? <p className="fine"><span className="sa-err">The LRFD combinations didn&apos;t all solve, so the members can&apos;t be designed. Fix the model first.</span></p> : (
        <div className="tb-table"><table>
          <thead><tr><th>Member</th><th>Section</th><th>Bottom bars</th><th>Top bars</th><th>Stirrups (mm)</th><th>Governs</th><th>Ratio</th></tr></thead>
          <tbody>{design.map((d) => {
            const g = d.given, x = d.bars, on = open === d.id, bad = d.best.ratio > 1;
            const set = (p: Partial<RcBars>) => { const next: RcBars = { ...g, ...p }; for (const k of Object.keys(next) as (keyof RcBars)[]) if (next[k] == null) delete next[k]; setBars(d.id, next); };
            const part = d.best.parts.find((p) => p.key === d.best.governs)!;
            return (
              <Fragment key={d.id}>
                <tr className={sel?.kind === "member" && sel.id === d.id ? "on" : undefined} onClick={() => setSel({ kind: "member", id: d.id })}>
                  <td>{d.id}{setRole && <><br /><button type="button" className="chip" onClick={(e) => { e.stopPropagation(); setRole(d.id, "column"); }}>Design as column</button></>}</td>
                  <td>{d.sec.b} × {d.sec.h}, f′c {d.sec.fc}</td>
                  <td className="sa-rc-bars"><Count v={g.nb} ph={x.nb} label={`Number of bottom bars for ${d.id}`} set={(n) => set({ nb: n })} /> × <Size v={g.db} auto={x.db} sizes={BAR_SIZES} label={`Bottom bar size for ${d.id}`} set={(n) => set({ db: n })} /></td>
                  <td className="sa-rc-bars"><Count v={g.nt} ph={x.nt} label={`Number of top bars for ${d.id}`} set={(n) => set({ nt: n })} /> × <Size v={g.dt} auto={x.dt} sizes={BAR_SIZES} label={`Top bar size for ${d.id}`} set={(n) => set({ dt: n })} /></td>
                  <td className="sa-rc-bars"><Size v={g.ds} auto={x.ds} sizes={STIRRUP_SIZES} label={`Stirrup size for ${d.id}`} set={(n) => set({ ds: n })} /> @ <Count v={g.s} ph={x.s} min={50} max={600} step={25} label={`Stirrup spacing for ${d.id}, mm`} set={(n) => set({ s: n })} /></td>
                  <td>{d.best.combo}<br /><small>{part.label}</small></td>
                  <td><button type="button" className={`sa-ratio${bad ? " over" : ""}`} aria-expanded={on} onClick={() => setOpen(on ? null : d.id)}>{f(d.best.ratio, 3)} {bad ? "Over" : "OK"}</button></td>
                </tr>
                {on && (
                  <tr className="sa-steel-more"><td colSpan={7}>
                    <table className="sa-tbl">
                      <thead><tr><th>Check</th><th>Clause</th><th>Demand</th><th>Design strength</th><th>Ratio</th></tr></thead>
                      <tbody>{d.best.parts.map((p) => (
                        <tr key={p.key}><td>{p.label}</td><td>{p.clause}</td><td>{p.unit ? `${f(p.demand)} ${p.unit}` : "–"}</td><td>{p.unit ? `${f(p.cap)} ${p.unit}` : "–"}</td><td>{f(p.ratio, 3)}</td></tr>
                      ))}</tbody>
                    </table>
                    {d.best.warn.map((w) => <p key={w} className="fine"><span className="sa-err">{w}</span></p>)}
                    <ol className="sa-steel-steps">{d.best.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
                  </td></tr>
                )}
              </Fragment>
            );
          })}</tbody>
        </table></div>
      )}
      {model.members.some((b) => b.sec?.startsWith("RC")) || <p className="fine">Pick an RC rectangle in the Members tab to design a member here.</p>}
    </section>
  );
}
