"use client";
// v2.16.0 Structural Analysis page (SA-03): edit a 2D frame in tables, see it drawn, and read reactions,
// displacements and N/V/M diagrams. The engine (lib/sa) runs in the browser on every change.
import { useEffect, useMemo, useState } from "react";
import { analyse, type SaOk, type SaResult } from "@/lib/sa";
import SaSteps from "@/components/SaSteps";
import OfflineButton from "@/components/OfflineButton";
import { GROUPS, LIBRARY, memberProps, sectionBy, selfWeight } from "@/lib/sa/library";
import {
  CASE_LABEL, DEFAULT_DESIGN, LOAD_CASES, comboText, combosFor, envelope, presentCases, solveCombos,
  type Env, type LoadCase,
} from "@/lib/sa/combos";
import {
  cloudDelete, cloudList, cloudSave, deviceDelete, deviceList, deviceSave, draftLoad, draftSave, fromFile, toFile, type SavedModel,
} from "@/lib/sa/store";
import {
  DEFAULT_SECTION, DIR_LABEL, EXAMPLES, SUPPORT_LABEL, example, nextMemberId, nextNodeId, removeNode, renameNode, toEngine,
  type LoadDir, type SupportKind, type UMLoad, type UModel,
} from "@/lib/sa/ui";

export type View = "model" | "defl" | "N" | "V" | "M";
type Tab = "nodes" | "members" | "supports" | "loads";
type Sel = { kind: "node" | "member"; id: string } | null;

const W = 800, PAD = 78;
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

function Arrow({ x1, y1, x2, y2, cls }: { x1: number; y1: number; x2: number; y2: number; cls: string }) {
  const a = Math.atan2(y2 - y1, x2 - x1), h = 8;
  return (
    <g className={cls}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} />
      <path d={`M${x2},${y2} L${x2 - h * Math.cos(a - 0.4)},${y2 - h * Math.sin(a - 0.4)} L${x2 - h * Math.cos(a + 0.4)},${y2 - h * Math.sin(a + 0.4)} Z`} />
    </g>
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
  const [show, setShow] = useState<string>(startShow ?? (start === "portal-combos" ? "env:LRFD" : "all"));
  const [ready, setReady] = useState(!restore);

  // Bring back the last model from this device (after mount, so the server render and the first client render match).
  useEffect(() => {
    if (!restore) return;
    const d = draftLoad();
    if (d) { setModel(d.model); setName(d.name); setExId(""); }
    setReady(true);
  }, [restore]);
  // Keep the model as a draft on this device so a reload or going offline never loses it.
  useEffect(() => {
    if (!ready || !restore) return;
    const t = setTimeout(() => draftSave(name, model), 400);
    return () => clearTimeout(t);
  }, [model, name, ready, restore]);

  const save = async () => {
    const nm = name.trim() || "Untitled frame";
    setName(nm);
    const sameRecord = current && current.name === nm ? current : null;
    const res = await cloudSave(nm, model, sameRecord?.where === "account" ? sameRecord.id : undefined);
    if (res.ok) { setCurrent({ id: res.data.id, name: nm, where: "account" }); setMsg(`Saved "${nm}" to your account.`); return; }
    const rec = deviceSave(nm, model, sameRecord?.where === "device" ? sameRecord.id : undefined);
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
    setModel(m.model); setName(m.name); setCurrent({ id: m.id, name: m.name, where: m.where }); setExId(""); setSel(null); setOpenList(null);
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
    const url = URL.createObjectURL(toFile(nm, model));
    const a = document.createElement("a");
    a.href = url; a.download = `${nm.replace(/[^\w\- ]+/g, "").trim() || "frame"}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const upload = async (f: File | undefined) => {
    if (!f) return;
    const r = await fromFile(f);
    if (!r) { setMsg("That file isn't a CEMP frame model."); return; }
    setModel(r.model); setName(r.name); setCurrent(null); setExId(""); setSel(null); setMsg(`Opened "${r.name}" from the file. Save to keep it here.`);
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
  const engineModel = useMemo(() => toEngine(model, factors), [model, factors]);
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

  // ---- geometry: model metres → screen px (y up in the model, down on screen) ----
  const geo = useMemo(() => {
    const xs = model.nodes.map((n) => n.x), ys = model.nodes.map((n) => n.y);
    const minx = Math.min(...xs, 0), maxx = Math.max(...xs, 1), miny = Math.min(...ys, 0), maxy = Math.max(...ys, 0);
    const dx = Math.max(maxx - minx, 1e-6), dy = maxy - miny;
    const sc = Math.min((W - 2 * PAD) / dx, dy > 1e-6 ? 380 / dy : Infinity);
    const H = Math.max(260, dy * sc + 2 * PAD);
    const ox = (W - dx * sc) / 2 - minx * sc;
    return { sc, H, X: (x: number) => ox + x * sc, Y: (y: number) => H / 2 + ((maxy + miny) / 2 - y) * sc };
  }, [model.nodes]);
  const nodeAt = (id: string) => model.nodes.find((n) => n.id === id);

  // ---- edits ----
  const upd = (fn: (m: UModel) => UModel) => setModel((m) => fn(m));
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
    setExId(id); setModel(example(id)); setSel(null); setName(""); setCurrent(null);
    setShow(id === "portal-combos" ? "env:LRFD" : "all"); if (id === "portal-combos") setView("M");
  };
  const clearAll = () => { setExId(""); setModel({ nodes: [{ id: "A", x: 0, y: 0 }, { id: "B", x: 6, y: 0 }], members: [{ id: "AB", a: "A", b: "B", ...DEFAULT_SECTION, ra: false, rb: false }], supports: [{ node: "A", kind: "pin" }, { node: "B", kind: "rollerY" }], loads: [], mloads: [] }); setView("model"); setName(""); setCurrent(null); };

  // ---- drawing helpers ----
  const memberGeom = (id: string) => {
    const b = model.members.find((x) => x.id === id); if (!b) return null;
    const A = nodeAt(b.a), B = nodeAt(b.b); if (!A || !B) return null;
    const L = Math.hypot(B.x - A.x, B.y - A.y); if (L < 1e-9) return null;
    const c = (B.x - A.x) / L, s = (B.y - A.y) / L;
    return { A, B, L, c, s };
  };
  // screen point at distance x (m) along a member, offset d px towards its local +y
  const along = (g: NonNullable<ReturnType<typeof memberGeom>>, x: number, d = 0) => ({
    X: geo.X(g.A.x + g.c * x) - g.s * d, Y: geo.Y(g.A.y + g.s * x) - g.c * d,
  });

  const diagramScale = useMemo(() => {
    if (!ok) return 1;
    let mx = 0;
    if (env) for (const e of Object.values(env.members)) {
      const arr = shownView === "N" ? [...e.Nmax, ...e.Nmin] : shownView === "V" ? [...e.Vmax, ...e.Vmin] : [...e.Mmax, ...e.Mmin];
      for (const v of arr) mx = Math.max(mx, Math.abs(v));
    }
    else for (const r of Object.values(ok.members)) {
      const arr = shownView === "N" ? r.diagram.N : shownView === "V" ? r.diagram.V : r.diagram.M;
      for (const v of arr) mx = Math.max(mx, Math.abs(v));
    }
    // below 0.001 kN or 0.001 kN·m everywhere is round-off (a truss bar's moment): draw nothing
    return mx > (shownView === "M" ? 1000 : 1) ? 60 / mx : 0;
  }, [ok, env, shownView]);
  const deflScale = useMemo(() => {
    if (!ok) return 0;
    let mx = 0;
    for (const r of Object.values(ok.members)) mx = Math.max(mx, Math.abs(r.diagram.max.v[0]), Math.abs(r.diagram.max.v[1]));
    for (const d of Object.values(ok.disp)) mx = Math.max(mx, Math.abs(d.ux), Math.abs(d.uy));
    return mx > 1e-6 ? 45 / (mx * geo.sc / 1000) : 0; // px of the largest movement / (px per mm)
  }, [ok, geo.sc]);

  const supportGlyph = (id: string, kind: SupportKind) => {
    const n = nodeAt(id); if (!n) return null;
    const x = geo.X(n.x), y = geo.Y(n.y);
    if (kind === "fixed") return (
      <g key={`s${id}`} className="sa-sup"><rect x={x - 16} y={y + 1} width={32} height={9} className="hatch" /><line x1={x - 18} y1={y + 1} x2={x + 18} y2={y + 1} /></g>
    );
    if (kind === "rollerX") return (
      <g key={`s${id}`} className="sa-sup"><path d={`M${x},${y} L${x - 15},${y - 9} L${x - 15},${y + 9} Z`} /><line x1={x - 22} y1={y - 12} x2={x - 22} y2={y + 12} /></g>
    );
    return (
      <g key={`s${id}`} className="sa-sup">
        <path d={`M${x},${y} L${x - 10},${y + 15} L${x + 10},${y + 15} Z`} />
        {kind === "rollerY" ? <line x1={x - 13} y1={y + 21} x2={x + 13} y2={y + 21} /> : <line x1={x - 14} y1={y + 16} x2={x + 14} y2={y + 16} />}
      </g>
    );
  };

  const loadGlyphs = () => {
    const out: React.ReactNode[] = [];
    const only = showKey.startsWith("case:") ? showKey.slice(5) : null;
    const tag = (lc?: LoadCase) => (cases.size > 1 || (lc ?? "D") !== "D" ? ` ${lc ?? "D"}` : "");
    for (const l of model.loads) {
      if (only && (l.lc ?? "D") !== only) continue;
      const n = nodeAt(l.node); if (!n) continue;
      const x = geo.X(n.x), y = geo.Y(n.y), F = Math.hypot(l.Fx, l.Fy);
      if (F > 0) {
        const ux = l.Fx / F, uy = -l.Fy / F; // screen direction
        out.push(<g key={l.key}><Arrow x1={x - ux * 46} y1={y - uy * 46} x2={x - ux * 4} y2={y - uy * 4} cls="sa-load" />
          <text className="sa-lt" x={x - ux * 52} y={y - uy * 52 - 3} textAnchor="middle">{f(F, 1)} kN{tag(l.lc)}</text></g>);
      }
      if (l.Mz) {
        const r = 18, ccw = l.Mz > 0;
        out.push(<g key={l.key + "m"} className="sa-load"><path fill="none" d={`M${x + r},${y} A${r},${r} 0 1 ${ccw ? 0 : 1} ${x},${y - r}`} />
          <Arrow x1={x + (ccw ? 4 : -4)} y1={y - r} x2={x} y2={y - r} cls="sa-load" />
          <text className="sa-lt" x={x + r + 4} y={y - r} >{f(Math.abs(l.Mz), 1)} kN·m{tag(l.lc)}</text></g>);
      }
    }
    for (const l of model.mloads) {
      if (only && (l.lc ?? "D") !== only) continue;
      const g = memberGeom(l.member); if (!g) continue;
      const dirv = (sign: number): [number, number] => { // unit vector of the load in screen axes
        switch (l.dir) { case "gY": return [0, -sign]; case "gX": return [sign, 0]; case "ly": return [-g.s * sign, -g.c * sign]; default: return [g.c * sign, -g.s * sign]; }
      };
      if (l.kind === "point") {
        if (!l.P) continue;
        const p = along(g, Math.min(Math.max(l.at, 0), g.L)), [ux, uy] = dirv(Math.sign(l.P));
        out.push(<g key={l.key}><Arrow x1={p.X - ux * 46} y1={p.Y - uy * 46} x2={p.X - ux * 3} y2={p.Y - uy * 3} cls="sa-load" />
          <text className="sa-lt" x={p.X - ux * 52} y={p.Y - uy * 52 - 3} textAnchor="middle">{f(Math.abs(l.P), 1)} kN{tag(l.lc)}</text></g>);
        continue;
      }
      const a = Math.max(0, l.from), b = Math.min(g.L, l.to ?? g.L), wm = Math.max(Math.abs(l.w1), Math.abs(l.w2));
      if (!(b > a) || wm === 0) continue;
      const nA = Math.max(2, Math.round(((b - a) / g.L) * 9) + 1), tips: string[] = [];
      const arrows: React.ReactNode[] = [];
      for (let i = 0; i < nA; i++) {
        const xx = a + ((b - a) * i) / (nA - 1), w = l.w1 + ((l.w2 - l.w1) * (xx - a)) / (b - a);
        const len = 8 + (26 * Math.abs(w)) / wm, p = along(g, xx), [ux, uy] = dirv(Math.sign(w) || 1);
        tips.push(`${p.X - ux * len},${p.Y - uy * len}`);
        if (Math.abs(w) > 1e-9) arrows.push(<Arrow key={i} x1={p.X - ux * len} y1={p.Y - uy * len} x2={p.X - ux * 3} y2={p.Y - uy * 3} cls="sa-load thin" />);
      }
      const mid = along(g, (a + b) / 2), [ux, uy] = dirv(Math.sign(l.w1 || l.w2) || 1);
      out.push(<g key={l.key}>{arrows}<polyline className="sa-load-line" points={tips.join(" ")} />
        <text className="sa-lt" x={mid.X - ux * 44} y={mid.Y - uy * 44} textAnchor="middle">{(l.w1 === l.w2 ? `${f(Math.abs(l.w1), 1)} kN/m` : `${f(l.w1, 1)} → ${f(l.w2, 1)} kN/m`) + tag(l.lc)}</text></g>);
    }
    return out;
  };

  const diagramGlyphs = () => {
    if (!ok || !["N", "V", "M"].includes(shownView)) return null;
    const out: React.ReactNode[] = [];
    for (const b of model.members) {
      const g = memberGeom(b.id), r = ok.members[b.id]; if (!g || !r) continue;
      if (!diagramScale) continue;
      const sg = shownView === "M" ? -1 : 1;
      const e = env?.members[b.id];
      if (e) { // envelope: the max and the min curve, each filled to the member line
        const a0 = along(g, 0), b0 = along(g, g.L);
        const curves = shownView === "N" ? [e.Nmax, e.Nmin] : shownView === "V" ? [e.Vmax, e.Vmin] : [e.Mmax, e.Mmin];
        curves.forEach((vals, ci) => {
          const pts = e.x.map((x, i) => along(g, x / 1000, sg * vals[i] * diagramScale));
          out.push(<polygon key={`${b.id}e${ci}`} className={`sa-dg ${shownView} env${ci}`} points={[`${a0.X},${a0.Y}`, ...pts.map((p) => `${p.X},${p.Y}`), `${b0.X},${b0.Y}`].join(" ")} />);
          const i = ci === 0 ? vals.indexOf(Math.max(...vals)) : vals.indexOf(Math.min(...vals)), v = vals[i];
          if (Math.abs(v) * diagramScale < 6) return;
          const p = along(g, e.x[i] / 1000, sg * v * diagramScale + Math.sign(sg * v) * 12);
          out.push(<text key={`${b.id}et${ci}`} className="sa-dt" x={p.X} y={p.Y + 4} textAnchor="middle">{shownView === "M" ? f(kNm(v), 1) : f(kN(v), 1)}</text>);
        });
        continue;
      }
      const dg = r.diagram, vals = shownView === "N" ? dg.N : shownView === "V" ? dg.V : dg.M;
      const sign = shownView === "M" ? -1 : 1; // moment drawn on the tension side
      const pts = dg.x.map((x, i) => along(g, x / 1000, sign * vals[i] * diagramScale));
      const a0 = along(g, 0), b0 = along(g, g.L);
      const poly = [`${a0.X},${a0.Y}`, ...pts.map((p) => `${p.X},${p.Y}`), `${b0.X},${b0.Y}`].join(" ");
      out.push(<polygon key={b.id} className={`sa-dg ${shownView}`} points={poly} />);
      // label the largest values on this member
      const idx = [vals.indexOf(Math.max(...vals)), vals.indexOf(Math.min(...vals))];
      [...new Set(idx)].forEach((i, k) => {
        const v = vals[i]; if (Math.abs(v) * diagramScale < 6) return;
        const p = along(g, dg.x[i] / 1000, sign * v * diagramScale + Math.sign(sign * v) * 12);
        out.push(<text key={`${b.id}t${k}`} className="sa-dt" x={p.X} y={p.Y + 4} textAnchor="middle">{shownView === "M" ? f(kNm(v), 1) : f(kN(v), 1)}</text>);
      });
    }
    return out;
  };

  const deflGlyphs = () => {
    if (!ok || shownView !== "defl" || env) return null;
    return model.members.map((b) => {
      const g = memberGeom(b.id), r = ok.members[b.id]; if (!g || !r) return null;
      const da = ok.disp[b.a], db = ok.disp[b.b];
      const pts = r.diagram.x.map((xmm, i) => {
        const t = xmm / (g.L * 1000);
        const ua = da.ux * g.c + da.uy * g.s, ub = db.ux * g.c + db.uy * g.s; // axial end movement, mm
        const u = ua + (ub - ua) * t, v = r.diagram.v[i];
        const dxm = (u * g.c - v * g.s) * deflScale / 1000, dym = (u * g.s + v * g.c) * deflScale / 1000;
        return `${geo.X(g.A.x + g.c * xmm / 1000 + dxm)},${geo.Y(g.A.y + g.s * xmm / 1000 + dym)}`;
      });
      return <polyline key={b.id} className="sa-defl" points={pts.join(" ")} />;
    });
  };

  const unit = shownView === "M" ? "kN·m" : "kN";
  const viewNote = (env ? `${envMethod} envelope of ${env.n} combinations, max and min · ` : showLabel ? `${showLabel} · ` : "") + (shownView === "M" ? "Bending moment, drawn on the tension side (kN·m)"
    : shownView === "V" ? "Shear force (kN)" : shownView === "N" ? "Axial force, tension positive (kN)"
    : shownView === "defl" ? (deflScale ? `Deflected shape, magnified ×${f(deflScale, 0)}` : "Nothing moves") : "Model");
  const zeroNote = ["N", "V", "M"].includes(shownView) && !diagramScale ? " · zero in every member" : "";

  return (
    <div className="sa">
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

      <div className="chips sa-views" role="tablist">
        {(["model", "defl", "N", "V", "M"] as View[]).map((v) => (
          <button key={v} type="button" className={`chip${shownView === v ? " on" : ""}`} disabled={(!ok && v !== "model") || (!!env && v === "defl")} title={env && v === "defl" ? "Pick one combination to see its deflection" : undefined} onClick={() => setView(v)}>
            {v === "model" ? "Model" : v === "defl" ? "Deflection" : v === "N" ? "Axial N" : v === "V" ? "Shear V" : "Moment M"}
          </button>
        ))}
      </div>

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
        <svg viewBox={`0 0 ${W} ${geo.H}`} role="img" aria-label={viewNote}>
          <defs><pattern id="sa-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" /></pattern></defs>
          {diagramGlyphs()}
          {model.members.map((b) => {
            const g = memberGeom(b.id); if (!g) return null;
            const a = along(g, 0), z = along(g, g.L), on = sel?.kind === "member" && sel.id === b.id;
            const mid = along(g, g.L / 2, 13);
            const hinge = (x: number) => { const p = along(g, x); return <circle cx={p.X} cy={p.Y} r={4.5} className="sa-hinge" />; };
            return (
              <g key={b.id} onClick={() => setSel({ kind: "member", id: b.id })} className={`sa-mem${on ? " on" : ""}${shownView === "defl" ? " ghost" : ""}`}>
                <line x1={a.X} y1={a.Y} x2={z.X} y2={z.Y} />
                <line x1={a.X} y1={a.Y} x2={z.X} y2={z.Y} className="hit" />
                {b.ra && hinge(Math.min(0.12 * g.L, 14 / geo.sc))}
                {b.rb && hinge(g.L - Math.min(0.12 * g.L, 14 / geo.sc))}
                {shownView === "model" && <text className="sa-mt" x={mid.X} y={mid.Y + 4} textAnchor="middle">{b.id}</text>}
              </g>
            );
          })}
          {deflGlyphs()}
          {model.supports.map((s) => supportGlyph(s.node, s.kind))}
          {shownView === "model" && loadGlyphs()}
          {model.nodes.map((n) => {
            const on = sel?.kind === "node" && sel.id === n.id;
            return (
              <g key={n.id} onClick={() => setSel({ kind: "node", id: n.id })} className={`sa-node${on ? " on" : ""}`}>
                <circle cx={geo.X(n.x)} cy={geo.Y(n.y)} r={on ? 6 : 4.5} />
                <circle cx={geo.X(n.x)} cy={geo.Y(n.y)} r={14} className="hit" />
                <text x={geo.X(n.x) + 8} y={geo.Y(n.y) - 8}>{n.id}</text>
              </g>
            );
          })}
        </svg>
        <div className="tb-hint">{result.ok ? viewNote + zeroNote + (model.selfWeight && (!factors || factors.D) ? " · self-weight included" : "") : <span className="sa-err">{result.reason}</span>}</div>
      </div>

      <div className="sa-file panel">
        <label className="sa-name">Model name<input value={name} maxLength={120} placeholder="Untitled frame" onChange={(e) => setName(e.target.value)} /></label>
        <div className="tb-btns">
          <button type="button" className="chip on" onClick={save}>Save</button>
          <button type="button" className={`chip${openList ? " on" : ""}`} onClick={showOpen}>Open…</button>
          <button type="button" className="chip" onClick={download}>Download .json</button>
          <label className="chip sa-upload">Open a file<input type="file" accept="application/json,.json" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} /></label>
        </div>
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

      {ok && (env ? <EnvResults env={env} model={model} sel={sel} setSel={setSel} /> : <Results ok={ok} model={model} unit={unit} sel={sel} setSel={setSel} />)}

      {ok && !env && (
        <section className="sa-steps-wrap panel">
          <button type="button" className={`chip${showSteps ? " on" : ""}`} onClick={() => setShowSteps((v) => !v)} aria-expanded={showSteps}>
            {showSteps ? "Hide the working" : "Show the working, step by step"}
          </button>
          {showSteps && <SaSteps model={engineModel} nodeIds={model.nodes.map((n) => n.id)} />}
        </section>
      )}

      <section className="sa-edit panel">
        <div className="sa-edit-head">
          <div className="chips" role="tablist">
            {(["nodes", "members", "supports", "loads"] as Tab[]).map((t) => (
              <button key={t} type="button" className={`chip${tab === t ? " on" : ""}`} onClick={() => setTab(t)}>
                {t === "nodes" ? `Nodes (${model.nodes.length})` : t === "members" ? `Members (${model.members.length})` : t === "supports" ? `Supports (${model.supports.length})` : `Loads (${model.loads.length + model.mloads.length})`}
              </button>
            ))}
          </div>
          <button type="button" className="chip" onClick={clearAll}>Start a new model</button>
        </div>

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
                      : <span className="sa-pair"><Num v={l.from} set={(from) => set({ from })} w="4rem" /> to <Num v={l.to ?? memberGeom(l.member)?.L ?? 0} set={(to) => set({ to })} w="4rem" /></span>}</td>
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
            </div>
            <div className="tb-table"><table>
              <thead><tr><th>Combination</th><th>Factored loads</th></tr></thead>
              <tbody>{combos.map((c) => (
                <tr key={c.id} className={showKey === `combo:${c.id}` ? "on" : ""} onClick={() => setShow(`combo:${c.id}`)}><td>{c.name}</td><td>{comboText(c, cases)}</td></tr>))}</tbody>
            </table></div>
            <p className="fine">NSCP 2015 basic combinations, Sec. 203.3.1 for strength design (LRFD) and Sec. 203.4.1 for allowable stress design (ASD), with F, H, T and R taken as zero. Combinations that come out the same for the loads in this model are listed once. Tap a row to see its results.</p>
          </div>
        )}
      </section>

      <p className="fine">Linear elastic, first order, small deflections; shear deformation ignored. Check results by hand or another program before relying on them for design.</p>
      <OfflineButton urls={["/analysis"]} label="Save this page for offline use" />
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
