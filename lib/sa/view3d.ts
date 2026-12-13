// v3.1.0 (SA-16): view maths for the 3D viewer, kept apart from React so scripts/sa-3d-check.ts can test it.
// A view is a yaw (turn about global Y) and a pitch (camera raised above the horizontal), in degrees.
// The view matrix rows are the screen right, screen up and depth (towards the viewer) directions in global axes.

export type View = { yaw: number; pitch: number };
export const VIEWS: { key: string; name: string; v: View }[] = [
  { key: "iso", name: "3D", v: { yaw: 45, pitch: (Math.atan(1 / Math.SQRT2) * 180) / Math.PI } },
  { key: "front", name: "Front (X-Y)", v: { yaw: 0, pitch: 0 } },
  { key: "top", name: "Plan (X-Z)", v: { yaw: 0, pitch: 90 } },
  { key: "side", name: "Side (Z-Y)", v: { yaw: -90, pitch: 0 } },
];

export function viewMatrix({ yaw, pitch }: View): number[][] {
  const a = (yaw * Math.PI) / 180, b = (pitch * Math.PI) / 180;
  const r = [Math.cos(a), 0, -Math.sin(a)], d0 = [Math.sin(a), 0, Math.cos(a)];
  const up = [-Math.sin(b) * d0[0], Math.cos(b), -Math.sin(b) * d0[2]];
  const d = [Math.cos(b) * d0[0], Math.sin(b), Math.cos(b) * d0[2]];
  return [r, up, d];
}

/** [screen right, screen up, depth] of a global point; larger depth is nearer the viewer. */
export const project = (V: number[][], p: number[]) => V.map((row) => row[0] * p[0] + row[1] * p[1] + row[2] * p[2]);

/** Clamp the pitch to ±90° and keep the yaw within ±180°. */
export function turn(v: View, dYaw: number, dPitch: number): View {
  let yaw = v.yaw + dYaw;
  while (yaw > 180) yaw -= 360;
  while (yaw < -180) yaw += 360;
  return { yaw, pitch: Math.max(-90, Math.min(90, v.pitch + dPitch)) };
}

/** Colour for a value t in [0, 1] from pale blue (small) through amber to red (largest). */
export function heat(t: number): string {
  const x = Math.max(0, Math.min(1, t));
  const h = 210 - 210 * x, l = 60 - 15 * x;
  return `hsl(${h.toFixed(0)} 75% ${l.toFixed(0)}%)`;
}
