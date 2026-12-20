// Editor model for the Structural Analysis page (SA-03), in site units: m, kN, kN/m, kN·m, MPa, mm², ×10⁶ mm⁴.
// toEngine() converts to the engine's N and mm. Examples are taken from the validation cases, so every example
// on the page is a model whose answer has been checked against closed form and numpy.
import { SA_CASES } from "./cases";
import type { SaModel, SaMemberLoad } from "./types";
import type { DesignOpts, Factors, LoadCase } from "./combos";
import type { SaPanels } from "./panels";
import { memberProps, sectionBy } from "./library";
import type { RcBars } from "./rc";
import type { ColBars } from "./rccol";

export type SupportKind = "fixed" | "pin" | "rollerY" | "rollerX";
export const SUPPORT_LABEL: Record<SupportKind, string> = {
  fixed: "Fixed", pin: "Pinned", rollerY: "Roller (holds Y)", rollerX: "Roller (holds X)",
};
export type LoadDir = "gY" | "gX" | "ly" | "lx";
export const DIR_LABEL: Record<LoadDir, string> = {
  gY: "Global Y (gravity)", gX: "Global X", ly: "Perpendicular to member", lx: "Along member",
};

export type UNode = { id: string; x: number; y: number };                       // m
export type UMember = { id: string; a: string; b: string; E: number; A: number; I: number; ra: boolean; rb: boolean; g?: number; sec?: string; // MPa, mm², ×10⁶ mm⁴, γ kN/m³, library key
  kx?: number; ly?: number; lb?: number; // steel checks (SA-08): K in the frame plane, out-of-plane and lateral-brace lengths in m (missing = member length)
  rc?: RcBars; // RC beam design (SA-09): bars and stirrups; missing values are designed
  rcRole?: "beam" | "column"; col?: ColBars }; // RC columns (SA-10): role (missing = by direction) and column bars
export type USupport = { node: string; kind: SupportKind };
export type ULoad = { key: string; node: string; Fx: number; Fy: number; Mz: number; lc?: LoadCase };   // kN, kN·m; lc load case (default D)
export type UMLoad =
  | { key: string; member: string; kind: "dist"; dir: LoadDir; w1: number; w2: number; from: number; to: number | null; lc?: LoadCase } // kN/m, m (to null = end)
  | { key: string; member: string; kind: "point"; dir: LoadDir; P: number; at: number; lc?: LoadCase };                                 // kN, m
export type UModel = { nodes: UNode[]; members: UMember[]; supports: USupport[]; loads: ULoad[]; mloads: UMLoad[]; selfWeight?: boolean; design?: DesignOpts;
  /** v3.15.0 (SA-27): second-order, modal and seismic panel settings, only in saved copies (lib/sa/panels.ts). */
  panels?: SaPanels };

export const DEFAULT_SECTION = { E: 200000, A: 5000, I: 100, g: 77 }; // steel, mid-size section (γ kN/m³)
export const DEFAULT_GAMMA = 77;

const SUP: Record<SupportKind, { ux?: true; uy?: true; rz?: true }> = {
  fixed: { ux: true, uy: true, rz: true }, pin: { ux: true, uy: true }, rollerY: { uy: true }, rollerX: { ux: true },
};

/** Engine model in N and mm. With `factors`, every load is multiplied by the factor of its load case (self-weight is D)
 *  and loads whose factor is 0 or missing are left out; without, all loads act at 1.0 (the sum of all cases). */
export function toEngine(m: UModel, factors?: Factors): SaModel {
  const fac = (lc?: LoadCase) => (factors ? factors[lc ?? "D"] ?? 0 : 1);
  const memberLoads: SaMemberLoad[] = m.mloads.filter((l) => fac(l.lc) !== 0).map((l) => {
    const k = fac(l.lc);
    const axes = l.dir === "gX" || l.dir === "gY" ? "global" : "local";
    const isX = l.dir === "gX" || l.dir === "lx";
    if (l.kind === "point") return { member: l.member, kind: "point", axes, at: l.at * 1000, ...(isX ? { Px: k * l.P * 1000 } : { Py: k * l.P * 1000 }) };
    return {
      member: l.member, kind: "dist", axes, from: l.from * 1000, ...(l.to == null ? {} : { to: l.to * 1000 }),
      ...(isX ? { wx1: k * l.w1, wx2: k * l.w2 } : { wy1: k * l.w1, wy2: k * l.w2 }),
    };
  });
  // Self-weight: γ (kN/m³) × A (m²) = kN/m = N/mm, downward, per metre of member length.
  if (m.selfWeight && fac("D")) for (const b of m.members) {
    const w = -fac("D") * (b.g ?? DEFAULT_GAMMA) * b.A * 1e-6;
    if (w) memberLoads.push({ member: b.id, kind: "dist", axes: "global", wy1: w, wy2: w });
  }
  return {
    nodes: m.nodes.map((n) => ({ id: n.id, x: n.x * 1000, y: n.y * 1000 })),
    members: m.members.map((b) => ({ id: b.id, a: b.a, b: b.b, E: b.E, A: b.A, I: b.I * 1e6, releaseA: b.ra, releaseB: b.rb })),
    supports: m.supports.map((s) => ({ node: s.node, ...SUP[s.kind] })),
    loads: m.loads.filter((l) => fac(l.lc) !== 0).map((l) => { const k = fac(l.lc); return { node: l.node, Fx: k * l.Fx * 1000, Fy: k * l.Fy * 1000, Mz: k * l.Mz * 1e6 }; }),
    memberLoads,
  };
}

/** Converts an engine model (N, mm) back to the editor (used for the examples). */
export function fromEngine(e: SaModel): UModel {
  let k = 0;
  const kind = (s: SaModel["supports"][number]): SupportKind | null =>
    s.ux === true && s.uy === true && s.rz === true ? "fixed" : s.ux === true && s.uy === true ? "pin" : s.uy === true ? "rollerY" : s.ux === true ? "rollerX" : null;
  return {
    nodes: e.nodes.map((n) => ({ id: n.id, x: +(n.x / 1000).toFixed(6), y: +(n.y / 1000).toFixed(6) })),
    members: e.members.map((b) => ({ id: b.id, a: b.a, b: b.b, E: b.E, A: b.A, I: b.I / 1e6, ra: !!b.releaseA, rb: !!b.releaseB, g: DEFAULT_GAMMA })),
    supports: e.supports.flatMap((s) => { const kd = kind(s); return kd ? [{ node: s.node, kind: kd }] : []; }),
    loads: e.loads.map((l) => ({ key: `L${++k}`, node: l.node, Fx: (l.Fx ?? 0) / 1000, Fy: (l.Fy ?? 0) / 1000, Mz: (l.Mz ?? 0) / 1e6 })),
    mloads: (e.memberLoads ?? []).map((l): UMLoad => {
      const g = l.axes === "global";
      if (l.kind === "point") {
        const isX = (l.Px ?? 0) !== 0;
        return { key: `W${++k}`, member: l.member, kind: "point", dir: g ? (isX ? "gX" : "gY") : isX ? "lx" : "ly", P: ((isX ? l.Px : l.Py) ?? 0) / 1000, at: l.at / 1000 };
      }
      const isX = (l.wx1 ?? 0) !== 0 || (l.wx2 ?? 0) !== 0;
      const w1 = (isX ? l.wx1 : l.wy1) ?? 0, w2 = (isX ? l.wx2 ?? l.wx1 : l.wy2 ?? l.wy1) ?? 0;
      return { key: `W${++k}`, member: l.member, kind: "dist", dir: g ? (isX ? "gX" : "gY") : isX ? "lx" : "ly", w1, w2, from: (l.from ?? 0) / 1000, to: l.to == null ? null : l.to / 1000 };
    }),
  };
}

export const EXAMPLES: { id: string; name: string }[] = [
  { id: "ss-point-member", name: "Simply supported beam, point load" },
  { id: "ss-partial-udl", name: "Simply supported beam, partial UDL" },
  { id: "propped-udl", name: "Propped cantilever, UDL" },
  { id: "two-span-udl", name: "Two-span continuous beam, UDL" },
  { id: "portal-sway", name: "Portal frame, sideways load" },
  { id: "three-pinned-portal", name: "Three-pinned portal, UDL" },
  { id: "inclined-gravity", name: "Sloping rafter, vertical load" },
  { id: "pinned-truss", name: "Two-bar truss" },
  { id: "portal-combos", name: "Portal frame, dead, live and wind (load combinations)" },
  { id: "rc-two-storey", name: "Two-storey RC frame (RC beam design)" },
];

/** A design-style example for SA-06: W sections, self-weight, and loads in three cases. */
function portalCombos(): UModel {
  const col = memberProps(sectionBy("W10x33")!), bm = memberProps(sectionBy("W12x35")!);
  return {
    nodes: [{ id: "A", x: 0, y: 0 }, { id: "B", x: 0, y: 4 }, { id: "C", x: 6, y: 4 }, { id: "D", x: 6, y: 0 }],
    members: [
      { id: "AB", a: "A", b: "B", ...col, ra: false, rb: false },
      { id: "BC", a: "B", b: "C", ...bm, ra: false, rb: false },
      { id: "DC", a: "D", b: "C", ...col, ra: false, rb: false },
    ],
    supports: [{ node: "A", kind: "fixed" }, { node: "D", kind: "fixed" }],
    loads: [{ key: "L1", node: "B", Fx: 12, Fy: 0, Mz: 0, lc: "W" }],
    mloads: [
      { key: "W1", member: "BC", kind: "dist", dir: "gY", w1: -15, w2: -15, from: 0, to: null },
      { key: "W2", member: "BC", kind: "dist", dir: "gY", w1: -9, w2: -9, from: 0, to: null, lc: "L" },
      { key: "W3", member: "BC", kind: "dist", dir: "ly", w1: 4, w2: 4, from: 0, to: null, lc: "W" },
    ],
    selfWeight: true,
  };
}

/** A two-storey RC frame for SA-09: RC rectangles, self-weight, dead, live, roof live and wind. */
function rcTwoStorey(): UModel {
  const col = memberProps(sectionBy("RC300x300-28")!), bm = memberProps(sectionBy("RC300x450-28")!);
  const M = (id: string, a: string, b: string, p: typeof col): UMember => ({ id, a, b, ...p, ra: false, rb: false });
  return {
    nodes: [{ id: "A", x: 0, y: 0 }, { id: "B", x: 0, y: 3.5 }, { id: "C", x: 6, y: 3.5 }, { id: "D", x: 6, y: 0 }, { id: "E", x: 0, y: 6.5 }, { id: "F", x: 6, y: 6.5 }],
    members: [M("AB", "A", "B", col), M("DC", "D", "C", col), M("BC", "B", "C", bm), M("BE", "B", "E", col), M("CF", "C", "F", col), M("EF", "E", "F", bm)],
    supports: [{ node: "A", kind: "fixed" }, { node: "D", kind: "fixed" }],
    loads: [{ key: "L1", node: "B", Fx: 15, Fy: 0, Mz: 0, lc: "W" }, { key: "L2", node: "E", Fx: 10, Fy: 0, Mz: 0, lc: "W" }],
    mloads: [
      { key: "W1", member: "BC", kind: "dist", dir: "gY", w1: -18, w2: -18, from: 0, to: null },
      { key: "W2", member: "BC", kind: "dist", dir: "gY", w1: -10, w2: -10, from: 0, to: null, lc: "L" },
      { key: "W3", member: "EF", kind: "dist", dir: "gY", w1: -9, w2: -9, from: 0, to: null },
      { key: "W4", member: "EF", kind: "dist", dir: "gY", w1: -3, w2: -3, from: 0, to: null, lc: "Lr" },
      { key: "W5", member: "BC", kind: "point", dir: "gY", P: -25, at: 2, lc: "L" },
    ],
    selfWeight: true,
  };
}

export function example(id: string): UModel {
  if (id === "portal-combos") return portalCombos();
  if (id === "rc-two-storey") return rcTwoStorey();
  const c = SA_CASES.find((x) => x.id === id) ?? SA_CASES[0];
  return fromEngine(c.model);
}

/** Next free node id: A … Z, then AA, AB … */
export function nextNodeId(nodes: UNode[]): string {
  const used = new Set(nodes.map((n) => n.id));
  for (let i = 0; ; i++) {
    let s = "", k = i;
    do { s = String.fromCharCode(65 + (k % 26)) + s; k = Math.floor(k / 26) - 1; } while (k >= 0);
    if (!used.has(s)) return s;
  }
}
export function nextMemberId(members: UMember[], a: string, b: string): string {
  const used = new Set(members.map((m) => m.id));
  if (!used.has(a + b)) return a + b;
  for (let i = 2; ; i++) if (!used.has(`${a}${b}${i}`)) return `${a}${b}${i}`;
}

/** Renames a node everywhere it is used. */
export function renameNode(m: UModel, from: string, to: string): UModel {
  const r = (s: string) => (s === from ? to : s);
  return {
    ...m,
    nodes: m.nodes.map((n) => (n.id === from ? { ...n, id: to } : n)),
    members: m.members.map((b) => ({ ...b, a: r(b.a), b: r(b.b) })),
    supports: m.supports.map((s) => ({ ...s, node: r(s.node) })),
    loads: m.loads.map((l) => ({ ...l, node: r(l.node) })),
    mloads: m.mloads,
  };
}

/** Removes a node with its members, supports and loads. */
export function removeNode(m: UModel, id: string): UModel {
  const gone = new Set(m.members.filter((b) => b.a === id || b.b === id).map((b) => b.id));
  return {
    ...m,
    nodes: m.nodes.filter((n) => n.id !== id),
    members: m.members.filter((b) => !gone.has(b.id)),
    supports: m.supports.filter((s) => s.node !== id),
    loads: m.loads.filter((l) => l.node !== id),
    mloads: m.mloads.filter((l) => !gone.has(l.member)),
  };
}
