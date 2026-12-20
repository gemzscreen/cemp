"use client";
// v2.27.0 (SA-14): influence lines on the Structural Analysis page. A 1 kN load is moved along the chosen members
// (the deck by default) and the chosen reaction, section force or node movement is drawn for each load position.
// v3.19.0 (SA-36): the settings are kept with the model (UModel.panels.infl), the page works out the line once and
// hands it to the calc sheet and the Excel file too, and the panel gives the effect of your own P and w.
import type { SaModel } from "@/lib/sa";
import { IL_AREA as AREA, IL_COMPS as COMPS, IL_UNIT as UNIT, deckOf, ilEffect, ilResolve, type IL, type ILKind as Kind, type ILUi } from "@/lib/sa/influence";

const f = (x: number, d = 3) => (Number.isFinite(x) ? x.toFixed(d) : "–");

export function ILSvg({ model, il, width = 360, height = 240, label }: { model: SaModel; il: Extract<IL, { ok: true }>; width?: number; height?: number; label: string }) {
  const xs = model.nodes.map((n) => n.x), ys = model.nodes.map((n) => n.y);
  const minx = Math.min(...xs), maxx = Math.max(...xs), miny = Math.min(...ys), maxy = Math.max(...ys);
  const span = Math.max(maxx - minx, maxy - miny, 1), pad = 0.2 * span;
  const big = Math.max(Math.abs(il.max.v), Math.abs(il.min.v), 1e-12), amp = (0.18 * span) / big;
  const sc = Math.min((width - 20) / (maxx - minx + 2 * pad), (height - 20) / (maxy - miny + 2 * pad));
  const X = (x: number) => width / 2 + (x - (minx + maxx) / 2) * sc, Y = (y: number) => height / 2 - (y - (miny + maxy) / 2) * sc;
  const nd = new Map(model.nodes.map((n) => [n.id, n]));
  return (
    <svg className="sa-buckle" viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" aria-label={`Influence line, ${label}`}>
      {model.members.map((m) => { const a = nd.get(m.a)!, b = nd.get(m.b)!; return <line key={m.id} className="sa-buckle-frame" x1={X(a.x)} y1={Y(a.y)} x2={X(b.x)} y2={Y(b.y)} />; })}
      {il.members.map((m) => {
        const p0 = m.pts[0], p1 = m.pts[m.pts.length - 1], L = Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1;
        const nx = -(p1.y - p0.y) / L, ny = (p1.x - p0.x) / L; // left normal: positive values drawn up on a beam
        const pts = m.pts.map((p) => `${X(p.x + amp * p.v * nx).toFixed(1)},${Y(p.y + amp * p.v * ny).toFixed(1)}`);
        return <polyline key={m.id} className="sa-buckle-mode" points={[`${X(p0.x).toFixed(1)},${Y(p0.y).toFixed(1)}`, ...pts, `${X(p1.x).toFixed(1)},${Y(p1.y).toFixed(1)}`].join(" ")} />;
      })}
      <text x={8} y={height - 8} className="sa-pm-lbl">{label}</text>
    </svg>
  );
}

export function ilSummary(il: Extract<IL, { ok: true }>, comp: string): string[] {
  const u = UNIT[comp], a = AREA[comp];
  return [
    `Largest ordinate ${f(il.max.v, 4)} ${u} per kN with the load on ${il.max.member} at ${f(il.max.s / 1000, 3)} m; smallest ${f(il.min.v, 4)} ${u} per kN on ${il.min.member} at ${f(il.min.s / 1000, 3)} m.`,
    `Area: positive ${f(il.pos, 4)}, negative ${f(il.neg, 4)}, total ${f(il.total, 4)} ${a} per kN/m.`,
    `A moving point load P gives between ${f(il.min.v, 4)}P and ${f(il.max.v, 4)}P; a uniform load w placed only where the line is positive gives ${f(il.pos, 4)}w, only where it is negative ${f(il.neg, 4)}w, and everywhere ${f(il.total, 4)}w.`,
  ];
}

/** The effect of the user's own moving point load P and uniform load w, in words. */
export function ilUseLines(il: Extract<IL, { ok: true }>, comp: string, P: number, w: number): string[] {
  if (!(P > 0) && !(w > 0)) return [];
  const e = ilEffect(il, P, w), u = UNIT[comp];
  const parts = (pe: number, we: number) => [P > 0 ? `${f(P, 2)} kN × ${f(pe / P, 4)} = ${f(pe, 3)}` : "", w > 0 ? `${f(w, 2)} kN/m × ${f(we / w, 4)} = ${f(we, 3)}` : ""].filter(Boolean).join(" + ");
  return [
    `Largest: ${parts(e.pMax, e.wMax)} → ${f(e.max, 3)} ${u}${w > 0 ? " (w only where the line is positive)" : ""}.`,
    `Smallest: ${parts(e.pMin, e.wMin)} → ${f(e.min, 3)} ${u}${w > 0 ? " (w only where the line is negative)" : ""}.`,
  ];
}

export default function SaInfluence({ model, ui, setUi, res }: { model: SaModel; ui: ILUi; setUi: (u: ILUi) => void; res: { il: IL; label: string; comp: string } | null }) {
  const set = (p: Partial<ILUi>) => setUi({ ...ui, ...p });
  const { target, path: use } = ilResolve(model, ui);
  const kind = ui.kind, comp = target?.comp ?? COMPS[kind][0];
  const supported = model.supports.map((s) => s.node);
  const deck = deckOf(model);
  const memId = target?.kind === "section" ? target.member : "";
  const nodeId = target && target.kind !== "section" ? target.node : "";
  const r = res?.il;
  return (
    <section className="sa-results sa-steel panel">
      <h3 className="sa-h3">Influence lines</h3>
      <p className="fine">A 1 kN downward load is moved along the members you pick (the beams, by default), and the frame is solved for each position. The line shows the reaction, section force or movement you choose for the load at each point, drawn on the member that carries the load.</p>
      <label className="sa-sw"><input type="checkbox" checked={ui.open} onChange={(e) => set({ open: e.target.checked })} /> Draw an influence line</label>
      {ui.open && (
        <>
          <div className="sa-modal-row">
            <label className="sa-pair">Response <select value={kind} onChange={(e) => { const k = e.target.value as Kind; set({ kind: k, comp: COMPS[k][0] }); }}>
              <option value="reaction">Support reaction</option><option value="section">Section force</option><option value="disp">Node movement</option></select></label>
            <label className="sa-pair">Component <select value={comp} onChange={(e) => set({ comp: e.target.value })}>{COMPS[kind].map((c) => <option key={c}>{c}</option>)}</select></label>
            {kind === "section" ? (<>
              <label className="sa-pair">Member <select value={memId} onChange={(e) => set({ member: e.target.value })}>{model.members.map((m) => <option key={m.id}>{m.id}</option>)}</select></label>
              <label className="sa-pair">At (share of length) <input type="number" min={0} max={1} step={0.05} value={ui.at} className="sa-num" onChange={(e) => set({ at: Math.max(0, Math.min(1, +e.target.value || 0)) })} /></label>
            </>) : (
              <label className="sa-pair">Node <select value={nodeId} onChange={(e) => set({ node: e.target.value })}>{(kind === "reaction" ? supported : model.nodes.map((n) => n.id)).map((id) => <option key={id}>{id}</option>)}</select></label>
            )}
          </div>
          <div className="sa-modal-row">
            <span className="fine">Load path:</span>
            {model.members.map((m) => <button key={m.id} type="button" className={`chip${use.includes(m.id) ? " on" : ""}`} onClick={() => set({ path: use.includes(m.id) ? use.filter((x) => x !== m.id) : [...use, m.id] })}>{m.id}</button>)}
            {ui.path && <button type="button" className="chip" onClick={() => set({ path: null })}>Beams only{deck.length ? "" : " (none)"}</button>}
          </div>
          <div className="sa-modal-row">
            <label className="sa-pair">Your moving load P (kN) <input type="number" min={0} step={1} value={ui.P || ""} placeholder="0" className="sa-num" onChange={(e) => set({ P: Math.max(0, +e.target.value || 0) })} /></label>
            <label className="sa-pair">Your uniform load w (kN/m) <input type="number" min={0} step={0.5} value={ui.w || ""} placeholder="0" className="sa-num" onChange={(e) => set({ w: Math.max(0, +e.target.value || 0) })} /></label>
          </div>
          {!use.length ? <p className="fine">Pick at least one member for the load to travel along.</p> : !r ? null : !r.ok ? <p className="fine"><span className="sa-err">{r.reason}</span></p> : (
            <div className="sa-pm-wrap">
              <ILSvg model={model} il={r} label={res!.label} />
              <div className="fine">{ilSummary(r, comp).map((t) => <p key={t}>{t}</p>)}{ilUseLines(r, comp, ui.P, ui.w).map((t) => <p key={t}><b>{t}</b></p>)}<p>Positive values are drawn to the left of each member (up on a beam drawn left to right). Reactions act on the structure, X right and Y up; M is sagging positive; movements are in mm. P and w are taken as you type them (factor them yourself), downward, and w is placed by the line&apos;s sign, the usual way to find pattern live load.</p></div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
