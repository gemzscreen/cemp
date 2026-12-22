"use client";
// v2.16.0 Structural Analysis page (SA-03): edit a 2D frame in tables, see it drawn, and read reactions,
// displacements and N/V/M diagrams. The engine (lib/sa) runs in the browser on every change.
import { useEffect, useMemo, useRef, useState } from "react";
import { analyse, type SaOk, type SaResult } from "@/lib/sa";
import SaSteps from "@/components/SaSteps";
import FrameSvg, { type View } from "@/components/SaFrameSvg";
import SaCalcSheet from "@/components/SaCalcSheet";
import SaSteelChecks from "@/components/SaSteelChecks";
import { colChecks, rcChecks } from "@/lib/sa/design";
import { rcOf } from "@/lib/sa/rc";
import SaRcChecks from "@/components/SaRcChecks";
import SaRcColumns from "@/components/SaRcColumns";
import SaSecondOrder from "@/components/SaSecondOrder";
import SaModal from "@/components/SaModal";
import { MODAL_DEFAULT, SECOND_DEFAULT, panelsToSave, parsePanels, seisDefault, type ModalUi, type SecondUi, type SeisUi } from "@/lib/sa/panels";
import { modalOf } from "@/lib/sa/modal";
import SaSeismic from "@/components/SaSeismic";
import SaInfluence from "@/components/SaInfluence";
import { IL_DEFAULT, ilOf, type ILUi } from "@/lib/sa/influence";
import { driftOf, seismic, withSeismic } from "@/lib/sa/seismic";
import { solveSecond } from "@/lib/sa/second";
import { steelChecksDam } from "@/lib/sa/stability";
import { steelProps } from "@/lib/sa/steel";
import { buildSaWorkbook } from "@/lib/sa/xlsx";
import { APP_VERSION } from "@/lib/modules";
import OfflineButton from "@/components/OfflineButton";
import SaRibbon, { type RibbonGroup } from "@/components/SaRibbon";
import SaEditCanvas, { type DrawTool } from "@/components/SaEditCanvas";
import { redo, remember, removeSel, undo, type Hist } from "@/lib/sa/edit";
import { materialsUsed, sectionsUsed } from "@/lib/sa/inventory";
import { GROUPS, LIBRARY, memberProps, sectionBy, selfWeight } from "@/lib/sa/library";
import {
  CASE_LABEL, DEFAULT_DESIGN, LOAD_CASES, comboText, combosFor, crackedFor, envelope, evOf, presentCases, rhoOf, solveCombos,
  type Env, type LoadCase,
} from "@/lib/sa/combos";
import {
  cloudDelete, cloudList, cloudSave, deviceDelete, deviceList, deviceSave, draftLoad, draftSave, fromFile, toFile, type SavedModel,
} from "@/lib/sa/store";
import {
  DEFAULT_SECTION, DIR_LABEL, EXAMPLES, SUPPORT_LABEL, example, nextMemberId, nextNodeId, removeNode, renameNode, toEngine,
  type LoadDir, type SupportKind, type UMLoad, type UModel,
} from "@/lib/sa/ui";

export type { View };
type Tab = "nodes" | "members" | "materials" | "sections" | "supports" | "loads";
const TABS: Tab[] = ["nodes", "members", "materials", "sections", "supports", "loads"];
type Sel = { kind: "node" | "member"; id: string } | null;

const f = (x: number, d = 2) => (Number.isFinite(x) ? (Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toFixed(d) : "–");
const kN = (n: number) => n / 1000, kNm = (n: number) => n / 1e6;
let keySeq = 100;
const newKey = (p: string) => `${p}${++keySeq}`;

/** Number input that lets the user type freely ("-", "1.", "") and reports a number on every valid edit. */
function Num({ v, set, step, w }: { v: number; set: (n: number) => void; step?: string; w?: string }) {
  const [t, setT] = useState(String(v));
  useEffect(() => { if (Number(t) !== v) setT(Number.isFinite(v) ? String(v) : ""); }, [v]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <input className="sa-num" style={w ? { width: w } : undefined} inputMode="decimal" type="text" value={t} step={step}
      onChange={(e) => { setT(e.target.value); const n = Number(e.target.value); if (e.target.value.trim() !== "" && Number.isFinite(n)) set(n); }} />
  );
}


export default function FrameAnalyzer({ start = "portal-sway", startView = "M", restore = true, startShow }: { start?: string; startView?: View; restore?: boolean; startShow?: string } = {}) {
  const [model, setModel] = useState<UModel>(() => example(start));
  const [exId, setExId] = useState(start);
  const [view, setView] = useState<View>(startView);
  const [tab, setTab] = useState<Tab>("nodes");
  const [sel, setSel] = useState<Sel>(null);
  const [name, setName] = useState("");
  const [current, setCurrent] = useState<{ id: string; name: string; where: "device" | "account" } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [openList, setOpenList] = useState<SavedModel[] | null>(null);
  const [cloudNote, setCloudNote] = useState<string | null>(null);
  const [showSteps, setShowSteps] = useState(false);
  const [panel, setPanel] = useState(true); // v3.6.0: Model data panel beside the drawing
  // v3.7.0 (SA-19): drawing tools, undo history and the cursor position for the status bar
  const [tool, setTool] = useState<"select" | DrawTool>("select");
  const [hist, setHist] = useState<Hist>({ past: [], future: [] });
  const [cursor, setCursorPos] = useState<{ p: { x: number; y: number } | null; ppm: number }>({ p: null, ppm: 0 });
  const [fitKey, setFitKey] = useState(0);
  const stepsRef = useRef<HTMLElement>(null);
  const [printing, setPrinting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState<string>(startShow ?? (start === "portal-combos" ? "env:LRFD" : "all"));
  const [ready, setReady] = useState(!restore);
  // v2.24.0-v2.26.0 panels (second order, modal, seismic). v3.15.0 (SA-27): their settings are saved with the model
  // (UModel.panels): takePanels reads them from a model being opened and strips them, withPanels adds them on save.
  const [so, setSo] = useState<SecondUi>(SECOND_DEFAULT);
  const [mo, setMo] = useState<ModalUi>(MODAL_DEFAULT);
  const [eq, setEq] = useState<SeisUi>(seisDefault);
  const [il, setIl] = useState<ILUi>(IL_DEFAULT); // v3.19.0 (SA-36): influence line settings, saved the same way
  const takePanels = (m: UModel): UModel => { const p = parsePanels(m.panels); setSo(p.second); setMo(p.modal); setEq(p.seis); setIl(p.infl); const { panels: _p, ...rest } = m; void _p; return rest; };
  const withPanels = (m: UModel): UModel => { const p = panelsToSave({ second: so, modal: mo, seis: eq, infl: il }); return p ? { ...m, panels: p } : m; };

  // Bring back the last model from this device (after mount, so the server render and the first client render match).
  useEffect(() => {
    if (!restore) return;
    const d = draftLoad();
    if (d) { setModel(takePanels(d.model)); setName(d.name); setExId(""); }
    setReady(true);
  }, [restore]);
  // Keep the model as a draft on this device so a reload or going offline never loses it.
  useEffect(() => {
    if (!ready || !restore) return;
    const t = setTimeout(() => draftSave(name, withPanels(model)), 400);
    return () => clearTimeout(t);
  }, [model, name, ready, restore, so, mo, eq, il]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    const nm = name.trim() || "Untitled frame";
    setName(nm);
    const sameRecord = current && current.name === nm ? current : null;
    const res = await cloudSave(nm, withPanels(model), sameRecord?.where === "account" ? sameRecord.id : undefined);
    if (res.ok) { setCurrent({ id: res.data.id, name: nm, where: "account" }); setMsg(`Saved "${nm}" to your account.`); return; }
    const rec = deviceSave(nm, withPanels(model), sameRecord?.where === "device" ? sameRecord.id : undefined);
    setCurrent({ id: rec.id, name: nm, where: "device" });
    setMsg(`Saved "${nm}" on this device. ${res.reason}`);
  };
  const showOpen = async () => {
    if (openList) { setOpenList(null); return; }
    const dev = deviceList();
    setOpenList(dev); setCloudNote("Checking your account…");
    const c = await cloudList();
    if (c.ok) { setOpenList([...c.data, ...dev]); setCloudNote(null); } else setCloudNote(c.reason);
  };
  const openModel = (m: SavedModel) => {
    pushHist(true); setFitKey((k) => k + 1); setModel(takePanels(m.model)); setName(m.name); setCurrent({ id: m.id, name: m.name, where: m.where }); setExId(""); setSel(null); setOpenList(null);
    setMsg(`Opened "${m.name}".`);
  };
  const removeSaved = async (m: SavedModel) => {
    if (!window.confirm(`Delete "${m.name}" from ${m.where === "account" ? "your account" : "this device"}? This can't be undone.`)) return;
    if (m.where === "device") deviceDelete(m.id);
    else { const r = await cloudDelete(m.id); if (!r.ok) { setMsg(r.reason); return; } }
    setOpenList((l) => l?.filter((x) => !(x.id === m.id && x.where === m.where)) ?? null);
    if (current?.id === m.id) setCurrent(null);
  };
  const download = () => {
    const nm = name.trim() || "frame";
    const url = URL.createObjectURL(toFile(nm, withPanels(model)));
    const a = document.createElement("a");
    a.href = url; a.download = `${nm.replace(/[^\w\- ]+/g, "").trim() || "frame"}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const upload = async (f: File | undefined) => {
    if (!f) return;
    const r = await fromFile(f);
    if (!r) { setMsg("That file isn't a CEMP frame model."); return; }
    pushHist(true); setFitKey((k) => k + 1); setModel(takePanels(r.model)); setName(r.name); setCurrent(null); setExId(""); setSel(null); setMsg(`Opened "${r.name}" from the file. Save to keep it here.`);
  };

  // ---- what to show: all loads together, one load case, one combination, or an envelope ----
  const design = model.design ?? DEFAULT_DESIGN;
  const cases = useMemo(() => presentCases(model), [model]);
  const combos = useMemo(() => combosFor(model, design), [model, design]);
  const showKey = show === "all" || (show.startsWith("case:") && cases.has(show.slice(5) as LoadCase))
    || (show.startsWith("combo:") && combos.some((c) => c.id === show.slice(6))) || (show.startsWith("env:") && combos.some((c) => c.method === show.slice(4)))
    ? show : "all";
  const envMethod = showKey.startsWith("env:") ? showKey.slice(4) : null;
  const factors = useMemo(() => (showKey.startsWith("case:") ? { [showKey.slice(5)]: 1 } : showKey.startsWith("combo:") ? combos.find((c) => c.id === showKey.slice(6))?.f : undefined), [showKey, combos]);
  const showLabel = showKey === "all" ? "" : showKey.startsWith("case:") ? `Load case ${CASE_LABEL[showKey.slice(5) as LoadCase]}`
    : envMethod ? `${envMethod} envelope` : (() => { const c = combos.find((x) => x.id === showKey.slice(6)); return c ? `${c.name}: ${comboText(c, cases)}` : ""; })();
  // v3.5.1: a combination or load case with E is shown with cracked RC stiffness (NSCP 208.6.2), the same model the
  // envelope, the design checks and the Excel export use; before, picking one combination showed uncracked results.
  const cracked = useMemo(() => crackedFor(model), [model]);
  const crackedShown = !!cracked && !!factors?.E;
  const engineModel = useMemo(() => toEngine(crackedShown && cracked ? cracked : model, factors), [model, factors, cracked, crackedShown]);
  const plainModel = useMemo(() => toEngine(model, factors), [model, factors]);
  const ilRes = useMemo(() => ilOf(plainModel, il), [plainModel, il]); // shown on the page, the calc sheet and in Excel
  const envRes = useMemo(() => {
    if (!envMethod) return null;
    const runs = solveCombos(model, combos.filter((c) => c.method === envMethod));
    const bad = runs.find((r) => !r.res.ok);
    return { env: envelope(runs), fail: bad && !bad.res.ok ? `${bad.combo.name}: ${bad.res.reason}` : null };
  }, [model, combos, envMethod]);
  const env: Env | null = envRes?.env && !envRes.fail ? envRes.env : null;
  const single: SaResult = useMemo(() => analyse(engineModel), [engineModel]);
  const result: SaResult = envRes?.fail ? { ok: false, code: "mechanism", reason: envRes.fail } : single;
  const ok: SaOk | null = result.ok ? result : null;
  const shownView: View = ok ? (env && view === "defl" ? "M" : view) : "model";
  // ---- steel checks (SA-08): every LRFD combination, only when a member has a steel library section ----
  // ---- RC beam design (SA-09): members with an RC rectangle ----
  const hasSteel = model.members.some((b) => steelProps(b.sec)), hasRc = model.members.some((b) => rcOf(b.sec));
  const lrfdRuns = useMemo(() => (hasSteel || hasRc ? solveCombos(model, combos.filter((c) => c.method === "LRFD")) : null), [model, combos, hasSteel, hasRc]);
  // v2.24.0 (SA-11): second-order (P-Δ) runs and buckling, worked out only while that panel is switched on.
  const lrfdCombos = useMemo(() => combos.filter((c) => c.method === "LRFD"), [combos]);
  const secondRuns = useMemo(() => (so.open && lrfdCombos.length ? solveSecond(model, lrfdCombos, so.reduce) : null), [so.open, so.reduce, model, lrfdCombos]);
  const modalRes = useMemo(() => (mo.open ? modalOf(model, { selfWeight: mo.sw ?? !!model.selfWeight, factors: { D: 1, L: mo.L } }, mo.n) : null), [mo, model]);
  const seisRes = useMemo(() => (eq.open ? seismic(model, eq.o) : null), [eq, model]);
  const driftRes = useMemo(() => { if (!seisRes?.ok) return null; const d = driftOf(model, seisRes); return d.ok ? d.rows : null; }, [seisRes, model]);
  const seisApplied = !!seisRes?.ok && seisRes.loads.length > 0 && seisRes.loads.every((l) => model.loads.some((x) => x.key === l.key && x.lc === "E" && Math.abs(x.Fx - l.Fx) < 1e-6)) && model.loads.filter((x) => x.key.startsWith("eq-")).length === seisRes.loads.length;
  const useSecond = so.use && !!secondRuns;
  const designRuns = useSecond ? secondRuns : lrfdRuns;
  // v3.4.0 (SE audit items 35, 66, 67, 106): steel is always checked with forces from the Direct Analysis Method (NSCP A-7)
  const damSteel = useMemo(() => (hasSteel && lrfdCombos.length ? steelChecksDam(model, lrfdCombos) : null), [model, lrfdCombos, hasSteel]);
  const steel = damSteel?.checks ?? null;
  const rc = useMemo(() => (hasRc && designRuns ? rcChecks(model, designRuns) : null), [model, designRuns, hasRc]);
  const setRole = (id: string, role: "beam" | "column") => upd((m) => ({ ...m, members: m.members.map((b) => (b.id === id ? { ...b, rcRole: role } : b)) }));
  const cols = useMemo(() => (hasRc && designRuns ? colChecks(model, designRuns, useSecond) : null), [model, designRuns, hasRc, useSecond]);

  const nodeAt = (id: string) => model.nodes.find((n) => n.id === id);

  // ---- print and Excel (SA-07) ----
  const longDate = () => new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(false);
    window.addEventListener("afterprint", done);
    const t = setTimeout(() => window.print(), 150); // let the sheet render first
    return () => { clearTimeout(t); window.removeEventListener("afterprint", done); };
  }, [printing]);
  const exportXlsx = async () => {
    if (!ok) return;
    setBusy(true);
    try {
      const ExcelJS = (await import("exceljs")).default;
      const caseRes = Object.fromEntries([...cases].flatMap((k) => { const r = analyse(toEngine(model, { [k]: 1 })); return r.ok ? [[k, r]] : []; }));
      // v3.5.1: combinations with E use cracked RC (as on the page), so their reactions sum the cracked case reactions.
      const caseResCracked = cracked && combos.some((c) => c.f.E) ? Object.fromEntries([...cases].flatMap((k) => { const r = analyse(toEngine(cracked, { [k]: 1 })); return r.ok ? [[k, r]] : []; })) : undefined;
      const comboRes = Object.fromEntries(solveCombos(model, combos).flatMap((r) => (r.res.ok ? [[r.combo.id, r.res]] : [])));
      const nm = name.trim() || "Untitled frame";
      const buf = await buildSaWorkbook({
        name: nm, date: longDate(), version: APP_VERSION, model, cases, caseRes, caseResCracked, combos, comboRes,
        shown: { label: env ? `${envMethod} envelope` : showLabel || "All loads together, unfactored", res: env ? null : ok, env },
        infl: ilRes?.il.ok ? { label: ilRes.label, comp: ilRes.comp, il: ilRes.il, P: il.P, w: il.w } : undefined,
      }, ExcelJS);
      const url = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      const a = document.createElement("a");
      a.href = url; a.download = `${nm.replace(/[^\w\- ]+/g, "").trim() || "frame"} analysis.xlsx`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setMsg("The Excel file couldn't be made here. If you're offline, open the page once online and try again.");
    } finally { setBusy(false); }
  };

  // ---- edits ----
  // Every edit goes through the undo history. Typing in a table cell is grouped: edits less than 0.7 s apart are one
  // undo step. Canvas edits, examples, opening and New model are always a step of their own.
  const modelRef = useRef(model); modelRef.current = model;
  const lastPush = useRef(0);
  const pushHist = (force = false) => {
    const now = Date.now();
    if (force || now - lastPush.current > 700) { const cur = modelRef.current; setHist((h) => remember(h, cur)); }
    lastPush.current = force ? 0 : now;
  };
  const upd = (fn: (m: UModel) => UModel) => { pushHist(); setModel((m) => fn(m)); };
  const edit = (fn: (m: UModel) => UModel) => { pushHist(true); setModel((m) => fn(m)); };
  const doUndo = () => { const r = undo(hist, modelRef.current); if (r) { setHist(r.h); setModel(r.m); lastPush.current = 0; setMsg("Undone."); } };
  const doRedo = () => { const r = redo(hist, modelRef.current); if (r) { setHist(r.h); setModel(r.m); lastPush.current = 0; setMsg("Redone."); } };
  const delSel = () => { if (!sel) return; const s0 = sel; edit((m) => removeSel(m, s0)); setSel(null); setMsg(`Removed ${s0.kind} ${s0.id}.`); };
  // keyboard: Ctrl/Cmd+Z undo, Ctrl+Y or Ctrl+Shift+Z redo, Delete removes the selection, Esc back to Select (not while typing)
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.closest("input, textarea, select") || t.isContentEditable)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) { e.preventDefault(); doUndo(); }
      else if (mod && (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))) { e.preventDefault(); doRedo(); }
      else if ((e.key === "Delete" || e.key === "Backspace") && sel) { e.preventDefault(); delSel(); }
      else if (e.key === "Escape" && tool !== "select" && tool !== "member") setTool("select");
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  });
  const addNode = () => upd((m) => {
    const last = m.nodes[m.nodes.length - 1];
    return { ...m, nodes: [...m.nodes, { id: nextNodeId(m.nodes), x: last ? last.x + 3 : 0, y: last ? last.y : 0 }] };
  });
  const addMember = () => upd((m) => {
    if (m.nodes.length < 2) return m;
    const used = new Set(m.members.map((b) => [b.a, b.b].sort().join("|")));
    let a = m.nodes[0].id, b = m.nodes[1].id;
    outer: for (const p of m.nodes) for (const q of m.nodes) if (p.id < q.id && !used.has([p.id, q.id].sort().join("|"))) { a = p.id; b = q.id; break outer; }
    return { ...m, members: [...m.members, { id: nextMemberId(m.members, a, b), a, b, ...DEFAULT_SECTION, ra: false, rb: false }] };
  });
  const addSupport = () => upd((m) => {
    const free = m.nodes.find((n) => !m.supports.some((s) => s.node === n.id));
    return free ? { ...m, supports: [...m.supports, { node: free.id, kind: "pin" }] } : m;
  });
  const addLoad = () => upd((m) => (m.nodes.length ? { ...m, loads: [...m.loads, { key: newKey("L"), node: m.nodes[m.nodes.length - 1].id, Fx: 0, Fy: -10, Mz: 0 }] } : m));
  const addMLoad = (kind: "dist" | "point") => upd((m) => {
    if (!m.members.length) return m;
    const id = m.members[0].id;
    const l: UMLoad = kind === "dist"
      ? { key: newKey("W"), member: id, kind, dir: "gY", w1: -10, w2: -10, from: 0, to: null }
      : { key: newKey("W"), member: id, kind, dir: "gY", P: -10, at: 0 };
    return { ...m, mloads: [...m.mloads, l] };
  });
  const loadExample = (id: string) => {
    pushHist(true); setFitKey((k) => k + 1); setExId(id); setModel(example(id)); setSel(null); setName(""); setCurrent(null);
    setShow(id === "portal-combos" ? "env:LRFD" : "all"); if (id === "portal-combos") setView("M");
  };
  const clearAll = () => { pushHist(true); setFitKey((k) => k + 1); setExId(""); setModel({ nodes: [{ id: "A", x: 0, y: 0 }, { id: "B", x: 6, y: 0 }], members: [{ id: "AB", a: "A", b: "B", ...DEFAULT_SECTION, ra: false, rb: false }], supports: [{ node: "A", kind: "pin" }, { node: "B", kind: "rollerY" }], loads: [], mloads: [] }); setView("model"); setName(""); setCurrent(null); };

  // member length in m, for the "to" field of member loads
  const memberLen = (id: string) => { const b = model.members.find((x) => x.id === id), A = b && nodeAt(b.a), B = b && nodeAt(b.b); return A && B ? Math.hypot(B.x - A.x, B.y - A.y) : 0; };
  const unit = shownView === "M" ? "kN·m" : "kN";
  const prefix = env ? `${envMethod} envelope of ${env.n} combinations, max and min · ` : showLabel ? `${showLabel} · ` : "";
  const suffix = (model.selfWeight && (!factors || factors.D) ? " · self-weight included" : "") + (crackedShown ? " · RC members cracked (NSCP 208.6.2)" : "");

  // ---- v3.6.0 (SA-18): toolbar and Model data panel ----
  const mats = useMemo(() => materialsUsed(model), [model]);
  const secs = useMemo(() => sectionsUsed(model), [model]);
  const openTab = (t: Tab) => { setTab(t); setPanel(true); };
  const ribbon: RibbonGroup[] = [
    { name: "View", items: [
      { id: "panel", icon: "panel", label: "Model data", on: panel, title: "Show or hide the Model data panel", onClick: () => setPanel((v) => !v) },
      { id: "new", icon: "new", label: "New model", title: "Start a new model (a simple beam)", onClick: clearAll },
    ] },
    { name: "Draw", items: [
      { id: "select", icon: "select", label: "Select", on: tool === "select", title: "Select and see results (Esc)", onClick: () => setTool("select") },
      { id: "move", icon: "move", label: "Move", on: tool === "move", title: "Drag nodes, drag the background to pan, scroll to zoom", onClick: () => setTool("move") },
      { id: "node", icon: "node", label: "Node", on: tool === "node", title: "Tap the canvas to place nodes", onClick: () => setTool("node") },
      { id: "member", icon: "member", label: "Member", on: tool === "member", title: "Tap two nodes or grid points to draw a member", onClick: () => setTool("member") },
    ] },
    { name: "Edit", items: [
      { id: "undo", icon: "undo", label: "Undo", disabled: !hist.past.length, title: "Undo (Ctrl+Z)", onClick: doUndo },
      { id: "redo", icon: "redo", label: "Redo", disabled: !hist.future.length, title: "Redo (Ctrl+Y)", onClick: doRedo },
      { id: "del", icon: "del", label: "Delete", disabled: !sel, title: sel ? `Remove ${sel.kind} ${sel.id} (Delete key)` : "Select a node or member first", onClick: delSel },
    ] },
    { name: "Properties", items: [
      { id: "materials", icon: "material", label: "Materials", on: panel && tab === "materials", onClick: () => openTab("materials") },
      { id: "sections", icon: "section", label: "Sections", on: panel && tab === "sections", onClick: () => openTab("sections") },
    ] },
    { name: "Conditions", items: [
      { id: "supports", icon: "support", label: "Support", on: tool === "support", title: "Tap nodes to put supports on them (the Supports tab lists them)", onClick: () => setTool("support") },
      { id: "loads", icon: "load", label: "Load", on: tool === "load", title: "Tap nodes or members to add loads (the Loads tab lists them)", onClick: () => setTool("load") },
      { id: "sw", icon: "sw", label: "Self-weight", on: !!model.selfWeight, title: "Include member self-weight as dead load", onClick: () => upd((m) => ({ ...m, selfWeight: !m.selfWeight })) },
    ] },
    { name: "Analyze", items: [
      { id: "steps", icon: "steps", label: "Working", on: showSteps, disabled: !ok || !!env, title: env ? "Pick one combination to see the working" : "Show the stiffness-method working step by step",
        onClick: () => { setShowSteps((v) => { if (!v) setTimeout(() => stepsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60); return !v; }); } },
    ] },
    { name: "Results", items: ([["model", "none", "None"], ["defl", "defl", "Deformed"], ["N", "N", "N"], ["V", "V", "V"], ["M", "M", "M"]] as [View, string, string][]).map(([v, icon, label]) => ({
      id: v, icon, label, on: tool === "select" && shownView === v, disabled: (!ok && v !== "model") || (!!env && v === "defl"),
      title: env && v === "defl" ? "Pick one combination to see its deflection" : ({ model: "Model only, no results", defl: "Deflected shape", N: "Axial force N", V: "Shear force V", M: "Bending moment M" } as Record<View, string>)[v], onClick: () => { setView(v); setTool("select"); },
    })) },
    { name: "File", items: [
      { id: "save", icon: "save", label: "Save", title: "Save to your account (or this device when offline)", onClick: save },
      { id: "open", icon: "open", label: "Open", on: !!openList, title: "Models saved on this device or in your account", onClick: showOpen },
      { id: "json", icon: "down", label: ".json", title: "Download the model as a .json file", onClick: download },
      { id: "upload", icon: "up", label: "Upload", title: "Open a .json file downloaded from this page", file: upload },
      { id: "xlsx", icon: "xls", label: busy ? "Making Excel…" : "Excel", disabled: !ok || busy, onClick: exportXlsx },
      { id: "print", icon: "print", label: "Print", disabled: !ok, title: "Print the calculation sheet", onClick: () => setPrinting(true) },
    ] },
  ];

  return (
    <div className={`sa${printing ? " sa-printing" : ""}`}>
      <div className="sa-head">
        <div>
          <h1>Structural Analysis</h1>
          <p className="sub">2D frames, beams and trusses by the stiffness method. Results update as you edit.</p>
        </div>
        <label className="sa-ex">Example
          <select value={exId} onChange={(e) => loadExample(e.target.value)}>
            {exId === "" && <option value="">Your model</option>}
            {EXAMPLES.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </label>
      </div>

      <SaRibbon groups={ribbon} />

      <div className="sa-file panel">
        <label className="sa-name">Model name<input value={name} maxLength={120} placeholder="Untitled frame" onChange={(e) => setName(e.target.value)} /></label>
        {msg && <p className="fine sa-msg">{msg}</p>}
        {openList && (
          <div className="sa-open">
            {cloudNote && <p className="fine">{cloudNote}</p>}
            {openList.length === 0 ? <p className="fine">No saved models yet.</p> : (
              <ul>{openList.map((m) => (
                <li key={`${m.where}${m.id}`}>
                  <button type="button" className="sa-open-btn" onClick={() => openModel(m)}><b>{m.name}</b>
                    <small>{m.where === "account" ? "Account" : "This device"} · {m.model.nodes.length} nodes, {m.model.members.length} members · {new Date(m.updated).toLocaleString()}</small></button>
                  <button type="button" className="sa-x" aria-label={`Delete ${m.name}`} onClick={() => removeSaved(m)}>×</button>
                </li>))}</ul>)}
          </div>
        )}
      </div>

      <div className={`sa-work${panel ? "" : " wide"}`}>
        {panel && (
        <section className="sa-edit sa-data panel" aria-label="Model data">
          <div className="sa-data-top">
            <span className="sa-data-title">Model data</span>
            <button type="button" className="sa-x" aria-label="Close the Model data panel" onClick={() => setPanel(false)}>×</button>
          </div>
          <div className="sa-tabs" role="tablist">
            {TABS.map((t) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} className={`sa-tab${tab === t ? " on" : ""}`} onClick={() => setTab(t)}>
                {t === "nodes" ? `Nodes (${model.nodes.length})` : t === "members" ? `Members (${model.members.length})` : t === "materials" ? `Materials (${mats.length})`
                  : t === "sections" ? `Sections (${secs.length})` : t === "supports" ? `Supports (${model.supports.length})` : `Loads (${model.loads.length + model.mloads.length})`}
              </button>
            ))}
          </div>

          {tab === "materials" && (
            <div className="tbl-wrap"><table className="sa-tbl">
              <thead><tr><th>Material</th><th>E (MPa)</th><th>γ (kN/m³)</th><th>Members</th></tr></thead>
              <tbody>{mats.map((u) => (
                <tr key={u.key}><td>{u.name}</td><td>{u.E.toLocaleString("en-US")}</td><td>{u.gamma}</td>
                  <td>{u.members.map((id) => <button key={id} type="button" className={`sa-mchip${sel?.kind === "member" && sel.id === id ? " on" : ""}`} onClick={() => setSel({ kind: "member", id })}>{id}</button>)}</td></tr>))}</tbody>
            </table>
            <p className="fine">Materials come from each member&apos;s section: structural steel E 200,000 MPa and γ 77 kN/m³; concrete E = 4,700√f′c (NSCP 419.2.2.1) and γ 23.6 kN/m³ (NSCP Table 204-1). Change them on the Members tab.</p></div>
          )}

          {tab === "sections" && (
            <div className="tbl-wrap"><table className="sa-tbl">
              <thead><tr><th>Section</th><th>Type</th><th>A (mm²)</th><th>I (×10⁶ mm⁴)</th><th>Members</th><th title="Give every member with this section another one">Change all to</th></tr></thead>
              <tbody>{secs.map((u) => (
                <tr key={u.key}><td>{u.name}</td><td>{u.group}</td><td>{f(u.A, 0)}</td><td>{f(u.I, 3)}</td>
                  <td>{u.members.map((id) => <button key={id} type="button" className={`sa-mchip${sel?.kind === "member" && sel.id === id ? " on" : ""}`} onClick={() => setSel({ kind: "member", id })}>{id}</button>)}</td>
                  <td><select className="sa-sec" value="" aria-label={`Change every member with ${u.name}`} onChange={(e) => { const lib = sectionBy(e.target.value); if (lib) { const ids = new Set(u.members); upd((m) => ({ ...m, members: m.members.map((q) => (ids.has(q.id) ? { ...q, ...memberProps(lib) } : q)) })); } }}>
                    <option value="">Pick…</option>
                    {GROUPS.map((g) => <optgroup key={g} label={g}>{LIBRARY.filter((x) => x.group === g).map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}</optgroup>)}
                  </select></td></tr>))}</tbody>
            </table>
            <p className="fine">Each row is one section and the members that use it. &quot;Change all to&quot; puts a library section on every one of those members at once (E, A, I and γ). Custom sections are grouped by A and I.</p></div>
          )}

          {tab === "nodes" && (
            <div className="tbl-wrap"><table className="sa-tbl">
              <thead><tr><th>Node</th><th>x (m)</th><th>y (m)</th><th /></tr></thead>
              <tbody>{model.nodes.map((n, i) => (
                <tr key={i} className={sel?.kind === "node" && sel.id === n.id ? "on" : ""} onClick={() => setSel({ kind: "node", id: n.id })}>
                  <td><input className="sa-id" value={n.id} onChange={(e) => { const v = e.target.value.trim().toUpperCase().slice(0, 4); if (v && !model.nodes.some((m) => m.id === v)) upd((m) => renameNode(m, n.id, v)); }} /></td>
                  <td><Num v={n.x} set={(x) => upd((m) => ({ ...m, nodes: m.nodes.map((q) => (q.id === n.id ? { ...q, x } : q)) }))} /></td>
                  <td><Num v={n.y} set={(y) => upd((m) => ({ ...m, nodes: m.nodes.map((q) => (q.id === n.id ? { ...q, y } : q)) }))} /></td>
                  <td><button type="button" className="sa-x" aria-label={`Remove node ${n.id}`} onClick={() => upd((m) => removeNode(m, n.id))}>×</button></td>
                </tr>))}</tbody>
            </table><button type="button" className="chip sa-add" onClick={addNode}>＋ Node</button></div>
          )}

          {tab === "members" && (
            <div className="tbl-wrap"><table className="sa-tbl">
              <thead><tr><th>Member</th><th>From</th><th>To</th><th>Section</th><th>E (MPa)</th><th>A (mm²)</th><th>I (×10⁶ mm⁴)</th><th title="Unit weight, for self-weight">γ (kN/m³)</th><th title="Pinned at the start">Pin start</th><th title="Pinned at the end">Pin end</th><th /></tr></thead>
              <tbody>{model.members.map((b, i) => {
                const set = (p: Partial<typeof b>) => upd((m) => ({ ...m, members: m.members.map((q) => (q.id === b.id ? { ...q, ...p } : q)) }));
                const nodeSel = (v: string, k: "a" | "b") => (
                  <select value={v} onChange={(e) => set({ [k]: e.target.value })}>{model.nodes.map((n) => <option key={n.id}>{n.id}</option>)}</select>
                );
                return (
                  <tr key={i} className={sel?.kind === "member" && sel.id === b.id ? "on" : ""} onClick={() => setSel({ kind: "member", id: b.id })}>
                    <td><b>{b.id}</b></td><td>{nodeSel(b.a, "a")}</td><td>{nodeSel(b.b, "b")}</td>
                    <td><select className="sa-sec" value={sectionBy(b.sec) ? b.sec : ""} onChange={(e) => { const lib = sectionBy(e.target.value); if (lib) set(memberProps(lib)); else set({ sec: undefined }); }}>
                      <option value="">Custom</option>
                      {GROUPS.map((g) => <optgroup key={g} label={g}>{LIBRARY.filter((x) => x.group === g).map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}</optgroup>)}
                    </select></td>
                    <td><Num v={b.E} set={(E) => set({ E, sec: undefined })} w="6.5rem" /></td>
                    <td><Num v={b.A} set={(A) => set({ A, sec: undefined })} w="6rem" /></td>
                    <td><Num v={b.I} set={(I) => set({ I, sec: undefined })} w="5.5rem" /></td>
                    <td><Num v={b.g ?? 77} set={(g) => set({ g })} w="4rem" /></td>
                    <td><input type="checkbox" checked={b.ra} onChange={(e) => set({ ra: e.target.checked })} /></td>
                    <td><input type="checkbox" checked={b.rb} onChange={(e) => set({ rb: e.target.checked })} /></td>
                    <td><button type="button" className="sa-x" aria-label={`Remove member ${b.id}`} onClick={() => upd((m) => ({ ...m, members: m.members.filter((q) => q.id !== b.id), mloads: m.mloads.filter((l) => l.member !== b.id) }))}>×</button></td>
                  </tr>);
              })}</tbody>
            </table><button type="button" className="chip sa-add" onClick={addMember} disabled={model.nodes.length < 2}>＋ Member</button>
            <p className="fine">Pick a section to fill E, A, I and γ: W shapes and tubes in structural steel (E 200,000 MPa, γ 77 kN/m³), RC rectangles with E = 4,700√f′c (NSCP 419.2.2.1) and γ 23.6 kN/m³ (NSCP Table 204-1). Properties are from nominal plate sizes with fillets ignored, and RC uses the gross section; for cracked RC stiffness reduce I yourself (NSCP 406.6.3.1.1: 0.35 Ig beams, 0.70 Ig columns). A pinned end carries no moment.</p></div>
          )}

          {tab === "supports" && (
            <div className="tbl-wrap"><table className="sa-tbl">
              <thead><tr><th>Node</th><th>Support</th><th /></tr></thead>
              <tbody>{model.supports.map((s, i) => (
                <tr key={i}>
                  <td><select value={s.node} onChange={(e) => upd((m) => ({ ...m, supports: m.supports.map((q, j) => (j === i ? { ...q, node: e.target.value } : q)) }))}>
                    {model.nodes.map((n) => <option key={n.id} disabled={n.id !== s.node && model.supports.some((q) => q.node === n.id)}>{n.id}</option>)}</select></td>
                  <td><select value={s.kind} onChange={(e) => upd((m) => ({ ...m, supports: m.supports.map((q, j) => (j === i ? { ...q, kind: e.target.value as SupportKind } : q)) }))}>
                    {(Object.keys(SUPPORT_LABEL) as SupportKind[]).map((k) => <option key={k} value={k}>{SUPPORT_LABEL[k]}</option>)}</select></td>
                  <td><button type="button" className="sa-x" aria-label="Remove support" onClick={() => upd((m) => ({ ...m, supports: m.supports.filter((_, j) => j !== i) }))}>×</button></td>
                </tr>))}</tbody>
            </table><button type="button" className="chip sa-add" onClick={addSupport} disabled={model.supports.length >= model.nodes.length}>＋ Support</button></div>
          )}

          {tab === "loads" && (
            <div className="tbl-wrap">
              <label className="sa-sw"><input type="checkbox" checked={!!model.selfWeight} onChange={(e) => upd((m) => ({ ...m, selfWeight: e.target.checked }))} />
                Include self-weight <small>{(() => {
                  const W = model.members.reduce((t, b) => { const A = model.nodes.find((n) => n.id === b.a), B = model.nodes.find((n) => n.id === b.b); return A && B ? t + selfWeight(b.A, b.g ?? 77) * Math.hypot(B.x - A.x, B.y - A.y) : t; }, 0);
                  return `(γ × A on every member, ${f(W, 2)} kN in all)`;
                })()}</small></label>
              <h3 className="sa-h3">Loads at nodes</h3>
              <table className="sa-tbl">
                <thead><tr><th>Case</th><th>Node</th><th>Fx (kN)</th><th>Fy (kN)</th><th>Mz (kN·m)</th><th /></tr></thead>
                <tbody>{model.loads.map((l) => {
                  const set = (p: Partial<typeof l>) => upd((m) => ({ ...m, loads: m.loads.map((q) => (q.key === l.key ? { ...q, ...p } : q)) }));
                  return (
                    <tr key={l.key}>
                      <td><CaseSel v={l.lc} set={(lc) => set({ lc })} /></td>
                      <td><select value={l.node} onChange={(e) => set({ node: e.target.value })}>{model.nodes.map((n) => <option key={n.id}>{n.id}</option>)}</select></td>
                      <td><Num v={l.Fx} set={(Fx) => set({ Fx })} /></td><td><Num v={l.Fy} set={(Fy) => set({ Fy })} /></td><td><Num v={l.Mz} set={(Mz) => set({ Mz })} /></td>
                      <td><button type="button" className="sa-x" aria-label="Remove load" onClick={() => upd((m) => ({ ...m, loads: m.loads.filter((q) => q.key !== l.key) }))}>×</button></td>
                    </tr>);
                })}</tbody>
              </table>
              <button type="button" className="chip sa-add" onClick={addLoad} disabled={!model.nodes.length}>＋ Load at a node</button>

              <h3 className="sa-h3">Loads on members</h3>
              <table className="sa-tbl">
                <thead><tr><th>Case</th><th>Member</th><th>Type</th><th>Direction</th><th>Value</th><th>Where (m from start)</th><th /></tr></thead>
                <tbody>{model.mloads.map((l) => {
                  const set = (p: Partial<UMLoad>) => upd((m) => ({ ...m, mloads: m.mloads.map((q) => (q.key === l.key ? ({ ...q, ...p } as UMLoad) : q)) }));
                  return (
                    <tr key={l.key}>
                      <td><CaseSel v={l.lc} set={(lc) => set({ lc })} /></td>
                      <td><select value={l.member} onChange={(e) => set({ member: e.target.value })}>{model.members.map((b) => <option key={b.id}>{b.id}</option>)}</select></td>
                      <td>{l.kind === "point" ? "Point" : "Distributed"}</td>
                      <td><select value={l.dir} onChange={(e) => set({ dir: e.target.value as LoadDir })}>{(Object.keys(DIR_LABEL) as LoadDir[]).map((d) => <option key={d} value={d}>{DIR_LABEL[d]}</option>)}</select></td>
                      <td>{l.kind === "point"
                        ? <span className="sa-pair"><Num v={l.P} set={(P) => set({ P })} w="5rem" /> kN</span>
                        : <span className="sa-pair"><Num v={l.w1} set={(w1) => set(l.w1 === l.w2 ? { w1, w2: w1 } : { w1 })} w="4.5rem" /> → <Num v={l.w2} set={(w2) => set({ w2 })} w="4.5rem" /> kN/m</span>}</td>
                      <td>{l.kind === "point"
                        ? <span className="sa-pair">at <Num v={l.at} set={(at) => set({ at })} w="4.5rem" /></span>
                        : <span className="sa-pair"><Num v={l.from} set={(from) => set({ from })} w="4rem" /> to <Num v={l.to ?? memberLen(l.member)} set={(to) => set({ to })} w="4rem" /></span>}</td>
                      <td><button type="button" className="sa-x" aria-label="Remove load" onClick={() => upd((m) => ({ ...m, mloads: m.mloads.filter((q) => q.key !== l.key) }))}>×</button></td>
                    </tr>);
                })}</tbody>
              </table>
              <div className="tb-btns">
                <button type="button" className="chip sa-add" onClick={() => addMLoad("dist")} disabled={!model.members.length}>＋ Distributed load</button>
                <button type="button" className="chip sa-add" onClick={() => addMLoad("point")} disabled={!model.members.length}>＋ Point load</button>
              </div>
              <p className="fine">Signs follow the axes: x right, y up, moments counterclockwise. A downward load is negative. Distributed loads are per metre of member length. Put each load in its case (D dead, L live, Lr roof live, W wind, E earthquake); self-weight is dead load. Enter loads at service level: the combinations apply the factors.</p>

              <h3 className="sa-h3">Load combinations</h3>
              <div className="sa-design">
                <label>Live load factor f₁ in LRFD 3a, 4 and 5
                  <select value={design.f1} onChange={(e) => upd((m) => ({ ...m, design: { ...design, f1: Number(e.target.value) === 1 ? 1 : 0.5 } }))}>
                    <option value={0.5}>0.5, other live loads</option>
                    <option value={1}>1.0, public assembly, live load over 4.8 kPa, or garages</option>
                  </select></label>
                <label className="sa-sw"><input type="checkbox" checked={design.reverse} onChange={(e) => upd((m) => ({ ...m, design: { ...design, reverse: e.target.checked } }))} />
                  Also check wind and earthquake acting the other way (−W, −E)</label>
                <label className="sa-sw"><input type="checkbox" checked={!!design.alt} onChange={(e) => upd((m) => ({ ...m, design: { ...design, alt: e.target.checked } }))} />
                  Add the alternate ASD combinations 203-16 to 203-18</label>
                {cases.has("E") && <>
                  <label className="sa-pair">Ev factor 0.5 Ca I on D <input className="sa-num" type="number" min={0} max={1} step={0.01} value={evOf(design)} onChange={(e) => upd((m) => ({ ...m, design: { ...design, ev: Math.min(1, Math.max(0, +e.target.value || 0)) } }))} /></label>
                  <label className="sa-pair">Redundancy factor ρ <input className="sa-num" type="number" min={1} max={1.5} step={0.01} value={rhoOf(design)} onChange={(e) => upd((m) => ({ ...m, design: { ...design, rho: +e.target.value || 1 } }))} /></label>
                </>}
              </div>
              {cases.has("E") && <p className="fine">Earthquake combinations use E = ρEh + Ev (NSCP 2015 Sec. 208.6.1): LRFD 5 is (1.2 + {evOf(design).toFixed(3)})D + {rhoOf(design).toFixed(2)}E + f₁L and LRFD 7 is (0.9 − {evOf(design).toFixed(3)})D ± {rhoOf(design).toFixed(2)}E. ASD takes Ev as zero. The seismic panel sets both when you put its forces in; without it, Ev = 0.22 (zone 4, soil SD) and ρ = 1.5 are used. Use ρ = 1.0 when working out drift.</p>}
              <div className="tb-table"><table>
                <thead><tr><th>Combination</th><th>Factored loads</th></tr></thead>
                <tbody>{combos.map((c) => (
                  <tr key={c.id} className={showKey === `combo:${c.id}` ? "on" : ""} onClick={() => setShow(`combo:${c.id}`)}><td>{c.name}</td><td>{comboText(c, cases)}</td></tr>))}</tbody>
              </table></div>
              <p className="fine">NSCP 2015 basic combinations, Sec. 203.3.1 for strength design (LRFD) and Sec. 203.4.1 for allowable stress design (ASD) (p. 2-10 to 2-11), with F, H, T and R taken as zero. Combinations that come out the same for the loads in this model are listed once. Tap a row to see its results.</p>
            </div>
          )}
        </section>
        )}
        <div className="sa-stage">
          {tool !== "select" ? (
            <SaEditCanvas model={model} tool={tool} sel={sel} setSel={setSel} edit={edit} live={(fn) => setModel((m) => fn(m))} beginDrag={() => pushHist(true)}
              setCursor={(p, ppm) => setCursorPos({ p, ppm })} say={setMsg} fitKey={fitKey} />
          ) : (<>
            <label className="sa-show">Results for
              <select value={showKey} onChange={(e) => setShow(e.target.value)}>
                <option value="all">All loads together, unfactored</option>
                <optgroup label="Load cases">{LOAD_CASES.filter((k) => cases.has(k)).map((k) => <option key={k} value={`case:${k}`}>{CASE_LABEL[k]}</option>)}</optgroup>
                {(["LRFD", "ASD"] as const).map((mt) => (
                  <optgroup key={mt} label={mt === "LRFD" ? "LRFD combinations (NSCP 203.3.1)" : "ASD combinations (NSCP 203.4.1)"}>
                    <option value={`env:${mt}`}>{mt} envelope, max and min of all</option>
                    {combos.filter((c) => c.method === mt).map((c) => <option key={c.id} value={`combo:${c.id}`}>{c.name}: {comboText(c, cases)}</option>)}
                  </optgroup>))}
              </select>
            </label>

            <div className="sa-canvas">
              <FrameSvg model={model} ok={ok} env={env} view={shownView} only={showKey.startsWith("case:") ? (showKey.slice(5) as LoadCase) : null} cases={cases} sel={sel} setSel={setSel}
                caption={result.ok ? (note) => prefix + note + suffix : undefined} />
              {!result.ok && <div className="tb-hint"><span className="sa-err">{result.reason}</span></div>}
            </div>
            {/* v3.26.0: on phones the results are one tap below the drawing; from 861 px the toolbar's Results group does this */}
            <div className="sa-viewbar" role="group" aria-label="Results on the drawing">
              {([["M", "Moment"], ["V", "Shear"], ["N", "Axial"], ["defl", "Shape"]] as [View, string][]).map(([v, label]) => (
                <button key={v} type="button" aria-pressed={shownView === v} disabled={!ok || (!!env && v === "defl")} onClick={() => setView(shownView === v ? "model" : v)}>{label}</button>))}
            </div>
          </>)}
          <div className="sa-status" aria-live="polite">
            <span>model: {model.nodes.length} nodes, {model.members.length} members, {model.supports.length} supports, {model.loads.length + model.mloads.length} loads</span>
            <span>selection: {sel ? `${sel.kind} ${sel.id}` : "none"}</span>
            {tool !== "select" && <span>pos: {cursor.p ? `(X ${cursor.p.x.toFixed(2)}, Y ${cursor.p.y.toFixed(2)}) m` : "–"}</span>}
            {tool !== "select" && <span>tool: {tool}</span>}
            <span>units: kN, m</span>
            <span className={ok ? "sa-ok" : "sa-err"}>{ok ? "solved" : "not solved"}</span>
          </div>
        </div>
      </div>


      {ok && (env ? <EnvResults env={env} model={model} sel={sel} setSel={setSel} /> : <Results ok={ok} model={model} unit={unit} sel={sel} setSel={setSel} />)}

      {ok && (<>
        <SaSecondOrder model={model} runs={secondRuns} open={so.open} setOpen={(open) => setSo((v) => ({ ...v, open }))}
          reduce={so.reduce} setReduce={(reduce) => setSo((v) => ({ ...v, reduce }))} useIt={so.use} setUseIt={(use) => setSo((v) => ({ ...v, use }))} />
        <SaModal model={model} ui={mo} setUi={setMo} res={modalRes} />
        <SaSeismic o={eq.o} setO={(o) => setEq((v) => ({ ...v, o }))} open={eq.open} setOpen={(open) => setEq((v) => ({ ...v, open }))} res={seisRes} applied={seisApplied} drift={driftRes}
          apply={() => { if (seisRes?.ok) upd((m) => ({ ...withSeismic(m, seisRes), design: { ...(m.design ?? DEFAULT_DESIGN), ev: seisRes.Ev, rho: seisRes.rho } })); }} />
        <SaInfluence model={plainModel} ui={il} setUi={setIl} res={ilRes} />
      </>)}

      {hasSteel && (
        <SaSteelChecks dam={damSteel?.runs ?? null} model={model} design={steel} sel={sel} setSel={setSel}
          setMember={(id, patch) => upd((m) => ({ ...m, members: m.members.map((b) => (b.id === id ? { ...b, ...patch } : b)) }))}
          setGrade={(g) => upd((m) => ({ ...m, design: { ...(m.design ?? DEFAULT_DESIGN), wGrade: g } }))} />
      )}

      {hasRc && (
        <SaRcChecks model={model} design={rc} sel={sel} setSel={setSel}
          setRole={setRole}
          setBars={(id, bars) => upd((m) => ({ ...m, members: m.members.map((b) => { if (b.id !== id) return b; const { rc: _old, ...rest } = b; return Object.keys(bars).length ? { ...rest, rc: bars } : rest; }) }))} />
      )}

      {hasRc && (
        <SaRcColumns second={useSecond} design={cols} sel={sel} setSel={setSel} setRole={setRole}
          setK={(id, k) => upd((m) => ({ ...m, members: m.members.map((b) => { if (b.id !== id) return b; const { kx: _old, ...rest } = b; return k == null ? rest : { ...rest, kx: k }; }) }))}
          setCol={(id, col) => upd((m) => ({ ...m, members: m.members.map((b) => { if (b.id !== id) return b; const { col: _old, ...rest } = b; return Object.keys(col).length ? { ...rest, col } : rest; }) }))} />
      )}

      {ok && !env && (
        <section className="sa-steps-wrap panel" ref={stepsRef}>
          <button type="button" className={`chip${showSteps ? " on" : ""}`} onClick={() => setShowSteps((v) => !v)} aria-expanded={showSteps}>
            {showSteps ? "Hide the working" : "Show the working, step by step"}
          </button>
          {showSteps && <SaSteps model={engineModel} nodeIds={model.nodes.map((n) => n.id)} />}
        </section>
      )}


      <p className="fine">Linear elastic, first order, small deflections; shear deformation ignored. Check results by hand or another program before relying on them for design.</p>
      <OfflineButton urls={["/analysis"]} label="Save this page for offline use" />
      {printing && ok && (
        <div className="sa-calc-wrap">
          <SaCalcSheet name={name.trim()} date={longDate()} version={APP_VERSION} model={model} ok={ok} env={env}
            label={env ? `${envMethod} envelope of ${env.n} combinations` : showLabel || "All loads together, unfactored"}
            combos={combos} cases={cases} only={showKey.startsWith("case:") ? (showKey.slice(5) as LoadCase) : null} steel={steel} steelDam={damSteel?.runs ?? null} rc={rc} cols={cols} second={secondRuns} secondUsed={useSecond} secondReduce={so.reduce} modal={modalRes} modalL={mo.L} seis={seisRes} seisOpts={eq.o} infl={ilRes?.il.ok ? { ...ilRes, il: ilRes.il, P: il.P, w: il.w } : null} engine={plainModel} />
        </div>
      )}
    </div>
  );
}

function CaseSel({ v, set }: { v?: LoadCase; set: (lc: LoadCase | undefined) => void }) {
  return (
    <select className="sa-lc" value={v ?? "D"} aria-label="Load case" onChange={(e) => set(e.target.value === "D" ? undefined : (e.target.value as LoadCase))}>
      {LOAD_CASES.map((k) => <option key={k} value={k}>{k}</option>)}
    </select>
  );
}

function EnvResults({ env, model, sel, setSel }: { env: Env; model: UModel; sel: Sel; setSel: (s: Sel) => void }) {
  const by = (s: string) => <small className="sa-by">{s}</small>;
  const sup = new Set(model.supports.map((s) => s.node));
  return (
    <section className="sa-results">
      <div className="sa-res-grid">
        <div className="tb-table">
          <h3 className="sa-h3">Reactions, min and max</h3>
          <table><thead><tr><th>Node</th><th>Rx (kN)</th><th>Ry (kN)</th><th>Mz (kN·m)</th></tr></thead>
            <tbody>{model.nodes.filter((n) => sup.has(n.id)).map((n) => {
              const r = env.reactions[n.id]; if (!r) return null;
              const cell = (p: typeof r.Rx, k: (v: number) => number) => <td>{f(k(p[0].v))} {by(p[0].by)}<br />{f(k(p[1].v))} {by(p[1].by)}</td>;
              return <tr key={n.id} className={sel?.kind === "node" && sel.id === n.id ? "on" : ""} onClick={() => setSel({ kind: "node", id: n.id })}><td>{n.id}</td>{cell(r.Rx, kN)}{cell(r.Ry, kN)}{cell(r.Mz, kNm)}</tr>;
            })}</tbody></table>
        </div>
        <div className="tb-table">
          <h3 className="sa-h3">Largest node movements</h3>
          <table><thead><tr><th>Node</th><th>ux (mm)</th><th>uy (mm)</th></tr></thead>
            <tbody>{model.nodes.map((n) => {
              const d = env.disp[n.id]; if (!d) return null;
              return <tr key={n.id}><td>{n.id}</td><td>{f(d.ux.v, 3)} {d.ux.by && by(d.ux.by)}</td><td>{f(d.uy.v, 3)} {d.uy.by && by(d.uy.by)}</td></tr>;
            })}</tbody></table>
        </div>
      </div>
      <div className="tb-table">
        <h3 className="sa-h3">Members, design values</h3>
        <table><thead><tr><th>Member</th><th>M+ (kN·m)</th><th>M− (kN·m)</th><th>V max (kN)</th><th>N tension (kN)</th><th>N compression (kN)</th><th>Deflection (mm)</th></tr></thead>
          <tbody>{model.members.map((b) => {
            const e = env.members[b.id]; if (!e) return null;
            const x = e.ext;
            return (
              <tr key={b.id} className={sel?.kind === "member" && sel.id === b.id ? "on" : ""} onClick={() => setSel({ kind: "member", id: b.id })}>
                <td>{b.id}</td>
                <td>{x.Mmax.v > 1 ? <>{f(kNm(x.Mmax.v))} <small>@ {f(x.Mmax.at / 1000)} m</small> {by(x.Mmax.by)}</> : "–"}</td>
                <td>{x.Mmin.v < -1 ? <>{f(kNm(x.Mmin.v))} <small>@ {f(x.Mmin.at / 1000)} m</small> {by(x.Mmin.by)}</> : "–"}</td>
                <td>{f(kN(Math.abs(x.Vabs.v)))} {by(x.Vabs.by)}</td>
                <td>{x.Nmax.v > 1 ? <>{f(kN(x.Nmax.v))} {by(x.Nmax.by)}</> : "–"}</td>
                <td>{x.Nmin.v < -1 ? <>{f(kN(x.Nmin.v))} {by(x.Nmin.by)}</> : "–"}</td>
                <td>{f(x.vabs.v, 3)} {x.vabs.by && by(x.vabs.by)}</td>
              </tr>);
          })}</tbody></table>
        <p className="fine">Each value is the largest or smallest over all the combinations in this envelope, with the combination that gives it. Pick a single combination above to see its full results and the working.</p>
      </div>
    </section>
  );
}

function Results({ ok, model, sel, setSel }: { ok: SaOk; model: UModel; unit: string; sel: Sel; setSel: (s: Sel) => void }) {
  const sup = new Set(model.supports.map((s) => s.node));
  return (
    <section className="sa-results">
      <div className="sa-res-grid">
        <div className="tb-table">
          <h3 className="sa-h3">Reactions</h3>
          <table><thead><tr><th>Node</th><th>Rx (kN)</th><th>Ry (kN)</th><th>Mz (kN·m)</th></tr></thead>
            <tbody>{model.nodes.filter((n) => sup.has(n.id)).map((n) => {
              const r = ok.reactions[n.id] ?? { Rx: 0, Ry: 0, Mz: 0 };
              return <tr key={n.id} className={sel?.kind === "node" && sel.id === n.id ? "on" : ""} onClick={() => setSel({ kind: "node", id: n.id })}><td>{n.id}</td><td>{f(kN(r.Rx))}</td><td>{f(kN(r.Ry))}</td><td>{f(kNm(r.Mz))}</td></tr>;
            })}</tbody></table>
        </div>
        <div className="tb-table">
          <h3 className="sa-h3">Node movements</h3>
          <table><thead><tr><th>Node</th><th>ux (mm)</th><th>uy (mm)</th><th>rz (×10⁻³ rad)</th></tr></thead>
            <tbody>{model.nodes.map((n) => {
              const d = ok.disp[n.id];
              return <tr key={n.id} className={sel?.kind === "node" && sel.id === n.id ? "on" : ""} onClick={() => setSel({ kind: "node", id: n.id })}><td>{n.id}</td><td>{f(d.ux, 3)}</td><td>{f(d.uy, 3)}</td><td>{ok.hinged.includes(n.id) ? "hinge" : f(d.rz * 1000, 3)}</td></tr>;
            })}</tbody></table>
        </div>
      </div>
      <div className="tb-table">
        <h3 className="sa-h3">Members</h3>
        <table><thead><tr><th>Member</th><th>L (m)</th><th>N (kN)</th><th>V max (kN)</th><th>M+ (kN·m)</th><th>M− (kN·m)</th><th>Deflection (mm)</th></tr></thead>
          <tbody>{model.members.map((b) => {
            const r = ok.members[b.id]; if (!r) return null;
            const d = r.diagram, Nrange = d.max.N[0] === d.max.N[1] || Math.abs(d.max.N[0] - d.max.N[1]) < 1e-6 ? f(kN(d.max.N[0])) : `${f(kN(d.max.N[0]))} to ${f(kN(d.max.N[1]))}`;
            const vmax = Math.abs(d.max.v[0]) > Math.abs(d.max.v[1]) ? d.max.v[0] : d.max.v[1];
            return (
              <tr key={b.id} className={sel?.kind === "member" && sel.id === b.id ? "on" : ""} onClick={() => setSel({ kind: "member", id: b.id })}>
                <td>{b.id}</td><td>{f(r.L / 1000, 3)}</td><td>{Nrange}</td>
                <td>{f(kN(Math.max(Math.abs(d.max.V[0]), Math.abs(d.max.V[1]))))}</td>
                <td>{d.max.M[1] > 1 ? <>{f(kNm(d.max.M[1]))} <small>@ {f(d.at.Mmax / 1000)} m</small></> : "–"}</td>
                <td>{d.max.M[0] < -1 ? <>{f(kNm(d.max.M[0]))} <small>@ {f(d.at.Mmin / 1000)} m</small></> : "–"}</td>
                <td>{f(vmax, 3)}</td>
              </tr>);
          })}</tbody></table>
        <p className="fine">Member forces in member axes: N tension positive, M+ sagging (tension on the side to the right of start → end). Deflection is perpendicular to the member, relative to nothing: it includes support movement.</p>
      </div>
    </section>
  );
}
