"use client";
// v2.12.0 Spot the Hazard. Scenes are data (lib/hazard); this file draws each item kind inside its box and handles taps.
// Hazards found → numbered red rings + an explanation list; taps on safe items count as misses; Done reveals the rest.
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { SCENES, sceneById, hazardsOf, stars as starsOf, VERIFY_NOTE, type Item, type Scene } from "@/lib/hazard";
import { recordRun, flush, localBests } from "@/lib/truss/store";

const C = { line: "#2b3a4d", steel: "#7d8da3", conc: "#c9cfd6", concD: "#a9b2bc", soil: "#a7825a", soilD: "#7a5a3a", wood: "#c8a26b", hat: "#f2c230", vest: "#f07a1e", skin: "#d9a77c", red: "#d9443a", sky: "#eef3f8", water: "#7fb6e0", blk: "#9aa3ad" };

export default function HazardHunt() {
  const sp = useSearchParams();
  const [id, setId] = useState(() => sceneById(Number(sp.get("l") ?? 1)).id);
  const sc = sceneById(id);
  const hz = hazardsOf(sc);
  const [found, setFound] = useState<string[]>([]);
  const [misses, setMisses] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [done, setDone] = useState(false);
  const [t0, setT0] = useState(0);
  const [best, setBest] = useState<{ stars: number; best_cost: number | null } | null>(null);

  useEffect(() => { setFound([]); setMisses([]); setMsg(null); setDone(false); setT0(Date.now()); setBest(localBests("hazard")[sc.id] ?? null); flush(); }, [sc.id]);
  const go = (n: number) => { setId(n); try { window.history.replaceState(null, "", `/games/hazard?l=${n}`); } catch {} };
  const reset = () => { setFound([]); setMisses([]); setMsg(null); setDone(false); setT0(Date.now()); };

  async function finish(f: string[], m: string[]) {
    if (done) return;
    setDone(true);
    const s = starsOf(hz.length, f.length, m.length), secs = Math.round((Date.now() - t0) / 1000);
    await recordRun({ level: sc.id, passed: s > 0, stars: s, cost: secs, weight: f.length, max_ratio: m.length, design: { found: f, misses: m } as never, std: f.length === hz.length }, "hazard");
    setBest(localBests("hazard")[sc.id] ?? null);
    setTimeout(() => document.getElementById("hz-result")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }
  function tap(it: Item) {
    if (done || it.bg) return;
    if (it.hazard) {
      if (found.includes(it.id)) return;
      const f = [...found, it.id];
      setFound(f); setMsg({ ok: true, text: `Found: ${it.hazard.name}` });
      if (f.length === hz.length) finish(f, misses);
    } else if (!misses.includes(it.id)) {
      setMisses((m) => [...m, it.id]); setMsg({ ok: false, text: `Safe: ${it.safe ?? "nothing wrong here"} (counts as a miss)` });
    }
  }
  const s = done ? starsOf(hz.length, found.length, misses.length) : 0;
  const order = (it: Item) => found.indexOf(it.id) + 1;
  const next = SCENES.find((x) => x.id === sc.id + 1);

  return (
    <div className="hz">
      <div className="tb-head">
        <div>
          <div className="crumbs"><Link href="/games">Games</Link> › Spot the Hazard</div>
          <h1 style={{ margin: ".1rem 0" }}>Scene {sc.id}: {sc.name}</h1>
          <p className="sub" style={{ margin: 0 }}>{sc.blurb} Tap every unsafe act or condition. Safe items count as misses.</p>
        </div>
        <select className="tb-level" value={sc.id} onChange={(e) => go(Number(e.target.value))} aria-label="Scene">
          {SCENES.map((x) => <option key={x.id} value={x.id}>Scene {x.id}: {x.name}</option>)}
        </select>
      </div>
      <div className="tb-facts">
        <span>Hazards found <b>{found.length} / {hz.length}</b></span>
        <span>Misses <b>{misses.length}</b></span>
        <span>3★ all found with ≤ 1 miss · 2★ one left or ≤ 3 misses · 1★ half found</span>
        {best && <span>Your best <b>{"★".repeat(best.stars) || "–"}</b>{best.best_cost != null && <> · {best.best_cost} s</>}</span>}
      </div>

      <div className="hz-scene">
        <svg viewBox={`0 ${sc.top} 800 ${460 - sc.top}`} width="100%" role="img" aria-label={`Site scene: ${sc.name}`}>
          <Backdrop sc={sc} />
          {sc.items.map((it) => (
            <g key={it.id} className={`hz-item ${it.bg || done ? "" : "tap"}`} onClick={() => tap(it)} role={it.bg ? undefined : "button"} tabIndex={it.bg || done ? -1 : 0}
              aria-label={it.bg ? undefined : `Item ${it.id}`} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tap(it); } }}>
              <rect x={it.box[0] - 6} y={it.box[1] - 6} width={it.box[2] + 12} height={it.box[3] + 12} fill="transparent" />
              <Draw it={it} sc={sc} />
            </g>
          ))}
          {sc.items.filter((it) => it.hazard && (found.includes(it.id) || done)).map((it) => {
            const [x, y, w, h] = it.box, cx = x + w / 2, cy = y + h / 2, r = Math.max(w, h) / 2 + 10, n = order(it);
            return <g key={`m-${it.id}`} pointerEvents="none">
              <ellipse cx={cx} cy={cy} rx={Math.min(r, w / 2 + 16)} ry={Math.min(r, h / 2 + 16)} fill="none" stroke={n ? C.red : "#e0a030"} strokeWidth={3} strokeDasharray={n ? undefined : "6 4"} />
              <circle cx={x + w + 4} cy={y - 4} r={11} fill={n ? C.red : "#e0a030"} /><text x={x + w + 4} y={y} textAnchor="middle" className="hz-n">{n || "!"}</text>
            </g>;
          })}
          {sc.items.filter((it) => misses.includes(it.id)).map((it) => <text key={`x-${it.id}`} x={it.box[0] + it.box[2] / 2} y={it.box[1] - 8} textAnchor="middle" className="hz-x">✕</text>)}
        </svg>
      </div>
      {msg && !done && <p className={`msg ${msg.ok ? "ok" : "err"}`} style={{ margin: ".5rem 0" }}>{msg.text}</p>}

      <div className="tb-run">
        {!done && <button type="button" className="btn" style={{ marginTop: 0 }} onClick={() => finish(found, misses)}>Done: show the answers</button>}
        <button type="button" className="btn ghost tb-cross" onClick={reset}>↺ Start again</button>
        {done && next && <button type="button" className="btn ghost tb-cross" onClick={() => go(next.id)}>Next scene →</button>}
      </div>

      {(found.length > 0 || done) && (
        <section className="panel tb-results" id="hz-result">
          {done && <div className="tb-verdict">
            <span className={`tb-badge ${s ? "ok" : "bad"}`}>{found.length === hz.length ? "ALL FOUND" : `${found.length} OF ${hz.length}`}</span>
            <span className="tb-stars">{[1, 2, 3].map((i) => <span key={i} className={i <= s ? "on" : ""}>★</span>)}</span>
            <span>{misses.length} miss(es) · {Math.round((Date.now() - t0) / 1000)} s</span>
          </div>}
          <ol className="hz-list">
            {[...hz].sort((a, b) => (order(a) || 99) - (order(b) || 99)).filter((h) => done || found.includes(h.id)).map((h) => (
              <li key={h.id} className={found.includes(h.id) ? "" : "missed"}>
                <b>{h.hazard!.name}</b>{!found.includes(h.id) && <span className="badge b-review" style={{ marginLeft: ".4rem" }}>missed</span>}
                <span>{h.hazard!.why}</span>
                <span><b>Fix:</b> {h.hazard!.fix}</span>
                <small>{h.hazard!.ref}</small>
              </li>
            ))}
          </ol>
          <p className="fine"><span className="badge b-review">verify</span> {VERIFY_NOTE}</p>
        </section>
      )}
    </div>
  );
}

/* ---------- drawing ---------- */
function Backdrop({ sc }: { sc: Scene }) {
  const g = sc.ground;
  return <g pointerEvents="none">
    <rect x={0} y={0} width={800} height={460} fill={C.sky} />
    {sc.wall && <rect x={sc.wall[0]} y={sc.wall[1]} width={sc.wall[2]} height={sc.wall[3]} fill={sc.id === 5 ? "#dfe4ea" : "#cfd5dc"} stroke={C.line} />}
    {sc.wall && sc.id === 3 && Array.from({ length: 17 }, (_, i) => <line key={i} x1={sc.wall![0]} x2={800} y1={sc.wall![1] + i * 20} y2={sc.wall![1] + i * 20} stroke="#b4bcc6" />)}
    {sc.id === 5 && <rect x={0} y={70} width={800} height={10} fill="#bfc7d0" />}
    <rect x={0} y={g} width={800} height={460 - g} fill={sc.id === 2 ? C.soil : sc.id === 5 ? "#c4b9a8" : "#b7aa96"} />
    <line x1={0} x2={800} y1={g} y2={g} stroke={C.line} strokeWidth={2} />
    {sc.id === 2 && <>
      <rect x={258} y={330} width={86} height={130} fill={C.soilD} />
      <rect x={258} y={402} width={86} height={58} fill="#5e4630" />
      <Excavator />
    </>}
    {sc.deck && <Deck sc={sc} />}
    {sc.id === 3 && <ScaffoldFrame />}
  </g>;
}
function Deck({ sc }: { sc: Scene }) {
  const [x0, x1, y] = sc.deck!, g = sc.ground, cols = sc.id === 4 ? [110, 300, 500, 690] : [440, 750];
  return <g>
    {cols.map((x) => <rect key={x} x={x} y={y + 12} width={18} height={g - y - 12} fill={C.conc} stroke={C.line} />)}
    {sc.id === 4 ? <polygon points={`${x0},${y} ${x1},${y} ${x1 + 10},${y - 22} ${x0 + 10},${y - 22}`} fill="#d7dce2" stroke={C.line} /> : null}
    <rect x={x0} y={y} width={x1 - x0} height={12} fill={C.concD} stroke={C.line} />
  </g>;
}
function ScaffoldFrame() {
  const legs = [310, 430, 550], lifts = [300, 200, 102];
  return <g stroke={C.steel} strokeWidth={4} fill="none">
    {legs.map((x) => <line key={x} x1={x} x2={x} y1={x === 310 ? 372 : 386} y2={60} />)}
    {lifts.map((y) => <line key={y} x1={306} x2={554} y1={y} y2={y} />)}
    <line x1={310} y1={300} x2={430} y2={200} /><line x1={430} y1={300} x2={550} y2={200} />
    {/* planks on lift 1 and top lift (lift 2 planks are an item) */}
    {[300, 102].map((y) => <rect key={y} x={312} y={y - 10} width={236} height={10} fill={C.wood} stroke={C.line} strokeWidth={1} />)}
    {/* guardrails on lifts 1 and 2 */}
    {[300, 200].map((y) => <g key={`r${y}`}><line x1={306} x2={554} y1={y - 42} y2={y - 42} /><line x1={306} x2={554} y1={y - 22} y2={y - 22} strokeWidth={3} /></g>)}
    <rect x={430} y={386} width={0} height={0} />
  </g>;
}
function Excavator() {
  return <g stroke={C.line}>
    <rect x={560} y={300} width={200} height={22} rx={10} fill="#555" />
    <rect x={580} y={240} width={140} height={60} fill="#f0b323" />
    <rect x={680} y={210} width={40} height={36} fill="#cfe3f2" />
    <polyline points="590,250 520,150 468,190" fill="none" stroke="#e3a514" strokeWidth={12} strokeLinejoin="round" />
  </g>;
}

function Draw({ it, sc }: { it: Item; sc: Scene }) {
  const [x, y, w, h] = it.box, p = it.p ?? {};
  switch (it.kind) {
    case "worker": return <Worker x={x} y={y} p={p} />;
    case "ladder": {
      if (p.vertical) return <g stroke={C.line} strokeWidth={3}><line x1={x + 3} x2={x + 3} y1={y} y2={y + h} /><line x1={x + w - 3} x2={x + w - 3} y1={y} y2={y + h} />
        {Array.from({ length: Math.floor(h / 14) }, (_, i) => <line key={i} x1={x + 3} x2={x + w - 3} y1={y + 7 + i * 14} y2={y + 7 + i * 14} strokeWidth={2} />)}</g>;
      const n = Math.floor(h / 14), bx = x, by = y + h, tx = x + w, ty = y;
      return <g stroke={C.line} strokeWidth={3}>
        <line x1={bx} y1={by} x2={tx - 10} y2={ty} /><line x1={bx + 14} y1={by} x2={tx + 4} y2={ty} />
        {Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n, ax = bx + (tx - 10 - bx) * t, ay = by + (ty - by) * t; return <line key={i} x1={ax} y1={ay} x2={ax + 14} y2={ay} strokeWidth={2} />; })}
      </g>;
    }
    case "stepladder": {
      const top = y + 70;
      return <g>
        <g stroke={C.line} strokeWidth={3}><line x1={x + 6} y1={y + h} x2={x + w / 2 - 4} y2={top} /><line x1={x + w - 6} y1={y + h} x2={x + w / 2 + 4} y2={top} />
          {[0.25, 0.5, 0.75].map((t) => <line key={t} x1={x + 6 + (w / 2 - 10) * t} x2={x + w / 2 - 4 + (w / 2 - 6) * (1 - t) + 6} y1={y + h - (y + h - top) * t} y2={y + h - (y + h - top) * t} strokeWidth={2} />)}
          <rect x={x + w / 2 - 9} y={top - 4} width={18} height={5} fill={C.steel} /></g>
        <Worker x={x + w / 2 - 15} y={top - 70} p={{ hat: true, vest: true, pose: "reach" }} />
      </g>;
    }
    case "rebar": return <g>{[0, 1, 2, 3].map((i) => { const bx = x + 4 + i * ((w - 8) / 3); return <g key={i}><line x1={bx} x2={bx} y1={y + 8} y2={y + h} stroke="#6b4b2a" strokeWidth={4} />{p.caps && <rect x={bx - 5} y={y} width={10} height={10} rx={3} fill={C.vest} stroke={C.line} />}</g>; })}
      <rect x={x - 8} y={y + h - 8} width={w + 16} height={8} fill={C.concD} stroke={C.line} /></g>;
    case "cord": {
      const mid = x + w / 2;
      return <g>
        {p.wet && <ellipse cx={mid} cy={y + h - 4} rx={w / 3} ry={7} fill={C.water} opacity={0.8} />}
        <path d={`M${x} ${y + h - 6} C ${x + w * 0.25} ${y + h - 14}, ${x + w * 0.4} ${y + h}, ${mid} ${y + h - 6} S ${x + w * 0.8} ${y + h - 12}, ${x + w} ${y + h - 8}`} fill="none" stroke="#222" strokeWidth={3} />
        {p.damaged && <><rect x={mid - 8} y={y + h - 11} width={16} height={9} fill="#333" /><path d={`M${mid - 3} ${y + h - 11} l-4 -7 M${mid + 3} ${y + h - 11} l5 -6`} stroke="#d9443a" strokeWidth={2} /></>}
        <rect x={x + w - 6} y={y + h - 14} width={14} height={10} fill="#eee" stroke={C.line} />
      </g>;
    }
    case "extinguisher": return <g><rect x={x + 3} y={y + 8} width={w - 6} height={h - 8} rx={5} fill={C.red} stroke={C.line} /><rect x={x + 7} y={y} width={6} height={9} fill="#333" /><path d={`M${x + 13} ${y + 3} q8 2 6 14`} fill="none" stroke="#333" strokeWidth={2} /></g>;
    case "blocks": return <g>{[0, 1].map((r) => <rect key={r} x={x + (r ? 4 : 0)} y={y + h - (r + 1) * 14} width={w - (r ? 8 : 0)} height={14} fill={C.blk} stroke={C.line} />)}<rect x={x + 8} y={y + h - 11} width={6} height={8} fill="#6b737c" /><rect x={x + 22} y={y + h - 11} width={6} height={8} fill="#6b737c" /></g>;
    case "baseplate": return <g><rect x={x} y={y + 6} width={w} height={8} fill={C.wood} stroke={C.line} /><rect x={x + 10} y={y + 2} width={16} height={4} fill={C.steel} stroke={C.line} /></g>;
    case "planks": { const gx = Number(p.gap ?? x + w / 2); return <g><rect x={x} y={y} width={gx - x - 10} height={h} fill={C.wood} stroke={C.line} /><rect x={gx + 14} y={y} width={x + w - gx - 14} height={h} fill={C.wood} stroke={C.line} /></g>; }
    case "norail": return <g><Worker x={x + 70} y={y + 30 - 70 + 0} p={{ hat: true, vest: true }} /><text x={x + w - 4} y={y + 10} textAnchor="end" className="hz-t">top lift</text></g>;
    case "rail": return <g stroke={C.steel} strokeWidth={4}><line x1={x + 4} x2={x + 4} y1={y} y2={y + h} /><line x1={x + w - 4} x2={x + w - 4} y1={y} y2={y + h} /><line x1={x} x2={x + w} y1={y + 2} y2={y + 2} /><line x1={x} x2={x + w} y1={y + h / 2} y2={y + h / 2} strokeWidth={3} /></g>;
    case "edge": return <g><line x1={x + 6} x2={x + 6} y1={y} y2={y + h} stroke={C.red} strokeDasharray="4 6" strokeWidth={1.5} opacity={0.35} /></g>;
    case "trench": return <g>{!p.shored && [0, 1].map((s) => <path key={s} d={s ? `M${x + w} ${y} q-6 30 2 ${h}` : `M${x} ${y} q6 30 -2 ${h}`} fill="none" stroke="#4a3522" strokeWidth={2} />)}
      <Worker x={x + 30} y={y + h - 70} p={{ hat: true, vest: true }} /></g>;
    case "spoil": return <path d={`M${x} ${y + h} Q ${x + w * 0.35} ${y - 6} ${x + w * 0.6} ${y + 6} T ${x + w} ${y + h} Z`} fill={C.soil} stroke={C.soilD} strokeWidth={2} />;
    case "pipes": { const r = 11, rows = [[0, 1, 2, 3], [0.5, 1.5, 2.5], [1, 2]]; return <g>{rows.map((row, k) => row.map((c) => <circle key={`${k}-${c}`} cx={x + r + c * 2 * r + 4} cy={y + h - r - k * (2 * r - 3)} r={r} fill="#8da0b3" stroke={C.line} />))}{p.chocks && <path d={`M${x} ${y + h} l8 -10 l4 10 z`} fill={C.wood} />}</g>; }
    case "bucket": return <g>
      <polyline points={`${x + 68},${y + 10} ${x + 40},${y + 6}`} stroke="#e3a514" strokeWidth={10} />
      <path d={`M${x + 22} ${y} h34 l-6 34 h-24 z`} fill="#555" stroke={C.line} /><path d={`M${x + 26} ${y + 34} l4 6 m6 -6 l4 6 m6 -6 l4 6`} stroke={C.line} strokeWidth={2} />
      <path d={`M${x + 26} ${y + 4} q12 -12 26 0`} fill={C.soil} />
      <Worker x={x + 24} y={y + h - 70} p={{ hat: true, vest: true }} />
    </g>;
    case "cones": return <g>{[0, 1, 2].map((i) => <path key={i} d={`M${x + 6 + i * 24} ${y + h} l8 -26 l8 26 z`} fill={C.vest} stroke={C.line} />)}<path d={`M${x + 14} ${y + 10} L${x + 62} ${y + 10}`} stroke={C.red} strokeWidth={3} strokeDasharray="6 4" /></g>;
    case "hole": return <polygon points={`${x},${y + h} ${x + w},${y + h} ${x + w + 8},${y} ${x + 8},${y}`} fill="#1d2633" stroke={C.line} />;
    case "cover": return <g><polygon points={`${x},${y + h} ${x + w},${y + h} ${x + w + 8},${y} ${x + 8},${y}`} fill={C.wood} stroke={C.line} /><text x={x + w / 2 + 4} y={y + h - 4} textAnchor="middle" className="hz-t b">HOLE</text></g>;
    case "stack": {
      if (p.boards) return <g>{[0, 1, 2, 3].map((r) => <rect key={r} x={x} y={y + h - (r + 1) * 8} width={w} height={8} fill={C.wood} stroke={C.line} />)}</g>;
      return <g>{Array.from({ length: 4 }, (_, r) => [0, 1].map((c) => <rect key={`${r}${c}`} x={x + c * (w / 2) + (r % 2 ? 4 : 0)} y={y + h - (r + 1) * 13} width={w / 2 - 2} height={12} fill={C.blk} stroke={C.line} />))}</g>;
    }
    case "lumber": return <g><rect x={x} y={y + 6} width={w * 0.6} height={8} fill={C.wood} stroke={C.line} transform={`rotate(-4 ${x} ${y + 10})`} /><rect x={x + w * 0.35} y={y + 8} width={w * 0.65} height={8} fill={C.wood} stroke={C.line} />
      {p.nails && [0.15, 0.3, 0.55, 0.8].map((t) => <line key={t} x1={x + w * t} x2={x + w * t + 1} y1={y + 8} y2={y - 2} stroke="#444" strokeWidth={2} />)}</g>;
    case "sign": return <rect x={x} y={y} width={w} height={h} fill="#fff" stroke={C.line} />;
  }
  void sc; return null;
}

function Worker({ x, y, p }: { x: number; y: number; p: Record<string, unknown> }) {
  const cx = x + 15, pose = p.pose as string | undefined;
  const arms = pose === "climb" ? `M${cx} ${y + 24} l-12 -14 M${cx} ${y + 24} l12 -14` : pose === "reach" ? `M${cx} ${y + 24} l-10 -20 M${cx} ${y + 24} l10 -20` : `M${cx} ${y + 24} l-11 14 M${cx} ${y + 24} l11 14`;
  const legs = pose === "climb" ? `M${cx} ${y + 46} l-10 12 l2 12 M${cx} ${y + 46} l9 22` : `M${cx} ${y + 46} l-7 24 M${cx} ${y + 46} l7 24`;
  const anchor = p.anchor as number[] | undefined;
  return <g strokeLinecap="round">
    {anchor && <path d={`M${cx} ${y + 22} Q ${(cx + anchor[0]) / 2} ${Math.min(y, anchor[1]) - 6} ${anchor[0]} ${anchor[1]}`} fill="none" stroke="#1b6fd1" strokeWidth={2} />}
    {anchor && <circle cx={anchor[0]} cy={anchor[1]} r={3} fill="#1b6fd1" />}
    <path d={legs} stroke="#2e4b7a" strokeWidth={5} fill="none" />
    <rect x={cx - 7} y={y + 18} width={14} height={30} rx={4} fill={p.vest ? C.vest : "#5b7fa8"} stroke={C.line} />
    {!!p.vest && <line x1={cx - 7} x2={cx + 7} y1={y + 34} y2={y + 34} stroke="#f6f0c0" strokeWidth={2} />}
    {!!p.harness && <path d={`M${cx - 6} ${y + 19} L${cx + 6} ${y + 40} M${cx + 6} ${y + 19} L${cx - 6} ${y + 40}`} stroke="#1b6fd1" strokeWidth={2} />}
    {!!p.harness && !anchor && <path d={`M${cx + 4} ${y + 26} q10 10 2 22`} fill="none" stroke="#1b6fd1" strokeWidth={2} />}
    <path d={arms} stroke={C.skin} strokeWidth={4} fill="none" />
    <circle cx={cx} cy={y + 10} r={7} fill={C.skin} stroke={C.line} />
    {p.hat ? <path d={`M${cx - 9} ${y + 7} a9 8 0 0 1 18 0 z`} fill={C.hat} stroke={C.line} /> : <path d={`M${cx - 7} ${y + 6} q7 -7 14 0`} fill="#3a2a1a" />}
    {!!p.goggles && <rect x={cx - 6} y={y + 8} width={12} height={4} rx={2} fill="#3aa0d8" stroke={C.line} />}
    {p.tool === "grinder" && <g><rect x={cx + 9} y={y + 34} width={16} height={7} rx={2} fill="#2f6fb0" stroke={C.line} /><circle cx={cx + 27} cy={y + 42} r={6} fill="#999" stroke={C.line} />
      {[0, 1, 2, 3].map((i) => <line key={i} x1={cx + 30} y1={y + 46} x2={cx + 40 + i * 4} y2={y + 52 + i * 3} stroke="#f0a020" strokeWidth={1.5} />)}</g>}
    {!!p.boots && <path d={`M${cx - 11} ${y + 70} h7 M${cx + 4} ${y + 70} h7`} stroke="#222" strokeWidth={4} />}
  </g>;
}
