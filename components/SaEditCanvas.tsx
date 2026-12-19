"use client";
// v3.7.0 (SA-19): draw the frame on the canvas. Tools come from the toolbar: Move (drag nodes, drag the background
// to pan), Node (tap to place a node) and Member (tap two nodes or two grid points; it keeps drawing from the last
// node until Esc or another tool). Points snap to the grid and to nodes nearby. The edits themselves are pure
// functions in lib/sa/edit.ts. A tap is a pointer that moved less than 10 px (same rule as the Truss Builder).
import { useEffect, useMemo, useRef, useState } from "react";
import type { UModel } from "@/lib/sa/ui";
import { GRID_STEPS, addMemberBetween, addNodeAt, fitCam, moveNode, nodeNear, snap, zoomAt, type Cam } from "@/lib/sa/edit";

export type DrawTool = "move" | "node" | "member";
type Sel = { kind: "node" | "member"; id: string } | null;
const W = 800, H = 480, TAP = 10, HIT = 14; // drawing units; HIT = node pick radius

export default function SaEditCanvas({ model, tool, sel, setSel, edit, live, beginDrag, setCursor, say, fitKey }: {
  model: UModel; tool: DrawTool; sel: Sel; setSel: (s: Sel) => void;
  edit: (fn: (m: UModel) => UModel) => void;          // one undo step
  live: (fn: (m: UModel) => UModel) => void;          // no undo step (during a drag)
  beginDrag: () => void;                               // remember the model once, before a drag changes it
  setCursor: (p: { x: number; y: number } | null, ppm: number) => void;
  say: (msg: string | null) => void; fitKey: number;
}) {
  const svgRef = useRef<SVGSVGElement>(null), boxRef = useRef<HTMLDivElement>(null);
  const [cam, setCam] = useState<Cam>(() => fitCam(model, W, H));
  const [step, setStep] = useState<number>(1);
  const [snapOn, setSnapOn] = useState(true);
  const [from, setFrom] = useState<string | null>(null); // member tool: the node a new member starts at
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const drag = useRef<{ kind: "node" | "pan" | "none"; id?: string; sx: number; sy: number; moved: boolean; cam0: Cam; p0: { x: number; y: number } } | null>(null);

  useEffect(() => { setCam(fitCam(model, W, H)); }, [fitKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setFrom(null); }, [tool]);
  useEffect(() => { if (from && !model.nodes.some((n) => n.id === from)) setFrom(null); }, [model.nodes, from]);
  useEffect(() => { setCursor(hover, cam.ppm); }, [hover, cam.ppm]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => setCursor(null, 0), []); // eslint-disable-line react-hooks/exhaustive-deps
  // Esc stops a member chain
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setFrom(null); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, []);

  const X = (x: number) => W / 2 + (x - cam.cx) * cam.ppm, Y = (y: number) => H / 2 - (y - cam.cy) * cam.ppm;
  const toModel = (cx: number, cy: number) => {
    const svg = svgRef.current, ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return { x: 0, y: 0, u: 0, v: 0 };
    const p = new DOMPoint(cx, cy).matrixTransform(ctm.inverse());
    return { x: cam.cx + (p.x - W / 2) / cam.ppm, y: cam.cy - (p.y - H / 2) / cam.ppm, u: p.x, v: p.y };
  };
  const snapped = (x: number, y: number) => {
    const near = nodeNear(model, x, y, HIT / cam.ppm);
    if (near) { const n = model.nodes.find((q) => q.id === near)!; return { x: n.x, y: n.y, node: near }; }
    return snapOn ? { x: snap(x, step), y: snap(y, step), node: null } : { x: +x.toFixed(3), y: +y.toFixed(3), node: null };
  };
  const memberNear = (x: number, y: number) => {
    let best: string | null = null, bd = 8 / cam.ppm;
    for (const b of model.members) {
      const A = model.nodes.find((n) => n.id === b.a), B = model.nodes.find((n) => n.id === b.b); if (!A || !B) continue;
      const dx = B.x - A.x, dy = B.y - A.y, L2 = dx * dx + dy * dy; if (!L2) continue;
      const t = Math.max(0, Math.min(1, ((x - A.x) * dx + (y - A.y) * dy) / L2));
      const d = Math.hypot(A.x + t * dx - x, A.y + t * dy - y);
      if (d < bd) { bd = d; best = b.id; }
    }
    return best;
  };

  // wheel zoom about the cursor (non-passive so the page doesn't scroll)
  useEffect(() => {
    const el = boxRef.current; if (!el) return;
    const w = (e: WheelEvent) => {
      e.preventDefault();
      const p = toModel(e.clientX, e.clientY);
      setCam((c) => zoomAt(c, Math.exp(-e.deltaY * 0.0015), p.x, p.y));
    };
    el.addEventListener("wheel", w, { passive: false });
    return () => el.removeEventListener("wheel", w);
  });

  const down = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const p = toModel(e.clientX, e.clientY), hit = nodeNear(model, p.x, p.y, HIT / cam.ppm);
    drag.current = { kind: tool === "move" ? (hit ? "node" : "pan") : "none", id: hit ?? undefined, sx: e.clientX, sy: e.clientY, moved: false, cam0: cam, p0: { x: p.x, y: p.y } };
  };
  const move = (e: React.PointerEvent) => {
    const p = toModel(e.clientX, e.clientY);
    setHover(snapped(p.x, p.y));
    const d = drag.current; if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) >= TAP) { d.moved = true; if (d.kind === "node") beginDrag(); }
    if (!d.moved) return;
    if (d.kind === "pan") {
      const k = (W / (svgRef.current?.getBoundingClientRect().width || W)) / d.cam0.ppm;
      setCam({ ...d.cam0, cx: d.cam0.cx - (e.clientX - d.sx) * k, cy: d.cam0.cy + (e.clientY - d.sy) * k });
    } else if (d.kind === "node" && d.id) {
      const q = snapOn ? { x: snap(p.x, step), y: snap(p.y, step) } : { x: +p.x.toFixed(3), y: +p.y.toFixed(3) };
      const id = d.id;
      live((m) => moveNode(m, id, q.x, q.y));
    }
  };
  const up = (e: React.PointerEvent) => {
    const d = drag.current; drag.current = null;
    if (!d || d.moved) return;
    const p = toModel(e.clientX, e.clientY), s = snapped(p.x, p.y);
    if (tool === "move") {
      if (s.node && nodeNear(model, p.x, p.y, HIT / cam.ppm)) { setSel({ kind: "node", id: s.node }); return; }
      const mb = memberNear(p.x, p.y); setSel(mb ? { kind: "member", id: mb } : null); return;
    }
    if (tool === "node") {
      if (s.node) { setSel({ kind: "node", id: s.node }); return; }
      const r = addNodeAt(model, s.x, s.y);
      edit(() => r.m); setSel({ kind: "node", id: r.id }); say(`Node ${r.id} at (${s.x}, ${s.y}) m.`);
      return;
    }
    // member tool
    const at = s.node ? { m: model, id: s.node, added: false } : addNodeAt(model, s.x, s.y);
    if (!from) { if (at.added) edit(() => at.m); setFrom(at.id); setSel({ kind: "node", id: at.id }); say(`Member from ${at.id}: tap the other end. Esc to stop.`); return; }
    const r = addMemberBetween(at.m, from, at.id);
    if (!r.ok) { if (at.added) edit(() => at.m); say(r.reason); setFrom(at.id); return; }
    edit(() => r.m); setSel({ kind: "member", id: r.id }); setFrom(at.id);
    say(`Member ${r.id} added. Tap the next node to keep going, or Esc to stop.`);
  };

  // grid lines in view: thin every step, darker every 5 steps; coarser steps when they'd be under 8 units apart
  const grid = useMemo(() => {
    let g = step; while (g * cam.ppm < 8) g *= 5;
    const x0 = cam.cx - W / 2 / cam.ppm, x1 = cam.cx + W / 2 / cam.ppm, y0 = cam.cy - H / 2 / cam.ppm, y1 = cam.cy + H / 2 / cam.ppm;
    const out: { k: string; d: string; major: boolean }[] = [];
    for (let i = Math.ceil(x0 / g); i <= Math.floor(x1 / g) && out.length < 400; i++) { const x = W / 2 + (i * g - cam.cx) * cam.ppm; out.push({ k: `x${i}`, d: `M${x},0V${H}`, major: i % 5 === 0 }); }
    for (let j = Math.ceil(y0 / g); j <= Math.floor(y1 / g) && out.length < 800; j++) { const y = H / 2 - (j * g - cam.cy) * cam.ppm; out.push({ k: `y${j}`, d: `M0,${y}H${W}`, major: j % 5 === 0 }); }
    return out;
  }, [cam, step]);

  const fromNode = from ? model.nodes.find((n) => n.id === from) : null;
  const hint = tool === "node" ? "Tap to place a node." : tool === "member" ? (from ? `From ${from}: tap the other end (Esc to stop).` : "Tap the first node of a member.")
    : "Drag a node to move it, drag the background to pan, tap to select.";

  return (
    <div className="sa-ed">
      <div className="sa-ed-bar">
        <label className="sa-pair">Grid <select value={step} onChange={(e) => setStep(+e.target.value)}>{GRID_STEPS.map((g) => <option key={g} value={g}>{g} m</option>)}</select></label>
        <label className="sa-pair"><input type="checkbox" checked={snapOn} onChange={(e) => setSnapOn(e.target.checked)} /> Snap to grid</label>
        <span className="sa-ed-zoom">
          <button type="button" className="chip" aria-label="Zoom out" onClick={() => setCam((c) => zoomAt(c, 1 / 1.25, c.cx, c.cy))}>−</button>
          <button type="button" className="chip" aria-label="Zoom in" onClick={() => setCam((c) => zoomAt(c, 1.25, c.cx, c.cy))}>+</button>
          <button type="button" className="chip" onClick={() => setCam(fitCam(model, W, H))}>Fit</button>
        </span>
        <span className="sa-ed-hint">{hint}</span>
      </div>
      <div ref={boxRef} className={`sa-ed-box tool-${tool}`} onPointerDown={down} onPointerMove={move} onPointerUp={up}
        onPointerCancel={() => { drag.current = null; }} onPointerLeave={() => { if (!drag.current) setHover(null); }}>
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Drawing canvas, ${tool} tool`}>
          <g className="sa-ed-grid">{grid.map((l) => <path key={l.k} d={l.d} className={l.major ? "major" : undefined} />)}</g>
          <path className="sa-ed-axis x" d={`M${X(0)},${Y(0)}H${X(0) + 40}`} /><path className="sa-ed-axis y" d={`M${X(0)},${Y(0)}V${Y(0) - 40}`} />
          {model.members.map((b) => {
            const A = model.nodes.find((n) => n.id === b.a), B = model.nodes.find((n) => n.id === b.b); if (!A || !B) return null;
            const on = sel?.kind === "member" && sel.id === b.id;
            return (
              <g key={b.id} className={`sa-ed-mem${on ? " on" : ""}`}>
                <line x1={X(A.x)} y1={Y(A.y)} x2={X(B.x)} y2={Y(B.y)} />
                <text x={(X(A.x) + X(B.x)) / 2 + 6} y={(Y(A.y) + Y(B.y)) / 2 - 6}>{b.id}</text>
              </g>
            );
          })}
          {model.supports.map((s) => {
            const n = model.nodes.find((q) => q.id === s.node); if (!n) return null;
            const x = X(n.x), y = Y(n.y);
            return <path key={`s${s.node}`} className="sa-ed-sup" d={s.kind === "fixed" ? `M${x - 14},${y + 2}H${x + 14}V${y + 9}H${x - 14}Z` : `M${x},${y} L${x - 9},${y + 13} L${x + 9},${y + 13} Z`} />;
          })}
          {fromNode && hover && <line className="sa-ed-rubber" x1={X(fromNode.x)} y1={Y(fromNode.y)} x2={X(hover.x)} y2={Y(hover.y)} />}
          {model.nodes.map((n) => {
            const on = (sel?.kind === "node" && sel.id === n.id) || n.id === from;
            return (
              <g key={n.id} className={`sa-ed-node${on ? " on" : ""}`}>
                <circle cx={X(n.x)} cy={Y(n.y)} r={on ? 6 : 4.5} />
                <text x={X(n.x) + 8} y={Y(n.y) - 8}>{n.id}</text>
              </g>
            );
          })}
          {hover && tool !== "move" && <circle className="sa-ed-cur" cx={X(hover.x)} cy={Y(hover.y)} r={5} />}
        </svg>
      </div>
    </div>
  );
}
