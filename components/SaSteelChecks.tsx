"use client";
// v2.21.0 (SA-08): steel member checks on the Structural Analysis page. Every member with a steel library section is
// checked to NSCP 2015 Chapter 5 for every LRFD combination; the table shows the governing one. v3.4.0: NSCP Chapter 5
// follows AISC 360-05; forces come from the Direct Analysis Method (Appendix A-7, lib/sa/stability.ts) with K = 1.
import { Fragment, useState } from "react";
import type { MemberDesign } from "@/lib/sa/design";
import { W_GRADES, type SteelGrade } from "@/lib/sa/steel";
import { sectionBy } from "@/lib/sa/library";
import type { UMember, UModel } from "@/lib/sa/ui";
import { DAM_NOTE, damRows, type DamRun } from "@/lib/sa/stability";

const f = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : "∞");

/** Blank means "use the default" (shown as the placeholder). */
function Opt({ v, set, ph, step = "0.1", label }: { v?: number; set: (n: number | undefined) => void; ph: string; step?: string; label: string }) {
  const [t, setT] = useState(v == null ? "" : String(v));
  return (
    <input className="sa-num" type="number" inputMode="decimal" step={step} min="0" value={t} placeholder={ph} aria-label={label} style={{ width: "4.6em" }}
      onChange={(e) => { setT(e.target.value); const n = parseFloat(e.target.value); set(e.target.value.trim() === "" ? undefined : Number.isFinite(n) && n > 0 ? n : undefined); }} />
  );
}

export default function SaSteelChecks({ dam, model, design, setMember, setGrade, sel, setSel }: {
  dam?: DamRun[] | null;
  model: UModel; design: MemberDesign[] | null;
  setMember: (id: string, patch: Partial<UMember>) => void; setGrade: (g: SteelGrade) => void;
  sel: { kind: "node" | "member"; id: string } | null; setSel: (s: { kind: "member"; id: string } | null) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const hasW = model.members.some((b) => b.sec?.startsWith("W"));
  return (
    <section className="sa-results sa-steel panel">
      <h3 className="sa-h3">Steel design checks</h3>
      <p className="fine">NSCP 2015 Chapter 5 (its sections follow AISC 360-05), LRFD: tension (504), compression (505), bending about the strong axis (506), shear (507), and axial force with bending (508.1), for every LRFD combination. {DAM_NOTE} Tubes and pipes use the design wall 0.93t (503.1). Leave a length blank to use the member length.</p>
      {dam && dam.length > 0 && (
        <details className="sa-dam"><summary className="fine">Direct Analysis Method runs ({dam.length})</summary>
          <div className="tb-table"><table className="sa-tbl">
            <thead><tr><th>Run</th><th title="Second- over first-order drift, unreduced stiffness">Drift ratio</th><th>Notional load</th><th title="Smallest stiffness factor of the steel members">τb least</th></tr></thead>
            <tbody>{damRows(dam).map((r) => (
              <tr key={r.name}><td>{r.name}</td><td>{f(r.ratio, 3)}{r.ratio > 1.5 ? " (over 1.5)" : ""}</td><td>{r.dir ? `${f(r.N, 2)} kN ${r.dir > 0 ? "→" : "←"}` : "none (ratio ≤ 1.5)"}</td><td>{f(r.tauMin, 3)}</td></tr>
            ))}</tbody>
          </table></div>
        </details>
      )}
      {hasW && (
        <label className="sa-show">W shapes are
          <select value={model.design?.wGrade ?? "A36"} onChange={(e) => setGrade(e.target.value as SteelGrade)}>
            {W_GRADES.map((g) => <option key={g.key} value={g.key}>{g.name}</option>)}
          </select>
        </label>
      )}
      {!design ? <p className="fine"><span className="sa-err">The LRFD combinations didn&apos;t all solve, so the members can&apos;t be checked. Fix the model first.</span></p> : (
        <div className="tb-table"><table>
          <thead><tr><th>Member</th><th>Section</th><th title="The Direct Analysis Method takes K = 1 in the plane of the frame (NSCP A-7.1)">K in plane</th><th title="Distance between braces out of the plane (weak axis), m">Brace spacing out of plane (m)</th><th title="Distance between lateral braces of the compression flange, m">Lb (m)</th><th>Governs</th><th>Ratio</th></tr></thead>
          <tbody>{design.map((d) => {
            const b = model.members.find((x) => x.id === d.id)!, L = (d.len?.L ?? 0) / 1000, on = open === d.id;
            const ratio = d.best?.ratio ?? 0, bad = ratio > 1;
            return (
              <Fragment key={d.id}>
                <tr className={sel?.kind === "member" && sel.id === d.id ? "on" : undefined} onClick={() => setSel({ kind: "member", id: d.id })}>
                  <td>{d.id}</td>
                  <td>{d.props ? d.props.name : sectionBy(d.secKey)?.name ?? "Custom"}</td>
                  {d.props ? <>
                    <td className="fine" title="Direct Analysis Method, NSCP A-7.1">1.0</td>
                    <td><Opt v={b.ly} ph={f(L)} label={`Out-of-plane brace spacing for ${d.id}`} set={(n) => setMember(d.id, { ly: n })} /></td>
                    {d.props.kind === "W" ? <td><Opt v={b.lb} ph={f(b.ly ?? L)} label={`Lb for ${d.id}`} set={(n) => setMember(d.id, { lb: n })} /></td> : <td className="fine">–</td>}
                    <td>{d.best && <>{d.best.combo}<br /><small>{d.best.parts.find((p) => p.key === d.best!.governs)!.label}</small></>}</td>
                    <td><button type="button" className={`sa-ratio${bad ? " over" : ""}`} aria-expanded={on} onClick={() => setOpen(on ? null : d.id)}>{f(ratio, 3)} {bad ? "Over" : "OK"}</button></td>
                  </> : <td colSpan={5} className="fine">{d.secKey?.startsWith("RC") ? "RC member: see RC beam design below" : "Not checked: pick a W shape, square tube or pipe in the Members tab"}</td>}
                </tr>
                {on && d.best && (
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
    </section>
  );
}
