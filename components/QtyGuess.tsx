"use client";
// v2.11.0 Guess the Quantity. The job facts and a sketch are shown; the player guesses one BOM quantity, then CEMP's
// own estimator reveals the answer with its working (lib/qty → lib/calc/estimate). Runs go through the shared game
// queue (game "qty"): cost = % error, std = no hint used (only no-hint runs set the best error).
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import Sketch from "@/components/Sketch";
import { QTY_LEVELS, qtyLevelById, levelData, score, BANDS, HINT_MAX } from "@/lib/qty";
import { recordRun, flush, localBests } from "@/lib/truss/store";

type Out = { guess: number; hinted: boolean; stars: number; pct: number; over: boolean } | null;
const fmt = (x: number) => (Number.isInteger(x) ? x.toLocaleString("en-US") : x.toLocaleString("en-US", { maximumFractionDigits: 2 }));

export default function QtyGuess() {
  const sp = useSearchParams();
  const [lvId, setLvId] = useState(() => qtyLevelById(Number(sp.get("l") ?? 1)).id);
  const lv = qtyLevelById(lvId);
  const d = useMemo(() => levelData(lv), [lv]);
  const [guess, setGuess] = useState("");
  const [hinted, setHinted] = useState(false);
  const [out, setOut] = useState<Out>(null);
  const [best, setBest] = useState<{ stars: number; best_cost: number | null } | null>(null);

  useEffect(() => { setGuess(""); setHinted(false); setOut(null); setBest(localBests("qty")[lv.id] ?? null); flush(); }, [lv.id]);
  const go = (id: number) => { setLvId(id); try { window.history.replaceState(null, "", `/games/qty?l=${id}`); } catch {} };
  const g = Number(guess), valid = guess.trim() !== "" && Number.isFinite(g) && g >= 0;

  async function reveal() {
    if (!valid || out) return;
    const s = score(d.answer, g, hinted);
    setOut({ guess: g, hinted, stars: s.stars, pct: s.pct, over: s.over });
    await recordRun({ level: lv.id, passed: s.stars > 0, stars: s.stars, cost: Math.round(s.pct * 1000) / 10, weight: g, max_ratio: Math.round(s.pct * 1000) / 1000,
      design: { guess: g, answer: d.answer, hinted } as never, std: !hinted }, "qty");
    setBest(localBests("qty")[lv.id] ?? null);
    setTimeout(() => document.getElementById("qg-result")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }
  const next = QTY_LEVELS.find((l) => l.id === lv.id + 1);
  const bands = BANDS.map((b) => `${b.stars}★ within ${Math.round(b.pct * 100)}%`).join(" · ");

  return (
    <div className="qg">
      <div className="tb-head">
        <div>
          <div className="crumbs"><Link href="/games">Games</Link> › Guess the Quantity</div>
          <h1 style={{ margin: ".1rem 0" }}>Level {lv.id}: {lv.name}</h1>
          <p className="sub" style={{ margin: 0 }}>{lv.blurb}</p>
        </div>
        <select className="tb-level" value={lv.id} onChange={(e) => go(Number(e.target.value))} aria-label="Level">
          {QTY_LEVELS.map((l) => <option key={l.id} value={l.id}>Level {l.id}: {l.name}</option>)}
        </select>
      </div>
      <div className="tb-facts">
        <span>{bands} (whole-unit margin for small counts)</span>
        <span>Hint caps the level at {HINT_MAX}★</span>
        {best && <span>Your best <b>{"★".repeat(best.stars) || "–"}</b>{best.best_cost != null && <> · ±{best.best_cost}%</>}</span>}
      </div>

      <div className="qg-job">
        <section className="panel qg-facts">
          <h2>The job</h2>
          <div className="tbl-wrap"><table><tbody>{d.facts.map((f) => <tr key={f.key}><td>{f.label}</td><td><b>{f.value}</b></td></tr>)}</tbody></table></div>
          {!hinted && !out && <button type="button" className="chip" onClick={() => setHinted(true)}>Show hint (max {HINT_MAX}★)</button>}
          {(hinted || out) && (
            <div className="qg-hint">
              {d.hint.length > 0 && <ul>{d.hint.map((f) => <li key={f.key}>{f.label}: <b>{f.value}</b></li>)}</ul>}
              {lv.tip && <p className="fine" style={{ margin: 0 }}>{lv.tip}</p>}
            </div>
          )}
        </section>
        {d.sketch && <div className="qg-sketch"><Sketch kind={d.sketch} i={d.inputs} /></div>}
      </div>

      <form className="qg-ask" onSubmit={(e) => { e.preventDefault(); reveal(); }}>
        <label className="fld">
          <span>How many <b>{lv.ask}</b>?</span>
          <span className="qg-in">
            <input type="number" inputMode="decimal" min={0} step="any" value={guess} disabled={!!out} onChange={(e) => setGuess(e.target.value)} placeholder="Your guess" aria-label={`Guess: ${lv.ask}`} />
            <em>{d.unit}</em>
          </span>
        </label>
        <div className="tb-run" style={{ margin: 0 }}>
          <button type="submit" className="btn" style={{ marginTop: 0 }} disabled={!valid || !!out}>Reveal</button>
          {out && <button type="button" className="btn ghost tb-cross" onClick={() => { setGuess(""); setHinted(false); setOut(null); }}>↺ Try again</button>}
          {out && next && <button type="button" className="btn ghost tb-cross" onClick={() => go(next.id)}>Next level →</button>}
        </div>
      </form>

      {out && (
        <section className="panel tb-results" id="qg-result">
          <div className="tb-verdict">
            <span className={`tb-badge ${out.stars ? "ok" : "bad"}`}>{out.stars === 3 ? "SPOT ON" : out.stars ? "CLOSE" : "TOO FAR"}</span>
            <span className="tb-stars">{[1, 2, 3].map((i) => <span key={i} className={i <= out.stars ? "on" : ""}>★</span>)}</span>
            <span>Answer <b>{fmt(d.answer)} {d.unit}</b> · you said {fmt(out.guess)} ({out.pct === 0 ? "exact" : `${(out.pct * 100).toFixed(1)}% ${out.over ? "over" : "under"}`}){out.hinted && " · hint used"}</span>
          </div>
          <h3 style={{ margin: ".8rem 0 .3rem" }}>The estimator&apos;s working</h3>
          <ol className="qg-steps">{d.out.steps.map((s) => <li key={s}>{s}</li>)}</ol>
          <details className="tb-loads"><summary>Full bill of materials for this job</summary>
            <div className="tbl-wrap"><table><tbody>{(d.out.materials ?? []).map((m) => <tr key={m.key} className={m.key === lv.target ? "qg-hit" : ""}><td>{m.name}</td><td>{fmt(m.qty)} {m.unit}</td></tr>)}</tbody></table></div>
          </details>
          <p className="fine">Factors are CEMP&apos;s editable PH-practice defaults. <Link href={`/estimate/${lv.calc.replace(/^est-/, "")}`}>Open the {d.calc.title.toLowerCase()} estimator →</Link></p>
        </section>
      )}
    </div>
  );
}
