"use client";
// v2.13.0 Pipe Puzzle. Size every trap arm and drain, pick slopes and junction fittings so the layout passes the
// plumbing-code sizing rules at the lowest cost. All rules and costs are lib/pipe (pure, works offline).
// Scores go through the shared game queue (lib/truss/store, game "pipe").
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { PIPE_LEVELS, pipeLevelById, SIZES, INCH, FIXTURES, JOIN_NAME, elements, joinOf, load, costOf, evaluate, fallOf, optimum, budgetOf, starsOf, startOf, PRICE_NOTE, RULE_NOTE,
  type PipeLevel, type Design, type Result, type Size, type Fit, type Pt } from "@/lib/pipe";
import { recordRun, flush, localBests } from "@/lib/truss/store";
import { SUPPLY_LEVELS } from "@/lib/pipe/supply";

export const ALL_PIPE_LEVELS: { id: number; name: string }[] = [...PIPE_LEVELS, ...SUPPLY_LEVELS];
export function LevelSelect({ id, go }: { id: number; go: (id: number) => void }) {
  return (
    <select className="tb-level" value={id} onChange={(e) => go(Number(e.target.value))} aria-label="Level">
      <optgroup label="Drainage">{PIPE_LEVELS.map((l) => <option key={l.id} value={l.id}>Level {l.id}: {l.name}</option>)}</optgroup>
      <optgroup label="Water supply">{SUPPLY_LEVELS.map((l) => <option key={l.id} value={l.id}>Level {l.id}: {l.name}</option>)}</optgroup>
    </select>
  );
}

const peso = (x: number) => "₱" + Math.round(x).toLocaleString("en-PH");
const DKEY = (l: number) => `cemp-pipe-draft-${l}`;
const loadDraft = (l: number): Design | null => { try { const v = localStorage.getItem(DKEY(l)); return v ? JSON.parse(v) : null; } catch { return null; } };
const saveDraft = (l: number, x: Design) => { try { localStorage.setItem(DKEY(l), JSON.stringify(x)); } catch {} };
const sameD = (a: Design, b: Design) => JSON.stringify(a) === JSON.stringify(b);

type Out = { res: Result; stars: number; design: Design } | null;

/** Drainage levels; PipeGame (components/PipeGame.tsx) picks this or SupplyPuzzle by level id. */
export default function PipePuzzle({ id, go }: { id: number; go: (id: number) => void }) {
  const lv = pipeLevelById(id);
  const [x, setX] = useState<Design>(() => startOf(lv));
  const [sel, setSel] = useState<string | null>(null);
  const [out, setOut] = useState<Out>(null);
  const [showBest, setShowBest] = useState(false);
  const [best, setBest] = useState<{ stars: number; best_cost: number | null } | null>(null);

  useEffect(() => { const d = loadDraft(lv.id); setX(d && valid(lv, d) ? d : startOf(lv)); setOut(null); setSel(null); setShowBest(false); setBest(localBests("pipe")[lv.id] ?? null); flush(); }, [lv]);
  useEffect(() => { saveDraft(lv.id, x); }, [lv.id, x]);

  const els = useMemo(() => elements(lv), [lv]);
  const cost = useMemo(() => costOf(lv, x), [lv, x]);
  const budget = budgetOf(lv);
  const stale = out && !sameD(out.design, x);
  const failing = new Set(out && !stale ? out.res.checks.filter((c) => !c.ok).map((c) => c.el) : []);
  const opt = useMemo(() => (showBest ? optimum(lv) : null), [lv, showBest]);

  const setSize = (id: string, s: Size) => setX((p) => ({ ...p, size: { ...p.size, [id]: s } }));
  const setSlope = (id: string, v: 1 | 2) => setX((p) => ({ ...p, slope: { ...p.slope, [id]: v } }));
  const setFit = (id: string, f: Fit) => setX((p) => ({ ...p, fit: { ...p.fit, [id]: f } }));
  const pickEl = (id: string) => { setSel(id); setTimeout(() => document.getElementById(`pp-row-${id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 30); };

  async function test() {
    const res = evaluate(lv, x), stars = starsOf(lv, res);
    setOut({ res, stars, design: x }); setShowBest(false);
    await recordRun({ level: lv.id, passed: res.pass, stars, cost: res.cost.total, weight: res.cost.metres, max_ratio: res.checks.filter((c) => !c.ok).length, design: x as never, std: true }, "pipe");
    setBest(localBests("pipe")[lv.id] ?? null);
    setTimeout(() => document.getElementById("pp-result")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }

  const zone = cost.total <= budget ? "g3" : "g2";
  const pct = Math.min(100, (cost.total / (budget * 1.5)) * 100), mark = (1 / 1.5) * 100;
  const fall = lv.fall ? fallOf(lv, x) : 0;

  return (
    <div className="pp">
      <div className="tb-head">
        <div>
          <div className="crumbs"><Link href="/games">Games</Link> › Pipe Puzzle</div>
          <h1 style={{ margin: ".1rem 0" }}>Level {lv.id}: {lv.name}</h1>
          <p className="sub" style={{ margin: 0 }}>{lv.blurb}</p>
        </div>
        <LevelSelect id={lv.id} go={go} />
      </div>

      <div className="tb-facts">
        <span><b>{lv.fixtures.length}</b> fixtures · <b>{load(lv, lv.segs.at(-1)!.id).dfu}</b> DFU total</span>
        {lv.fall && <span>Fall available <b>{lv.fall.max.toFixed(2)} m</b> · used <b className={fall > lv.fall.max + 1e-9 ? "pp-bad" : ""}>{fall.toFixed(2)} m</b></span>}
        <span>Budget <b>{peso(budget)}</b> (2★) · 3★ within 2% of the cheapest passing layout</span>
        {best && <span>Your best <b>{"★".repeat(best.stars) || "–"}</b>{best.best_cost != null && <> · {peso(best.best_cost)}</>}</span>}
      </div>

      <div className={`tb-meter cpm-meter ${zone}`}>
        <div className="tm-top"><div className="tm-main">
          <span className="tm-lbl">Pipe + fittings</span><b className="tm-cost">{peso(cost.total)}</b>
          <span className="fine">{cost.total <= budget ? `${peso(budget - cost.total)} under budget` : `${peso(cost.total - budget)} over budget`}</span>
        </div></div>
        <div className="tm-bar"><i style={{ width: `${pct}%` }} /><span className="tm-mark" style={{ left: `${mark}%` }}><em>budget</em></span></div>
        <div className="tm-sub">
          <span>Pipe {cost.metres.toFixed(1)} m = {peso(cost.pipe)}</span>
          <span>Junction fittings = {peso(cost.fits)}</span>
        </div>
      </div>

      <div className="pp-draw"><Schematic lv={lv} x={x} sel={sel} failing={failing} onPick={pickEl} /></div>
      <p className="fine pp-hint">Tap a pipe to jump to its row. Line weight follows the size; red after a test means a rule failed there.</p>

      <div className="pp-rows">
        {els.map((e) => {
          const j = joinOf(lv, e.id), l = load(lv, e.id), f = lv.fixtures.find((q) => q.id === e.id), into = lv.segs.find((s) => s.id === e.into);
          return (
            <div key={e.id} id={`pp-row-${e.id}`} className={`pp-row ${sel === e.id ? "sel" : ""} ${failing.has(e.id) ? "bad" : ""}`} onClick={() => setSel(e.id)}>
              <div className="pp-name">
                <b>{f ? FIXTURES[f.kind].name : e.name}</b>
                <small>{f ? `trap arm ${e.len.toFixed(1)} m · ${l.dfu} DFU · min ${FIXTURES[f.kind].trap} mm` : `${e.dir === "v" ? "vertical" : "horizontal"} ${e.len.toFixed(1)} m · ${l.dfu} DFU${l.wc ? ` · ${l.wc} WC` : ""}`}</small>
              </div>
              <div className="bo-chips pp-sizes" role="group" aria-label={`${e.name} size`}>
                {SIZES.map((s) => <button key={s} type="button" className={x.size[e.id] === s ? "on" : ""} aria-pressed={x.size[e.id] === s} onClick={() => setSize(e.id, s)} title={INCH[s]}>{s}</button>)}
              </div>
              <div className="pp-opts">
                {e.seg && e.dir === "h" && <div className="bo-chips c2" role="group" aria-label={`${e.name} slope`}>
                  {([2, 1] as const).map((v) => <button key={v} type="button" className={(x.slope[e.id] ?? 2) === v ? "on" : ""} aria-pressed={(x.slope[e.id] ?? 2) === v} onClick={() => setSlope(e.id, v)}>{v}%</button>)}
                </div>}
                {j && into && <div className="pp-fit"><small>into {into.name} ({JOIN_NAME[j]})</small>
                  <div className="bo-chips c2" role="group" aria-label={`${e.name} fitting`}>
                    {(["tee", "wye"] as const).map((v) => <button key={v} type="button" className={x.fit[e.id] === v ? "on" : ""} aria-pressed={x.fit[e.id] === v} onClick={() => setFit(e.id, v)}>{v === "tee" ? "San. tee" : "Wye"}</button>)}
                  </div></div>}
              </div>
            </div>
          );
        })}
      </div>

      <div className="tb-run">
        <button type="button" className="btn" style={{ marginTop: 0 }} onClick={test} disabled={!!out && !stale}>▶ Check against the code</button>
        <button type="button" className="btn ghost tb-cross" onClick={() => { setX(startOf(lv)); setOut(null); }}>↺ Start again</button>
        {stale && <span className="fine">Layout changed since the last check: check again.</span>}
        {out && !stale && ALL_PIPE_LEVELS.some((l) => l.id === lv.id + 1) && out.res.pass && <button type="button" className="btn ghost tb-cross" onClick={() => go(lv.id + 1)}>Next level →</button>}
      </div>

      {out && (
        <section className={`panel tb-results ${stale ? "bo-stale" : ""}`} id="pp-result">
          <div className="tb-verdict">
            <span className={`tb-badge ${out.res.pass ? "ok" : "bad"}`}>{out.res.pass ? "PASSED" : "FAILED"}</span>
            <span className="tb-stars">{[1, 2, 3].map((i) => <span key={i} className={i <= out.stars ? "on" : ""}>★</span>)}</span>
            <span>Cost <b>{peso(out.res.cost.total)}</b> · budget {peso(budget)} · {out.res.checks.filter((c) => !c.ok).length} of {out.res.checks.length} checks failed</span>
          </div>
          {out.res.pass && lv.best != null && <p className="fine">{out.stars === 3 ? "Within 2% of the cheapest passing layout: optimum found." : `${peso(out.res.cost.total - lv.best)} above the cheapest passing layout. Look for pipes bigger than their rule needs, or a wye where a sanitary tee is allowed.`}</p>}
          <div className="bo-checks">
            {out.res.checks.filter((c) => !c.ok).map((c) => (
              <div key={c.key} className="bo-chk bad pp-chk"><span className="bo-cl"><b>✕ {c.label}</b><small>{c.ref}</small></span><p className="bo-det">{c.detail}</p></div>
            ))}
          </div>
          <details className="tb-loads"><summary>All {out.res.checks.length} checks</summary>
            <div className="tbl-wrap"><table className="tbl compact"><tbody>
              {out.res.checks.map((c) => <tr key={c.key}><td>{c.ok ? "✓" : "✕"}</td><td>{c.label}<br /><small className="fine">{c.detail}</small></td><td><small>{c.ref}</small></td></tr>)}
            </tbody></table></div>
          </details>
          {out.res.pass && <>
            <button type="button" className="chip" onClick={() => setShowBest((v) => !v)}>{showBest ? "Hide" : "Show"} the cheapest passing layout</button>
            {showBest && opt && <div>
              <p>Cheapest: {peso(opt.cost)}. {els.map((e) => `${lv.fixtures.find((f) => f.id === e.id) ? FIXTURES[lv.fixtures.find((f) => f.id === e.id)!.kind].tag : e.name} ${opt.design.size[e.id]}`).join(" · ")}
                {Object.entries(opt.design.slope).some(([, v]) => v === 1) && <> · 1% on {Object.entries(opt.design.slope).filter(([, v]) => v === 1).map(([k]) => lv.segs.find((s) => s.id === k)!.name).join(", ")}</>}.</p>
              <button type="button" className="chip" onClick={() => { setX(opt.design); setOut(null); }}>Load it</button>
            </div>}
          </>}
          <p className="fine"><span className="badge b-review">verify</span> {RULE_NOTE} {PRICE_NOTE}</p>
        </section>
      )}
    </div>
  );
}

/** A saved draft from an older level layout is dropped. */
function valid(lv: PipeLevel, d: Design) { return elements(lv).every((e) => SIZES.includes(d.size?.[e.id] as Size)); }

const W = (s: Size) => 2.5 + s / 18;
const lab = (pts: Pt[]) => { // label point: middle of the longest leg
  let k = 0, m = -1;
  for (let i = 0; i < pts.length - 1; i++) { const d = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); if (d > m) { m = d; k = i; } }
  const [a, b] = [pts[k], pts[k + 1]]; return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, v: Math.abs(b[0] - a[0]) < Math.abs(b[1] - a[1]) };
};

function Schematic({ lv, x, sel, failing, onPick }: { lv: PipeLevel; x: Design; sel: string | null; failing: Set<string>; onPick: (id: string) => void }) {
  const ys = [...lv.segs.flatMap((s) => s.pts.map((p) => p[1])), ...lv.fixtures.map((f) => f.pts[0][1] - 24), ...(lv.floors ?? []).map((f) => f.y - 36)];
  const y0 = Math.min(...ys) - 12, H = Math.max(...ys) + 46 - y0;
  const vented = (id: string) => !lv.segs.some((q) => q.into === id && q.dir === "v");
  const cls = (id: string) => `pp-pipe ${sel === id ? "sel" : ""} ${failing.has(id) ? "bad" : ""}`;
  const path = (pts: Pt[]) => pts.map((p, i) => `${i ? "L" : "M"}${p[0]} ${p[1]}`).join(" ");
  return (
    <svg viewBox={`0 ${y0} 800 ${H}`} width="100%" role="img" aria-label={`Drainage schematic: ${lv.name}`}>
      {lv.floors?.map((f) => <g key={f.label} pointerEvents="none"><line x1={20} x2={780} y1={f.y - 18} y2={f.y - 18} className="pp-floor" /><text x={24} y={f.y - 24} className="pp-t f">{f.label}</text></g>)}
      {lv.segs.map((s) => {
        const L = s.at ? { x: s.at[0], y: s.at[1], v: s.dir === "v" } : lab(s.pts), sz = x.size[s.id] ?? 50, end = s.pts.at(-1)!;
        return <g key={s.id} onClick={() => onPick(s.id)} className="pp-tap">
          <path d={path(s.pts)} className="pp-hit" />
          <path d={path(s.pts)} className={cls(s.id)} strokeWidth={W(sz)} />
          <text x={L.v ? L.x + 12 : L.x} y={L.v ? L.y : L.y + 18} textAnchor={L.v ? "start" : "middle"} className="pp-t b">{sz} mm{s.dir === "h" ? ` · ${x.slope[s.id] ?? 2}%` : ""}</text>
          <text x={L.v ? L.x + 12 : L.x} y={L.v ? L.y + 13 : L.y + 32} textAnchor={L.v ? "start" : "middle"} className="pp-t">{s.name} · {s.len} m</text>
          {s.out && <><path d={`M${end[0]} ${end[1]} l-9 -6 v12 z`} className="pp-arrow" /><text x={end[0] - 4} y={end[1] + 22} textAnchor="end" className="pp-t">to {s.out}</text></>}
          {s.dir === "v" && vented(s.id) && <line x1={s.pts[0][0]} x2={s.pts[0][0]} y1={s.pts[0][1]} y2={s.pts[0][1] - 26} className="pp-vent" />}
        </g>;
      })}
      {lv.fixtures.map((f) => {
        const sz = x.size[f.id] ?? 50, [fx, fy] = f.pts[0], L = lab(f.pts), tag = FIXTURES[f.kind].tag;
        return <g key={f.id} onClick={() => onPick(f.id)} className="pp-tap">
          <path d={path(f.pts)} className="pp-hit" />
          <path d={path(f.pts)} className={cls(f.id)} strokeWidth={W(sz)} />
          <rect x={fx - 20} y={fy - 24} width={40} height={22} rx={5} className={`pp-fx ${f.kind === "wc" ? "wc" : ""}`} />
          <text x={fx} y={fy - 9} textAnchor="middle" className="pp-t b">{tag}</text>
          <text x={L.v ? L.x + 7 : L.x} y={L.v ? L.y + 4 : L.y - 6} textAnchor={L.v ? "start" : "middle"} className="pp-t s">{sz}</text>
        </g>;
      })}
    </svg>
  );
}
