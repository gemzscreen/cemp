"use client";
// v2.27.0 (SA-14): influence lines on the Structural Analysis page. A 1 kN load is moved along the chosen members
// (the deck by default) and the chosen reaction, section force or node movement is drawn for each load position.
import { useMemo, useState } from "react";
import type { SaModel } from "@/lib/sa";
import { deckOf, influence, type IL, type ILTarget } from "@/lib/sa/influence";

const f = (x: number, d = 3) => (Number.isFinite(x) ? x.toFixed(d) : "–");
type Kind = ILTarget["kind"];
const COMPS: Record<Kind, string[]> = { reaction: ["Ry", "Rx", "Mz"], section: ["M", "V", "N"], disp: ["uy", "ux"] };
const UNIT: Record<string, string> = { Ry: "kN", Rx: "kN", Mz: "kN·m", M: "kN·m", V: "kN", N: "kN", uy: "mm", ux: "mm" };
const AREA: Record<string, string> = { Ry: "kN", Rx: "kN", Mz: "kN·m", M: "kN·m", V: "kN", N: "kN", uy: "mm·m", ux: "mm·m" };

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

export default function SaInfluence({ model }: { model: SaModel }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<Kind>("reaction");
  const [comp, setComp] = useState("Ry");
  const [node, setNode] = useState("");
  const [member, setMember] = useState("");
  const [at, setAt] = useState(0.5); // share of the member length
  const [path, setPath] = useState<string[] | null>(null);
  const supported = model.supports.map((s) => s.node);
  const deck = useMemo(() => deckOf(model), [model]);
  const use = (path ?? deck).filter((id) => model.members.some((m) => m.id === id));
  const nodeId = kind === "reaction" ? (supported.includes(node) ? node : supported[0] ?? "") : (model.nodes.some((n) => n.id === node) ? node : model.nodes[0]?.id ?? "");
  const mem = model.members.find((m) => m.id === member) ?? model.members[0];
  const len = mem ? Math.hypot(...(() => { const a = model.nodes.find((n) => n.id === mem.a)!, b = model.nodes.find((n) => n.id === mem.b)!; return [b.x - a.x, b.y - a.y] as [number, number]; })()) : 0;
  const target: ILTarget | null = kind === "section" ? (mem ? { kind, member: mem.id, x: at * len, comp: comp as "N" | "V" | "M" } : null)
    : kind === "reaction" ? (nodeId ? { kind, node: nodeId, comp: comp as "Rx" | "Ry" | "Mz" } : null) : (nodeId ? { kind, node: nodeId, comp: comp as "ux" | "uy" } : null);
  const res = useMemo(() => (open && target && use.length ? influence(model, use, target) : null), [open, model, JSON.stringify(target), use.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const label = target ? (target.kind === "reaction" ? `${target.comp} at ${target.node}` : target.kind === "section" ? `${target.comp} in ${target.member} at ${f(target.x / 1000, 3)} m` : `${target.comp} at ${target.node}`) : "";
  return (
    <section className="sa-results sa-steel panel">
      <h3 className="sa-h3">Influence lines</h3>
      <p className="fine">A 1 kN downward load is moved along the members you pick (the beams, by default), and the frame is solved for each position. The line shows the reaction, section force or movement you choose for the load at each point, drawn on the member that carries the load.</p>
      <label className="sa-sw"><input type="checkbox" checked={open} onChange={(e) => setOpen(e.target.checked)} /> Draw an influence line</label>
      {open && (
        <>
          <div className="sa-modal-row">
            <label className="sa-pair">Response <select value={kind} onChange={(e) => { const k = e.target.value as Kind; setKind(k); setComp(COMPS[k][0]); }}>
              <option value="reaction">Support reaction</option><option value="section">Section force</option><option value="disp">Node movement</option></select></label>
            <label className="sa-pair">Component <select value={comp} onChange={(e) => setComp(e.target.value)}>{COMPS[kind].map((c) => <option key={c}>{c}</option>)}</select></label>
            {kind === "section" ? (<>
              <label className="sa-pair">Member <select value={mem?.id ?? ""} onChange={(e) => setMember(e.target.value)}>{model.members.map((m) => <option key={m.id}>{m.id}</option>)}</select></label>
              <label className="sa-pair">At (share of length) <input type="number" min={0} max={1} step={0.05} value={at} className="sa-num" onChange={(e) => setAt(Math.max(0, Math.min(1, +e.target.value || 0)))} /></label>
            </>) : (
              <label className="sa-pair">Node <select value={nodeId} onChange={(e) => setNode(e.target.value)}>{(kind === "reaction" ? supported : model.nodes.map((n) => n.id)).map((id) => <option key={id}>{id}</option>)}</select></label>
            )}
          </div>
          <div className="sa-modal-row">
            <span className="fine">Load path:</span>
            {model.members.map((m) => <button key={m.id} type="button" className={`chip${use.includes(m.id) ? " on" : ""}`} onClick={() => setPath(use.includes(m.id) ? use.filter((x) => x !== m.id) : [...use, m.id])}>{m.id}</button>)}
            {path && <button type="button" className="chip" onClick={() => setPath(null)}>Beams only</button>}
          </div>
          {!use.length ? <p className="fine">Pick at least one member for the load to travel along.</p> : !res ? null : !res.ok ? <p className="fine"><span className="sa-err">{res.reason}</span></p> : (
            <div className="sa-pm-wrap">
              <ILSvg model={model} il={res} label={label} />
              <div className="fine">{ilSummary(res, comp).map((t) => <p key={t}>{t}</p>)}<p>Positive values are drawn to the left of each member (up on a beam drawn left to right). Reactions act on the structure, X right and Y up; M is sagging positive; movements are in mm.</p></div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
