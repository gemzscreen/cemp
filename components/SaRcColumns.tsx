"use client";
// v2.23.0 (SA-10): RC column design on the Structural Analysis page: bars and ties designed (or checked when given)
// for every LRFD combination, with the P-M interaction diagram of the chosen bars.
import { Fragment, useState } from "react";
import type { ColDesign } from "@/lib/sa/design";
import { COL_BAR_SIZES, LAYOUTS, curve, layers, type ColBars } from "@/lib/sa/rccol";
import { STIRRUP_SIZES } from "@/lib/sa/rc";

const f = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : "∞");

/** φPn-φMn diagram (kN, kN·m) with every combination's (Mc, Pu); the governing one is filled. */
export function PmChart({ d, width = 300, height = 260 }: { d: ColDesign; width?: number; height?: number }) {
  const cv = curve(d.sec, layers(d.sec, d.bars)).map((p) => ({ M: p.M / 1e6, P: p.P / 1e3 }));
  const dem = d.all.map((c) => ({ M: c.Mc / 1e6, P: c.Pu / 1e3, gov: c === d.best }));
  const Mmax = Math.max(...cv.map((p) => p.M), ...dem.map((p) => p.M)) * 1.1 || 1;
  const Pmax = Math.max(...cv.map((p) => p.P), ...dem.map((p) => p.P)) * 1.08, Pmin = Math.min(...cv.map((p) => p.P), ...dem.map((p) => p.P)) * 1.08;
  const L = 44, R = 10, T = 10, B = 30, X = (m: number) => L + (m / Mmax) * (width - L - R), Y = (p: number) => T + ((Pmax - p) / (Pmax - Pmin)) * (height - T - B);
  return (
    <svg className="sa-pm" viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" aria-label={`P-M interaction diagram for ${d.id}`}>
      <line x1={L} x2={width - R} y1={Y(0)} y2={Y(0)} className="sa-pm-axis" />
      <line x1={L} x2={L} y1={T} y2={height - B} className="sa-pm-axis" />
      <polyline points={cv.map((p) => `${X(p.M).toFixed(1)},${Y(p.P).toFixed(1)}`).join(" ")} className="sa-pm-curve" />
      {dem.map((p, i) => <circle key={i} cx={X(p.M)} cy={Y(p.P)} r={p.gov ? 4 : 2.5} className={p.gov ? "sa-pm-gov" : "sa-pm-pt"} />)}
      <text x={L - 4} y={T + 8} textAnchor="end" className="sa-pm-lbl">{f(Pmax / 1.08, 0)}</text>
      <text x={L - 4} y={Y(0) + 4} textAnchor="end" className="sa-pm-lbl">0</text>
      <text x={L - 4} y={height - B} textAnchor="end" className="sa-pm-lbl">{f(Pmin / 1.08, 0)}</text>
      <text x={width - R} y={height - 8} textAnchor="end" className="sa-pm-lbl">φMn, kN·m ({f(Mmax / 1.1, 0)})</text>
      <text x={L + 4} y={T + 8} className="sa-pm-lbl">φPn, kN</text>
    </svg>
  );
}

function Num({ v, set, ph, label, min, max, step = 1 }: { v?: number; set: (n: number | undefined) => void; ph: string; label: string; min: number; max: number; step?: number }) {
  const [t, setT] = useState(v == null ? "" : String(v));
  return (
    <input className="sa-num" type="number" inputMode="decimal" step={step} min={min} max={max} value={t} placeholder={ph} aria-label={label} style={{ width: "4em" }}
      onChange={(e) => { setT(e.target.value); const n = Number(e.target.value); set(e.target.value.trim() === "" || !Number.isFinite(n) || n < min || n > max ? undefined : n); }} />
  );
}

export default function SaRcColumns({ second, design, setCol, setK, setRole, sel, setSel }: {
  second?: boolean; design: ColDesign[] | null; setCol: (id: string, c: ColBars) => void; setK: (id: string, k: number | undefined) => void;
  setRole: (id: string, role: "beam" | "column") => void;
  sel: { kind: "node" | "member"; id: string } | null; setSel: (s: { kind: "member"; id: string } | null) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <section className="sa-results sa-steel sa-rc panel">
      <h3 className="sa-h3">RC column design</h3>
      <p className="fine">NSCP 2015 Vol. 1, LRFD: axial force with bending in the plane of the frame (P-M interaction by strain compatibility, φPn,max = 0.65 × 0.80 Po), the non-sway moment magnifier δns, shear with axial force, and limits on bars and ties, for every LRFD combination. Tied rectangular columns, bars on the two faces across the bending plane plus bars on the sides; h is the depth in the plane of the frame. {second ? "Forces are from the second-order (P-Δ) analysis, so sway effects are already in the moments and δs isn't applied." : "The sway magnifier δs isn't applied to first-order forces, so for an unbraced frame switch on the second-order analysis above and use its forces."} Blank boxes are designed for you.</p>
      {!design ? <p className="fine"><span className="sa-err">The LRFD combinations didn&apos;t all solve, so the columns can&apos;t be designed. Fix the model first.</span></p> : (
        <div className="tb-table"><table>
          <thead><tr><th>Member</th><th>Section</th><th title="Bars on each face across the bending plane / extra bars on each side face">Bars per face / side</th><th>Bar size</th><th>Ties (mm)</th><th title="Effective length factor k (ℓu is the member length)">k</th><th>Governs</th><th>Ratio</th></tr></thead>
          <tbody>{design.map((d) => {
            const g = d.given, x = d.bars, on = open === d.id, bad = d.best.ratio > 1, part = d.best.parts.find((p) => p.key === d.best.governs)!;
            const set = (p: Partial<ColBars>) => { const nx: ColBars = { ...g, ...p }; for (const k of Object.keys(nx) as (keyof ColBars)[]) if (nx[k] == null) delete nx[k]; setCol(d.id, nx); };
            const lay = g.nf != null && g.ns != null ? `${g.nf}/${g.ns}` : "";
            return (
              <Fragment key={d.id}>
                <tr className={sel?.kind === "member" && sel.id === d.id ? "on" : undefined} onClick={() => setSel({ kind: "member", id: d.id })}>
                  <td>{d.id}<br /><button type="button" className="chip" onClick={(e) => { e.stopPropagation(); setRole(d.id, "beam"); }}>Design as beam</button></td>
                  <td>{d.sec.b} × {d.sec.h}, f′c {d.sec.fc}</td>
                  <td><select value={lay} aria-label={`Bar layout for ${d.id}`} onChange={(e) => { const [nf, ns] = e.target.value ? e.target.value.split("/").map(Number) : [undefined, undefined]; set({ nf, ns }); }}>
                    <option value="">{x.nf}/{x.ns} ({2 * x.nf + 2 * x.ns} bars)</option>
                    {LAYOUTS.map(([nf, ns]) => <option key={`${nf}/${ns}`} value={`${nf}/${ns}`}>{nf}/{ns} ({2 * nf + 2 * ns} bars)</option>)}
                  </select></td>
                  <td><select value={g.db ?? ""} aria-label={`Bar size for ${d.id}`} onChange={(e) => set({ db: e.target.value ? Number(e.target.value) : undefined })}>
                    <option value="">{x.db} mm</option>{COL_BAR_SIZES.map((s) => <option key={s} value={s}>{s} mm</option>)}</select></td>
                  <td className="sa-rc-bars"><select value={g.ds ?? ""} aria-label={`Tie size for ${d.id}`} onChange={(e) => set({ ds: e.target.value ? Number(e.target.value) : undefined })}>
                    <option value="">{x.ds} mm</option>{STIRRUP_SIZES.map((s) => <option key={s} value={s}>{s} mm</option>)}</select> @ <Num v={g.s} ph={String(x.s)} min={50} max={600} step={25} label={`Tie spacing for ${d.id}, mm`} set={(n) => set({ s: n })} /></td>
                  <td><Num v={d.k === 1 ? undefined : d.k} ph="1.0" min={0.5} max={10} step={0.1} label={`Effective length factor for ${d.id}`} set={(n) => setK(d.id, n)} /></td>
                  <td>{d.best.combo}<br /><small>{part.label}</small></td>
                  <td><button type="button" className={`sa-ratio${bad ? " over" : ""}`} aria-expanded={on} onClick={() => setOpen(on ? null : d.id)}>{f(d.best.ratio, 3)} {bad ? "Over" : "OK"}</button></td>
                </tr>
                {on && (
                  <tr className="sa-steel-more"><td colSpan={8}>
                    <div className="sa-pm-wrap">
                      <PmChart d={d} />
                      <table className="sa-tbl">
                        <thead><tr><th>Check</th><th>Clause</th><th>Demand</th><th>Design strength</th><th>Ratio</th></tr></thead>
                        <tbody>{d.best.parts.map((p) => <tr key={p.key}><td>{p.label}</td><td>{p.clause}</td><td>{p.unit ? `${f(p.demand)} ${p.unit}` : "–"}</td><td>{p.unit ? `${f(p.cap)} ${p.unit}` : "–"}</td><td>{f(p.ratio, 3)}</td></tr>)}</tbody>
                      </table>
                    </div>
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
