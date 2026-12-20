// v3.15.0 (SA-27): the settings of the second-order, modal and seismic panels, kept with a 2D model so a save, a
// reload, a .json file or the draft on this device brings them back. They live in `UModel.panels`, which the editor
// strips from the model it edits (so they never become undo steps) and adds back when it saves. Everything read
// back is checked and kept in range, so an old or hand-edited file can't break the page.
import { IMPORTANCE, SOILS, SYSTEMS, defaultSeis, type SeisOpts, type Soil, type Source } from "./seismic";
import { IL_DEFAULT, parseILUi, type ILUi } from "./influence";

export type ModalUi = { open: boolean; sw: boolean | null; L: number; n: number };
export type SecondUi = { open: boolean; reduce: boolean; use: boolean };
export type SeisUi = { open: boolean; o: SeisOpts };
export type SaPanels = { second?: SecondUi; modal?: ModalUi; seis?: SeisUi; infl?: ILUi }; // infl: v3.19.0 (SA-36)

export const SECOND_DEFAULT: SecondUi = { open: false, reduce: true, use: false };
export const MODAL_DEFAULT: ModalUi = { open: false, sw: null, L: 0, n: 6 };
export const seisDefault = (): SeisUi => ({ open: false, o: defaultSeis({ selfWeight: true, factors: { D: 1, L: 0 } }) });

const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const clamp = (v: unknown, lo: number, hi: number, d: number) => (num(v) ? Math.max(lo, Math.min(hi, v)) : d);
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

export function parseSecond(v: unknown): SecondUi {
  const o = obj(v), d = SECOND_DEFAULT;
  return o ? { open: bool(o.open, d.open), reduce: bool(o.reduce, d.reduce), use: bool(o.use, d.use) } : { ...d };
}
export function parseModalUi(v: unknown): ModalUi {
  const o = obj(v), d = MODAL_DEFAULT;
  if (!o) return { ...d };
  return { open: bool(o.open, d.open), sw: typeof o.sw === "boolean" ? o.sw : null, L: clamp(o.L, 0, 1, d.L), n: Math.round(clamp(o.n, 1, 20, d.n)) };
}
export function parseSeisUi(v: unknown): SeisUi {
  const o = obj(v), d = seisDefault();
  if (!o) return d;
  const s = obj(o.o) ?? {}, m = obj(s.mass) ?? {}, f = obj(m.factors) ?? {};
  const sys = typeof s.sys === "string" && (s.sys === "custom" || SYSTEMS.some((x) => x.key === s.sys)) ? s.sys : d.o.sys;
  const opts: SeisOpts = {
    zone: s.zone === 2 ? 2 : 4,
    soil: SOILS.includes(s.soil as Soil) ? (s.soil as Soil) : d.o.soil,
    source: (["A", "B", "C"] as const).includes(s.source as Source) ? (s.source as Source) : d.o.source,
    km: clamp(s.km, 0, 200, d.o.km),
    imp: typeof s.imp === "string" && IMPORTANCE.some((x) => x.key === s.imp) ? s.imp : d.o.imp,
    sys, method: s.method === "B" ? "B" : "A",
    mass: { selfWeight: bool(m.selfWeight, d.o.mass.selfWeight), factors: { D: 1, L: clamp(f.L, 0, 1, 0) } },
    ...(sys === "custom" && num(s.R) && s.R >= 1 && s.R <= 20 ? { R: s.R } : {}),
    ...(sys === "custom" && num(s.Ct) && s.Ct > 0 && s.Ct <= 1 ? { Ct: s.Ct } : {}),
    ...(num(s.rho) && s.rho >= 1 && s.rho <= 1.5 ? { rho: s.rho } : {}),
  };
  return { open: bool(o.open, d.open), o: opts };
}
/** Reads saved panel settings; panels not saved come back as their defaults. */
export function parsePanels(v: unknown): Required<SaPanels> {
  const o = obj(v) ?? {};
  return { second: parseSecond(o.second), modal: parseModalUi(o.modal), seis: parseSeisUi(o.seis), infl: parseILUi(o.infl) };
}
/** What the editor saves: only the panels that differ from their defaults, so plain models stay as they were. */
export function panelsToSave(p: Required<SaPanels>): SaPanels | undefined {
  const out: SaPanels = {}, same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  if (!same(p.second, SECOND_DEFAULT)) out.second = p.second;
  if (!same(p.modal, MODAL_DEFAULT)) out.modal = p.modal;
  if (!same(p.seis, seisDefault())) out.seis = p.seis;
  if (!same(p.infl, IL_DEFAULT)) out.infl = p.infl;
  return Object.keys(out).length ? out : undefined;
}

// ---- v3.18.0 (SA-30): the 3D editor's modal and seismic panel settings, kept with a 3D model as `Sa3Model.seis` ----
/** orth (v3.23.0, SA-34): 0 none, or add 30 % of the forces along the other direction, with the same sign (1) or reversed (−1). */
export type Seis3Ui = { modal: boolean; open: boolean; o: SeisOpts; dir: "X" | "Z"; proc: "static" | "rsa"; frac: 0.9 | 1; orth?: 0 | 1 | -1 };
export const seis3Default = (selfWeight = false): Seis3Ui => ({ modal: false, open: false, o: defaultSeis({ selfWeight, factors: { D: 1, L: 0 } }), dir: "X", proc: "static", frac: 0.9 });
export function parseSeis3Ui(v: unknown): Seis3Ui {
  const o = obj(v), d = seis3Default();
  if (!o) return d;
  return { modal: bool(o.modal, false), ...parseSeisUi({ open: o.open, o: o.o }), dir: o.dir === "Z" ? "Z" : "X", proc: o.proc === "rsa" ? "rsa" : "static", frac: o.frac === 1 ? 1 : 0.9, ...(o.orth === 1 || o.orth === -1 ? { orth: o.orth } : {}) };
}
/** Only settings that differ from the defaults are saved. */
export const seis3ToSave = (u: Seis3Ui, selfWeight = false): Seis3Ui | undefined => (JSON.stringify(u) === JSON.stringify(seis3Default(selfWeight)) ? undefined : u);
