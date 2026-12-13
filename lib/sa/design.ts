// v2.21.0 (SA-08): steel checks for every member of a model over its LRFD combinations.
import type { Run } from "./combos";
import type { UModel } from "./ui";
import { checkColumn, designColumn, type ColBars, type ColBarsFull, type ColCheck, type ColDemand } from "./rccol";
import { checkRc, designBars, rcDemandOf, rcOf, type RcBars, type RcBarsFull, type RcCheck, type RcSection } from "./rc";
import { FY } from "@/lib/beam";
import { checkSteel, demandOf, freeEnds, steelProps, type Lengths, type SteelCheck, type SteelProps } from "./steel";

export type MemberDesign = {
  id: string; secKey?: string; props: SteelProps | null;
  len?: Lengths;
  /** Governing combination (highest ratio); `all` has one check per combination, in the order of the runs. */
  best?: SteelCheck; all: SteelCheck[];
};

/** Design lengths in mm from the editor's member settings (m; missing = the member length). */
export function lengthsOf(m: UModel, id: string, cantilever = false): Lengths | null {
  const b = m.members.find((x) => x.id === id), A = b && m.nodes.find((n) => n.id === b.a), B = b && m.nodes.find((n) => n.id === b.b);
  if (!b || !A || !B) return null;
  const L = Math.hypot(B.x - A.x, B.y - A.y) * 1000, Ly = b.ly ? b.ly * 1000 : L;
  return { L, kx: b.kx ?? 1, Ly, Lb: b.lb ? b.lb * 1000 : Ly, cantilever };
}

/** null when no LRFD combination solved (the page shows the solver's message instead). */
export function steelChecks(m: UModel, runs: Run[]): MemberDesign[] | null {
  const ok = runs.filter((r) => r.combo.method === "LRFD" && r.res.ok);
  if (!ok.length || ok.length !== runs.filter((r) => r.combo.method === "LRFD").length) return null;
  const free = freeEnds(m), grade = m.design?.wGrade ?? "A36";
  return m.members.map((b) => {
    const props = steelProps(b.sec, grade), len = lengthsOf(m, b.id, free.has(b.id)) ?? undefined;
    if (!props || !len) return { id: b.id, secKey: b.sec, props, len, all: [] };
    // v3.4.0: runs from the Direct Analysis Method (lib/sa/stability.ts) carry τb per member: K = 1 and Pe1 from 0.8τbEI
    const all = ok.map((r) => {
      const dam = (r as Run & { dam?: { tau: Record<string, number> } }).dam;
      return checkSteel(props, len, demandOf(r.combo.name, (r.res as Extract<typeof r.res, { ok: true }>).members[b.id]), dam ? { tau: dam.tau[b.id] ?? 1 } : undefined);
    });
    const best = all.reduce((a, c) => (c.ratio > a.ratio ? c : a));
    return { id: b.id, secKey: b.sec, props, len, best, all };
  });
}

// v2.22.0 (SA-09): RC beam design for every member with an RC library rectangle.
export type RcDesign = { id: string; sec: RcSection; given: RcBars; bars: RcBarsFull; best: RcCheck; all: RcCheck[]; depth?: MinDepth };

// v3.3.0: NSCP 2015 Table 409.3.1.1 (PDF p. 4-62), minimum depth of non-prestressed beams unless deflections are
// calculated (409.3.2): simply supported L/16, one end continuous L/18.5, both ends continuous L/21, cantilever L/8,
// times (0.4 + fy/700) when fy is not 420 MPa (409.3.1.1.1). An end counts as continuous only where another beam
// carries on past the node; a beam that only frames into a column is taken as a discontinuous end (safe side).
export type MinDepth = { cond: "simple" | "one" | "both" | "cantilever"; L: number; div: number; fyMod: number; hmin: number; ok: boolean };
export function minDepth(m: UModel, id: string, h: number, fy: number = FY): MinDepth | null {
  const b = m.members.find((x) => x.id === id), A = b && m.nodes.find((n) => n.id === b.a), B = b && m.nodes.find((n) => n.id === b.b);
  if (!b || !A || !B) return null;
  const L = Math.hypot(B.x - A.x, B.y - A.y) * 1000;
  const fyMod = fy === 420 ? 1 : 0.4 + fy / 700;
  const cont = (node: string, end: "a" | "b") => {
    const pin = end === "a" ? b.ra : b.rb;
    return !pin && m.members.some((o) => o.id !== id && (o.a === node || o.b === node) && rcRole(m, o.id) === "beam" && !(o.a === node ? o.ra : o.rb));
  };
  const cond: MinDepth["cond"] = freeEnds(m).has(id) ? "cantilever" : cont(b.a, "a") && cont(b.b, "b") ? "both" : cont(b.a, "a") || cont(b.b, "b") ? "one" : "simple";
  const div = { simple: 16, one: 18.5, both: 21, cantilever: 8 }[cond], hmin = (L / div) * fyMod;
  return { cond, L, div, fyMod, hmin, ok: h >= hmin - 1e-6 };
}
const condText = { simple: "simply supported", one: "one end continuous", both: "both ends continuous", cantilever: "cantilever" };
export function minDepthNote(d: MinDepth, h: number): string {
  return `Minimum depth (Table 409.3.1.1, ${condText[d.cond]}): h,min = L/${d.div}${d.fyMod !== 1 ? ` × (0.4 + fy/700 = ${d.fyMod.toFixed(3)})` : ""} = ${d.L.toFixed(0)}/${d.div}${d.fyMod !== 1 ? ` × ${d.fyMod.toFixed(3)}` : ""} = ${d.hmin.toFixed(0)} mm; h = ${h} mm${d.ok ? " OK" : ""}.`;
}

/** null when no LRFD combination solved. Members without an RC rectangle are left out. */
export function rcChecks(m: UModel, runs: Run[]): RcDesign[] | null {
  const ok = runs.filter((r) => r.combo.method === "LRFD" && r.res.ok);
  if (!ok.length || ok.length !== runs.filter((r) => r.combo.method === "LRFD").length) return null;
  const out: RcDesign[] = [];
  for (const b of m.members) {
    const sec = rcOf(b.sec);
    if (!sec || rcRole(m, b.id) !== "beam") continue;
    const dem = ok.map((r) => rcDemandOf(r.combo.name, (r.res as Extract<typeof r.res, { ok: true }>).members[b.id]));
    const given = b.rc ?? {}, bars = designBars(sec, given, dem);
    const depth = minDepth(m, b.id, sec.h) ?? undefined;
    const all = dem.map((d) => {
      const c = checkRc(sec, bars, d);
      if (!depth) return c;
      const steps = [...c.steps, minDepthNote(depth, sec.h)];
      const warn = depth.ok ? c.warn : [...c.warn, `Depth ${sec.h} mm is less than the Table 409.3.1.1 minimum of ${depth.hmin.toFixed(0)} mm (${condText[depth.cond]}, L = ${(depth.L / 1000).toFixed(2)} m). Deflections must be calculated (409.3.2) or the beam made deeper. This app does not calculate them.`];
      return { ...c, steps, warn };
    }), best = all.reduce((a, c) => (c.ratio > a.ratio ? c : a));
    out.push({ id: b.id, sec, given, bars, best, all, depth });
  }
  return out;
}

// v2.23.0 (SA-10): RC columns. A member is designed as a column when its role says so, or by default when it is
// closer to vertical than to horizontal.
export function rcRole(m: UModel, id: string): "beam" | "column" {
  const b = m.members.find((x) => x.id === id)!;
  if (b.rcRole) return b.rcRole;
  const A = m.nodes.find((n) => n.id === b.a), B = m.nodes.find((n) => n.id === b.b);
  return A && B && Math.abs(B.y - A.y) > Math.abs(B.x - A.x) ? "column" : "beam";
}

export type ColDesign = { id: string; sec: RcSection; given: ColBars; bars: ColBarsFull; kLu: number; k: number; best: ColCheck; all: ColCheck[]; dem: ColDemand[] };

export function colDemandOf(combo: string, mf: Extract<Run["res"], { ok: true }>["members"][string], second = false): ColDemand {
  const d = demandOf(combo, mf);
  return { combo, Pu: d.Nc, Pt: d.Nt, Nmax: mf.diagram.max.N[1], Ma: d.Ma, Mb: d.Mb, Mmax: d.M, V: d.V, transverse: d.transverse, ...(second ? { second } : {}) };
}

/** second: the runs are second order (SA-11), so the column check leaves out the sway warning. */
export function colChecks(m: UModel, runs: Run[], second = false): ColDesign[] | null {
  const ok = runs.filter((r) => r.combo.method === "LRFD" && r.res.ok);
  if (!ok.length || ok.length !== runs.filter((r) => r.combo.method === "LRFD").length) return null;
  const out: ColDesign[] = [];
  for (const b of m.members) {
    const sec = rcOf(b.sec);
    if (!sec || rcRole(m, b.id) !== "column") continue;
    const len = lengthsOf(m, b.id)!, k = b.kx ?? 1, kLu = k * len.L;
    const dem = ok.map((r) => colDemandOf(r.combo.name, (r.res as Extract<typeof r.res, { ok: true }>).members[b.id], second));
    const given = b.col ?? {}, bars = designColumn(sec, given, dem, kLu);
    const all = dem.map((d) => checkColumn(sec, bars, d, kLu)), best = all.reduce((a, c) => (c.ratio > a.ratio ? c : a));
    out.push({ id: b.id, sec, given, bars, kLu, k, best, all, dem });
  }
  return out;
}
