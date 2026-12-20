"use client";
// v3.13.0 (SA-25): draw a 3D model on the 3D view. Pick a working plane (a floor at a level, or a wall), a grid and a
// tool: Node (tap to place a node on the plane), Member (tap two nodes or grid points; it keeps drawing from the last
// one until Esc or another tool), Move (drag a node along the plane) and Delete (tap a node or a member). Dragging the
// background turns the view with any tool; a tap is a pointer that moved less than 8 drawing units. The maths and the
// edits are in lib/sa/draw3d.ts; the view maths is the viewer's (lib/sa/view3d.ts).
// v3.14.0 (SA-26): Support (tap a node to give it the chosen support, or None to take it off) and Load (tap a node for
// a force, or a member for a uniform load along its whole length, in the chosen global direction and case). Every tap
// is one undo step; a drag with Move is one step however far it goes. Node loads show as arrows, loaded members dashed.
import { useEffect, useMemo, useRef, useState } from "react";
import type { Sa3Model } from "@/lib/sa/frame3d";
import { addMember3, removeMember3, removeNode3, setSupport3, SUPPORT3 } from "@/lib/sa/edit3d";
import { axisOf, levels3, memberAtScreen, moveNode3, nodeAt3, nodeAtScreen, pickOnPlane, PLANES, snapOnPlane, tapLoad3, toScreen, type Dir3, type Plane3, type PlaneKind, type Screen } from "@/lib/sa/draw3d";
import { LOAD_CASES, type LoadCase } from "@/lib/sa/combos";
import { VIEWS, turn, viewMatrix, type View } from "@/lib/sa/view3d";

export type Tool3 = "turn" | "node" | "member" | "move" | "support" | "load" | "delete";
const TOOLS: { key: Tool3; name: string }[] = [
  { key: "turn", name: "Turn" }, { key: "node", name: "Node" }, { key: "member", name: "Member" }, { key: "move", name: "Move" },
  { key: "support", name: "Support" }, { key: "load", name: "Load" }, { key: "delete", name: "Delete" },
];
const STEPS = [250, 500, 1000, 1500, 2000, 3000];
const W = 760, H = 460, TAP = 8;
const m3 = (mm: number) => +(mm / 1000).toFixed(3);

function frame(model: Sa3Model) {
  const ps = model.nodes.length ? model.nodes.map((n) => [n.x, n.y, n.z]) : [[0, 0, 0]];
  const c = [0, 1, 2].map((i) => (Math.min(...ps.map((p) => p[i])) + Math.max(...ps.map((p) => p[i]))) / 2);
  const R = Math.max(3000, ...ps.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2])));
  return { c, R };
}

/** edit = one undo step; live = no undo step (the rest of a drag after its first move). */
export default function Sa3dDrawCanvas({ model, edit, live, say }: { model: Sa3Model; edit: (fn: (m: Sa3Model) => Sa3Model) => void; live: (fn: (m: Sa3Model) => Sa3Model) => void; say: (msg: string | null) => void }) {
  const [view, setView] = useState<View>(VIEWS[0].v), [zoom, setZoom] = useState(1), [fit, setFit] = useState(() => frame(model));
  const [tool, setTool] = useState<Tool3>("member"), [plane, setPlane] = useState<Plane3>({ kind: "floor", at: 0 }), [step, setStep] = useState(1000);
  const [from, setFrom] = useState<string | null>(null), [hover, setHover] = useState<number[] | null>(null);
  const [supKind, setSupKind] = useState("fixed"), [ldDir, setLdDir] = useState<Dir3>("Y"), [ldVal, setLdVal] = useState(-10), [ldCase, setLdCase] = useState<LoadCase>("D");
  const svg = useRef<SVGSVGElement>(null), drag = useRef<{ sx: number; sy: number; moved: number; node: string | null; started?: boolean } | null>(null);

  const s: Screen = useMemo(() => ({ V: viewMatrix(view), c: fit.c, sc: ((Math.min(W, H) * 0.42) / fit.R) * zoom, W, H }), [view, fit, zoom]);
  useEffect(() => { setFrom(null); }, [tool, plane.kind, plane.at]);
  useEffect(() => { if (from && !model.nodes.some((n) => n.id === from)) setFrom(null); }, [model.nodes, from]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setFrom(null); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, []);
  useEffect(() => { // wheel zoom without scrolling the page
    const el = svg.current; if (!el) return;
    const on = (e: WheelEvent) => { e.preventDefault(); setZoom((z) => Math.max(0.2, Math.min(10, z * Math.exp(-e.deltaY / 400)))); };
    el.addEventListener("wheel", on, { passive: false }); return () => el.removeEventListener("wheel", on);
  }, []);

  const local = (e: React.PointerEvent) => {
    const el = svg.current, ctm = el?.getScreenCTM();
    if (!el || !ctm) return { x: 0, y: 0 };
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  };
  const onPlane = (x: number, y: number) => { const p = pickOnPlane(s, x, y, plane); return p ? snapOnPlane(p, plane, step) : null; };
  const edgeOn = () => say(`The ${plane.kind === "floor" ? "floor" : "wall"} is seen edge-on from here. Turn the view (drag the background) or pick ${plane.kind === "floor" ? "3D or Plan" : "3D or another view"}, then tap again.`);

  const tap = (x: number, y: number) => {
    const hitN = nodeAtScreen(model, s, x, y);
    if (tool === "node") {
      if (hitN) { say(`Node ${hitN} is already there.`); return; }
      const p = onPlane(x, y); if (!p) return edgeOn();
      const r = nodeAt3(model, p); edit(() => r.m); say(`Node ${r.id} at X ${m3(p[0])}, Y ${m3(p[1])}, Z ${m3(p[2])} m.`);
    } else if (tool === "member") {
      let m = model, id = hitN;
      if (!id) { const p = onPlane(x, y); if (!p) return edgeOn(); const r = nodeAt3(m, p); m = r.m; id = r.id; }
      if (!from) { if (m !== model) edit(() => m); setFrom(id); say(`Member starts at ${id}. Tap its other end; Esc stops.`); return; }
      if (id === from) { setFrom(null); say(null); return; }
      const next = addMember3(m, from, id);
      if (next === m) { say(`${from} and ${id} are already joined.`); if (m !== model) edit(() => m); setFrom(id); return; }
      edit(() => next); say(`Member ${next.members[next.members.length - 1].id} from ${from} to ${id}.`); setFrom(id);
    } else if (tool === "support") {
      if (!hitN) { say("Tap a node to give it a support."); return; }
      edit((q) => setSupport3(q, hitN, supKind));
      say(supKind === "free" ? `Took the support off ${hitN}.` : `${SUPPORT3.find((p) => p.key === supKind)!.name} support at ${hitN}.`);
    } else if (tool === "load") {
      const mb = hitN ? null : memberAtScreen(model, s, x, y);
      if (!hitN && !mb) { say("Tap a node for a force or a member for a load along its length."); return; }
      if (!(ldVal !== 0 && Number.isFinite(ldVal))) { say("Set a load value first (not zero)."); return; }
      edit((q) => tapLoad3(q, hitN ? { node: hitN } : { member: mb! }, ldDir, ldVal, ldCase));
      say(hitN ? `Added ${ldVal} kN along ${ldDir} at ${hitN}, case ${ldCase}.` : `Added ${ldVal} kN/m along ${ldDir} on all of ${mb}, case ${ldCase}.`);
    } else if (tool === "delete") {
      if (hitN) { edit((q) => removeNode3(q, hitN)); say(`Removed node ${hitN} with its members, support and loads.`); return; }
      const mb = memberAtScreen(model, s, x, y);
      if (mb) { edit((q) => removeMember3(q, mb)); say(`Removed member ${mb} and its loads.`); }
    }
  };

  // v3.15.0 (SA-27): two fingers pinch to zoom (about the middle of the view); a pinch never counts as a tap or a turn.
  const ptrs = useRef(new Map<number, { x: number; y: number }>()), pinch = useRef<{ d0: number; z0: number } | null>(null);
  const spread = () => { const [a, b] = [...ptrs.current.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const lift = (id: number) => { ptrs.current.delete(id); if (ptrs.current.size < 2) pinch.current = null; };
  const down = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    ptrs.current.set(e.pointerId, local(e));
    if (ptrs.current.size >= 2) { pinch.current = { d0: Math.max(spread(), 1), z0: zoom }; drag.current = null; setHover(null); return; }
    const p = local(e), n = tool === "move" ? nodeAtScreen(model, s, p.x, p.y) : null;
    if (n) { const q = model.nodes.find((k) => k.id === n)!, i = axisOf(plane.kind); if (Math.abs([q.x, q.y, q.z][i] - plane.at) >= 1) { say(`Node ${n} isn't on the working plane, so it can't move along it. Set the plane through it first.`); drag.current = { sx: p.x, sy: p.y, moved: 0, node: null }; return; } }
    drag.current = { sx: p.x, sy: p.y, moved: 0, node: n };
  };
  const move = (e: React.PointerEvent) => {
    const p = local(e), d = drag.current;
    if (ptrs.current.has(e.pointerId)) ptrs.current.set(e.pointerId, p);
    const pc = pinch.current;
    if (pc && ptrs.current.size >= 2) { setZoom(Math.max(0.2, Math.min(10, pc.z0 * (spread() / pc.d0)))); return; }
    setHover(tool === "node" || tool === "member" || tool === "move" ? onPlane(p.x, p.y) : null);
    if (!d) return;
    const dx = p.x - d.sx, dy = p.y - d.sy; d.moved += Math.abs(dx) + Math.abs(dy); d.sx = p.x; d.sy = p.y;
    if (d.moved < TAP) return;
    if (d.node) { const q = onPlane(p.x, p.y); if (q) { (d.started ? live : edit)((m) => moveNode3(m, d.node!, q)); d.started = true; } }
    else setView((v) => turn(v, -dx * 0.5, dy * 0.5));
  };
  const up = (e: React.PointerEvent) => {
    lift(e.pointerId);
    const d = drag.current; drag.current = null;
    if (!d) return;
    if (d.node && d.moved >= TAP) { const n = model.nodes.find((k) => k.id === d.node); if (n) say(`Moved ${n.id} to X ${m3(n.x)}, Y ${m3(n.y)}, Z ${m3(n.z)} m.`); return; }
    if (d.moved < TAP) { const p = local(e); tap(p.x, p.y); }
  };

  // grid on the plane around the model
  const grid = useMemo(() => {
    const i = axisOf(plane.kind), [a, b] = [0, 1, 2].filter((k) => k !== i);
    const ps = model.nodes.map((n) => [n.x, n.y, n.z]);
    const lo = (k: number) => Math.floor((Math.min(0, ...ps.map((p) => p[k])) - 2 * step) / step) * step, hi = (k: number) => Math.ceil((Math.max(0, ...ps.map((p) => p[k])) + 2 * step) / step) * step;
    const out: { p: number[]; q: number[]; major: boolean }[] = [];
    const A0 = lo(a), A1 = hi(a), B0 = lo(b), B1 = hi(b);
    const pt = (va: number, vb: number) => { const p = [0, 0, 0]; p[i] = plane.at; p[a] = va; p[b] = vb; return p; };
    for (let v = A0, n = 0; v <= A1 && n < 80; v += step, n++) out.push({ p: pt(v, B0), q: pt(v, B1), major: Math.abs(v) < 1 });
    for (let v = B0, n = 0; v <= B1 && n < 80; v += step, n++) out.push({ p: pt(A0, v), q: pt(A1, v), major: Math.abs(v) < 1 });
    return out;
  }, [model.nodes, plane, step]);

  const P = new Map(model.nodes.map((n) => [n.id, toScreen(s, [n.x, n.y, n.z])]));
  const sup = new Set(model.supports.map((q) => q.node)), ax = axisOf(plane.kind);
  const onPl = (n: { x: number; y: number; z: number }) => Math.abs([n.x, n.y, n.z][ax] - plane.at) < 1;
  const members = model.members.map((b) => ({ b, A: P.get(b.a)!, B: P.get(b.b)! })).filter((q) => q.A && q.B).sort((p, q) => p.A.z + p.B.z - q.A.z - q.B.z);
  const hv = hover ? toScreen(s, hover) : null, fp = from ? P.get(from) : null, lv = levels3(model);
  const spec = PLANES.find((p) => p.key === plane.kind)!;
  const loaded = new Set((model.memberLoads ?? []).map((l) => l.member));
  // node-load arrows: 30 units long towards the node along the force, or a ring when the force points along the view
  const arrows = model.loads.flatMap((l): { x: number; y: number; dot: boolean; x0?: number; y0?: number; head?: string }[] => {
    const n = model.nodes.find((k) => k.id === l.node), F = [l.Fx ?? 0, l.Fy ?? 0, l.Fz ?? 0], f = Math.hypot(...F);
    if (!n || f === 0) return [];
    const q = P.get(n.id)!, u = (s.V[0][0] * F[0] + s.V[0][1] * F[1] + s.V[0][2] * F[2]) / f, v = -(s.V[1][0] * F[0] + s.V[1][1] * F[1] + s.V[1][2] * F[2]) / f, l2 = Math.hypot(u, v);
    if (l2 < 0.15) return [{ x: q.x, y: q.y, dot: true }];
    const ux = u / l2, uy = v / l2, x0 = q.x - ux * 30, y0 = q.y - uy * 30, hx = q.x - ux * 8, hy = q.y - uy * 8;
    return [{ x: q.x, y: q.y, x0, y0, dot: false, head: `M${q.x.toFixed(1)} ${q.y.toFixed(1)}L${(hx - uy * 4).toFixed(1)} ${(hy + ux * 4).toFixed(1)}L${(hx + uy * 4).toFixed(1)} ${(hy - ux * 4).toFixed(1)}Z` }];
  });

  return (
    <div className="sa3-draw">
      <div className="sa-ed-bar">
        <span className="sa-3d-tools" role="group" aria-label="Drawing tool">{TOOLS.map((t) => <button key={t.key} type="button" className={`chip${tool === t.key ? " on" : ""}`} aria-pressed={tool === t.key} onClick={() => setTool(t.key)}>{t.name}</button>)}</span>
        <label>Plane <select value={plane.kind} onChange={(e) => setPlane({ kind: e.target.value as PlaneKind, at: plane.at })}>{PLANES.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}</select></label>
        <label>{spec.letter} (m) <input className="sa-num" style={{ width: "4.5rem" }} type="number" step={step / 1000} value={m3(plane.at)} onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) setPlane({ ...plane, at: v * 1000 }); }} /></label>
        {plane.kind === "floor" && lv.length > 1 && <label>Level <select value="" onChange={(e) => e.target.value !== "" && setPlane({ kind: "floor", at: Number(e.target.value) })}><option value="">Pick…</option>{lv.map((y) => <option key={y} value={y}>Y {m3(y)} m</option>)}</select></label>}
        <label>Grid <select value={step} onChange={(e) => setStep(Number(e.target.value))}>{STEPS.map((g) => <option key={g} value={g}>{g / 1000} m</option>)}</select></label>
      </div>
      {tool === "support" && <div className="sa-ed-bar"><label>Support <select value={supKind} onChange={(e) => setSupKind(e.target.value)}>{SUPPORT3.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}<option value="free">None (take it off)</option></select></label></div>}
      {tool === "load" && <div className="sa-ed-bar">
        <label>Along <select value={ldDir} onChange={(e) => setLdDir(e.target.value as Dir3)}>{(["X", "Y", "Z"] as const).map((d) => <option key={d} value={d}>global {d}{d === "Y" ? " (up)" : ""}</option>)}</select></label>
        <label>Value <input className="sa-num" style={{ width: "4.5rem" }} type="number" step="any" value={ldVal} onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) setLdVal(v); }} /> <span className="fine">kN on a node, kN/m on a member</span></label>
        <label>Case <select value={ldCase} onChange={(e) => setLdCase(e.target.value as LoadCase)}>{LOAD_CASES.map((k) => <option key={k} value={k}>{k}</option>)}</select></label>
      </div>}
      <div className="sa-ed-bar">
        {VIEWS.map((v) => <button key={v.key} type="button" className="chip" onClick={() => setView(v.v)}>{v.name}</button>)}
        <span className="sa-ed-zoom"><button type="button" className="chip" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.2, z / 1.25))}>−</button><button type="button" className="chip" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(10, z * 1.25))}>+</button><button type="button" className="chip" onClick={() => { setFit(frame(model)); setZoom(1); }}>Fit</button></span>
        <span className="sa-ed-hint">{tool === "turn" ? "Drag to turn the view." : tool === "node" ? "Tap the plane to place a node." : tool === "member" ? (from ? `From ${from}: tap the other end (Esc stops).` : "Tap a node or a grid point to start a member.") : tool === "move" ? "Drag a node on the plane." : tool === "support" ? "Tap a node to set its support." : tool === "load" ? "Tap a node for a force, or a member for a load along it." : "Tap a node or a member to remove it."} Drag the background to turn; pinch with two fingers to zoom.</span>
      </div>
      <div className={`sa-ed-box sa3-draw-box tool-${tool}`}>
        <svg ref={svg} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`3D drawing, working plane ${spec.name.toLowerCase()} ${m3(plane.at)} m, tool ${tool}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={(e) => { lift(e.pointerId); drag.current = null; }} onPointerLeave={() => setHover(null)}>
          <g className="sa-ed-grid">{grid.map((g, k) => { const a = toScreen(s, g.p), b = toScreen(s, g.q); return <path key={k} className={g.major ? "major" : undefined} d={`M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}`} />; })}</g>
          {members.map(({ b, A, B }) => {
            const flat = onPl(model.nodes.find((n) => n.id === b.a)!) && onPl(model.nodes.find((n) => n.id === b.b)!);
            return <g key={b.id} className={`sa3-draw-m${flat ? " on-plane" : ""}${loaded.has(b.id) ? " loaded" : ""}`}><line x1={A.x} y1={A.y} x2={B.x} y2={B.y} />{loaded.has(b.id) && <line className="ld" x1={A.x} y1={A.y} x2={B.x} y2={B.y} />}</g>;
          })}
          {arrows.map((a, k) => <g key={k} className="sa3-draw-load">{a.dot ? <circle cx={a.x} cy={a.y} r={7} /> : <><line x1={a.x0} y1={a.y0} x2={a.x} y2={a.y} /><path d={a.head} /></>}</g>)}
          {fp && hv && <line className="sa3-draw-rubber" x1={fp.x} y1={fp.y} x2={hv.x} y2={hv.y} />}
          {model.nodes.map((n) => { const q = P.get(n.id)!; return (
            <g key={n.id} className={`sa3-draw-n${onPl(n) ? " on-plane" : ""}${from === n.id ? " from" : ""}`}>
              {sup.has(n.id) ? <rect x={q.x - 4.5} y={q.y - 4.5} width={9} height={9} /> : <circle cx={q.x} cy={q.y} r={onPl(n) ? 4.5 : 3} />}
              <text x={q.x + 6} y={q.y - 6}>{n.id}</text>
            </g>); })}
          {hv && <g className="sa3-draw-cursor"><circle cx={hv.x} cy={hv.y} r={5} /><text x={hv.x + 8} y={hv.y + 14}>{m3(hover![0])}, {m3(hover![1])}, {m3(hover![2])}</text></g>}
          <g transform={`translate(34 ${H - 34})`} aria-hidden="true">
            {([[1, 0, 0, "X"], [0, 1, 0, "Y"], [0, 0, 1, "Z"]] as const).map(([x, y, z, l]) => { const V = s.V, u = V[0][0] * x + V[0][1] * y + V[0][2] * z, v = V[1][0] * x + V[1][1] * y + V[1][2] * z; return <g key={l}><line className="sa-3dv-axis" x1={0} y1={0} x2={u * 22} y2={-v * 22} /><text className="sa-3dv-lbl" x={u * 28 - 4} y={-v * 28 + 4}>{l}</text></g>; })}
          </g>
        </svg>
      </div>
    </div>
  );
}
