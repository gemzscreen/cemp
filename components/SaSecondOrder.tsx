"use client";
// v2.24.0 (SA-11): second-order (P-Δ) analysis and buckling load factors on the Structural Analysis page, for every
// LRFD combination, with the buckled shape. Optionally the design checks use the second-order forces.
import { useState } from "react";
import type { SecondRun, ModeShape } from "@/lib/sa/second";
import type { UModel } from "@/lib/sa/ui";

const f = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : "∞");

/** The frame (grey) and a buckled shape scaled to a tenth of the frame's size. */
export function BuckleSvg({ model, mode, width = 360, height = 240, label }: { model: UModel; mode: ModeShape; width?: number; height?: number; label?: string }) {
  const text = label ?? `λ = ${f(mode.factor, 3)}`;
  const xs = model.nodes.map((n) => n.x * 1000), ys = model.nodes.map((n) => n.y * 1000);
  const minx = Math.min(...xs), maxx = Math.max(...xs), miny = Math.min(...ys), maxy = Math.max(...ys);
  const span = Math.max(maxx - minx, maxy - miny, 1), amp = 0.12 * span, pad = 0.18 * span;
  const sc = Math.min((width - 20) / (maxx - minx + 2 * pad), (height - 20) / (maxy - miny + 2 * pad));
  const X = (x: number) => width / 2 + (x - (minx + maxx) / 2) * sc, Y = (y: number) => height / 2 - (y - (miny + maxy) / 2) * sc;
  return (
    <svg className="sa-buckle" viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" aria-label={label ? `Mode shape, ${label}` : `Buckled shape at load factor ${f(mode.factor, 3)}`}>
      {Object.entries(mode.members).map(([id, p]) => (
        <g key={id}>
          <line className="sa-buckle-frame" x1={X(p[0].x)} y1={Y(p[0].y)} x2={X(p[p.length - 1].x)} y2={Y(p[p.length - 1].y)} />
          <polyline className="sa-buckle-mode" points={p.map((q) => `${X(q.x + amp * q.ux).toFixed(1)},${Y(q.y + amp * q.uy).toFixed(1)}`).join(" ")} />
        </g>
      ))}
      <text x={8} y={height - 8} className="sa-pm-lbl">{text}</text>
    </svg>
  );
}

export default function SaSecondOrder({ model, open, setOpen, reduce, setReduce, useIt, setUseIt, runs }: {
  model: UModel; open: boolean; setOpen: (b: boolean) => void; reduce: boolean; setReduce: (b: boolean) => void;
  useIt: boolean; setUseIt: (b: boolean) => void; runs: SecondRun[] | null;
}) {
  const [pick, setPick] = useState<string | null>(null);
  const withB = runs?.filter((r) => r.buckle.ok) ?? [];
  const gov = withB.reduce<SecondRun | null>((a, r) => (!a || (r.buckle.ok && a.buckle.ok && r.buckle.factors[0] < a.buckle.factors[0]) ? r : a), null);
  const shown = runs?.find((r) => r.combo.id === pick && r.buckle.ok) ?? gov;
  const bad = runs?.some((r) => !r.res.ok || (r.buckle.ok && r.buckle.factors[0] < 1)) ?? false;
  return (
    <section className="sa-results sa-steel panel">
      <h3 className="sa-h3">Second-order (P-Δ) analysis and buckling</h3>
      <p className="fine">For every LRFD combination: the elastic buckling load factor λ (the loads times λ make the frame buckle), and a second-order (P-Δ) analysis that solves the frame again with the stiffness lost to axial compression until the forces settle. Moments between member ends come from the end forces, so each member&apos;s own bulge (P-δ) stays with the member checks (B1 for steel, δns for RC columns). Notional loads and initial out-of-plumb aren&apos;t added.</p>
      <label className="sa-sw"><input type="checkbox" checked={open} onChange={(e) => setOpen(e.target.checked)} /> Run the second-order analysis and buckling</label>
      {open && (
        <>
          <label className="sa-sw"><input type="checkbox" checked={reduce} onChange={(e) => setReduce(e.target.checked)} /> Reduce stiffness as the codes ask for strength design (steel 0.8 EA and EI, AISC 360 C2.3; RC columns 0.70 Ig and RC beams 0.35 Ig, NSCP 406.6.3.1.1)</label>
          <label className="sa-sw"><input type="checkbox" checked={useIt} onChange={(e) => setUseIt(e.target.checked)} /> Use the second-order forces in the steel and RC design checks</label>
          {!runs ? <p className="fine">Add LRFD combinations to see results.</p> : (
            <>
              <div className="tb-table"><table>
                <thead><tr><th>Combination</th><th title="Load factor at which the frame buckles">Buckling factor λ</th><th title="Second- over first-order horizontal sway at the node that sways most">Sway amplification</th><th title="The classic estimate of the amplification from λ">1 / (1 − 1/λ)</th><th>Solves</th></tr></thead>
                <tbody>{runs.map((r) => {
                  const lam = r.buckle.ok ? r.buckle.factors[0] : NaN, low = lam < 1;
                  return (
                    <tr key={r.combo.id} className={shown === r ? "on" : undefined} onClick={() => r.buckle.ok && setPick(r.combo.id)}>
                      <td>{r.combo.name}</td>
                      <td className={low ? "sa-err" : ""}>{r.buckle.ok ? f(lam, 3) : <small>{r.buckle.reason}</small>}{low ? " Buckles" : ""}</td>
                      <td>{r.res.ok ? (r.pd.amp === 1 ? "No sway" : `${f(r.pd.amp, 3)} at node ${r.pd.node}`) : <span className="sa-err">{r.res.reason}</span>}</td>
                      <td>{r.buckle.ok && r.res.ok && r.pd.amp !== 1 ? f(lam > 1 ? 1 / (1 - 1 / lam) : Infinity, 3) : "–"}</td>
                      <td>{r.pd.iter}{r.res.ok && !r.pd.converged ? " (not settled)" : ""}</td>
                    </tr>
                  );
                })}</tbody>
              </table></div>
              {bad && <p className="fine"><span className="sa-err">At least one combination is at or above the frame&apos;s buckling load. Make the members stiffer or brace the frame.</span></p>}
              {shown && shown.buckle.ok && (
                <div className="sa-pm-wrap">
                  <BuckleSvg model={model} mode={shown.buckle.modes[0]} />
                  <p className="fine">First buckled shape for {shown.combo.name}{shown === gov ? " (the lowest λ)" : ""}. Tap a combination to see its shape. {shown.buckle.factors.length > 1 ? `Next modes: λ = ${shown.buckle.factors.slice(1).map((v) => f(v, 3)).join(", ")}.` : ""} Each member is split into {shown.buckle.seg} elements for this.</p>
                </div>
              )}
              <p className="fine">A λ below 10 means second-order effects matter (amplification above 1.1); NSCP 406.6.4.6.1 and AISC Appendix 7 use limits like this to decide when they must be included.</p>
            </>
          )}
        </>
      )}
    </section>
  );
}
