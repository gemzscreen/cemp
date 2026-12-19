// v3.7.0 (SA-19): drawing on the canvas. Pure model edits used by components/SaEditCanvas.tsx, so they can be
// checked without a browser (scripts/sa-edit-check.ts). Coordinates in metres, X right, Y up.
import { DEFAULT_SECTION, nextMemberId, nextNodeId, removeNode, type UModel } from "./ui";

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

/** Undo history: past and future snapshots, at most `limit` kept. */
export type Hist = { past: UModel[]; future: UModel[] };
export const HIST_LIMIT = 100;
export const remember = (h: Hist, cur: UModel): Hist => ({ past: [...h.past, cur].slice(-HIST_LIMIT), future: [] });
export function undo(h: Hist, cur: UModel): { h: Hist; m: UModel } | null {
  if (!h.past.length) return null;
  return { h: { past: h.past.slice(0, -1), future: [cur, ...h.future] }, m: h.past[h.past.length - 1] };
}
export function redo(h: Hist, cur: UModel): { h: Hist; m: UModel } | null {
  if (!h.future.length) return null;
  return { h: { past: [...h.past, cur], future: h.future.slice(1) }, m: h.future[0] };
}
