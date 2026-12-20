// v3.7.0 (SA-19): drawing on the canvas. Pure model edits used by components/SaEditCanvas.tsx, so they can be
// checked without a browser (scripts/sa-edit-check.ts). Coordinates in metres, X right, Y up.
import { DEFAULT_SECTION, nextMemberId, nextNodeId, removeNode, type LoadDir, type SupportKind, type ULoad, type UMLoad, type UModel } from "./ui";
import type { LoadCase } from "./combos";

/** Grid spacings offered on the canvas (m). */
export const GRID_STEPS = [0.1, 0.25, 0.5, 1, 2, 5] as const;
/** Snap a coordinate to the grid; round-off is cleaned to 6 decimals so 0.1 steps stay 0.3, not 0.30000000000000004. */
export const snap = (v: number, step: number) => (step > 0 ? +(Math.round(v / step) * step).toFixed(6) : +v.toFixed(6));

/** The node nearest (x, y) within tol metres, or null. */
export function nodeNear(m: UModel, x: number, y: number, tol: number): string | null {
  let best: string | null = null, bd = tol;
  for (const n of m.nodes) { const d = Math.hypot(n.x - x, n.y - y); if (d <= bd) { bd = d; best = n.id; } }
  return best;
}

/** Add a node at (x, y), or return the node already there (within 1 mm). */
export function addNodeAt(m: UModel, x: number, y: number): { m: UModel; id: string; added: boolean } {
  const at = nodeNear(m, x, y, 1e-3);
  if (at) return { m, id: at, added: false };
  const id = nextNodeId(m.nodes);
  return { m: { ...m, nodes: [...m.nodes, { id, x, y }] }, id, added: true };
}

/** Add a member from node a to node b. Its section copies the last member drawn (or the default section), and
 *  it gets no end releases. Refused when a = b, a node is missing, or the pair is already joined. */
export function addMemberBetween(m: UModel, a: string, b: string): { ok: true; m: UModel; id: string } | { ok: false; reason: string } {
  if (a === b) return { ok: false, reason: "A member needs two different nodes." };
  if (!m.nodes.some((n) => n.id === a) || !m.nodes.some((n) => n.id === b)) return { ok: false, reason: "Pick two nodes." };
  if (m.members.some((q) => (q.a === a && q.b === b) || (q.a === b && q.b === a))) return { ok: false, reason: `${a} and ${b} are already joined.` };
  const last = m.members[m.members.length - 1];
  const props = last ? { E: last.E, A: last.A, I: last.I, ...(last.g != null ? { g: last.g } : {}), ...(last.sec ? { sec: last.sec } : {}) } : { ...DEFAULT_SECTION };
  const id = nextMemberId(m.members, a, b);
  return { ok: true, m: { ...m, members: [...m.members, { id, a, b, ...props, ra: false, rb: false }] }, id };
}

/** Remove a member with its loads (its nodes stay). */
export const removeMember = (m: UModel, id: string): UModel =>
  ({ ...m, members: m.members.filter((b) => b.id !== id), mloads: m.mloads.filter((l) => l.member !== id) });

/** Remove the selection: a node takes its members, supports and loads with it. */
export const removeSel = (m: UModel, sel: { kind: "node" | "member"; id: string }): UModel =>
  (sel.kind === "node" ? removeNode(m, sel.id) : removeMember(m, sel.id));

/** Move a node. Refused (model unchanged) when another node already sits there. */
export function moveNode(m: UModel, id: string, x: number, y: number): UModel {
  if (m.nodes.some((n) => n.id !== id && Math.hypot(n.x - x, n.y - y) < 1e-3)) return m;
  return { ...m, nodes: m.nodes.map((n) => (n.id === id ? { ...n, x, y } : n)) };
}

export type Cam = { cx: number; cy: number; ppm: number }; // centre (m) and drawing units per metre
export const PPM_MIN = 4, PPM_MAX = 600;
/** Camera that fits every node in a w × h view with a margin (a 10 m square around the origin when empty). */
export function fitCam(m: UModel, w: number, h: number, margin = 70): Cam {
  if (!m.nodes.length) return { cx: 0, cy: 0, ppm: Math.min((w - 2 * margin) / 10, (h - 2 * margin) / 10) };
  const xs = m.nodes.map((n) => n.x), ys = m.nodes.map((n) => n.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const dx = Math.max(x1 - x0, 1), dy = Math.max(y1 - y0, 1);
  const ppm = Math.max(PPM_MIN, Math.min(PPM_MAX, (w - 2 * margin) / dx, (h - 2 * margin) / dy));
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, ppm };
}
/** Zoom by factor k about the point (px, py) in model metres, keeping that point fixed on screen. */
export function zoomAt(c: Cam, k: number, px: number, py: number): Cam {
  const ppm = Math.max(PPM_MIN, Math.min(PPM_MAX, c.ppm * k)), r = c.ppm / ppm;
  return { ppm, cx: px + (c.cx - px) * r, cy: py + (c.cy - py) * r };
}

/** v3.15.0 (SA-27): two-finger pinch. k = finger spread now / at the start; (mx, my) the model point that was under the
 *  midpoint of the fingers at the start; (dx, dy) how far that midpoint has moved, in drawing units (y down). The
 *  result zooms about that point and moves it with the fingers, so it stays under them (zoom limits apart). */
export function pinchCam(c0: Cam, k: number, mx: number, my: number, dx: number, dy: number): Cam {
  const z = zoomAt(c0, k, mx, my);
  return { ...z, cx: z.cx - dx / z.ppm, cy: z.cy + dy / z.ppm };
}

/** Undo history: past and future snapshots, at most `limit` kept. v3.14.0: generic, so the 3D editor uses it too. */
export type Hist<T = UModel> = { past: T[]; future: T[] };
export const HIST_LIMIT = 100;
export const remember = <T,>(h: Hist<T>, cur: T): Hist<T> => ({ past: [...h.past, cur].slice(-HIST_LIMIT), future: [] });
export function undo<T>(h: Hist<T>, cur: T): { h: Hist<T>; m: T } | null {
  if (!h.past.length) return null;
  return { h: { past: h.past.slice(0, -1), future: [cur, ...h.future] }, m: h.past[h.past.length - 1] };
}
export function redo<T>(h: Hist<T>, cur: T): { h: Hist<T>; m: T } | null {
  if (!h.future.length) return null;
  return { h: { past: [...h.past, cur], future: h.future.slice(1) }, m: h.future[0] };
}

// ---- v3.8.0 (SA-20): supports and loads placed on the canvas ----

/** Put a support of this kind on a node (replacing any support there), or take it off with null. */
export function setSupport(m: UModel, node: string, kind: SupportKind | null): UModel {
  if (!m.nodes.some((n) => n.id === node)) return m;
  const rest = m.supports.filter((s) => s.node !== node);
  return { ...m, supports: kind ? [...rest, { node, kind }] : rest };
}

/** Member length (m) and its start node, or null. */
function memberLine(m: UModel, id: string) {
  const b = m.members.find((q) => q.id === id), A = b && m.nodes.find((n) => n.id === b.a), B = b && m.nodes.find((n) => n.id === b.b);
  if (!A || !B) return null;
  const L = Math.hypot(B.x - A.x, B.y - A.y);
  return L > 1e-9 ? { A, B, L } : null;
}
/** Distance (m) from a member's start to the foot of the perpendicular from (x, y), kept on the member. */
export function along(m: UModel, member: string, x: number, y: number): number {
  const g = memberLine(m, member); if (!g) return 0;
  const t = ((x - g.A.x) * (g.B.x - g.A.x) + (y - g.A.y) * (g.B.y - g.A.y)) / (g.L * g.L);
  return Math.max(0, Math.min(1, t)) * g.L;
}
export const memberLength = (m: UModel, id: string) => memberLine(m, id)?.L ?? 0;

export type LoadSpec = {
  kind: "node" | "point" | "dist"; lc: LoadCase;
  Fx: number; Fy: number; Mz: number;                 // node load, kN and kN·m, by the axes
  dir: LoadDir; P: number;                            // point load on a member, kN
  w1: number; w2: number; partial: boolean; from: number; to: number; // distributed, kN/m; partial from/to in m
};
export const DEFAULT_LOAD: LoadSpec = { kind: "dist", lc: "D", Fx: 0, Fy: -10, Mz: 0, dir: "gY", P: -10, w1: -10, w2: -10, partial: false, from: 0, to: 1 };

let seq = 0;
const key = (p: string, m: UModel) => { let k: string; do k = `${p}${Date.now().toString(36).slice(-4)}${++seq}`; while (m.loads.some((l) => l.key === k) || m.mloads.some((l) => l.key === k)); return k; };
const lcOf = (lc: LoadCase) => (lc === "D" ? {} : { lc });

/** Add a load at a node. Refused when every component is zero. */
export function addNodeLoad(m: UModel, node: string, s: LoadSpec): { ok: true; m: UModel; key: string } | { ok: false; reason: string } {
  if (!m.nodes.some((n) => n.id === node)) return { ok: false, reason: "Tap a node." };
  if (!s.Fx && !s.Fy && !s.Mz) return { ok: false, reason: "Fx, Fy and Mz are all zero." };
  const l: ULoad = { key: key("L", m), node, Fx: s.Fx, Fy: s.Fy, Mz: s.Mz, ...lcOf(s.lc) };
  return { ok: true, m: { ...m, loads: [...m.loads, l] }, key: l.key };
}

/** Add a point load (at the tapped spot, `at` m from the start) or a distributed load on a member. A partial
 *  distributed load is clipped to the member; it is refused when nothing is left of it or when the load is zero. */
export function addMemberLoad(m: UModel, member: string, s: LoadSpec, at = 0): { ok: true; m: UModel; key: string } | { ok: false; reason: string } {
  const L = memberLength(m, member);
  if (!L) return { ok: false, reason: "Tap a member." };
  let l: UMLoad;
  if (s.kind === "point") {
    if (!s.P) return { ok: false, reason: "The point load is zero." };
    l = { key: key("W", m), member, kind: "point", dir: s.dir, P: s.P, at: +Math.max(0, Math.min(L, at)).toFixed(4), ...lcOf(s.lc) };
  } else {
    if (!s.w1 && !s.w2) return { ok: false, reason: "The distributed load is zero." };
    const from = s.partial ? Math.max(0, Math.min(L, s.from)) : 0, to = s.partial ? Math.max(0, Math.min(L, s.to)) : null;
    if (to != null && !(to > from)) return { ok: false, reason: `The load must start before it ends, inside the member's ${L.toFixed(2)} m.` };
    l = { key: key("W", m), member, kind: "dist", dir: s.dir, w1: s.w1, w2: s.w2, from, to: to != null && Math.abs(to - L) < 1e-9 ? null : to, ...lcOf(s.lc) };
  }
  return { ok: true, m: { ...m, mloads: [...m.mloads, l] }, key: l.key };
}
