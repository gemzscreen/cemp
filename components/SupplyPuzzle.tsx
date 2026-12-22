"use client";
// v3.28.0 Pipe Puzzle, water supply. Size every pipe from the meter to the fixtures so it carries its fixture units
// (UPC Tables 610.3 and 610.4, ¾″ meter) at the lowest cost. Rules and costs in lib/pipe/supply (pure, works offline).
// Runs go through the shared game queue as game "pipe" (level ids 6 and up), std = true.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { LevelSelect, ALL_PIPE_LEVELS } from "@/components/PipePuzzle";
import { supplyLevelById, WSIZES, WINCH, PPR_OD, WFIX, COL_FT, CAP, capOf, selements, wsfuOf, runOf, pressureOf, columnOf, scostOf, sevaluate, soptimum,
  sbudgetOf, sstarsOf, sstartOf, KPA_PER_M, WPRICE_NOTE, WRULE_NOTE, type SupplyLevel, type SDesign, type SResult, type WSize } from "@/lib/pipe/supply";
import type { Pt } from "@/lib/pipe";
import { recordRun, flush, localBests } from "@/lib/truss/store";

const peso = (x: number) => "₱" + Math.round(x).toLocaleString("en-PH");
const DKEY = (l: number) => `cemp-pipe-draft-${l}`;
const loadDraft = (l: number): SDesign | null => { try { const v = localStorage.getItem(DKEY(l)); return v ? JSON.parse(v) : null; } catch { return null; } };
const saveDraft = (l: number, x: SDesign) => { try { localStorage.setItem(DKEY(l), JSON.stringify(x)); } catch {} };
const sameD = (a: SDesign, b: SDesign) => JSON.stringify(a) === JSON.stringify(b);
const RANGE_TXT = { "46-60": "317–414 kPa (46–60 psi)", "30-45": "207–310 kPa (30–45 psi)" } as const;

type Out = { res: SResult; stars: number; design: SDesign } | null;

export default function SupplyPuzzle({ id, go }: { id: number; go: (id: number) => void }) {
  const lv = supplyLevelById(id)!;
  const [x, setX] = useState<SDesign>(() => sstartOf(lv));
  const [sel, setSel] = useState<string | null>(null);
  const [out, setOut] = useState<Out>(null);
  const [showBest, setShowBest] = useState(false);
  const [best, setBest] = useState<{ stars: number; best_cost: number | null } | null>(null);

  useEffect(() => { const d = loadDraft(lv.id); setX(d && valid(lv, d) ? d : sstartOf(lv)); setBest(localBests("pipe")[lv.id] ?? null); flush(); }, [lv]);
  useEffect(() => { saveDraft(lv.id, x); }, [lv.id, x]);

  const els = useMemo(() => selements(lv), [lv]);
  const p = pressureOf(lv), col = columnOf(lv), run = runOf(lv);
  const cost = useMemo(() => scostOf(lv, x), [lv, x]);
  const budget = sbudgetOf(lv);
  const stale = out && !sameD(out.design, x);
  const failing = new Set(out && !stale ? out.res.checks.filter((c) => !c.ok).map((c) => c.el) : []);
  const opt = useMemo(() => (showBest ? soptimum(lv) : null), [lv, showBest]);
  const setSize = (eid: string, s: WSize) => setX((q) => ({ size: { ...q.size, [eid]: s } }));
  const pickEl = (eid: string) => { setSel(eid); setTimeout(() => document.getElementById(`ws-row-${eid}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 30); };

  async function test() {
    const res = sevaluate(lv, x), stars = sstarsOf(lv, res);
    setOut({ res, stars, design: x }); setShowBest(false);
    await recordRun({ level: lv.id, passed: res.pass, stars, cost: res.cost.total, weight: res.cost.metres, max_ratio: res.checks.filter((c) => !c.ok).length, design: x as never, std: true }, "pipe");
    setBest(localBests("pipe")[lv.id] ?? null);
    setTimeout(() => document.getElementById("pp-result")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }

  const zone = cost.total <= budget ? "g3" : "g2";
  const pct = Math.min(100, (cost.total / (budget * 1.5)) * 100), mark = (1 / 1.5) * 100;
  const total = wsfuOf(lv, lv.pipes.find((q) => !q.from)!.id);

  return (
    <div className="pp">
      <div className="tb-head">
        <div>
          <div className="crumbs"><Link href="/games">Games</Link> › Pipe Puzzle › Water supply</div>
          <h1 style={{ margin: ".1rem 0" }}>Level {lv.id}: {lv.name}</h1>
          <p className="sub" style={{ margin: 0 }}>{lv.blurb}</p>
        </div>
        <LevelSelect id={lv.id} go={go} />
      </div>

      <div className="tb-facts">
        <span><b>{lv.outlets.length}</b> outlets · <b>{total}</b> WSFU · ¾″ meter</span>
        <span>Pressure {lv.kPa} kPa − {KPA_PER_M} × {lv.rise} m = <b>{p.kPa.toFixed(0)} kPa</b></span>
        <span>Longest run <b>{run.len.toFixed(1)} m</b> to the {WFIX[run.to.kind].name.toLowerCase()}</span>
        <span>Budget <b>{peso(budget)}</b> (2★) · 3★ within 2% of the cheapest</span>
        {best && <span>Your best <b>{"★".repeat(best.stars) || "–"}</b>{best.best_cost != null && <> · {peso(best.best_cost)}</>}</span>}
      </div>

      <div className={`tb-meter cpm-meter ${zone}`}>
        <div className="tm-top"><div className="tm-main">
          <span className="tm-lbl">PPR pipe</span><b className="tm-cost">{peso(cost.total)}</b>
          <span className="fine">{cost.total <= budget ? `${peso(budget - cost.total)} under budget` : `${peso(cost.total - budget)} over budget`}</span>
        </div></div>
        <div className="tm-bar"><i style={{ width: `${pct}%` }} /><span className="tm-mark" style={{ left: `${mark}%` }}><em>budget</em></span></div>
        <div className="tm-sub"><span>{cost.metres.toFixed(1)} m of pipe</span><span>Fittings not counted</span></div>
      </div>

      <div className="pp-draw"><Schematic lv={lv} x={x} sel={sel} failing={failing} onPick={pickEl} /></div>
      <p className="fine pp-hint">Tap a pipe to jump to its row. Line weight follows the size; red after a check means a rule failed there.</p>

      <details className="panel ws-table">
        <summary>Sizing table: ¾″ meter, longest run → length column (UPC Table 610.4)</summary>
        <p className="fine">Read the pressure range first, then the first length column not shorter than the longest run. Every pipe uses that one column.</p>
        <div className="tbl-wrap"><table className="tbl compact">
          <thead><tr><th>Pressure</th><th>Pipe</th>{COL_FT.map((f, i) => <th key={f} className={i === col.i ? "ws-col" : ""}>{f} ft<br /><small>{(f * 0.3048).toFixed(1)} m</small></th>)}</tr></thead>
          <tbody>
            {(["46-60", "30-45"] as const).flatMap((r) => ([15, 20, 25, 32] as const).map((s) => (
              <tr key={`${r}${s}`} className={r === p.range ? "" : "ws-off"}>
                <td>{s === 15 ? RANGE_TXT[r] : ""}</td><td>{WINCH[s]}{s === 32 ? " and up" : ""}</td>
                {CAP[r][s].map((v, i) => <td key={i} className={r === p.range && i === col.i ? "ws-col" : ""}>{v}</td>)}
              </tr>
            )))}
          </tbody>
        </table></div>
        <p className="fine">Fixture units (Table 610.3, private): {(Object.keys(WFIX) as (keyof typeof WFIX)[]).map((k) => `${WFIX[k].tag} ${WFIX[k].wsfu}`).join(" · ")} (hose bibb: 1.0 for each one after the first). Building supply ¾″ minimum.</p>
      </details>

      <div className="pp-rows">
        {els.map((e) => {
          const w = wsfuOf(lv, e.id), s = x.size[e.id];
          return (
            <div key={e.id} id={`ws-row-${e.id}`} className={`pp-row ${sel === e.id ? "sel" : ""} ${failing.has(e.id) ? "bad" : ""}`} onClick={() => setSel(e.id)}>
              <div className="pp-name">
                <b>{e.outlet ? WFIX[e.outlet.kind].name : e.name}</b>
                <small>{e.len.toFixed(1)} m · {w} WSFU{e.pipe?.supply ? " · ¾″ minimum" : ""}{e.outlet ? ` · off the ${lv.pipes.find((q) => q.id === e.from)?.name ?? ""}` : ""}</small>
              </div>
              <div className="bo-chips pp-sizes ws-sizes" role="group" aria-label={`${e.name} size`}>
                {WSIZES.map((z) => <button key={z} type="button" className={s === z ? "on" : ""} aria-pressed={s === z} onClick={() => setSize(e.id, z)} title={`PPR ${PPR_OD[z]} mm`}>{WINCH[z]}</button>)}
              </div>
              <small className="fine">{p.range && <>takes {capOf(p.range, s, col.i)} WSFU · PPR {PPR_OD[s]} mm</>}</small>
            </div>
          );
        })}
      </div>

      <div className="tb-run">
        <button type="button" className="btn gold" style={{ marginTop: 0 }} onClick={test} disabled={!!out && !stale}>▶ Check against the code</button>
        <button type="button" className="btn ghost tb-cross" onClick={() => { setX(sstartOf(lv)); setOut(null); }}>↺ Start again</button>
        {stale && <span className="fine">Sizes changed since the last check: check again.</span>}
        {out && !stale && ALL_PIPE_LEVELS.some((l) => l.id === lv.id + 1) && out.res.pass && <button type="button" className="btn ghost tb-cross" onClick={() => go(lv.id + 1)}>Next level →</button>}
      </div>

      {out && (
        <section className={`panel tb-results ${stale ? "bo-stale" : ""}`} id="pp-result">
          <div className="tb-verdict">
            <span className={`tb-badge ${out.res.pass ? "ok" : "bad"}`}>{out.res.pass ? "PASSED" : "FAILED"}</span>
            <span className="tb-stars">{[1, 2, 3].map((i) => <span key={i} className={i <= out.stars ? "on" : ""}>★</span>)}</span>
            <span>Cost <b>{peso(out.res.cost.total)}</b> · budget {peso(budget)} · {out.res.checks.filter((c) => !c.ok).length} of {out.res.checks.length} checks failed</span>
          </div>
          {out.res.pass && lv.best != null && <p className="fine">{out.stars === 3 ? "Within 2% of the cheapest passing layout: optimum found." : `${peso(out.res.cost.total - lv.best)} above the cheapest passing layout. Look for pipes bigger than their fixture units need in this length column.`}</p>}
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
              <p>Cheapest: {peso(opt.cost)}. {lv.pipes.map((q) => `${q.name} ${WINCH[opt.design.size[q.id]]}`).join(" · ")}; {lv.outlets.every((o) => opt.design.size[o.id] === 15) ? "every fixture branch ½″" : lv.outlets.map((o) => `${WFIX[o.kind].tag} ${WINCH[opt.design.size[o.id]]}`).join(" · ")}.</p>
              <button type="button" className="chip" onClick={() => { setX(opt.design); setOut(null); }}>Load it</button>
            </div>}
          </>}
          <p className="fine"><span className="badge b-review">verify</span> {WRULE_NOTE} {WPRICE_NOTE}</p>
        </section>
      )}
    </div>
  );
}

/** A saved draft from an older level layout is dropped. */
function valid(lv: SupplyLevel, d: SDesign) { return selements(lv).every((e) => WSIZES.includes(d.size?.[e.id] as WSize)); }

const W = (s: WSize) => 2 + s / 6;
const path = (pts: Pt[]) => pts.map((q, i) => `${i ? "L" : "M"}${q[0]} ${q[1]}`).join(" ");
const lab = (pts: Pt[]) => { let k = 0, m = -1; for (let i = 0; i < pts.length - 1; i++) { const d = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); if (d > m) { m = d; k = i; } } return { x: (pts[k][0] + pts[k + 1][0]) / 2, y: (pts[k][1] + pts[k + 1][1]) / 2 }; };

function Schematic({ lv, x, sel, failing, onPick }: { lv: SupplyLevel; x: SDesign; sel: string | null; failing: Set<string>; onPick: (id: string) => void }) {
  const ys = [...lv.pipes.flatMap((q) => q.pts.map((t) => t[1])), ...lv.outlets.flatMap((o) => o.pts.map((t) => t[1])), ...(lv.floors ?? []).map((f) => f.y)];
  const y0 = Math.min(...ys) - 30, H = Math.max(...ys) + 50 - y0;
  const cls = (id: string) => `pp-pipe ws-pipe ${sel === id ? "sel" : ""} ${failing.has(id) ? "bad" : ""}`;
  const root = lv.pipes.find((q) => !q.from)!;
  return (
    <svg viewBox={`0 ${y0} 800 ${H}`} width="100%" role="img" aria-label={`Water supply schematic: ${lv.name}`}>
      {lv.floors?.map((f) => <text key={f.label} x={24} y={f.y} className="pp-t f" pointerEvents="none">{f.label}</text>)}
      {lv.pipes.map((q) => {
        const L = q.at ? { x: q.at[0], y: q.at[1] } : lab(q.pts), sz = x.size[q.id] ?? 15, v = !!q.vertical, dx = L.x > 600 ? -12 : 12, y1 = q.up ? -22 : 18;
        return <g key={q.id} onClick={() => onPick(q.id)} className="pp-tap">
          <path d={path(q.pts)} className="pp-hit" />
          <path d={path(q.pts)} className={cls(q.id)} strokeWidth={W(sz)} />
          <text x={v ? L.x + dx : L.x} y={v ? L.y : L.y + y1} textAnchor={v ? (dx > 0 ? "start" : "end") : "middle"} className="pp-t b">{WINCH[sz]} · {wsfuOf(lv, q.id)} WSFU</text>
          <text x={v ? L.x + dx : L.x} y={v ? L.y + 13 : L.y + y1 + 13} textAnchor={v ? (dx > 0 ? "start" : "end") : "middle"} className="pp-t">{q.name} · {q.len} m</text>
        </g>;
      })}
      <g pointerEvents="none"><circle cx={root.pts[0][0]} cy={root.pts[0][1]} r={11} className="ws-meter" /><text x={root.pts[0][0]} y={root.pts[0][1] + 4} textAnchor="middle" className="pp-t b">M</text>
        <text x={root.pts[0][0] - 4} y={root.pts[0][1] - 18} className="pp-t">¾″ meter</text></g>
      {lv.outlets.map((o) => {
        const sz = x.size[o.id] ?? 15, [fx, fy] = o.pts[0], end = o.pts.at(-1)!, up = end[1] > fy;
        return <g key={o.id} onClick={() => onPick(o.id)} className="pp-tap">
          <path d={path(o.pts)} className="pp-hit" />
          <path d={path(o.pts)} className={cls(o.id)} strokeWidth={W(sz)} />
          <circle cx={end[0]} cy={end[1]} r={3} className="ws-tee" />
          <rect x={fx - 20} y={fy - 11} width={40} height={22} rx={5} className={`pp-fx ${o.kind === "wc" ? "wc" : ""}`} />
          <text x={fx} y={fy + 4} textAnchor="middle" className="pp-t b">{WFIX[o.kind].tag}</text>
          <text x={fx + 7} y={up ? fy + 30 : fy - 18} className="pp-t s">{WINCH[sz]}</text>
        </g>;
      })}
    </svg>
  );
}
