// v3.13.0 (SA-25): drawing on the 3D view. Pure maths and edits, no DOM, so scripts/sa-3d-draw-check.ts can test them.
// The view is orthographic (lib/sa/view3d.ts): a screen point is a line through the model along the view's depth
// direction. A tap is put on the working plane by intersecting that line with the plane: a floor (X-Z plane at a
// level Y) or a wall (X-Y plane at a Z, or Z-Y plane at an X). When the plane is seen edge-on the line runs along it
// and there is no single point, so the tap is refused and the person is asked to turn the view. Units: mm.
import type { Sa3Model } from "./frame3d";
import type { LoadCase } from "./combos";
import { nextId3 } from "./edit3d";

export type PlaneKind = "floor" | "wallZ" | "wallX";
/** A working plane: a floor at level Y = at, a wall at Z = at (the X-Y plane) or a wall at X = at (the Z-Y plane). */
export type Plane3 = { kind: PlaneKind; at: number };
export const PLANES: { key: PlaneKind; name: string; axis: 0 | 1 | 2; letter: "X" | "Y" | "Z" }[] = [
  { key: "floor", name: "Floor at level Y", axis: 1, letter: "Y" },
  { key: "wallZ", name: "Wall at Z (X-Y plane)", axis: 2, letter: "Z" },
  { key: "wallX", name: "Wall at X (Z-Y plane)", axis: 0, letter: "X" },
];
export const axisOf = (k: PlaneKind) => PLANES.find((p) => p.key === k)!.axis;

/** What the screen shows: view matrix rows [right, up, depth] (global unit vectors), the model point at the centre
 *  of the drawing, the scale in drawing units per mm, and the drawing's size. */
export type Screen = { V: number[][]; c: number[]; sc: number; W: number; H: number };

/** Drawing position of a model point. */
export function toScreen(s: Screen, p: number[]): { x: number; y: number; z: number } {
  const d = [p[0] - s.c[0], p[1] - s.c[1], p[2] - s.c[2]];
  const [u, v, z] = s.V.map((r) => r[0] * d[0] + r[1] * d[1] + r[2] * d[2]);
  return { x: s.W / 2 + u * s.sc, y: s.H / 2 - v * s.sc, z };
}

/** The model point on the plane under a drawing position, or null when the plane is seen nearly edge-on (the view's
 *  depth direction makes less than about 5° with the plane). */
export function pickOnPlane(s: Screen, x: number, y: number, plane: Plane3): number[] | null {
  const [r, up, dp] = s.V, u = (x - s.W / 2) / s.sc, v = (s.H / 2 - y) / s.sc, i = axisOf(plane.kind);
  const base = [0, 1, 2].map((k) => s.c[k] + u * r[k] + v * up[k]);
  if (Math.abs(dp[i]) < 0.09) return null;
  const t = (plane.at - base[i]) / dp[i];
  const p = base.map((b, k) => b + t * dp[k]);
  p[i] = plane.at;
  return p;
}

/** The two in-plane coordinates rounded to the grid (mm); the plane's own coordinate is exact. */
export function snapOnPlane(p: number[], plane: Plane3, step: number): number[] {
  const i = axisOf(plane.kind);
  return p.map((v, k) => (k === i ? plane.at : step > 0 ? Math.round(v / step) * step : v)).map((v) => (Math.abs(v) < 1e-9 ? 0 : +v.toFixed(6)));
}

/** The node drawn nearest a drawing position, within `tol` drawing units; the one in front when two overlap. */
export function nodeAtScreen(m: Sa3Model, s: Screen, x: number, y: number, tol = 12): string | null {
  let best: { id: string; d: number; z: number } | null = null;
  for (const n of m.nodes) {
    const q = toScreen(s, [n.x, n.y, n.z]), d = Math.hypot(q.x - x, q.y - y);
    if (d <= tol && (!best || d < best.d - 0.5 || (Math.abs(d - best.d) <= 0.5 && q.z > best.z))) best = { id: n.id, d, z: q.z };
  }
  return best?.id ?? null;
}

/** The member drawn nearest a drawing position, within `tol` drawing units of its line. */
export function memberAtScreen(m: Sa3Model, s: Screen, x: number, y: number, tol = 8): string | null {
  const P = new Map(m.nodes.map((n) => [n.id, toScreen(s, [n.x, n.y, n.z])]));
  let best: { id: string; d: number } | null = null;
  for (const b of m.members) {
    const A = P.get(b.a), B = P.get(b.b);
    if (!A || !B) continue;
    const dx = B.x - A.x, dy = B.y - A.y, L2 = dx * dx + dy * dy, t = L2 ? Math.max(0, Math.min(1, ((x - A.x) * dx + (y - A.y) * dy) / L2)) : 0;
    const d = Math.hypot(A.x + t * dx - x, A.y + t * dy - y);
    if (d <= tol && (!best || d < best.d)) best = { id: b.id, d };
  }
  return best?.id ?? null;
}

/** The node at a model point (within 1 mm), or a new one there. */
export function nodeAt3(m: Sa3Model, p: number[]): { m: Sa3Model; id: string; added: boolean } {
  const hit = m.nodes.find((n) => Math.hypot(n.x - p[0], n.y - p[1], n.z - p[2]) < 1);
  if (hit) return { m, id: hit.id, added: false };
  const id = nextId3(m.nodes.map((n) => n.id), "N");
  return { m: { ...m, nodes: [...m.nodes, { id, x: p[0], y: p[1], z: p[2] }] }, id, added: true };
}

/** Moves a node to a point; refused (model unchanged) when another node is already there. */
export function moveNode3(m: Sa3Model, id: string, p: number[]): Sa3Model {
  if (m.nodes.some((n) => n.id !== id && Math.hypot(n.x - p[0], n.y - p[1], n.z - p[2]) < 1)) return m;
  return { ...m, nodes: m.nodes.map((n) => (n.id === id ? { ...n, x: p[0], y: p[1], z: p[2] } : n)) };
}

/** Copies the floor at level y0 up by dy: its nodes, the members lying in it with their member loads, and (with
 *  `columns`) a column from each copied node down to the node it came from, with the section of an existing vertical
 *  member (or the last member). Nodes already at the new level are reused. Supports and node loads aren't copied. */
export function copyFloorUp(m: Sa3Model, y0: number, dy: number, columns = true): { m: Sa3Model; nodes: number; members: number } {
  const on = (y: number) => Math.abs(y - y0) < 1;
  const floor = m.nodes.filter((n) => on(n.y));
  if (!floor.length || !(Math.abs(dy) >= 1)) return { m, nodes: 0, members: 0 };
  let out = m;
  const map = new Map<string, string>();
  let added = 0;
  for (const n of floor) { const r = nodeAt3(out, [n.x, n.y + dy, n.z]); out = r.m; map.set(n.id, r.id); if (r.added) added++; }
  const P = new Map(m.nodes.map((n) => [n.id, n]));
  const vertical = m.members.find((b) => { const A = P.get(b.a), B = P.get(b.b); return A && B && Math.abs(A.x - B.x) < 1 && Math.abs(A.z - B.z) < 1 && Math.abs(A.y - B.y) >= 1; });
  const colSec = vertical ?? m.members[m.members.length - 1];
  const joined = (a: string, b: string) => out.members.some((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
  const members = [...out.members], loads = [...(out.memberLoads ?? [])];
  let made = 0;
  const take = (id0: string, a: string, b: string, src: (typeof m.members)[number] | undefined) => {
    if (!src || joined(a, b) || members.some((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a))) return null;
    const id = nextId3(members.map((x) => x.id), id0);
    const { id: _i, a: _a, b: _b, ...props } = src; void _i; void _a; void _b;
    members.push({ id, a, b, ...props }); made++;
    return id;
  };
  for (const b of m.members) {
    const A = P.get(b.a), B = P.get(b.b);
    if (!A || !B || !on(A.y) || !on(B.y)) continue;
    const id = take("M", map.get(b.a)!, map.get(b.b)!, b);
    if (id) for (const l of m.memberLoads ?? []) if (l.member === b.id) loads.push({ ...l, member: id });
  }
  if (columns && colSec) for (const n of floor) {
    const { ra: _ra, rb: _rb, ...sec } = colSec; void _ra; void _rb; // columns are continuous, not pinned
    take("C", n.id, map.get(n.id)!, { ...sec, id: "", a: "", b: "" });
  }
  return { m: { ...out, members, memberLoads: loads }, nodes: added, members: made };
}

/** The distinct floor levels (Y of the nodes, mm), lowest first, for the level picker. */
export const levels3 = (m: Sa3Model) => [...new Set(m.nodes.map((n) => Math.round(n.y)))].sort((a, b) => a - b);

// ---- v3.14.0 (SA-26): supports and loads placed by tapping on the 3D view ----

export type Dir3 = "X" | "Y" | "Z";
/** Adds a load where the user tapped: on a node, a force of `value` kN along the global direction; on a member, a
 *  uniform load of `value` kN/m along the global direction over its whole length. Units in the model: N and N/mm
 *  (1 kN/m = 1 N/mm). Refused (model unchanged) when the target is missing or the value is zero. */
export function tapLoad3(m: Sa3Model, at: { node: string } | { member: string }, dir: Dir3, value: number, lc: LoadCase): Sa3Model {
  if (!(Number.isFinite(value) && value !== 0)) return m;
  if ("node" in at) {
    if (!m.nodes.some((n) => n.id === at.node)) return m;
    return { ...m, loads: [...m.loads, { node: at.node, [`F${dir.toLowerCase()}`]: value * 1000, lc }] };
  }
  if (!m.members.some((b) => b.id === at.member)) return m;
  return { ...m, memberLoads: [...(m.memberLoads ?? []), { member: at.member, axes: "global", [`w${dir.toLowerCase()}`]: value, lc }] };
}
