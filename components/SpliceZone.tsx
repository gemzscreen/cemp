"use client";
// v3.27.0 Splice Zone. Add laps to each bar run, slide them to where the code and the moment diagram allow, choose the lap length and the
// hoops along it. All rules and costs are lib/splice (pure, works offline). Scores go through the shared game queue, game "splice".
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { SPLICE_LEVELS, spliceLevelById, STEP, HOOPS, MAX_LAPS, PRICE_NOTE, RULE_NOTE, barred, budgetOf, bestOf, costOf, ends, evaluate, m, newLap, optimum, pieces, starsOf, startOf, useAt,
  type Design, type Lap, type Result, type Run, type SpliceLevel } from "@/lib/splice";
import { recordRun, flush, localBests } from "@/lib/truss/store";

const peso = (x: number) => "₱" + Math.round(x).toLocaleString("en-PH");
const DKEY = (l: number) => `cemp-splice-draft-${l}`;
const loadDraft = (l: number): Design | null => { try { const v = localStorage.getItem(DKEY(l)); return v ? JSON.parse(v) : null; } catch { return null; } };
const saveDraft = (l: number, d: Design) => { try { localStorage.setItem(DKEY(l), JSON.stringify(d)); } catch {} };
const same = (a: Design, b: Design) => JSON.stringify(a) === JSON.stringify(b);
const valid = (lv: SpliceLevel, d: Design) => lv.runs.every((r) => Array.isArray(d[r.id]) && d[r.id].every((l) => [l.at, l.len, l.hoop].every(Number.isFinite)));
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

type Out = { res: Result; stars: number; design: Design } | null;
type Sel = { run: string; i: number } | null;

export default function SpliceZone() {
  const sp = useSearchParams();
  const [lvId, setLvId] = useState(() => spliceLevelById(Number(sp.get("l") ?? 1)).id);
  const lv = spliceLevelById(lvId);
  const go = (id: number) => { setLvId(id); try { window.history.replaceState(null, "", `/games/splice?l=${id}`); } catch {} };
  const [d, setD] = useState<Design>(() => startOf(lv));
  const [loaded, setLoaded] = useState(0); // level whose draft is on screen, so a level change never saves the old layout under the new level
  const [sel, setSel] = useState<Sel>(null);
  const [out, setOut] = useState<Out>(null);
  const [best, setBest] = useState<{ stars: number; best_cost: number | null } | null>(null);

  useEffect(() => { const x = loadDraft(lv.id); setD(x && valid(lv, x) ? x : startOf(lv)); setLoaded(lv.id); setOut(null); setSel(null); setBest(localBests("splice")[lv.id] ?? null); flush(); }, [lv]);
  useEffect(() => { if (loaded === lv.id) saveDraft(lv.id, d); }, [loaded, lv.id, d]);

  const design = lv.runs.every((r) => d[r.id]) ? d : startOf(lv);
  const cost = useMemo(() => costOf(lv, design), [lv, design]);
  const budget = budgetOf(lv), stale = !!out && !same(out.design, design);
  const failing = new Set(out && !stale ? out.res.checks.filter((c) => !c.ok).map((c) => `${c.run}|${c.lap ?? ""}`) : []);
  const zone = cost.cost <= budget ? "g3" : "g2", pct = Math.min(100, (cost.cost / (budget * 1.5)) * 100);
  const total = Object.values(design).reduce((s, l) => s + l.length, 0);

  const edit = (run: string, f: (l: Lap[]) => Lap[]) => setD((p) => ({ ...p, [run]: f(p[run] ?? []) }));
  const change = (run: string, i: number, c: Partial<Lap>) => edit(run, (l) => l.map((x, k) => (k === i ? { ...x, ...c } : x)));
  function add(r: Run) {
    const laps = design[r.id]; if (laps.length >= MAX_LAPS) return;
    const marks = [0, ...laps.map((l) => l.at).sort((a, b) => a - b), lv.length]; // middle of the longest free stretch
    let k = 0; for (let i = 1; i < marks.length - 1; i++) if (marks[i + 1] - marks[i] > marks[k + 1] - marks[k]) k = i;
    const n = newLap(lv, (marks[k] + marks[k + 1]) / 2), last = laps.at(-1);
    edit(r.id, (l) => [...l, last ? { ...n, len: last.len, hoop: last.hoop } : n]); setSel({ run: r.id, i: laps.length });
  }
  /** Tap on a bar line in the drawing: select the lap there, or move the selected lap of that run to the tapped point. */
  function tap(run: string, at: number) {
    const i = design[run].findIndex((l) => Math.abs(l.at - at) <= Math.max(l.len / 2, lv.length / 60));
    if (i >= 0) return setSel({ run, i });
    if (sel?.run === run && design[run][sel.i]) change(run, sel.i, { at: clamp(Math.round(at / STEP) * STEP, 0, lv.length) });
  }
  async function test() {
    const res = evaluate(lv, design), stars = starsOf(lv, res);
    setOut({ res, stars, design });
    await recordRun({ level: lv.id, passed: res.pass, stars, cost: Math.round(res.cost), weight: Math.round(res.kg * 100) / 100, max_ratio: res.checks.filter((c) => !c.ok).length, design: design as never, std: true }, "splice");
    setBest(localBests("splice")[lv.id] ?? null);
    setTimeout(() => document.getElementById("sz-result")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }
  const vert = lv.kind === "column", next = SPLICE_LEVELS.find((l) => l.id === lv.id + 1);

  return (
    <div className="sz">
      <div className="tb-head">
        <div>
          <div className="crumbs"><Link href="/games">Games</Link> › Splice Zone</div>
          <h1 style={{ margin: ".1rem 0" }}>Level {lv.id}: {lv.name}</h1>
          <p className="sub" style={{ margin: 0 }}>{lv.blurb}</p>
        </div>
        <select className="tb-level" value={lv.id} onChange={(e) => go(Number(e.target.value))} aria-label="Level">
          {SPLICE_LEVELS.map((l) => <option key={l.id} value={l.id}>Level {l.id}: {l.name}</option>)}
        </select>
      </div>

      <div className="tb-facts">
        <span>{lv.b} × {lv.h} mm · {m(lv.length)} m {vert ? "high" : "long"}</span>
        <span>f&apos;c <b>{lv.fc}</b> · fy <b>{lv.fy}</b> MPa</span>
        <span>Stock bar <b>{m(lv.stock)} m</b></span>
        {lv.seismic && <span><b>Special moment frame</b></span>}
        <span>Budget <b>{peso(budget)}</b> (2★) · 3★ at the cheapest</span>
        {best && <span>Your best <b>{"★".repeat(best.stars) || "–"}</b>{best.best_cost != null && <> · {peso(best.best_cost)}</>}</span>}
      </div>
      <p className="sz-tip"><b>Tip:</b> {lv.tip}</p>

      <div className={`tb-meter cpm-meter ${zone}`}>
        <div className="tm-top"><div className="tm-main">
          <span className="tm-lbl">Laps{lv.seismic ? " + hoops" : ""}</span><b className="tm-cost">{peso(cost.cost)}</b>
          <span className="fine">{cost.cost <= budget ? `${peso(budget - cost.cost)} under budget` : `${peso(cost.cost - budget)} over budget`}</span>
        </div></div>
        <div className="tm-bar"><i style={{ width: `${pct}%` }} /><span className="tm-mark" style={{ left: `${100 / 1.5}%` }}><em>budget</em></span></div>
        <div className="tm-sub"><span>{total} lap{total === 1 ? "" : "s"} · {cost.kg.toFixed(1)} kg of extra steel</span>{lv.seismic && <span>{cost.hoops} hoops along the laps</span>}</div>
      </div>

      <div className={`sz-play ${vert ? "vert" : ""}`}>
        <div className="sz-draw"><Elevation lv={lv} d={design} sel={sel} failing={failing} onTap={tap} />
          <div className="sz-key"><span><i className="k-use" />How hard the bar works</span><span><i className="k-half" />50%</span>{lv.seismic && <span><i className="k-no" />No lap allowed</span>}</div>
        </div>
        <div className="sz-runs">
          {lv.runs.map((r) => {
            const laps = design[r.id], p = pieces(lv, laps), long = Math.max(...p) > lv.stock;
            return (
              <section key={r.id} className="sz-run">
                <div className="sz-rh"><div><b>{r.name}</b> <small>{r.count} × {r.db} mm</small></div>
                  <button type="button" className="chip" onClick={() => add(r)} disabled={laps.length >= MAX_LAPS}>+ Add a lap</button></div>
                <p className={`sz-pieces ${long ? "pp-bad" : ""}`}>Cut lengths: {p.map(m).join(" + ")} m{long ? `. The longest is over ${m(lv.stock)} m stock` : ""}</p>
                {laps.map((l, i) => {
                  const on = sel?.run === r.id && sel.i === i, [a, b] = ends(l), u = Math.max(useAt(lv, r.face, clamp(a, 0, lv.length)), useAt(lv, r.face, clamp(b, 0, lv.length)), useAt(lv, r.face, l.at));
                  return (
                    <div key={i} className={`sz-lap ${on ? "sel" : ""} ${failing.has(`${r.id}|${lapRank(laps, i)}`) ? "bad" : ""}`} onPointerDown={() => setSel({ run: r.id, i })}>
                      <div className="sz-lh"><b>Lap {i + 1}</b><span className="fine">{m(a)} to {m(b)} m · bar {Math.round(u * 100)}% used</span>
                        <button type="button" className="sz-x" aria-label={`Remove lap ${i + 1} of ${r.name}`} onClick={() => { edit(r.id, (x) => x.filter((_, k) => k !== i)); setSel(null); }}>×</button></div>
                      <Row label={vert ? "Height" : "Position"} value={`${m(l.at)} m`} dec={() => change(r.id, i, { at: clamp(l.at - STEP, 0, lv.length) })} inc={() => change(r.id, i, { at: clamp(l.at + STEP, 0, lv.length) })}>
                        <input type="range" min={0} max={lv.length} step={STEP} value={l.at} aria-label={`${r.name} lap ${i + 1} ${vert ? "height" : "position"}`} onChange={(e) => change(r.id, i, { at: Number(e.target.value) })} />
                      </Row>
                      <Row label="Lap length" value={`${l.len} mm`} dec={() => change(r.id, i, { len: clamp(l.len - STEP, 300, 2000) })} inc={() => change(r.id, i, { len: clamp(l.len + STEP, 300, 2000) })}>
                        <input type="range" min={300} max={2000} step={STEP} value={l.len} aria-label={`${r.name} lap ${i + 1} length`} onChange={(e) => change(r.id, i, { len: Number(e.target.value) })} />
                      </Row>
                      {lv.seismic && <div className="sz-row"><small>Hoops at</small><div className="bo-chips sz-hoops" role="group" aria-label={`${r.name} lap ${i + 1} hoop spacing`}>
                        {HOOPS.map((h) => <button key={h} type="button" className={l.hoop === h ? "on" : ""} aria-pressed={l.hoop === h} onClick={() => change(r.id, i, { hoop: h })}>{h}</button>)}</div><span className="sz-v">mm</span></div>}
                    </div>
                  );
                })}
              </section>
            );
          })}
        </div>
      </div>

      <div className="tb-run">
        <button type="button" className="btn gold" style={{ marginTop: 0 }} onClick={test} disabled={!!out && !stale}>Check the laps</button>
        <button type="button" className="btn ghost tb-cross" onClick={() => { setD(startOf(lv)); setOut(null); setSel(null); }}>Start again</button>
        {stale && <span className="fine">Layout changed since the last check: check again.</span>}
        {out && !stale && next && out.res.pass && <button type="button" className="btn ghost tb-cross" onClick={() => go(next.id)}>Next level</button>}
      </div>

      {out && (
        <section className={`panel tb-results ${stale ? "bo-stale" : ""}`} id="sz-result">
          <div className="tb-verdict">
            <span className={`tb-badge ${out.res.pass ? "ok" : "bad"}`}>{out.res.pass ? "PASSED" : "FAILED"}</span>
            <span className="tb-stars">{[1, 2, 3].map((i) => <span key={i} className={i <= out.stars ? "on" : ""}>★</span>)}</span>
            <span>{peso(out.res.cost)} · budget {peso(budget)} · {out.res.checks.filter((c) => !c.ok).length} of {out.res.checks.length} checks failed</span>
          </div>
          {out.res.pass && <p className="fine">{out.stars === 3 ? "That is the cheapest layout that passes." : `${peso(out.res.cost - bestOf(lv))} above the cheapest layout that passes. Look for a lap you don't need, a lap longer than its limit${lv.seismic ? ", or hoops closer than they have to be" : ""}.`}</p>}
          <div className="bo-checks">
            {out.res.checks.filter((c) => !c.ok).map((c) => <div key={c.key} className="bo-chk bad pp-chk"><span className="bo-cl"><b>✕ {c.label}</b><small>{c.ref}</small></span><p className="bo-det">{c.detail}</p></div>)}
          </div>
          <details className="tb-loads"><summary>All {out.res.checks.length} checks</summary>
            <div className="tbl-wrap"><table className="tbl compact sz-tbl"><tbody>
              {out.res.checks.map((c) => <tr key={c.key}><td>{c.ok ? "✓" : "✕"}</td><td>{c.label}<br /><small className="fine">{c.detail}</small></td><td><small>{c.ref}</small></td></tr>)}
            </tbody></table></div>
          </details>
          {out.res.pass && out.stars < 3 && <button type="button" className="chip" onClick={() => { const o = optimum(lv); if (o) { setD(o.design); setOut(null); setSel(null); } }}>Load the cheapest layout</button>}
          <p className="fine"><span className="badge b-review">verify</span> {RULE_NOTE} {PRICE_NOTE} Learn why: <Link href="/entry/lesson-lap-splices">Lap splices: where, how long and why</Link>.</p>
        </section>
      )}
    </div>
  );
}

/** Index of lap i once the laps are sorted along the member (the engine numbers them that way). */
const lapRank = (laps: Lap[], i: number) => laps.map((l, k) => ({ k, at: l.at })).sort((a, b) => a.at - b.at).findIndex((x) => x.k === i);

function Row({ label, value, dec, inc, children }: { label: string; value: string; dec: () => void; inc: () => void; children: React.ReactNode }) {
  return <div className="sz-row"><small>{label}</small><div className="sz-slide"><button type="button" onClick={dec} aria-label={`${label}: less`}>−</button>{children}<button type="button" onClick={inc} aria-label={`${label}: more`}>+</button></div><span className="sz-v">{value}</span></div>;
}

/** The member with its joints, the stretches where laps are barred, the bars with their laps, and how hard each run works along the way.
 *  Beams and slabs run left to right; columns stand up (same coordinates, turned). */
function Elevation({ lv, d, sel, failing, onTap }: { lv: SpliceLevel; d: Design; sel: Sel; failing: Set<string>; onTap: (run: string, at: number) => void }) {
  const vert = lv.kind === "column";
  // On phones a beam is drawn on a shorter canvas, so the whole member fits the screen with readable labels.
  const [narrow, setNarrow] = useState(false);
  useEffect(() => { const q = window.matchMedia("(max-width: 860px)"), f = () => setNarrow(q.matches); f(); q.addEventListener("change", f); return () => q.removeEventListener("change", f); }, []);
  const LEN = vert ? (narrow ? 470 : 560) : narrow ? 340 : 740, P0 = 30, k = LEN / lv.length;
  // across the member: use strips outside, member in the middle
  const strip = 46, depth = vert ? 96 : 104, gap = 10, W = strip * 2 + depth + gap * 2 + 40, s0 = 20;
  const memA = s0 + strip + gap, memB = memA + depth;
  const pt = (x: number, y: number): [number, number] => (vert ? [y, P0 + LEN - x * k] : [P0 + x * k, y]);
  const box = (x0: number, x1: number, y0: number, y1: number) => { const [a, b] = pt(x0, y0), [c, e] = pt(x1, y1); return { x: Math.min(a, c), y: Math.min(b, e), width: Math.abs(c - a), height: Math.abs(e - b) }; };
  const line = (x0: number, y0: number, x1: number, y1: number) => { const [a, b] = pt(x0, y0), [c, e] = pt(x1, y1); return { x1: a, y1: b, x2: c, y2: e }; };
  const barY = (r: Run, i: number) => (r.face === "top" ? memA + 20 : r.face === "bottom" ? memB - 20 : lv.runs.length > 1 ? (i ? memB - 24 : memA + 24) : (memA + memB) / 2);
  const outer = (r: Run, i: number) => r.face === "top" || (r.face === "column" && !i); // strip on the first side
  const pathOf = (r: Run, i: number) => {
    const first = outer(r, i), base = first ? s0 + strip : memB + gap, dir = first ? -1 : 1, pts: string[] = [];
    for (let x = 0; x <= lv.length; x += lv.length / 240) { const [a, b] = pt(x, base + dir * strip * useAt(lv, r.face, x)); pts.push(`${a.toFixed(1)} ${b.toFixed(1)}`); }
    const [a0, b0] = pt(0, base), [a1, b1] = pt(lv.length, base), [h0x, h0y] = pt(0, base + dir * strip * 0.5), [h1x, h1y] = pt(lv.length, base + dir * strip * 0.5);
    return { d: `M${a0} ${b0} L${pts.join(" L")} L${a1} ${b1} Z`, half: `M${h0x} ${h0y} L${h1x} ${h1y}` };
  };
  const at = (e: React.PointerEvent<SVGElement> | React.MouseEvent<SVGElement>) => {
    const svg = e.currentTarget.ownerSVGElement!, q = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
    return clamp(vert ? (P0 + LEN - q.y) / k : (q.x - P0) / k, 0, lv.length);
  };
  const vb = vert ? `0 0 ${W} ${LEN + P0 * 2}` : `0 0 ${LEN + P0 * 2} ${W}`;
  return (
    <svg viewBox={vb} width="100%" role="img" aria-label={`${lv.name}: bars, joints and laps`} className={vert ? "v" : "h"}>
      <rect {...box(0, lv.length, memA, memB)} className="sz-mem" />
      {barred(lv).map(([a, b], i) => <rect key={i} {...box(a, b, memA, memB)} className="sz-no" />)}
      {lv.joints.map(([a, b], i) => <rect key={i} {...(vert ? box(a, b, memA - 6, memB + 6) : box(a, b, memA, memB + 14))} className="sz-joint" />)}
      {lv.runs.map((r, i) => {
        if (vert && i) return null; // both groups of a column follow the same curve
        const p = pathOf(r, i); return <g key={r.id} pointerEvents="none"><path d={p.d} className="sz-use" /><path d={p.half} className="sz-half" /></g>;
      })}
      {lv.runs.map((r, i) => {
        const y = barY(r, i), laps = d[r.id], sorted = laps.map((l, q) => ({ l, q })).sort((a, b) => a.l.at - b.l.at);
        return (
          <g key={r.id} onClick={(e) => onTap(r.id, at(e as never))} className="sz-tap">
            <rect {...box(0, lv.length, y - 18, y + 18)} fill="transparent" />
            {[...sorted, null].map((x, q) => { // pieces alternate sides so that each lap shows two bars
              const from = q ? ends(sorted[q - 1].l)[0] : 0, to = x ? ends(x.l)[1] : lv.length, off = q % 2 ? 4 : -4;
              return <line key={q} {...line(clamp(from, 0, lv.length), y + off, clamp(to, 0, lv.length), y + off)} className="sz-bar" />;
            })}
            {sorted.map(({ l, q }, rank) => {
              const on = sel?.run === r.id && sel.i === q, bad = failing.has(`${r.id}|${rank}`), [a, b] = ends(l), [tx, ty] = pt(l.at, y + (vert ? 0 : r.face === "top" ? 24 : -16));
              return <g key={q}>
                <rect {...box(clamp(a, 0, lv.length), clamp(b, 0, lv.length), y - 11, y + 11)} rx={4} className={`sz-lapbox ${on ? "on" : ""} ${bad ? "bad" : ""}`} />
                <text x={vert ? tx + 17 : tx} y={vert ? ty + 4 : ty} textAnchor={vert ? "start" : "middle"} className="sz-t">{q + 1}</text>
              </g>;
            })}
          </g>
        );
      })}
      {lv.runs.map((r, i) => {
        const first = outer(r, i);
        return vert ? <text key={r.id} x={barY(r, i)} y={LEN + P0 * 2 - 8} textAnchor="middle" className="sz-t">{lv.runs.length > 1 ? (i ? "B" : "A") : `${r.count} × ${r.db}`}</text>
          : <text key={r.id} x={P0} y={first ? 13 : W - 6} className="sz-t">{r.name}</text>;
      })}
      {(vert ? lv.joints.map((j) => j[1]) : lv.spans.map((s) => s.b)).map((x, i) => { const [a, b] = pt(vert ? x : lv.spans[i].b, 0); return vert ? <text key={i} x={W - 4} y={b + 4} textAnchor="end" className="sz-t s">{m(x)}</text> : <text key={i} x={a} y={W - 6} textAnchor="middle" className="sz-t s">{m(x)}</text>; })}
    </svg>
  );
}
