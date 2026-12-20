// v3.9.0 (SA-21): editing helpers for the 3D editor (components/Sa3dEditor.tsx). Pure functions on an Sa3Model in the
// engine's units (N, mm, MPa); the editor shows site units (m, kN, kN/m, kN·m) and converts on each edit.
// Unit factors: 1 m = 1000 mm; 1 kN = 1000 N; 1 kN/m = 1 N/mm; 1 kN·m = 1e6 N·mm.
import { materialBy, sectionBy } from "./library";
import { member3Props } from "./design3d";
import type { Fix } from "./types";
import type { Sa3Member, Sa3MemberLoad, Sa3Model, Sa3Support } from "./frame3d";

export const DOFS3 = ["ux", "uy", "uz", "rx", "ry", "rz"] as const;
export type Dof3 = (typeof DOFS3)[number];

/** Section values for a 3D member from a library key. Steel from the steel tables (lib/sa/design3d.ts member3Props).
 *  RC rectangles b×h from gross dimensions: A = b·h, Iz = b·h³/12 (bending in the vertical plane, h upright),
 *  Iy = h·b³/12, J = β·h·b³ with β = 1/3 − 0.21·(b/h)·(1 − (b/h)⁴/12) (b ≤ h; Roark, St Venant torsion of a
 *  rectangle), E = 4,700√f′c (NSCP 2015 Sec. 419.2.2.1) and G = E / (2(1 + ν)), ν = 0.2. Gross, uncracked. */
export function sec3Props(key: string): Pick<Sa3Member, "E" | "G" | "A" | "Iy" | "Iz" | "J" | "sec" | "g"> | null {
  const st = member3Props(key);
  if (st) return { ...st, g: 77 }; // v3.12.0: γ for self-weight, NSCP 2015 Table 204-1
  const s = sectionBy(key), m = /^RC(\d+)x(\d+)-/.exec(key);
  if (!s || !m) return null;
  const b = +m[1], h = +m[2], lo = Math.min(b, h), hi = Math.max(b, h), r = lo / hi;
  const beta = 1 / 3 - 0.21 * r * (1 - r ** 4 / 12), E = materialBy(s.mat).E;
  return { E, G: E / 2.4, A: b * h, Iz: (b * h ** 3) / 12, Iy: (h * b ** 3) / 12, J: beta * hi * lo ** 3, sec: key, g: materialBy(s.mat).gamma };
}
export const DEFAULT_SEC3 = "W10x33";

/** "New 3D model": a 3.5 m W10×33 column fixed at the base with 10 kN of wind along +X at the top. Tip movement
 *  PL³/(3EIz) is checked in scripts/sa-3d-edit-check.ts. */
export const EMPTY3: Sa3Model = {
  nodes: [{ id: "N1", x: 0, y: 0, z: 0 }, { id: "N2", x: 0, y: 3500, z: 0 }],
  members: [{ id: "M1", a: "N1", b: "N2", ...sec3Props(DEFAULT_SEC3)! }],
  supports: [{ node: "N1", ux: true, uy: true, uz: true, rx: true, ry: true, rz: true }],
  loads: [{ node: "N2", Fx: 10000, lc: "W" }], memberLoads: [],
};

/** Next free id with a prefix: N1, N2, … */
export function nextId3(taken: Iterable<string>, prefix: string): string {
  const s = new Set(taken);
  for (let i = 1; ; i++) if (!s.has(`${prefix}${i}`)) return `${prefix}${i}`;
}

export function addNode3(m: Sa3Model, x: number, y: number, z: number): Sa3Model {
  return { ...m, nodes: [...m.nodes, { id: nextId3(m.nodes.map((n) => n.id), "N"), x, y, z }] };
}
/** Removes a node with its members, support, loads and the loads on those members. */
export function removeNode3(m: Sa3Model, id: string): Sa3Model {
  const gone = new Set(m.members.filter((b) => b.a === id || b.b === id).map((b) => b.id));
  return {
    nodes: m.nodes.filter((n) => n.id !== id), members: m.members.filter((b) => !gone.has(b.id)),
    supports: m.supports.filter((s) => s.node !== id), loads: m.loads.filter((l) => l.node !== id),
    memberLoads: (m.memberLoads ?? []).filter((l) => !gone.has(l.member)),
  };
}
/** Renames a node everywhere it is used. Refused (model unchanged) when the new id is empty or taken. */
export function renameNode3(m: Sa3Model, from: string, to: string): Sa3Model {
  if (!to || to === from || m.nodes.some((n) => n.id === to)) return m;
  const r = (x: string) => (x === from ? to : x);
  return {
    ...m, nodes: m.nodes.map((n) => ({ ...n, id: r(n.id) })), members: m.members.map((b) => ({ ...b, a: r(b.a), b: r(b.b) })),
    supports: m.supports.map((s) => ({ ...s, node: r(s.node) })), loads: m.loads.map((l) => ({ ...l, node: r(l.node) })),
  };
}

/** Adds a member a→b with the last member's section (or the default W10×33). Refused when a = b, a node is missing or
 *  the same pair is already joined. */
export function addMember3(m: Sa3Model, a: string, b: string): Sa3Model {
  if (a === b || !m.nodes.some((n) => n.id === a) || !m.nodes.some((n) => n.id === b)) return m;
  if (m.members.some((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a))) return m;
  const last = m.members[m.members.length - 1];
  const sec = last ? { E: last.E, G: last.G, A: last.A, Iy: last.Iy, Iz: last.Iz, J: last.J, ...(last.sec ? { sec: last.sec } : {}), ...(last.g ? { g: last.g } : {}) } : sec3Props(DEFAULT_SEC3)!;
  return { ...m, members: [...m.members, { id: nextId3(m.members.map((x) => x.id), "M"), a, b, ...sec }] };
}
export function removeMember3(m: Sa3Model, id: string): Sa3Model {
  // (loads on the member go with it)
  return { ...m, members: m.members.filter((b) => b.id !== id), memberLoads: (m.memberLoads ?? []).filter((l) => l.member !== id) };
}

/** Support presets. Fixed holds all six; pinned holds the three movements; roller holds Y only. */
export const SUPPORT3: { key: string; name: string; dofs: Dof3[] }[] = [
  { key: "fixed", name: "Fixed", dofs: ["ux", "uy", "uz", "rx", "ry", "rz"] },
  { key: "pinned", name: "Pinned", dofs: ["ux", "uy", "uz"] },
  { key: "roller", name: "Roller (holds Y)", dofs: ["uy"] },
];
export const supportKind3 = (s: Sa3Support | undefined): string => {
  if (!s) return "free";
  const held = DOFS3.filter((d) => s[d] === true), springs = DOFS3.some((d) => typeof s[d] === "number");
  if (springs) return "custom";
  return SUPPORT3.find((p) => p.dofs.length === held.length && p.dofs.every((d) => held.includes(d)))?.key ?? (held.length ? "custom" : "free");
};
/** Sets a preset at a node ("free" removes the support). */
export function setSupport3(m: Sa3Model, node: string, kind: string): Sa3Model {
  const rest = m.supports.filter((s) => s.node !== node), p = SUPPORT3.find((x) => x.key === kind);
  if (!p) return { ...m, supports: rest };
  return { ...m, supports: [...rest, { node, ...Object.fromEntries(p.dofs.map((d) => [d, true])) }] };
}
/** Holds or frees one movement at a node; a node with nothing held loses its support row. */
export function toggleDof3(m: Sa3Model, node: string, dof: Dof3, on: boolean): Sa3Model {
  const s = m.supports.find((x) => x.node === node) ?? { node }, next: Sa3Support = { ...s };
  if (on) next[dof] = true as Fix; else delete next[dof];
  const rest = m.supports.filter((x) => x.node !== node);
  return { ...m, supports: DOFS3.some((d) => next[d] != null) ? [...rest, next] : rest };
}

/** Things that would stop or spoil a solve, in plain words, for the editor to show before the results. */
export function problems3(m: Sa3Model): string[] {
  const out: string[] = [], P = new Map(m.nodes.map((n) => [n.id, n]));
  const dupe = (ids: string[]) => ids.filter((x, i) => ids.indexOf(x) !== i);
  for (const d of new Set(dupe(m.nodes.map((n) => n.id)))) out.push(`Two nodes are named ${d}.`);
  for (const d of new Set(dupe(m.members.map((b) => b.id)))) out.push(`Two members are named ${d}.`);
  for (const b of m.members) {
    const A = P.get(b.a), B = P.get(b.b);
    if (!A || !B) { out.push(`Member ${b.id} joins a node that doesn't exist.`); continue; }
    if (Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z) < 1) out.push(`Member ${b.id} has zero length.`);
  }
  if (!m.supports.length) out.push("The model has no supports.");
  if (!m.members.length) out.push("The model has no members.");
  return out;
}

/** v3.12.0 (SA-24): how the editor shows a member load. Uniform = whole member, no end values; partial = from/to or
 *  different end values; point = kind "point". */
export function loadType3(l: Sa3MemberLoad): "uniform" | "partial" | "point" {
  if (l.kind === "point") return "point";
  return l.from != null || l.to != null || l.wx2 != null || l.wy2 != null || l.wz2 != null ? "partial" : "uniform";
}
/** The one direction a partial or point load acts in (the first that is set; y when none). */
export function loadDir3(l: Sa3MemberLoad): "x" | "y" | "z" {
  const has = (k: "x" | "y" | "z") => (l.kind === "point" ? l[`P${k}`] != null : l[`w${k}`] != null || l[`w${k}2`] != null);
  return (["y", "x", "z"] as const).find(has) ?? "y";
}
/** A member's length in mm (0 when it or its nodes are missing). */
export function memberLen3(m: Sa3Model, id: string): number {
  const b = m.members.find((x) => x.id === id), A = b && m.nodes.find((n) => n.id === b.a), B = b && m.nodes.find((n) => n.id === b.b);
  return A && B ? Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z) : 0;
}
/** Plain words for a member load in site units, for the calc sheet and the workbook: its type, values and place. */
export function describeLoad3(l: Sa3MemberLoad, Lmm: number): { type: string; values: string; where: string } {
  const f = (v: number) => (Math.abs(v) < 5e-4 ? "0" : v.toFixed(2)), m = (mm: number) => (mm / 1000).toFixed(3);
  const ax = (k: string) => (l.axes === "global" ? k.toUpperCase() : k);
  const t = loadType3(l), d = loadDir3(l);
  if (t === "point") return { type: "Point", values: `P${ax(d)} ${f((l[`P${d}`] ?? 0) / 1000)} kN`, where: `at ${m(l.at ?? 0)}` };
  if (t === "uniform") return { type: "Uniform", values: (["x", "y", "z"] as const).flatMap((k) => (l[`w${k}`] ? [`w${ax(k)} ${f(l[`w${k}`]!)} kN/m`] : [])).join(", ") || "0", where: "whole length" };
  const w1 = l[`w${d}`] ?? 0, w2 = l[`w${d}2`] ?? w1;
  return { type: w1 === w2 ? "Partial" : "Varying", values: w1 === w2 ? `w${ax(d)} ${f(w1)} kN/m` : `w${ax(d)} ${f(w1)} → ${f(w2)} kN/m`, where: `${m(Math.max(0, l.from ?? 0))} to ${m(Math.min(Lmm, l.to ?? Lmm))}` };
}
