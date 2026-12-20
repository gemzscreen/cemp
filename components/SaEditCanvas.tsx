"use client";
// v3.7.0 (SA-19): draw the frame on the canvas. Tools come from the toolbar: Move (drag nodes, drag the background
// to pan), Node (tap to place a node) and Member (tap two nodes or two grid points; it keeps drawing from the last
// node until Esc or another tool), Support (tap a node) and Load (tap a node or a member; v3.8.0, SA-20).
// Points snap to the grid and to nodes nearby. The edits themselves are pure
// functions in lib/sa/edit.ts. A tap is a pointer that moved less than 10 px (same rule as the Truss Builder).
import { useEffect, useMemo, useRef, useState } from "react";
import { LOAD_CASES } from "@/lib/sa/combos";
import { DIR_LABEL, SUPPORT_LABEL, type LoadDir, type SupportKind, type UModel } from "@/lib/sa/ui";
import { DEFAULT_LOAD, GRID_STEPS, addMemberBetween, addMemberLoad, addNodeAt, addNodeLoad, along, fitCam, memberLength, moveNode, nodeNear, pinchCam, setSupport, snap, zoomAt, type Cam, type LoadSpec } from "@/lib/sa/edit";

export type DrawTool = "move" | "node" | "member" | "support" | "load";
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
  const [supKind, setSupKind] = useState<SupportKind | "none">("pin");
  const [spec, setSpec] = useState<LoadSpec>(DEFAULT_LOAD);
  const sp = (p: Partial<LoadSpec>) => setSpec((v) => ({ ...v, ...p }));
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

  // v3.15.0 (SA-27): two fingers pinch to zoom and move the view together; a pinch never counts as a tap.
  const ptrs = useRef(new Map<number, { u: number; v: number }>());
  const pinch = useRef<{ d0: number; cam0: Cam; mx: number; my: number; u0: number; v0: number } | null>(null);
  const spread = () => { const [a, b] = [...ptrs.current.values()]; return { d: Math.hypot(a.u - b.u, a.v - b.v), u: (a.u + b.u) / 2, v: (a.v + b.v) / 2 }; };
  const lift = (id: number) => { ptrs.current.delete(id); if (ptrs.current.size < 2) pinch.current = null; };
  const down = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    { const q = toModel(e.clientX, e.clientY); ptrs.current.set(e.pointerId, { u: q.u, v: q.v }); }
    if (ptrs.current.size >= 2) {
      const sp = spread();
      pinch.current = { d0: Math.max(sp.d, 1), cam0: cam, mx: cam.cx + (sp.u - W / 2) / cam.ppm, my: cam.cy - (sp.v - H / 2) / cam.ppm, u0: sp.u, v0: sp.v };
      drag.current = null; setHover(null); return;
    }
    const p = toModel(e.clientX, e.clientY), hit = nodeNear(model, p.x, p.y, HIT / cam.ppm);
    drag.current = { kind: tool === "move" ? (hit ? "node" : "pan") : "none", id: hit ?? undefined, sx: e.clientX, sy: e.clientY, moved: false, cam0: cam, p0: { x: p.x, y: p.y } };
  };
  const move = (e: React.PointerEvent) => {
    const p = toModel(e.clientX, e.clientY);
    if (ptrs.current.has(e.pointerId)) ptrs.current.set(e.pointerId, { u: p.u, v: p.v });
    const pc = pinch.current;
    if (pc && ptrs.current.size >= 2) { const sp = spread(); setCam(pinchCam(pc.cam0, sp.d / pc.d0, pc.mx, pc.my, sp.u - pc.u0, sp.v - pc.v0)); return; }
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
    lift(e.pointerId);
    const d = drag.current; drag.current = null;
    if (!d || d.moved) return;
    const p = toModel(e.clientX, e.clientY), s = snapped(p.x, p.y);
    if (tool === "move") {
      if (s.node && nodeNear(model, p.x, p.y, HIT / cam.ppm)) { setSel({ kind: "node", id: s.node }); return; }
      const mb = memberNear(p.x, p.y); setSel(mb ? { kind: "member", id: mb } : null); return;
    }
    if (tool === "support") {
      const nd = nodeNear(model, p.x, p.y, HIT / cam.ppm);
      if (!nd) { say("Tap a node to put a support on it."); return; }
      edit((m) => setSupport(m, nd, supKind === "none" ? null : supKind)); setSel({ kind: "node", id: nd });
      say(supKind === "none" ? `Support at ${nd} taken off.` : `${SUPPORT_LABEL[supKind]} support at ${nd}.`);
      return;
    }
    if (tool === "load") {
      if (spec.kind === "node") {
        const nd = nodeNear(model, p.x, p.y, HIT / cam.ppm);
        if (!nd) { say("Tap a node for a load at a node, or pick a member load above."); return; }
        const r = addNodeLoad(model, nd, spec);
        if (!r.ok) { say(r.reason); return; }
        edit(() => r.m); setSel({ kind: "node", id: nd }); say(`Load added at ${nd} (case ${spec.lc}).`);
        return;
      }
      const mb = memberNear(p.x, p.y);
      if (!mb) { say("Tap a member for a member load, or pick a load at a node above."); return; }
      const a = along(model, mb, p.x, p.y), at = snapOn ? Math.min(memberLength(model, mb), snap(a, step)) : a;
      const r = addMemberLoad(model, mb, spec, at);
      if (!r.ok) { say(r.reason); return; }
      edit(() => r.m); setSel({ kind: "member", id: mb });
      say(spec.kind === "point" ? `Point load on ${mb} at ${at.toFixed(2)} m from ${model.members.find((b) => b.id === mb)?.a} (case ${spec.lc}).` : `Distributed load on ${mb} (case ${spec.lc}).`);
      return;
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
  // loads drawn as arrows pointing at where they act; length fixed, labels give the size and case
  const arrow = (k: string, x: number, y: number, ux: number, uy: number, len: number, label?: string, lift = 0) => {
    const tx = x - ux * len, ty = y + uy * len, h = 6, a = Math.atan2(-uy, ux); // screen y is down
    return (
      <g key={k} className="sa-ed-load">
        <line x1={tx} y1={ty} x2={x} y2={y} />
        <path d={`M${x},${y} L${x - h * Math.cos(a - 0.45)},${y - h * Math.sin(a - 0.45)} L${x - h * Math.cos(a + 0.45)},${y - h * Math.sin(a + 0.45)} Z`} />
        {label && <text x={tx + (ux >= 0 ? -4 : 4)} y={ty + (uy > 0 ? -4 : 12) - lift} textAnchor={ux > 0.3 ? "end" : ux < -0.3 ? "start" : "middle"}>{label}</text>}
      </g>
    );
  };
  const loadGlyphs = () => {
    const out: React.ReactNode[] = [];
    const tag = (lc?: string) => (lc && lc !== "D" ? ` ${lc}` : "");
    const stack = new Map<string, number>(); // several loads on one member or node: lift each label above the last
    const lift = (id: string) => { const n = stack.get(id) ?? 0; stack.set(id, n + 1); return n * 13; };
    for (const l of model.loads) {
      const n = model.nodes.find((q) => q.id === l.node); if (!n) continue;
      const F = Math.hypot(l.Fx, l.Fy);
      if (F > 0) out.push(arrow(l.key, X(n.x), Y(n.y), l.Fx / F, l.Fy / F, 40, `${+F.toFixed(2)} kN${tag(l.lc)}`, lift(`n${l.node}`)));
      if (l.Mz) out.push(<text key={l.key + "m"} className="sa-ed-lt" x={X(n.x) + 10} y={Y(n.y) + 16}>{l.Mz > 0 ? "↺" : "↻"} {Math.abs(l.Mz)} kN·m{tag(l.lc)}</text>);
    }
    for (const l of model.mloads) {
      const b = model.members.find((q) => q.id === l.member), A = b && model.nodes.find((q) => q.id === b.a), B = b && model.nodes.find((q) => q.id === b.b);
      if (!A || !B) continue;
      const L = Math.hypot(B.x - A.x, B.y - A.y); if (!L) continue;
      const c = (B.x - A.x) / L, sn = (B.y - A.y) / L;
      const d = l.dir === "gY" ? [0, 1] : l.dir === "gX" ? [1, 0] : l.dir === "ly" ? [-sn, c] : [c, sn];
      const pt = (x: number) => [A.x + c * x, A.y + sn * x];
      if (l.kind === "point") {
        if (!l.P) continue; const [px, py] = pt(Math.min(Math.max(l.at, 0), L)), sg = Math.sign(l.P);
        out.push(arrow(l.key, X(px), Y(py), d[0] * sg, d[1] * sg, 40, `${Math.abs(l.P)} kN${tag(l.lc)}`, lift(`m${l.member}`)));
        continue;
      }
      const a = Math.max(0, l.from), e = Math.min(L, l.to ?? L), wm = Math.max(Math.abs(l.w1), Math.abs(l.w2)); if (!(e > a) || !wm) continue;
      const nA = Math.max(2, Math.round(((e - a) / L) * 7) + 1), up = lift(`m${l.member}`);
      for (let i = 0; i < nA; i++) {
        const xx = a + ((e - a) * i) / (nA - 1), w = l.w1 + ((l.w2 - l.w1) * (xx - a)) / (e - a), [px, py] = pt(xx), sg = Math.sign(w) || 1;
        if (Math.abs(w) > 1e-9) out.push(arrow(`${l.key}${i}`, X(px), Y(py), d[0] * sg, d[1] * sg, 8 + (22 * Math.abs(w)) / wm, i === Math.floor((nA - 1) / 2) ? `${l.w1 === l.w2 ? Math.abs(l.w1) : `${l.w1}→${l.w2}`} kN/m${tag(l.lc)}` : undefined, up));
      }
    }
    return out;
  };
  const hint = tool === "node" ? "Tap to place a node." : tool === "member" ? (from ? `From ${from}: tap the other end (Esc to stop).` : "Tap the first node of a member.")
    : tool === "support" ? "Pick a support type, then tap nodes." : tool === "load" ? (spec.kind === "node" ? "Tap a node to add the load." : "Tap a member to add the load.")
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
      {tool === "support" && (
        <div className="sa-ed-opts" aria-label="Support options">
          <span className="sa-ed-tag">Support</span>
          {(["fixed", "pin", "rollerY", "rollerX", "none"] as const).map((k) => (
            <button key={k} type="button" className={`chip${supKind === k ? " on" : ""}`} onClick={() => setSupKind(k)}>{k === "none" ? "Take off" : SUPPORT_LABEL[k]}</button>
          ))}
        </div>
      )}
      {tool === "load" && (
        <div className="sa-ed-opts" aria-label="Load options">
          <span className="sa-ed-tag">Load</span>
          {([["node", "At a node"], ["point", "Point on a member"], ["dist", "Distributed"]] as const).map(([k, t]) => (
            <button key={k} type="button" className={`chip${spec.kind === k ? " on" : ""}`} onClick={() => sp({ kind: k })}>{t}</button>
          ))}
          <label className="sa-pair">Case <select value={spec.lc} onChange={(e) => sp({ lc: e.target.value as LoadSpec["lc"] })}>{LOAD_CASES.map((k) => <option key={k}>{k}</option>)}</select></label>
          {spec.kind === "node" ? (<>
            <label className="sa-pair">Fx <NumIn v={spec.Fx} set={(Fx) => sp({ Fx })} /> kN</label>
            <label className="sa-pair">Fy <NumIn v={spec.Fy} set={(Fy) => sp({ Fy })} /> kN</label>
            <label className="sa-pair">Mz <NumIn v={spec.Mz} set={(Mz) => sp({ Mz })} /> kN·m</label>
          </>) : (<>
            <label className="sa-pair">Direction <select value={spec.dir} onChange={(e) => sp({ dir: e.target.value as LoadDir })}>{(Object.keys(DIR_LABEL) as LoadDir[]).map((d) => <option key={d} value={d}>{DIR_LABEL[d]}</option>)}</select></label>
            {spec.kind === "point" ? <label className="sa-pair">P <NumIn v={spec.P} set={(P) => sp({ P })} /> kN</label> : (<>
              <label className="sa-pair">w start <NumIn v={spec.w1} set={(w1) => sp(spec.w1 === spec.w2 ? { w1, w2: w1 } : { w1 })} /></label>
              <label className="sa-pair">w end <NumIn v={spec.w2} set={(w2) => sp({ w2 })} /> kN/m</label>
              <label className="sa-pair"><input type="checkbox" checked={spec.partial} onChange={(e) => sp({ partial: e.target.checked })} /> Part of the member</label>
              {spec.partial && <><label className="sa-pair">from <NumIn v={spec.from} set={(from) => sp({ from })} /></label><label className="sa-pair">to <NumIn v={spec.to} set={(to) => sp({ to })} /> m</label></>}
            </>)}
          </>)}
          <span className="sa-ed-hint">Signs follow the axes: down and left are negative. {spec.kind === "point" ? "The load goes where you tap (snapped to the grid)." : spec.kind === "dist" && spec.partial ? "From and to are measured from the member's start node." : ""}</span>
        </div>
      )}
      <div ref={boxRef} className={`sa-ed-box tool-${tool}`} onPointerDown={down} onPointerMove={move} onPointerUp={up}
        onPointerCancel={(e) => { lift(e.pointerId); drag.current = null; }} onPointerLeave={() => { if (!drag.current) setHover(null); }}>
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
            if (s.kind === "fixed") return <path key={`s${s.node}`} className="sa-ed-sup" d={`M${x - 14},${y + 2}H${x + 14}V${y + 9}H${x - 14}Z`} />;
            if (s.kind === "rollerX") return <g key={`s${s.node}`} className="sa-ed-sup"><path d={`M${x},${y} L${x - 13},${y - 9} L${x - 13},${y + 9} Z`} /><path d={`M${x - 18},${y - 11}V${y + 11}`} /></g>;
            return <g key={`s${s.node}`} className="sa-ed-sup"><path d={`M${x},${y} L${x - 9},${y + 13} L${x + 9},${y + 13} Z`} />{s.kind === "rollerY" && <path d={`M${x - 11},${y + 18}H${x + 11}`} />}</g>;
          })}
          {loadGlyphs()}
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

/** Number box that lets you type freely ("-", "1.", "") and reports a number on each valid edit. */
function NumIn({ v, set }: { v: number; set: (n: number) => void }) {
  const [t, setT] = useState(String(v));
  useEffect(() => { if (Number(t) !== v) setT(String(v)); }, [v]); // eslint-disable-line react-hooks/exhaustive-deps
  return <input className="sa-num sa-ed-num" inputMode="decimal" type="text" value={t} onChange={(e) => { setT(e.target.value); const n = Number(e.target.value); if (e.target.value.trim() !== "" && Number.isFinite(n)) set(n); }} />;
}
