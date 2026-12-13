// v2.21.0 (SA-08): steel checks for every member of a model over its LRFD combinations.
import type { Run } from "./combos";
import type { UModel } from "./ui";
import { checkRc, designBars, rcDemandOf, rcOf, type RcBars, type RcBarsFull, type RcCheck, type RcSection } from "./rc";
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
    const all = ok.map((r) => checkSteel(props, len, demandOf(r.combo.name, (r.res as Extract<typeof r.res, { ok: true }>).members[b.id])));
    const best = all.reduce((a, c) => (c.ratio > a.ratio ? c : a));
    return { id: b.id, secKey: b.sec, props, len, best, all };
  });
}

// v2.22.0 (SA-09): RC beam design for every member with an RC library rectangle.
export type RcDesign = { id: string; sec: RcSection; given: RcBars; bars: RcBarsFull; best: RcCheck; all: RcCheck[] };

/** null when no LRFD combination solved. Members without an RC rectangle are left out. */
export function rcChecks(m: UModel, runs: Run[]): RcDesign[] | null {
  const ok = runs.filter((r) => r.combo.method === "LRFD" && r.res.ok);
  if (!ok.length || ok.length !== runs.filter((r) => r.combo.method === "LRFD").length) return null;
  const out: RcDesign[] = [];
  for (const b of m.members) {
    const sec = rcOf(b.sec);
    if (!sec) continue;
    const dem = ok.map((r) => rcDemandOf(r.combo.name, (r.res as Extract<typeof r.res, { ok: true }>).members[b.id]));
    const given = b.rc ?? {}, bars = designBars(sec, given, dem);
    const all = dem.map((d) => checkRc(sec, bars, d)), best = all.reduce((a, c) => (c.ratio > a.ratio ? c : a));
    out.push({ id: b.id, sec, given, bars, best, all });
  }
  return out;
}
