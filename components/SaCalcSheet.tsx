"use client";
// v2.20.0 (SA-07): printed calculation sheet for the Structural Analysis page, A4 portrait.
// Rendered only while printing (FrameAnalyzer sets `printing`, calls window.print(), and clears it afterwards).
// Sections: title block, 1 method and units, 2 model (drawing and input tables), 3 load combinations,
// 4 results for the view picked on the page (drawings of M, V, N and deflection, and the tables),
// 5 steel member checks (v2.21.0, SA-08) when the model has steel library sections,
// 6 RC beam design (v2.22.0, SA-09) when it has RC rectangles, 7 RC column design (v2.23.0, SA-10)
// 8 second-order (P-Δ) analysis and buckling (v2.24.0, SA-11), 9 modal analysis (v2.25.0, SA-12) and 10 seismic
// forces, NSCP 208 (v2.26.0, SA-13) when those panels are on (numbers close up when a section is missing).
import type { SaOk } from "@/lib/sa";
import { CASE_LABEL, LOAD_CASES, comboText, type Combo, type Env, type LoadCase } from "@/lib/sa/combos";
import { DIR_LABEL, SUPPORT_LABEL, type UModel } from "@/lib/sa/ui";
import FrameSvg, { type View } from "@/components/SaFrameSvg";
import type { ColDesign, MemberDesign, RcDesign } from "@/lib/sa/design";
import { PmChart } from "@/components/SaRcColumns";
import { BuckleSvg } from "@/components/SaSecondOrder";
import type { SecondRun } from "@/lib/sa/second";
import { G_MM, type Modal } from "@/lib/sa/modal";
import { ModalTable } from "@/components/SaModal";
import { DriftTable, SeisTable, seisSteps } from "@/components/SaSeismic";
import { driftOf, type Seis, type SeisOpts } from "@/lib/sa/seismic";
import { ILSvg, ilSummary, ilUseLines } from "@/components/SaInfluence";
import type { IL } from "@/lib/sa/influence";
import type { SaModel } from "@/lib/sa";
import { W_GRADES } from "@/lib/sa/steel";
import { DAM_NOTE, damRows, type DamRun } from "@/lib/sa/stability";

const f = (x: number, d = 2) => (Number.isFinite(x) ? (Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toFixed(d) : "–");
const kN = (n: number) => n / 1000, kNm = (n: number) => n / 1e6;

export default function SaCalcSheet({ name, date, version, model, ok, env, label, combos, cases, only, steel, steelDam, rc, cols, second, secondUsed, secondReduce, modal, modalL, seis, seisOpts, infl, engine }: {
  name: string; date: string; version: string; model: UModel; ok: SaOk; env: Env | null; label: string;
  combos: Combo[]; cases: Set<LoadCase>; only: LoadCase | null; steel?: MemberDesign[] | null; steelDam?: DamRun[] | null; rc?: RcDesign[] | null; cols?: ColDesign[] | null; second?: SecondRun[] | null; secondUsed?: boolean; secondReduce?: boolean; modal?: Modal | null; modalL?: number; seis?: Seis | null; seisOpts?: SeisOpts;
  infl?: { il: Extract<IL, { ok: true }>; label: string; comp: string; path: string[]; P: number; w: number } | null; engine?: SaModel; // v3.19.0 (SA-36)
}) {
  const sup = new Set(model.supports.map((s) => s.node));
  const len = (id: string) => {
    const b = model.members.find((x) => x.id === id), A = b && model.nodes.find((n) => n.id === b.a), B = b && model.nodes.find((n) => n.id === b.b);
    return A && B ? Math.hypot(B.x - A.x, B.y - A.y) : 0;
  };
  const views: View[] = env ? ["M", "V", "N"] : ["M", "V", "N", "defl"];
  const title: Record<View, string> = { model: "Model", M: "Bending moment (kN·m)", V: "Shear force (kN)", N: "Axial force (kN)", defl: "Deflected shape" };
  return (
    <article className="sa-calc">
      <header className="sa-calc-head">
        <div>
          <h1>{name || "Untitled frame"}</h1>
          <p>Structural analysis calculation sheet · 2D frame, stiffness method</p>
        </div>
        <table>
          <tbody>
            <tr><th>Date</th><td>{date}</td></tr>
            <tr><th>Prepared by</th><td className="sa-calc-line" /></tr>
            <tr><th>Checked by</th><td className="sa-calc-line" /></tr>
            <tr><th>Program</th><td>CEMP {version}</td></tr>
          </tbody>
        </table>
      </header>

      <section>
        <h2>1. Method and units</h2>
        <p>Linear elastic, first-order analysis by the direct stiffness method; small deflections, shear deformation ignored. Units: m, kN, kN/m, kN·m; E in MPa, A in mm², I in ×10⁶ mm⁴. Axes x right, y up, moments counterclockwise positive. Member forces: N tension positive, M sagging positive, moment drawn on the tension side.{model.selfWeight ? " Self-weight γ·A is included in dead load D." : ""}</p>
      </section>

      <section>
        <h2>2. Model</h2>
        <div className="sa-calc-fig"><FrameSvg model={model} ok={null} env={null} view="model" only={only} cases={cases} /></div>
        <div className="sa-calc-cols">
          <table className="sa-calc-tbl"><caption>Nodes</caption>
            <thead><tr><th>Node</th><th>x (m)</th><th>y (m)</th><th>Support</th></tr></thead>
            <tbody>{model.nodes.map((n) => { const s = model.supports.find((q) => q.node === n.id); return <tr key={n.id}><td>{n.id}</td><td>{f(n.x, 3)}</td><td>{f(n.y, 3)}</td><td>{s ? SUPPORT_LABEL[s.kind] : ""}</td></tr>; })}</tbody>
          </table>
        </div>
        <table className="sa-calc-tbl"><caption>Members</caption>
          <thead><tr><th>Member</th><th>Nodes</th><th>Section</th><th>L (m)</th><th>E (MPa)</th><th>A (mm²)</th><th>I (×10⁶ mm⁴)</th><th>γ (kN/m³)</th><th>Pins</th></tr></thead>
          <tbody>{model.members.map((b) => (
            <tr key={b.id}><td>{b.id}</td><td>{b.a}–{b.b}</td><td>{b.sec ?? "Custom"}</td><td>{f(len(b.id), 3)}</td><td>{f(b.E, 0)}</td><td>{f(b.A, 0)}</td><td>{f(b.I, 3)}</td><td>{f(b.g ?? 77, 1)}</td>
              <td>{[b.ra && "start", b.rb && "end"].filter(Boolean).join(", ")}</td></tr>))}</tbody>
        </table>
        {(model.loads.length > 0 || model.mloads.length > 0) && (
          <table className="sa-calc-tbl"><caption>Loads, service level</caption>
            <thead><tr><th>Case</th><th>On</th><th>Type</th><th>Direction</th><th>Value</th><th>Where (m)</th></tr></thead>
            <tbody>
              {model.loads.map((l) => <tr key={l.key}><td>{l.lc ?? "D"}</td><td>Node {l.node}</td><td>Joint</td><td>Global</td>
                <td>{[l.Fx && `Fx ${f(l.Fx)} kN`, l.Fy && `Fy ${f(l.Fy)} kN`, l.Mz && `Mz ${f(l.Mz)} kN·m`].filter(Boolean).join(", ") || "0"}</td><td /></tr>)}
              {model.mloads.map((l) => <tr key={l.key}><td>{l.lc ?? "D"}</td><td>Member {l.member}</td><td>{l.kind === "point" ? "Point" : "Distributed"}</td><td>{DIR_LABEL[l.dir]}</td>
                <td>{l.kind === "point" ? `${f(l.P)} kN` : l.w1 === l.w2 ? `${f(l.w1)} kN/m` : `${f(l.w1)} → ${f(l.w2)} kN/m`}</td>
                <td>{l.kind === "point" ? `at ${f(l.at)}` : `${f(l.from)} to ${f(l.to ?? len(l.member))}`}</td></tr>)}
            </tbody>
          </table>)}
        {cases.size > 0 && <p className="sa-calc-note">Load cases: {LOAD_CASES.filter((k) => cases.has(k)).map((k) => CASE_LABEL[k]).join("; ")}.</p>}
      </section>

      {combos.length > 0 && (
        <section>
          <h2>3. Load combinations</h2>
          <p>NSCP 2015 basic combinations, Sec. 203.3.1 (LRFD) and Sec. 203.4.1 (ASD), with F, H, T and R taken as zero. Combinations identical for these loads are listed once.</p>
          <table className="sa-calc-tbl sa-calc-combos">
            <tbody>{combos.map((c) => <tr key={c.id}><td>{c.name}</td><td>{comboText(c, cases)}</td></tr>)}</tbody>
          </table>
        </section>
      )}

      <section className="sa-calc-break">
        <h2>{combos.length > 0 ? 4 : 3}. Results: {label}</h2>
        <div className="sa-calc-figs">
          {views.map((v) => (
            <figure key={v} className="sa-calc-fig"><figcaption>{title[v]}</figcaption>
              <FrameSvg model={model} ok={ok} env={env} view={v} only={only} cases={cases} caption={(n) => n} /></figure>))}
        </div>
        {env ? (
          <>
            <table className="sa-calc-tbl"><caption>Reactions, min and max</caption>
              <thead><tr><th>Node</th><th>Rx (kN)</th><th>Ry (kN)</th><th>Mz (kN·m)</th></tr></thead>
              <tbody>{model.nodes.filter((n) => sup.has(n.id)).map((n) => {
                const r = env.reactions[n.id]; if (!r) return null;
                const c = (p: typeof r.Rx, k: (v: number) => number) => <td>{f(k(p[0].v))} <small>{p[0].by}</small><br />{f(k(p[1].v))} <small>{p[1].by}</small></td>;
                return <tr key={n.id}><td>{n.id}</td>{c(r.Rx, kN)}{c(r.Ry, kN)}{c(r.Mz, kNm)}</tr>;
              })}</tbody></table>
            <table className="sa-calc-tbl"><caption>Member design values</caption>
              <thead><tr><th>Member</th><th>M+ (kN·m)</th><th>M− (kN·m)</th><th>|V| max (kN)</th><th>N tension (kN)</th><th>N comp. (kN)</th></tr></thead>
              <tbody>{model.members.map((b) => {
                const e = env.members[b.id]; if (!e) return null; const x = e.ext;
                return <tr key={b.id}><td>{b.id}</td>
                  <td>{x.Mmax.v > 1 ? <>{f(kNm(x.Mmax.v))} <small>{x.Mmax.by}</small></> : "–"}</td>
                  <td>{x.Mmin.v < -1 ? <>{f(kNm(x.Mmin.v))} <small>{x.Mmin.by}</small></> : "–"}</td>
                  <td>{f(kN(Math.abs(x.Vabs.v)))} <small>{x.Vabs.by}</small></td>
                  <td>{x.Nmax.v > 1 ? <>{f(kN(x.Nmax.v))} <small>{x.Nmax.by}</small></> : "–"}</td>
                  <td>{x.Nmin.v < -1 ? <>{f(kN(x.Nmin.v))} <small>{x.Nmin.by}</small></> : "–"}</td></tr>;
              })}</tbody></table>
          </>
        ) : (
          <>
            <div className="sa-calc-cols">
              <table className="sa-calc-tbl"><caption>Reactions</caption>
                <thead><tr><th>Node</th><th>Rx (kN)</th><th>Ry (kN)</th><th>Mz (kN·m)</th></tr></thead>
                <tbody>{model.nodes.filter((n) => sup.has(n.id)).map((n) => { const r = ok.reactions[n.id] ?? { Rx: 0, Ry: 0, Mz: 0 }; return <tr key={n.id}><td>{n.id}</td><td>{f(kN(r.Rx))}</td><td>{f(kN(r.Ry))}</td><td>{f(kNm(r.Mz))}</td></tr>; })}</tbody>
              </table>
              <table className="sa-calc-tbl"><caption>Node movements</caption>
                <thead><tr><th>Node</th><th>ux (mm)</th><th>uy (mm)</th><th>rz (×10⁻³ rad)</th></tr></thead>
                <tbody>{model.nodes.map((n) => { const d = ok.disp[n.id]; return <tr key={n.id}><td>{n.id}</td><td>{f(d.ux, 3)}</td><td>{f(d.uy, 3)}</td><td>{ok.hinged.includes(n.id) ? "hinge" : f(d.rz * 1000, 3)}</td></tr>; })}</tbody>
              </table>
            </div>
            <table className="sa-calc-tbl"><caption>Member forces</caption>
              <thead><tr><th>Member</th><th>N (kN)</th><th>|V| max (kN)</th><th>M+ (kN·m)</th><th>M− (kN·m)</th><th>Deflection (mm)</th></tr></thead>
              <tbody>{model.members.map((b) => {
                const r = ok.members[b.id]; if (!r) return null; const d = r.diagram;
                const v = Math.abs(d.max.v[0]) > Math.abs(d.max.v[1]) ? d.max.v[0] : d.max.v[1];
                return <tr key={b.id}><td>{b.id}</td>
                  <td>{Math.abs(d.max.N[0] - d.max.N[1]) < 1e-6 ? f(kN(d.max.N[0])) : `${f(kN(d.max.N[0]))} to ${f(kN(d.max.N[1]))}`}</td>
                  <td>{f(kN(Math.max(Math.abs(d.max.V[0]), Math.abs(d.max.V[1]))))}</td>
                  <td>{d.max.M[1] > 1 ? `${f(kNm(d.max.M[1]))} @ ${f(d.at.Mmax / 1000)} m` : "–"}</td>
                  <td>{d.max.M[0] < -1 ? `${f(kNm(d.max.M[0]))} @ ${f(d.at.Mmin / 1000)} m` : "–"}</td>
                  <td>{f(v, 3)}</td></tr>;
              })}</tbody></table>
            <p className="sa-calc-note">Equilibrium check: Σ loads + Σ reactions = {f(kN(ok.residual[0]), 6)} kN, {f(kN(ok.residual[1]), 6)} kN, {f(kNm(ok.residual[2]), 6)} kN·m.</p>
          </>
        )}
      </section>
      {steel && steel.some((d) => d.best) && (() => {
        const n = combos.length > 0 ? 5 : 4, checked = steel.filter((d) => d.best), grade = W_GRADES.find((g) => g.key === (model.design?.wGrade ?? "A36"))!;
        return (
          <section className="sa-calc-break sa-calc-steel">
            <h2>{n}. Steel member checks (LRFD)</h2>
            <p>NSCP 2015 Chapter 5 (its sections follow AISC 360-05), LRFD, over every LRFD combination. W shapes {grade.name}; tubes and pipes as the Truss Builder catalogue, with the design wall 0.93t (503.1). {DAM_NOTE} Tension rupture uses Ae = 0.85Ag.</p>
            {steelDam && steelDam.length > 0 && (
              <table className="sa-calc-tbl">
                <thead><tr><th>Run</th><th>Drift ratio (2nd/1st order)</th><th>Notional load ΣNi</th><th>τb least</th></tr></thead>
                <tbody>{damRows(steelDam).map((r) => <tr key={r.name}><td>{r.name}</td><td>{f(r.ratio, 3)}</td><td>{r.dir ? `${f(r.N, 2)} kN ${r.dir > 0 ? "→" : "←"}` : "none (ratio ≤ 1.5)"}</td><td>{f(r.tauMin, 3)}</td></tr>)}</tbody>
              </table>
            )}
            <table className="sa-calc-tbl">
              <thead><tr><th>Member</th><th>Section</th><th>K in plane</th><th>Out of plane (m)</th><th>Lb (m)</th><th>Governs</th><th>Ratio</th></tr></thead>
              <tbody>{steel.map((d) => {
                if (!d.best) return <tr key={d.id}><td>{d.id}</td><td>{d.secKey ?? "Custom"}</td><td colSpan={5}>Not checked (not a steel library section)</td></tr>;
                const g = d.best.parts.find((p) => p.key === d.best!.governs)!;
                return <tr key={d.id}><td>{d.id}</td><td>{d.secKey}</td><td>1.00</td><td>{f(d.len!.Ly / 1000, 2)}</td><td>{d.props?.kind === "W" ? f(d.len!.Lb / 1000, 2) : "–"}</td>
                  <td>{d.best.combo}, {g.label.toLowerCase()} ({g.clause})</td><td className={d.best.ratio > 1 ? "sa-over" : ""}>{f(d.best.ratio, 3)}{d.best.ratio > 1 ? " NOT OK" : ""}</td></tr>;
              })}</tbody>
            </table>
            {checked.map((d) => (
              <div key={d.id} className="sa-calc-steelm">
                <h3>Member {d.id}: {d.secKey}, {d.best!.combo}</h3>
                <ol>{d.best!.steps.map((t, i) => <li key={i}>{t}</li>)}</ol>
                {d.best!.warn.length > 0 && <p className="sa-calc-note">{d.best!.warn.join(" ")}</p>}
              </div>
            ))}
          </section>
        );
      })()}
      {rc && rc.length > 0 && (() => {
        const n = (combos.length > 0 ? 5 : 4) + (steel && steel.some((d) => d.best) ? 1 : 0);
        return (
          <section className="sa-calc-break sa-calc-steel">
            <h2>{n}. RC beam design (LRFD)</h2>
            <p>NSCP 2015 Vol. 1, LRFD, over every LRFD combination: bending (422.2, 409.3.3, 409.6.1) for the largest sagging and hogging moments, singly reinforced, one layer per face; shear with axial force (422.5, 409.6.3, 409.7.6.2.2) at the member end; bar fit (425.2.1, 424.3.2). fy 415 MPa, fyt 275 MPa, 40 mm cover to stirrups, 2-leg stirrups. Deflection is not checked here.</p>
            <table className="sa-calc-tbl">
              <thead><tr><th>Member</th><th>Section</th><th>Bottom</th><th>Top</th><th>Stirrups</th><th>Governs</th><th>Ratio</th></tr></thead>
              <tbody>{rc.map((d) => {
                const g = d.best.parts.find((p) => p.key === d.best.governs)!;
                return <tr key={d.id}><td>{d.id}</td><td>{d.sec.b} × {d.sec.h}, f′c {d.sec.fc}</td><td>{d.bars.nb} − {d.bars.db} mm</td><td>{d.bars.nt} − {d.bars.dt} mm</td><td>{d.bars.ds} mm @ {d.bars.s}</td>
                  <td>{d.best.combo}, {g.label.toLowerCase()}</td><td className={d.best.ratio > 1 ? "sa-over" : ""}>{f(d.best.ratio, 3)}{d.best.ratio > 1 ? " NOT OK" : ""}</td></tr>;
              })}</tbody>
            </table>
            {rc.map((d) => (
              <div key={d.id} className="sa-calc-steelm">
                <h3>Member {d.id}: RC {d.sec.b} × {d.sec.h}, {d.best.combo}</h3>
                <ol>{d.best.steps.map((t, i) => <li key={i}>{t}</li>)}</ol>
                {d.best.warn.length > 0 && <p className="sa-calc-note">{d.best.warn.join(" ")}</p>}
              </div>
            ))}
          </section>
        );
      })()}
      {cols && cols.length > 0 && (() => {
        const n = (combos.length > 0 ? 5 : 4) + (steel && steel.some((d) => d.best) ? 1 : 0) + (rc && rc.length > 0 ? 1 : 0);
        return (
          <section className="sa-calc-break sa-calc-steel">
            <h2>{n}. RC column design (LRFD)</h2>
            <p>NSCP 2015 Vol. 1, LRFD, over every LRFD combination: axial force with bending in the plane of the frame by strain compatibility (422.2, 422.4), φPn,max = 0.65 × 0.80 Po (422.4.2.1), φ from the extreme bar strain (421.2.2); non-sway moment magnifier δns with (EI)eff = 0.4 Ec Ig/(1 + βdns), βdns from the dead load of each combination (406.6.4.4.4a), ℓu taken as the member length (406.6.4); shear with axial force (422.5); bar ratio, bar spacing and tie spacing (410.6.1.1, 425.2.3, 425.7.2.1). Tied rectangular columns; fy 415 MPa, fyt 275 MPa, 40 mm cover to ties. The sway magnifier δs is not included.</p>
            <table className="sa-calc-tbl">
              <thead><tr><th>Member</th><th>Section</th><th>Bars</th><th>Ties</th><th>k ℓu (m)</th><th>Governs</th><th>Ratio</th></tr></thead>
              <tbody>{cols.map((d) => {
                const g = d.best.parts.find((p) => p.key === d.best.governs)!;
                return <tr key={d.id}><td>{d.id}</td><td>{d.sec.b} × {d.sec.h}, f′c {d.sec.fc}</td><td>{2 * d.bars.nf + 2 * d.bars.ns} − {d.bars.db} mm ({d.bars.nf}/face, {d.bars.ns}/side)</td><td>{d.bars.ds} mm @ {d.bars.s}</td><td>{f(d.kLu / 1000)}</td>
                  <td>{d.best.combo}, {g.label.toLowerCase()}</td><td className={d.best.ratio > 1 ? "sa-over" : ""}>{f(d.best.ratio, 3)}{d.best.ratio > 1 ? " NOT OK" : ""}</td></tr>;
              })}</tbody>
            </table>
            {cols.map((d) => (
              <div key={d.id} className="sa-calc-steelm">
                <h3>Member {d.id}: RC column {d.sec.b} × {d.sec.h}, {d.best.combo}</h3>
                <PmChart d={d} width={260} height={200} />
                <ol>{d.best.steps.map((t, i) => <li key={i}>{t}</li>)}</ol>
                {d.best.warn.length > 0 && <p className="sa-calc-note">{d.best.warn.join(" ")}</p>}
              </div>
            ))}
          </section>
        );
      })()}
      {second && second.length > 0 && (() => {
        const n = (combos.length > 0 ? 5 : 4) + (steel && steel.some((d) => d.best) ? 1 : 0) + (rc && rc.length > 0 ? 1 : 0) + (cols && cols.length > 0 ? 1 : 0);
        const gov = second.filter((r) => r.buckle.ok).reduce<SecondRun | null>((a, r) => (!a || (r.buckle.ok && a.buckle.ok && r.buckle.factors[0] < a.buckle.factors[0]) ? r : a), null);
        return (
          <section className="sa-calc-break sa-calc-steel">
            <h2>{n}. Second-order (P-Δ) analysis and buckling</h2>
            <p>Elastic buckling load factor λ from K φ = λ(−K<sub>G</sub>)φ with the first-order axial forces, each member split into 4 elements. P-Δ analysis: the frame is solved again with each member&apos;s geometric stiffness for its axial force until the forces settle; moments between member ends follow from the end forces. {secondReduce ? "Stiffness reduced for strength design: steel 0.8 EA and EI (AISC 360 C2.3), RC columns 0.70 Ig, RC beams 0.35 Ig (NSCP 406.6.3.1.1)." : "Stiffness as entered (not reduced)."} No notional loads or out-of-plumb. {secondUsed ? "The design checks above use the second-order forces." : "The design checks above use first-order forces."}</p>
            <table className="sa-calc-tbl">
              <thead><tr><th>Combination</th><th>λ</th><th>Sway amplification</th><th>1/(1 − 1/λ)</th><th>Solves</th></tr></thead>
              <tbody>{second.map((r) => {
                const lam = r.buckle.ok ? r.buckle.factors[0] : NaN;
                return <tr key={r.combo.id}><td>{r.combo.name}</td><td className={lam < 1 ? "sa-over" : ""}>{r.buckle.ok ? f(lam, 3) : "–"}{lam < 1 ? " BUCKLES" : ""}</td>
                  <td>{r.res.ok ? (r.pd.amp === 1 ? "no sway" : `${f(r.pd.amp, 3)} (node ${r.pd.node})`) : "does not solve"}</td>
                  <td>{r.buckle.ok && r.res.ok && r.pd.amp !== 1 && lam > 1 ? f(1 / (1 - 1 / lam), 3) : "–"}</td><td>{r.pd.iter}</td></tr>;
              })}</tbody>
            </table>
            {gov && gov.buckle.ok && <div className="sa-calc-steelm"><h3>First buckled shape, {gov.combo.name}</h3><BuckleSvg model={model} mode={gov.buckle.modes[0]} width={300} height={200} /></div>}
          </section>
        );
      })()}
      {modal && modal.ok && (() => {
        const n = (combos.length > 0 ? 5 : 4) + (steel && steel.some((d) => d.best) ? 1 : 0) + (rc && rc.length > 0 ? 1 : 0) + (cols && cols.length > 0 ? 1 : 0) + (second && second.length > 0 ? 1 : 0);
        return (
          <section className="sa-calc-break sa-calc-steel">
            <h2>{n}. Modal analysis</h2>
            <p>Free vibration K φ = ω² M φ, each member split into 4 elements. Mass: member self-weight as a consistent mass along each member, plus the downward part of the dead loads{modalL ? ` and ${f(modalL * 100, 0)} % of the live loads` : ""} as weight ÷ g where they act. Total mass {f(modal.total, 3)} t (weight {f((modal.total * G_MM) / 1000, 1)} kN); mass free to move {f(modal.massX, 3)} t in X and {f(modal.massY, 3)} t in Y. The effective modal mass of each mode is (φᵀMr)² / (φᵀMφ) as a share of that.</p>
            <ModalTable res={modal} className="sa-calc-tbl" />
            <div className="sa-calc-steelm"><h3>Mode 1, T = {f(modal.modes[0].T, 4)} s</h3><BuckleSvg model={model} mode={modal.modes[0].shape} width={300} height={200} label={`Mode 1, T = ${f(modal.modes[0].T, 4)} s`} /></div>
          </section>
        );
      })()}
      {seis && seis.ok && seisOpts && (() => {
        const n = (combos.length > 0 ? 5 : 4) + (steel && steel.some((d) => d.best) ? 1 : 0) + (rc && rc.length > 0 ? 1 : 0) + (cols && cols.length > 0 ? 1 : 0) + (second && second.length > 0 ? 1 : 0) + (modal && modal.ok ? 1 : 0);
        return (
          <section className="sa-calc-break sa-calc-steel">
            <h2>{n}. Seismic lateral forces (NSCP 2015 Section 208, static force procedure)</h2>
            <ol>{seisSteps(seis, seisOpts).map((t, i) => <li key={i}>{t}</li>)}</ol>
            <SeisTable s={seis} className="sa-calc-tbl" />
            {seis.notes.map((t, i) => <p key={i}>{t}</p>)}
            {(() => { const d = driftOf(model, seis); return d.ok ? <><h3>Storey drift, Sec. 208.6.4 and 208.6.5 (ΔM = 0.7RΔs, ρ = 1, cracked RC)</h3><DriftTable rows={d.rows} className="sa-calc-tbl" /></> : null; })()}
            <p>Forces act in +X; the combinations with E also take them reversed. The combinations use E = ρEh + Ev with the ρ and Ev above. Accidental torsion is not included in this 2D procedure.</p>
          </section>
        );
      })()}
      {infl && engine && (() => {
        const n = (combos.length > 0 ? 5 : 4) + (steel && steel.some((d) => d.best) ? 1 : 0) + (rc && rc.length > 0 ? 1 : 0) + (cols && cols.length > 0 ? 1 : 0) + (second && second.length > 0 ? 1 : 0) + (modal && modal.ok ? 1 : 0) + (seis && seis.ok && seisOpts ? 1 : 0);
        return (
          <section>
            <h2>{n}. Influence line: {infl.label}</h2>
            <p>A 1 kN downward load is moved along {infl.path.join(", ")}; the frame is solved with the load at the ends and midpoints of 12 equal parts of each member (and at the section), and areas are by Simpson&apos;s rule.</p>
            <div className="sa-calc-steelm"><ILSvg model={engine} il={infl.il} width={300} height={200} label={infl.label} /></div>
            {ilSummary(infl.il, infl.comp).map((t) => <p key={t}>{t}</p>)}
            {ilUseLines(infl.il, infl.comp, infl.P, infl.w).map((t) => <p key={t}><b>{t}</b></p>)}
          </section>
        );
      })()}
      <p className="sa-calc-note">Check results by hand or another program before relying on them for design.</p>
    </article>
  );
}
