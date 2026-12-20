"use client";
// v3.1.0 (SA-16): rotating 3D viewer in plain SVG (no WebGL, no new package). Drag to turn the model with a mouse,
// a finger or a pen; pinch or the wheel to zoom; arrow keys turn it when the drawing has focus. Members are drawn
// back to front, can be coloured by a result, and are picked with a click or a tap.
// v3.10.0 (SA-22): force diagrams on the members (lib/sa/diagram3d.ts), and Sa3dPicture, a still drawing of the same
// scene for the calc sheet.
import { useEffect, useMemo, useRef, useState } from "react";
import type { Sa3Model, Sa3Ok } from "@/lib/sa";
import { VIEWS, heat, project, turn, viewMatrix, type View } from "@/lib/sa/view3d";
import { diagram3, Q3_LIST, scale3, shown3, type Q3 } from "@/lib/sa/diagram3d";

export type ColourBy = "none" | "N" | "Mz" | "My" | "T" | "disp";
export const COLOUR_BY: { key: ColourBy; name: string }[] = [
  { key: "none", name: "No colour" }, { key: "Mz", name: "Main bending Mz" }, { key: "My", name: "Sideways bending My" },
  { key: "T", name: "Torsion" }, { key: "N", name: "Axial force" }, { key: "disp", name: "Movement" },
];

const W = 560, H = 400;

export type Diagram = "none" | Q3;
const f1 = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2));

/** The model's centre and size (mm), and the deflection scale, shared by the viewer and the still picture. */
function geometry(model: Sa3Model, res: Sa3Ok) {
  const ps = model.nodes.map((n) => [n.x, n.y, n.z]);
  const c = [0, 1, 2].map((i) => (Math.min(...ps.map((p) => p[i])) + Math.max(...ps.map((p) => p[i]))) / 2);
  const R = Math.max(1, ...ps.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2])));
  const dmax = Math.max(1e-12, ...Object.values(res.disp).map((d) => Math.hypot(d.ux, d.uy, d.uz)));
  return { c, R, dmax, amp: (0.1 * R) / dmax };
}

/** Filled diagrams for every member (or only `only`), with the peak value of each written at its peak. */
function Diagrams({ model, res, q, pt, sel, labelAll }: { model: Sa3Model; res: Sa3Ok; q: Q3; pt: (p: number[]) => { x: number; y: number }; sel: string | null; labelAll: boolean | "big" }) {
  const R = geometry(model, res).R, sc = scale3(res, q, R), unit = Q3_LIST.find((x) => x.key === q)!.unit;
  if (!sc) return null;
  // "big": label only the members whose peak is at least half the largest, ten at most, so a print stays readable
  const big = new Set(labelAll === "big" ? model.members.map((m) => ({ id: m.id, v: Math.max(...res.members[m.id].max[q].map(Math.abs)) }))
    .filter((x, _, a) => x.v >= 0.5 * Math.max(...a.map((y) => y.v))).sort((a, b) => b.v - a.v).slice(0, 10).map((x) => x.id) : []);
  return (
    <g className="sa-3dv-dia" aria-hidden="true">
      {model.members.map((m) => {
        const d = diagram3(model, res, m.id, q, sc);
        if (!d) return null;
        const B = d.base.map(pt), T = d.tip.map(pt), pk = T[d.peak.i], v = shown3(q, d.peak.v);
        const xy = (p: { x: number; y: number }) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
        return (
          <g key={m.id} className={sel === m.id ? "on" : undefined}>
            {B.slice(1).map((_, i) => <polygon key={i} fill={d.vals[i] + d.vals[i + 1] >= 0 ? "#1f5fbf" : "#c92a2a"} fillOpacity={sel === m.id ? 0.5 : 0.28} stroke="none" points={[B[i], B[i + 1], T[i + 1], T[i]].map(xy).join(" ")} />)}
            <polyline className="edge" fill="none" strokeWidth={1} strokeOpacity={0.7} points={T.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")} />
            {(labelAll === true || big.has(m.id) || sel === m.id) && Math.abs(v) >= 0.005 && <text className="sa-3dv-lbl dia" x={pk.x + 3} y={pk.y - 3}>{f1(v)}</text>}
          </g>
        );
      })}
      <title>{`${Q3_LIST.find((x) => x.key === q)!.name} in ${unit}`}</title>
    </g>
  );
}

/** v3.10.0: still drawing of the model for print, at a fixed view, with an optional diagram. */
export function Sa3dPicture({ model, res, view = VIEWS[0].v, diagram = "none", deflected = false, w = 560, h = 360 }: {
  model: Sa3Model; res: Sa3Ok; view?: View; diagram?: Diagram; deflected?: boolean; w?: number; h?: number;
}) {
  const geo = geometry(model, res), V = viewMatrix(view), sc = (Math.min(w, h) * 0.42) / geo.R, nd = new Map(model.nodes.map((n) => [n.id, n]));
  const pt = (p: number[]) => { const [u, v] = project(V, [p[0] - geo.c[0], p[1] - geo.c[1], p[2] - geo.c[2]]); return { x: w / 2 + u * sc, y: h / 2 - v * sc }; };
  const at = (id: string, k: number) => { const n = nd.get(id)!, d = res.disp[id], a = k * geo.amp; return pt([n.x + a * d.ux, n.y + a * d.uy, n.z + a * d.uz]); };
  const sup = new Set(model.supports.map((s) => s.node));
  return (
    <svg className="sa-3dv-svg print" viewBox={`0 0 ${w} ${h}`} role="img" aria-label="3D model drawing">
      {model.members.map((m) => { const a = at(m.a, 0), b = at(m.b, 0); return <line key={m.id} className={deflected ? "sa-3dv-ghost" : `sa-3dv-m${m.truss ? " truss" : ""}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />; })}
      {deflected && model.members.map((m) => { const a = at(m.a, 1), b = at(m.b, 1); return <line key={`d${m.id}`} className="sa-3dv-m" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />; })}
      {diagram !== "none" && <Diagrams model={model} res={res} q={diagram} pt={pt} sel={null} labelAll={model.members.length <= 12 ? true : "big"} />}
      {model.nodes.map((n) => { const p = at(n.id, 0); return sup.has(n.id) ? <rect key={n.id} className="sa-3dv-sup" x={p.x - 3} y={p.y - 3} width={6} height={6} /> : null; })}
      <g transform={`translate(30 ${h - 30})`} aria-hidden="true">
        {([[1, 0, 0, "X"], [0, 1, 0, "Y"], [0, 0, 1, "Z"]] as const).map(([x, y, z, l]) => { const [u, v] = project(V, [x, y, z]); return <g key={l}><line className="sa-3dv-axis" x1={0} y1={0} x2={u * 18} y2={-v * 18} /><text className="sa-3dv-lbl" x={u * 24 - 4} y={-v * 24 + 4}>{l}</text></g>; })}
      </g>
      {deflected && <text x={w - 8} y={h - 8} textAnchor="end" className="sa-pm-lbl">Deflections drawn ×{geo.amp < 10 ? geo.amp.toFixed(1) : geo.amp.toFixed(0)}</text>}
    </svg>
  );
}

export default function Sa3dViewer({ model, res, sel, onSelect, colourBy, deflected, diagram = "none" }: {
  model: Sa3Model; res: Sa3Ok; sel: string | null; onSelect: (id: string | null) => void; colourBy: ColourBy; deflected: boolean; diagram?: Diagram;
}) {
  const [view, setView] = useState<View>(VIEWS[0].v), [zoom, setZoom] = useState(1), [labels, setLabels] = useState(false);
  const svg = useRef<SVGSVGElement>(null), ptrs = useRef(new Map<number, { x: number; y: number }>()), moved = useRef(0), pinch = useRef(0);

  const geo = useMemo(() => geometry(model, res), [model, res]);

  const V = viewMatrix(view), sc = ((Math.min(W, H) * 0.44) / geo.R) * zoom, nd = new Map(model.nodes.map((n) => [n.id, n]));
  const at = (id: string, k: number) => {
    const n = nd.get(id)!, d = res.disp[id], a = k * geo.amp;
    const [u, v, z] = project(V, [n.x + a * d.ux - geo.c[0], n.y + a * d.uy - geo.c[1], n.z + a * d.uz - geo.c[2]]);
    return { x: W / 2 + u * sc, y: H / 2 - v * sc, z };
  };
  const pt = (p: number[]) => { const [u, v] = project(V, [p[0] - geo.c[0], p[1] - geo.c[1], p[2] - geo.c[2]]); return { x: W / 2 + u * sc, y: H / 2 - v * sc }; };
  const value = (id: string) => {
    if (colourBy === "none") return 0;
    if (colourBy === "disp") { const m = model.members.find((q) => q.id === id)!; const t = (q: string) => { const d = res.disp[q]; return Math.hypot(d.ux, d.uy, d.uz); }; return Math.max(t(m.a), t(m.b)); }
    const r = res.members[id].max[colourBy]; return Math.max(Math.abs(r[0]), Math.abs(r[1]));
  };
  const vmax = Math.max(1e-12, ...model.members.map((m) => value(m.id)));
  const order = model.members.map((m) => { const a = at(m.a, deflected ? 1 : 0), b = at(m.b, deflected ? 1 : 0); return { m, a, b, z: (a.z + b.z) / 2 }; }).sort((p, q) => p.z - q.z);
  const sup = new Set(model.supports.map((s) => s.node));

  useEffect(() => { // wheel zoom needs a non-passive listener to keep the page from scrolling
    const el = svg.current; if (!el) return;
    const on = (e: WheelEvent) => { e.preventDefault(); setZoom((z) => Math.max(0.3, Math.min(8, z * Math.exp(-e.deltaY / 400)))); };
    el.addEventListener("wheel", on, { passive: false });
    return () => el.removeEventListener("wheel", on);
  }, []);

  const down = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved.current = 0;
    if (ptrs.current.size === 2) { const [p, q] = [...ptrs.current.values()]; pinch.current = Math.hypot(p.x - q.x, p.y - q.y); }
  };
  const move = (e: React.PointerEvent) => {
    const old = ptrs.current.get(e.pointerId); if (!old) return;
    const dx = e.clientX - old.x, dy = e.clientY - old.y;
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved.current += Math.abs(dx) + Math.abs(dy);
    if (ptrs.current.size === 2) {
      const [p, q] = [...ptrs.current.values()], dist = Math.hypot(p.x - q.x, p.y - q.y);
      if (pinch.current > 0) setZoom((z) => Math.max(0.3, Math.min(8, z * (dist / pinch.current))));
      pinch.current = dist;
    } else setView((v) => turn(v, -dx * 0.5, dy * 0.5));
  };
  const up = (e: React.PointerEvent, id?: string) => {
    ptrs.current.delete(e.pointerId); if (ptrs.current.size < 2) pinch.current = 0;
    if (moved.current < 6 && ptrs.current.size === 0) onSelect(id ?? null);
  };
  const key = (e: React.KeyboardEvent) => {
    const step: Record<string, [number, number]> = { ArrowLeft: [15, 0], ArrowRight: [-15, 0], ArrowUp: [0, -15], ArrowDown: [0, 15] };
    if (step[e.key]) { e.preventDefault(); setView((v) => turn(v, ...step[e.key])); }
    else if (e.key === "+" || e.key === "=") setZoom((z) => Math.min(8, z * 1.25));
    else if (e.key === "-") setZoom((z) => Math.max(0.3, z / 1.25));
    else if (e.key === "Escape") onSelect(null);
  };
  const ax = [[1, 0, 0, "X"], [0, 1, 0, "Y"], [0, 0, 1, "Z"]] as const;

  return (
    <div className="sa-3dv">
      <div className="sa-3dv-bar">
        {VIEWS.map((v) => <button key={v.key} type="button" className="chip" onClick={() => setView(v.v)}>{v.name}</button>)}
        <button type="button" className="chip" onClick={() => setZoom((z) => Math.min(8, z * 1.25))} aria-label="Zoom in">+</button>
        <button type="button" className="chip" onClick={() => setZoom((z) => Math.max(0.3, z / 1.25))} aria-label="Zoom out">−</button>
        <button type="button" className="chip" onClick={() => { setZoom(1); setView(VIEWS[0].v); }}>Reset</button>
        <label className="fine"><input type="checkbox" checked={labels} onChange={(e) => setLabels(e.target.checked)} /> Labels</label>
      </div>
      <svg ref={svg} className="sa-3dv-svg" viewBox={`0 0 ${W} ${H}`} role="img" tabIndex={0}
        aria-label={`3D model, turned ${view.yaw.toFixed(0)}° and raised ${view.pitch.toFixed(0)}°. Drag to turn, arrow keys to turn, plus and minus to zoom.`}
        onPointerDown={down} onPointerMove={move} onPointerUp={(e) => up(e)} onPointerCancel={(e) => up(e)} onKeyDown={key}>
        {deflected && model.members.map((m) => { const a = at(m.a, 0), b = at(m.b, 0); return <line key={`u${m.id}`} className="sa-3dv-ghost" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />; })}
        {order.map(({ m, a, b }) => {
          const on = sel === m.id, col = colourBy === "none" ? undefined : heat(value(m.id) / vmax);
          return (
            <g key={m.id} onPointerUp={(e) => { e.stopPropagation(); up(e, m.id); }}>
              <line className="sa-3dv-hit" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
              <line className={`sa-3dv-m${m.truss ? " truss" : ""}${on ? " on" : ""}`} style={col && !on ? { stroke: col } : undefined} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
              {labels && <text className="sa-3dv-lbl" x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 3}>{m.id}</text>}
            </g>
          );
        })}
        {diagram !== "none" && <Diagrams model={model} res={res} q={diagram} pt={pt} sel={sel} labelAll={labels} />}
        {model.nodes.map((n) => { const p = at(n.id, deflected ? 1 : 0); return sup.has(n.id) ? <rect key={n.id} className="sa-3dv-sup" x={p.x - 4} y={p.y - 4} width={8} height={8} /> : labels ? <text key={n.id} className="sa-3dv-lbl node" x={p.x + 4} y={p.y + 12}>{n.id}</text> : null; })}
        <g transform={`translate(34 ${H - 34})`} aria-hidden="true">
          {ax.map(([x, y, z, l]) => { const [u, v] = project(V, [x, y, z]); return <g key={l}><line className="sa-3dv-axis" x1={0} y1={0} x2={u * 22} y2={-v * 22} /><text className="sa-3dv-lbl" x={u * 28 - 4} y={-v * 28 + 4}>{l}</text></g>; })}
        </g>
        {deflected && <text x={W - 8} y={H - 8} textAnchor="end" className="sa-pm-lbl">Deflections drawn ×{geo.amp < 10 ? geo.amp.toFixed(1) : geo.amp.toFixed(0)}</text>}
      </svg>
      {colourBy !== "none" && <p className="fine sa-3dv-key"><span style={{ background: heat(0) }} /> small <span style={{ background: heat(0.5) }} /> <span style={{ background: heat(1) }} /> largest ({COLOUR_BY.find((c) => c.key === colourBy)!.name.toLowerCase()})</p>}
    </div>
  );
}
