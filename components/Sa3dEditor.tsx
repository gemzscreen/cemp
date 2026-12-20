"use client";
// v3.9.0 (SA-21): the 3D editor. Start from a built-in 3D model, an empty model or a copy of the 2D model, edit the
// nodes, members, supports and loads in tables, save to the account, this device or a .json file, and see the
// results below (the same results panel as the built-in previews). The model is kept in the engine's units (N, mm,
// MPa) and shown in site units: m, kN, kN·m, kN/m (= N/mm), E in MPa, A in mm², I and J in ×10⁶ mm⁴.
// v3.14.0 (SA-26): undo and redo (buttons, Ctrl+Z, Ctrl+Y or Ctrl+Shift+Z), and the grid-frame maker.
import { useEffect, useMemo, useRef, useState } from "react";
import type { Sa3Model } from "@/lib/sa/frame3d";
import { CASE_LABEL, LOAD_CASES, type LoadCase } from "@/lib/sa/combos";
import { from2d } from "@/lib/sa/design3d";
import { EXAMPLES_3D } from "@/lib/sa/examples3d";
import { GROUPS, LIBRARY } from "@/lib/sa/library";
import { draftLoad } from "@/lib/sa/store";
import {
  cloudDelete3, cloudList3, cloudSave3, deviceDelete3, deviceList3, deviceSave3, draftLoad3, draftSave3, fromFile3, toFile3, type Saved3,
} from "@/lib/sa/store3d";
import {
  addMember3, addNode3, DOFS3, EMPTY3, loadDir3, loadType3, memberLen3, problems3, removeMember3, removeNode3, renameNode3, sec3Props, setSupport3, SUPPORT3, supportKind3, toggleDof3,
} from "@/lib/sa/edit3d";
import { Sa3dResults } from "./Sa3dPreview";
import Sa3dDrawCanvas from "./Sa3dDrawCanvas";
import Sa3dSeismic from "./Sa3dSeismic";
import Sa3dWind from "./Sa3dWind";
import { WIND3_DEFAULT, parseWind3Ui, wind3ToSave, type Wind3Ui } from "@/lib/sa/wind3d";
import { parseSeis3Ui, seis3Default, seis3ToSave, type Seis3Ui } from "@/lib/sa/panels";
import { copyFloorUp, levels3 } from "@/lib/sa/draw3d";
import { redo, remember, undo, type Hist } from "@/lib/sa/edit";
import { GRID_DEFAULT, gridFrame, gridProblems, gridSummary, parseSpans, type GridSpec } from "@/lib/sa/grid3d";

const TABS = ["nodes", "members", "supports", "loads", "mloads"] as const;
type Tab = (typeof TABS)[number];
const r = (x: number, d = 4) => +x.toFixed(d);

/** Number box that lets the user type freely ("-", "1.", "") and reports a number on every valid edit. */
function N({ v, set, w = "4.6rem", label }: { v: number; set: (n: number) => void; w?: string; label: string }) {
  const [t, setT] = useState(String(v));
  useEffect(() => { if (Number(t) !== v) setT(Number.isFinite(v) ? String(v) : ""); }, [v]); // eslint-disable-line react-hooks/exhaustive-deps
  return <input className="sa-num" aria-label={label} style={{ width: w }} inputMode="decimal" type="text" value={t}
    onChange={(e) => { setT(e.target.value); const n = Number(e.target.value); if (e.target.value.trim() !== "" && Number.isFinite(n)) set(n); }} />;
}
function Case({ v, set, label }: { v: LoadCase | undefined; set: (c: LoadCase) => void; label: string }) {
  return <select aria-label={label} value={v ?? "D"} onChange={(e) => set(e.target.value as LoadCase)}>{LOAD_CASES.map((k) => <option key={k} value={k}>{k}</option>)}</select>;
}

export default function Sa3dEditor() {
  const [model, setModel] = useState<Sa3Model>(EXAMPLES_3D[0].model), [name, setName] = useState("");
  const [ready, setReady] = useState(false), [tab, setTab] = useState<Tab>("nodes"), [selM, setSelM] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null), [current, setCurrent] = useState<{ id: string; name: string; where: Saved3["where"] } | null>(null);
  const [openList, setOpenList] = useState<Saved3[] | null>(null), [cloudNote, setCloudNote] = useState<string | null>(null);

  // Restore the draft on this device; keep the draft up to date so a reload never loses the model.
  // v3.18.0 (SA-30): the modal and seismic panel settings are kept here and saved with the model (Sa3Model.seis);
  // takeSeis reads them from a model being opened and strips them, withSeis adds them to every saved copy.
  const [seisUi, setSeisUi] = useState<Seis3Ui>(() => seis3Default());
  // v3.24.0 (SA-35): the wind panel's settings travel the same way (Sa3Model.wind)
  const [windUi, setWindUi] = useState<Wind3Ui>(WIND3_DEFAULT);
  const takeSeis = (m: Sa3Model): Sa3Model => { setSeisUi(m.seis ? parseSeis3Ui(m.seis) : seis3Default(!!m.selfWeight)); setWindUi(m.wind ? parseWind3Ui(m.wind) : WIND3_DEFAULT); const { seis: _s, wind: _w, ...rest } = m; void _s; void _w; return rest; };
  const withSeis = (m: Sa3Model): Sa3Model => { const u = seis3ToSave(seisUi), w = wind3ToSave(windUi); return { ...m, ...(u ? { seis: u } : {}), ...(w ? { wind: w } : {}) }; };
  useEffect(() => { const d = draftLoad3(); if (d) { setModel(takeSeis(d.model)); setName(d.name); } setReady(true); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!ready) return; const t = setTimeout(() => draftSave3(name, withSeis(model)), 400); return () => clearTimeout(t); }, [model, name, ready, seisUi, windUi]); // eslint-disable-line react-hooks/exhaustive-deps

  const probs = useMemo(() => problems3(model), [model]);
  // Every edit goes through the undo history, as in the 2D editor. Typing in a table is grouped: edits less than 0.7 s
  // apart are one undo step. Taps on the 3D view, Copy floor up, the grid-frame maker, opening and Start from are
  // always a step of their own; a drag with Move is one step.
  const [hist, setHist] = useState<Hist<Sa3Model>>({ past: [], future: [] });
  const modelRef = useRef(model); modelRef.current = model;
  const lastPush = useRef(0);
  const pushHist = (force = false) => {
    const now = Date.now();
    if (force || now - lastPush.current > 700) { const cur = modelRef.current; setHist((h) => remember(h, cur)); }
    lastPush.current = force ? 0 : now;
  };
  const upd = (f: (m: Sa3Model) => Sa3Model) => { pushHist(); setModel(f); };
  const edit = (f: (m: Sa3Model) => Sa3Model) => { pushHist(true); setModel(f); };
  const live = (f: (m: Sa3Model) => Sa3Model) => setModel(f);
  const doUndo = () => { const x = undo(hist, modelRef.current); if (x) { setHist(x.h); setModel(x.m); lastPush.current = 0; setMsg(`Undone. ${x.h.past.length ? `${x.h.past.length} more step${x.h.past.length > 1 ? "s" : ""} back.` : "That was the first step."}`); } };
  const doRedo = () => { const x = redo(hist, modelRef.current); if (x) { setHist(x.h); setModel(x.m); lastPush.current = 0; setMsg("Redone."); } };
  useEffect(() => { // Ctrl/Cmd+Z undo, Ctrl+Y or Ctrl+Shift+Z redo; not while typing, where the box keeps its own undo
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.closest("input, textarea, select") || t.isContentEditable)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) { e.preventDefault(); doUndo(); }
      else if (mod && (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))) { e.preventDefault(); doRedo(); }
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  });
  const fresh = (m: Sa3Model, nm: string, note: string) => { const mm = takeSeis(m); edit(() => mm); setName(nm); setCurrent(null); setSelM(null); setOpenList(null); setMsg(note); };

  const startFrom = (k: string) => {
    if (!k) return;
    if (!window.confirm("Replace the model you're editing? Save it first if you want to keep it.")) return;
    if (k === "empty") return fresh(EMPTY3, "", "Started a new 3D model: one fixed column with a wind load at the top.");
    if (k === "from2d") {
      const d = draftLoad();
      if (!d) return setMsg("There's no 2D model on this device yet. Open the 2D frame tab and draw one first.");
      const { model: m, unsupported } = from2d(d.model);
      return fresh(m, d.name ? `${d.name} (3D)` : "", unsupported.length
        ? `Copied the 2D model into the plane Z = 0. These parts don't carry over yet, so the answers will differ from 2D: ${unsupported.join("; ")}.`
        : "Copied the 2D model into the plane Z = 0, with out-of-plane movement held at every node. Add nodes in Z to make it 3D.");
    }
    const ex = EXAMPLES_3D.find((e) => e.key === k);
    if (ex) fresh(ex.model, ex.name, `Started from "${ex.name}".`);
  };

  const save = async () => {
    const nm = name.trim() || "Untitled 3D frame"; setName(nm);
    const same = current && current.name === nm ? current : null;
    const res = await cloudSave3(nm, withSeis(model), same?.where === "account" ? same.id : undefined);
    if (res.ok) { setCurrent({ id: res.data.id, name: nm, where: "account" }); setMsg(`Saved "${nm}" to your account.`); return; }
    const rec = deviceSave3(nm, withSeis(model), same?.where === "device" ? same.id : undefined);
    setCurrent({ id: rec.id, name: nm, where: "device" }); setMsg(`Saved "${nm}" on this device. ${res.reason}`);
  };
  const showOpen = async () => {
    if (openList) { setOpenList(null); return; }
    const dev = deviceList3(); setOpenList(dev); setCloudNote("Checking your account…");
    const c = await cloudList3();
    if (c.ok) { setOpenList([...c.data, ...dev]); setCloudNote(null); } else setCloudNote(c.reason);
  };
  const removeSaved = async (m: Saved3) => {
    if (!window.confirm(`Delete "${m.name}" from ${m.where === "account" ? "your account" : "this device"}? This can't be undone.`)) return;
    if (m.where === "device") deviceDelete3(m.id); else { const x = await cloudDelete3(m.id); if (!x.ok) { setMsg(x.reason); return; } }
    setOpenList((l) => l?.filter((x) => !(x.id === m.id && x.where === m.where)) ?? null);
    if (current?.id === m.id) setCurrent(null);
  };
  const download = () => {
    const nm = name.trim() || "frame3d", url = URL.createObjectURL(toFile3(nm, withSeis(model))), a = document.createElement("a");
    a.href = url; a.download = `${nm.replace(/[^\w\- ]+/g, "").trim() || "frame3d"}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const upload = async (f: File | undefined) => {
    if (!f) return;
    const x = await fromFile3(f);
    if (!x) { setMsg("That file isn't a CEMP 3D frame model."); return; }
    fresh(x.model, x.name, `Opened "${x.name}" from the file.`);
  };

  const ml = model.memberLoads ?? [], sm = model.members.find((b) => b.id === selM);
  const setMem = (id: string, p: Partial<Sa3Model["members"][number]>) => upd((m) => ({ ...m, members: m.members.map((b) => (b.id === id ? { ...b, ...p } : b)) }));
  const nodeOpts = model.nodes.map((n) => <option key={n.id} value={n.id}>{n.id}</option>);

  return (
    <section className="sa-3ded" aria-label="3D model editor">
      <div className="sa-file panel">
        <div className="sa-3ded-row">
          <label className="sa-name">Model name<input value={name} maxLength={120} placeholder="Untitled 3D frame" onChange={(e) => setName(e.target.value)} /></label>
          <label className="sa-ex">Start from<select value="" onChange={(e) => startFrom(e.target.value)}>
            <option value="">Choose…</option>
            <optgroup label="Built-in 3D models">{EXAMPLES_3D.map((e) => <option key={e.key} value={e.key}>{e.name}</option>)}</optgroup>
            <option value="from2d">Copy my 2D model</option><option value="empty">New 3D model</option>
          </select></label>
        </div>
        <div className="sa-3ded-btns">
          <button type="button" className="chip" disabled={!hist.past.length} title="Undo (Ctrl+Z)" onClick={doUndo}>Undo</button>
          <button type="button" className="chip" disabled={!hist.future.length} title="Redo (Ctrl+Y)" onClick={doRedo}>Redo</button>
          <button type="button" className="chip" onClick={save}>Save</button>
          <button type="button" className={`chip${openList ? " on" : ""}`} onClick={showOpen}>Open saved…</button>
          <button type="button" className="chip" onClick={download}>Download .json</button>
          <label className="chip">Upload .json<input type="file" accept=".json,application/json" hidden onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} /></label>
        </div>
        {msg && <p className="fine sa-msg">{msg}</p>}
        {openList && (
          <div className="sa-open">
            {cloudNote && <p className="fine">{cloudNote}</p>}
            {openList.length === 0 ? <p className="fine">No saved 3D models yet.</p> : (
              <ul>{openList.map((m) => (
                <li key={`${m.where}${m.id}`}>
                  <button type="button" className="sa-open-btn" onClick={() => { fresh(m.model, m.name, `Opened "${m.name}".`); setCurrent({ id: m.id, name: m.name, where: m.where }); }}><b>{m.name}</b>
                    <small>{m.where === "account" ? "Account" : "This device"} · {m.model.nodes.length} nodes, {m.model.members.length} members · {new Date(m.updated).toLocaleString()}</small></button>
                  <button type="button" className="sa-x" aria-label={`Delete ${m.name}`} onClick={() => removeSaved(m)}>×</button>
                </li>))}</ul>)}
          </div>
        )}
      </div>

      <details className="panel sa3-draw-panel" open>
        <summary className="sa-h3">Draw on the 3D view</summary>
        <Sa3dDrawCanvas model={model} edit={edit} live={live} say={setMsg} />
        <CopyFloor model={model} apply={(m, note) => { edit(() => m); setMsg(note); }} />
      </details>

      <details className="panel sa3-grid-panel">
        <summary className="sa-h3">Make a grid frame</summary>
        <GridMaker make={(m, note) => { if (!window.confirm("Replace the model you're editing with this grid frame? You can undo it.")) return; edit(() => m); setSelM(null); setCurrent(null); setMsg(note); }} />
      </details>

      <div className="panel sa-3ded-data">
        <div className="sa-tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} className={`sa-tab${tab === t ? " on" : ""}`} onClick={() => setTab(t)}>
              {t === "nodes" ? `Nodes (${model.nodes.length})` : t === "members" ? `Members (${model.members.length})` : t === "supports" ? `Supports (${model.supports.length})`
                : t === "loads" ? `Node loads (${model.loads.length})` : `Member loads (${ml.length})`}
            </button>))}
        </div>

        {tab === "nodes" && (<>
          <div className="tbl-wrap"><table className="sa-tbl">
            <thead><tr><th>Node</th><th>X (m)</th><th>Y (m), up</th><th>Z (m)</th><th /></tr></thead>
            <tbody>{model.nodes.map((n) => (
              <tr key={n.id}>
                <td><input className="sa-id" aria-label={`Name of node ${n.id}`} defaultValue={n.id} onBlur={(e) => { const v = e.target.value.trim().slice(0, 12); if (v !== n.id) { if (v && !model.nodes.some((q) => q.id === v)) upd((m) => renameNode3(m, n.id, v)); else e.target.value = n.id; } }} /></td>
                {(["x", "y", "z"] as const).map((k) => <td key={k}><N label={`${k.toUpperCase()} of node ${n.id} in m`} v={r(n[k] / 1000)} set={(v) => upd((m) => ({ ...m, nodes: m.nodes.map((q) => (q.id === n.id ? { ...q, [k]: v * 1000 } : q)) }))} /></td>)}
                <td><button type="button" className="sa-x" aria-label={`Remove node ${n.id}`} onClick={() => upd((m) => removeNode3(m, n.id))}>×</button></td>
              </tr>))}</tbody>
          </table></div>
          <button type="button" className="chip" onClick={() => { const l = model.nodes[model.nodes.length - 1]; upd((m) => addNode3(m, l?.x ?? 0, l?.y ?? 0, (l?.z ?? 0) + 1000)); }}>Add node</button>
          <p className="fine">Y points up, as in 2D. Removing a node removes its members, support and loads.</p>
        </>)}

        {tab === "members" && (<>
          <div className="tbl-wrap"><table className="sa-tbl">
            <thead><tr><th>Member</th><th>End a</th><th>End b</th><th>Section</th><th>Pinned at a</th><th>Pinned at b</th><th>Truss bar</th><th /></tr></thead>
            <tbody>{model.members.map((b) => (
              <tr key={b.id} className={selM === b.id ? "on" : undefined}>
                <td><button type="button" className={`sa-mchip${selM === b.id ? " on" : ""}`} onClick={() => setSelM(selM === b.id ? null : b.id)}>{b.id}</button></td>
                <td><select aria-label={`End a of ${b.id}`} value={b.a} onChange={(e) => setMem(b.id, { a: e.target.value })}>{nodeOpts}</select></td>
                <td><select aria-label={`End b of ${b.id}`} value={b.b} onChange={(e) => setMem(b.id, { b: e.target.value })}>{nodeOpts}</select></td>
                <td><select className="sa-sec" aria-label={`Section of ${b.id}`} value={b.sec && sec3Props(b.sec) ? b.sec : ""} onChange={(e) => { const p = sec3Props(e.target.value); if (p) setMem(b.id, p); }}>
                  <option value="" disabled>Custom values</option>
                  {GROUPS.map((g) => <optgroup key={g} label={g}>{LIBRARY.filter((x) => x.group === g).map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}</optgroup>)}
                </select></td>
                <td><input type="checkbox" aria-label={`${b.id} pinned at end a`} checked={!!b.ra} disabled={!!b.truss} onChange={(e) => setMem(b.id, { ra: e.target.checked || undefined })} /></td>
                <td><input type="checkbox" aria-label={`${b.id} pinned at end b`} checked={!!b.rb} disabled={!!b.truss} onChange={(e) => setMem(b.id, { rb: e.target.checked || undefined })} /></td>
                <td><input type="checkbox" aria-label={`${b.id} is a truss bar`} checked={!!b.truss} onChange={(e) => setMem(b.id, { truss: e.target.checked || undefined })} /></td>
                <td><button type="button" className="sa-x" aria-label={`Remove member ${b.id}`} onClick={() => upd((m) => removeMember3(m, b.id))}>×</button></td>
              </tr>))}</tbody>
          </table></div>
          <AddMember model={model} add={(a, b) => upd((m) => addMember3(m, a, b))} />
          {sm && (
            <div className="sa-3ded-card">
              <b>Member {sm.id} values</b>
              <div className="sa-3ded-grid">
                <label>E (MPa)<N label="E" v={r(sm.E, 0)} set={(v) => v > 0 && setMem(sm.id, { E: v, sec: undefined })} /></label>
                <label>G (MPa)<N label="G" v={r(sm.G, 0)} set={(v) => v > 0 && setMem(sm.id, { G: v, sec: undefined })} /></label>
                <label>A (mm²)<N label="A" v={r(sm.A, 1)} set={(v) => v > 0 && setMem(sm.id, { A: v, sec: undefined })} /></label>
                <label>Iz (×10⁶ mm⁴)<N label="Iz" v={r(sm.Iz / 1e6)} set={(v) => v > 0 && setMem(sm.id, { Iz: v * 1e6, sec: undefined })} /></label>
                <label>Iy (×10⁶ mm⁴)<N label="Iy" v={r(sm.Iy / 1e6)} set={(v) => v > 0 && setMem(sm.id, { Iy: v * 1e6, sec: undefined })} /></label>
                <label>J (×10⁶ mm⁴)<N label="J" v={r(sm.J / 1e6, 5)} set={(v) => v > 0 && setMem(sm.id, { J: v * 1e6, sec: undefined })} /></label>
                <label>Roll (°)<N label="Roll" v={sm.roll ?? 0} set={(v) => setMem(sm.id, { roll: v || undefined })} /></label>
                <label>γ (kN/m³)<N label="Unit weight" v={sm.g ?? 77} set={(v) => v > 0 && setMem(sm.id, { g: v })} /></label>
              </div>
              <p className="fine">Iz is for bending in the member&apos;s local x-y plane (local y points up for a member that isn&apos;t vertical), Iy for the x-z plane, J for torsion. Roll turns the section about its own axis. Changing a value marks the member as custom values, so the steel checks skip it.</p>
            </div>
          )}
          <label className="fine sa-3ded-sw"><input type="checkbox" checked={!!model.selfWeight} onChange={(e) => upd((m) => ({ ...m, selfWeight: e.target.checked || undefined }))} /> Include self-weight as dead load (γ·A down along Y; truss bars half at each end)</label>
          <p className="fine">Pinned at a or b frees both bending moments at that end (a hinge); torsion and axial force still pass. Picking a section fills E, G, A, Iz, Iy, J and γ. Steel from the section tables; concrete from the gross b×h with E = 4,700√f′c (NSCP 2015 Sec. 419.2.2.1). Pick a member&apos;s name to see or change its values.</p>
        </>)}

        {tab === "supports" && (<>
          <div className="tbl-wrap"><table className="sa-tbl">
            <thead><tr><th>Node</th><th>Type</th>{DOFS3.map((d) => <th key={d}>{d}</th>)}</tr></thead>
            <tbody>{model.nodes.map((n) => {
              const s = model.supports.find((x) => x.node === n.id), kind = supportKind3(s);
              return (
                <tr key={n.id}>
                  <td>{n.id}</td>
                  <td><select aria-label={`Support at ${n.id}`} value={kind} onChange={(e) => upd((m) => setSupport3(m, n.id, e.target.value))}>
                    <option value="free">None</option>{SUPPORT3.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
                    {kind === "custom" && <option value="custom" disabled>Custom</option>}
                  </select></td>
                  {DOFS3.map((d) => <td key={d}>{typeof s?.[d] === "number" ? <span className="fine" title="Spring (N/mm or N·mm/rad)">spring</span>
                    : <input type="checkbox" aria-label={`Hold ${d} at ${n.id}`} checked={s?.[d] === true} onChange={(e) => upd((m) => toggleDof3(m, n.id, d, e.target.checked))} />}</td>)}
                </tr>);
            })}</tbody>
          </table></div>
          <p className="fine">ux, uy, uz hold movement along X, Y, Z; rx, ry, rz hold rotation about them. Every node is listed; tick what the support holds.</p>
        </>)}

        {tab === "loads" && (<>
          <div className="tbl-wrap"><table className="sa-tbl">
            <thead><tr><th>Node</th><th>Fx (kN)</th><th>Fy (kN)</th><th>Fz (kN)</th><th>Mx (kN·m)</th><th>My (kN·m)</th><th>Mz (kN·m)</th><th>Case</th><th /></tr></thead>
            <tbody>{model.loads.map((l, i) => {
              const set = (p: Partial<typeof l>) => upd((m) => ({ ...m, loads: m.loads.map((q, j) => (j === i ? { ...q, ...p } : q)) }));
              return (
                <tr key={i}>
                  <td><select aria-label={`Node of load ${i + 1}`} value={l.node} onChange={(e) => set({ node: e.target.value })}>{nodeOpts}</select></td>
                  {(["Fx", "Fy", "Fz"] as const).map((k) => <td key={k}><N label={`${k} of load ${i + 1} in kN`} v={r((l[k] ?? 0) / 1000)} set={(v) => set({ [k]: v * 1000 })} /></td>)}
                  {(["Mx", "My", "Mz"] as const).map((k) => <td key={k}><N label={`${k} of load ${i + 1} in kN·m`} v={r((l[k] ?? 0) / 1e6)} set={(v) => set({ [k]: v * 1e6 })} /></td>)}
                  <td><Case label={`Case of load ${i + 1}`} v={l.lc} set={(c) => set({ lc: c })} /></td>
                  <td><button type="button" className="sa-x" aria-label={`Remove load ${i + 1}`} onClick={() => upd((m) => ({ ...m, loads: m.loads.filter((_, j) => j !== i) }))}>×</button></td>
                </tr>);
            })}</tbody>
          </table></div>
          <button type="button" className="chip" disabled={!model.nodes.length} onClick={() => upd((m) => ({ ...m, loads: [...m.loads, { node: m.nodes[m.nodes.length - 1].id, Fy: -10000, lc: "D" }] }))}>Add node load</button>
          <p className="fine">Forces along the global axes, positive along +X, +Y (up), +Z; moments by the right-hand rule. Cases: {LOAD_CASES.map((k) => `${k} ${CASE_LABEL[k]}`).join(", ")}.</p>
        </>)}

        {tab === "mloads" && (<>
          <div className="tbl-wrap"><table className="sa-tbl">
            <thead><tr><th>Member</th><th>Type</th><th>Axes</th><th>Direction</th><th>Value</th><th>Where (m from end a)</th><th>Case</th><th /></tr></thead>
            <tbody>{ml.map((l, i) => {
              const set = (p: Partial<typeof l>) => upd((m) => ({ ...m, memberLoads: (m.memberLoads ?? []).map((q, j) => (j === i ? { ...q, ...p } : q)) }));
              const swap = (q: typeof l) => upd((m) => ({ ...m, memberLoads: (m.memberLoads ?? []).map((x, j) => (j === i ? q : x)) }));
              const type = loadType3(l), d = loadDir3(l), L = memberLen3(model, l.member), base = { member: l.member, axes: l.axes, lc: l.lc };
              return (
                <tr key={i}>
                  <td><select aria-label={`Member of load ${i + 1}`} value={l.member} onChange={(e) => set({ member: e.target.value })}>{model.members.map((b) => <option key={b.id} value={b.id}>{b.id}</option>)}</select></td>
                  <td><select aria-label={`Type of load ${i + 1}`} value={type} onChange={(e) => {
                    const t = e.target.value;
                    if (t === "point") swap({ ...base, kind: "point", at: r(L / 2, 0), [`P${d}`]: -10000 });
                    else if (t === "partial") swap({ ...base, from: 0, to: r(L / 2, 0), [`w${d}`]: -10, [`w${d}2`]: -10 });
                    else swap({ ...base, [`w${d}`]: -10 });
                  }}><option value="uniform">Uniform, whole member</option><option value="partial">Partial or varying</option><option value="point">Point</option></select></td>
                  <td><select aria-label={`Axes of load ${i + 1}`} value={l.axes ?? "local"} onChange={(e) => set({ axes: e.target.value as "local" | "global" })}><option value="global">Global X, Y, Z</option><option value="local">Member x, y, z</option></select></td>
                  {type === "uniform" ? (<>
                    <td className="fine">wx, wy, wz</td>
                    <td>{(["wx", "wy", "wz"] as const).map((k) => <N key={k} w="4rem" label={`${k} of load ${i + 1} in kN/m`} v={r(l[k] ?? 0)} set={(v) => set({ [k]: v })} />)} <span className="fine">kN/m</span></td>
                    <td className="fine">whole length</td>
                  </>) : (<>
                    <td><select aria-label={`Direction of load ${i + 1}`} value={d} onChange={(e) => { const n = e.target.value as "x" | "y" | "z"; const q: Record<string, unknown> = { ...l }; for (const k of ["x", "y", "z"]) { delete q[`w${k}`]; delete q[`w${k}2`]; delete q[`P${k}`]; }
                      if (type === "point") q[`P${n}`] = l[`P${d}`] ?? 0; else { q[`w${n}`] = l[`w${d}`] ?? 0; q[`w${n}2`] = l[`w${d}2`] ?? l[`w${d}`] ?? 0; } swap(q as typeof l); }}>
                      {(["x", "y", "z"] as const).map((k) => <option key={k} value={k}>{l.axes === "global" ? k.toUpperCase() : k}</option>)}</select></td>
                    {type === "point"
                      ? (<><td><N w="4.5rem" label={`P of load ${i + 1} in kN`} v={r((l[`P${d}`] ?? 0) / 1000)} set={(v) => set({ [`P${d}`]: v * 1000 })} /> <span className="fine">kN</span></td>
                        <td>at <N w="4rem" label={`Position of load ${i + 1} in m`} v={r((l.at ?? 0) / 1000)} set={(v) => set({ at: v * 1000 })} /></td></>)
                      : (<><td><N w="4rem" label={`w at start of load ${i + 1} in kN/m`} v={r(l[`w${d}`] ?? 0)} set={(v) => set({ [`w${d}`]: v })} /> → <N w="4rem" label={`w at end of load ${i + 1} in kN/m`} v={r(l[`w${d}2`] ?? l[`w${d}`] ?? 0)} set={(v) => set({ [`w${d}2`]: v })} /> <span className="fine">kN/m</span></td>
                        <td><N w="4rem" label={`Start of load ${i + 1} in m`} v={r((l.from ?? 0) / 1000)} set={(v) => set({ from: v * 1000 })} /> to <N w="4rem" label={`End of load ${i + 1} in m`} v={r((l.to ?? L) / 1000)} set={(v) => set({ to: v * 1000 })} /></td></>)}
                  </>)}
                  <td><Case label={`Case of member load ${i + 1}`} v={l.lc} set={(c) => set({ lc: c })} /></td>
                  <td><button type="button" className="sa-x" aria-label={`Remove member load ${i + 1}`} onClick={() => upd((m) => ({ ...m, memberLoads: (m.memberLoads ?? []).filter((_, j) => j !== i) }))}>×</button></td>
                </tr>);
            })}</tbody>
          </table></div>
          <button type="button" className="chip" disabled={!model.members.length} onClick={() => upd((m) => ({ ...m, memberLoads: [...(m.memberLoads ?? []), { member: m.members[m.members.length - 1].id, axes: "global", wy: -10, lc: "D" }] }))}>Add member load</button>
          <p className="fine">Per metre of member length. Global wy −10 is 10 kN/m downwards. A partial load runs from its start to its end point, measured from end a, and varies straight from its start value to its end value. A point load acts at its distance from end a.</p>
        </>)}
      </div>

      {probs.length === 0 && (
        <details className="panel sa3-seis-panel">
          <summary className="sa-h3">Modal analysis and seismic forces (NSCP 2015 Sec. 208)</summary>
          <Sa3dSeismic model={model} edit={edit} say={setMsg} ui={seisUi} setUi={setSeisUi} />
        </details>
      )}
      {probs.length === 0 && (
        <details className="panel sa3-seis-panel">
          <summary className="sa-h3">Wind forces (NSCP 2015 Sec. 207)</summary>
          <Sa3dWind model={model} edit={edit} say={setMsg} ui={windUi} setUi={setWindUi} />
        </details>
      )}

      {probs.length > 0
        ? <div className="panel"><p className="err">Fix these before the model can be solved:</p><ul className="fine">{probs.map((p) => <li key={p}>{p}</li>)}</ul></div>
        : <div className="panel sa-3d"><h3 className="sa-h3">Results</h3><Sa3dResults model={model} name={name} seisUi={seisUi} windUi={windUi} /></div>}
    </section>
  );
}

function AddMember({ model, add }: { model: Sa3Model; add: (a: string, b: string) => void }) {
  const ids = model.nodes.map((n) => n.id), [a, setA] = useState(ids[0] ?? ""), [b, setB] = useState(ids[1] ?? "");
  const ok = a && b && a !== b && ids.includes(a) && ids.includes(b);
  const dupe = model.members.some((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
  return (
    <div className="sa-3ded-add">
      <label className="fine">From <select value={a} onChange={(e) => setA(e.target.value)}>{ids.map((id) => <option key={id} value={id}>{id}</option>)}</select></label>
      <label className="fine">to <select value={b} onChange={(e) => setB(e.target.value)}>{ids.map((id) => <option key={id} value={id}>{id}</option>)}</select></label>
      <button type="button" className="chip" disabled={!ok || dupe} onClick={() => add(a, b)}>Add member</button>
      {dupe && <span className="fine">Those nodes are already joined.</span>}
    </div>
  );
}

/** v3.13.0 (SA-25): copy a floor (nodes at one level, the members in it and their loads) up by a storey height, with
 *  columns joining each copied node to the one below. */
function CopyFloor({ model, apply }: { model: Sa3Model; apply: (m: Sa3Model, note: string) => void }) {
  const lv = levels3(model), [y0, setY0] = useState<number | null>(null), [h, setH] = useState(3.5), [cols, setCols] = useState(true);
  const from = y0 != null && lv.includes(y0) ? y0 : lv[lv.length - 1];
  if (from == null) return null;
  return (
    <div className="sa-3ded-add">
      <label className="fine">Copy the floor at <select value={from} onChange={(e) => setY0(Number(e.target.value))}>{lv.map((y) => <option key={y} value={y}>Y {(y / 1000).toFixed(3)} m</option>)}</select></label>
      <label className="fine">up by <N label="Storey height in m" w="4rem" v={h} set={(v) => setH(v)} /> m</label>
      <label className="fine"><input type="checkbox" checked={cols} onChange={(e) => setCols(e.target.checked)} /> with columns</label>
      <button type="button" className="chip" disabled={!(h > 0)} onClick={() => {
        const r = copyFloorUp(model, from, h * 1000, cols);
        apply(r.m, r.members || r.nodes ? `Copied the floor at Y ${(from / 1000).toFixed(3)} m up to Y ${((from + h * 1000) / 1000).toFixed(3)} m: ${r.nodes} new nodes and ${r.members} new members, with the floor's member loads. Supports and node loads weren't copied.` : "Nothing new to copy: that level is already there.");
      }}>Copy floor up</button>
    </div>
  );
}


/** v3.14.0 (SA-26): the grid-frame maker. Bays and storeys as lists in metres ("6, 6, 4.5" or "3 x 6"), sections from
 *  the library, base supports, beam loads by case and an optional wind load per floor. Builds with lib/sa/grid3d.ts. */
function GridMaker({ make }: { make: (m: Sa3Model, note: string) => void }) {
  const d = GRID_DEFAULT, mm = (v: number[]) => v.map((x) => x / 1000).join(", ");
  const [tx, setTx] = useState(mm(d.x)), [tz, setTz] = useState(mm(d.z)), [th, setTh] = useState(mm(d.h));
  const [g, setG] = useState<GridSpec>(d);
  const x = parseSpans(tx), z = parseSpans(tz), h = parseSpans(th);
  const spec: GridSpec = { ...g, x: x ?? [], z: z ?? [], h: h ?? [] };
  const bad = [...(!x ? ["Write the X bays as spans in m, like 6, 6, 4.5 or 3 x 6."] : []), ...(!z ? ["Write the Z bays as spans in m."] : []), ...(!h ? ["Write the storey heights in m, bottom first."] : []),
    ...(x && z && h ? gridProblems(spec) : [])];
  const set = (p: Partial<GridSpec>) => setG((q) => ({ ...q, ...p }));
  const secSel = (v: string, on: (k: string) => void, label: string) => (
    <select className="sa-sec" aria-label={label} value={v} onChange={(e) => on(e.target.value)}>
      {GROUPS.map((gr) => <optgroup key={gr} label={gr}>{LIBRARY.filter((q) => q.group === gr).map((q) => <option key={q.key} value={q.key}>{q.name}</option>)}</optgroup>)}
    </select>);
  return (
    <div className="sa3-grid">
      <div className="sa-3ded-grid">
        <label>Bays along X (m)<input value={tx} onChange={(e) => setTx(e.target.value)} placeholder="6, 6" /></label>
        <label>Bays along Z (m)<input value={tz} onChange={(e) => setTz(e.target.value)} placeholder="5" /></label>
        <label>Storey heights (m)<input value={th} onChange={(e) => setTh(e.target.value)} placeholder="3.5, 3.5" /></label>
        <label>Columns{secSel(g.col, (k) => set({ col: k }), "Column section")}</label>
        <label>Beams{secSel(g.beam, (k) => set({ beam: k }), "Beam section")}</label>
        <label>Bases<select value={g.base} onChange={(e) => set({ base: e.target.value as GridSpec["base"] })}><option value="fixed">Fixed</option><option value="pinned">Pinned</option></select></label>
        <label>Floor beams D (kN/m)<N label="Floor beam dead load" v={g.floorD} set={(v) => set({ floorD: v })} /></label>
        <label>Floor beams L (kN/m)<N label="Floor beam live load" v={g.floorL} set={(v) => set({ floorL: v })} /></label>
        <label>Roof beams D (kN/m)<N label="Roof beam dead load" v={g.roofD} set={(v) => set({ roofD: v })} /></label>
        <label>Roof beams Lr (kN/m)<N label="Roof beam live load" v={g.roofLr} set={(v) => set({ roofLr: v })} /></label>
        <label>Wind along X per floor (kN)<N label="Wind per floor" v={g.windX} set={(v) => set({ windX: v })} /></label>
      </div>
      <label className="fine sa-3ded-sw"><input type="checkbox" checked={g.selfWeight} onChange={(e) => set({ selfWeight: e.target.checked })} /> Include self-weight as dead load</label>
      {bad.length > 0 && <ul className="fine err">{bad.map((b) => <li key={b}>{b}</li>)}</ul>}
      <button type="button" className="chip" disabled={bad.length > 0} onClick={() => { const m = gridFrame(spec); make(m, gridSummary(spec, m)); }}>Make the frame</button>
      <p className="fine">Beam loads are line loads you work out from your floor loads and tributary widths; they go on every beam, both ways. Wind is shared equally by the nodes of each floor. Grid lines are lettered along X and numbered along Z, with the level after the dash (A1-0 is a base). Making a frame replaces the model; Undo brings the old one back.</p>
    </div>
  );
}
