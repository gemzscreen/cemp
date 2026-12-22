import Link from "next/link";
import { getMe } from "@/lib/auth";
import { LEVELS } from "@/lib/truss/levels";
import { GAMES } from "@/lib/games";
import { CPM_LEVELS } from "@/lib/cpm/levels";
import { BEAM_LEVELS, budgetOf } from "@/lib/beam";
import { QTY_LEVELS } from "@/lib/qty";
import { SCENES, hazardsOf } from "@/lib/hazard";
import { PIPE_LEVELS, budgetOf as pipeBudget } from "@/lib/pipe";
import { SUPPLY_LEVELS, sbudgetOf } from "@/lib/pipe/supply";
import { SPLICE_LEVELS, budgetOf as spliceBudget } from "@/lib/splice";
import GameIcon from "@/components/GameIcon";
import OfflineButton from "@/components/OfflineButton";

export const metadata = { title: "Games" };
const peso = (x: number) => "₱" + Math.round(x).toLocaleString("en-PH");

export default async function GamesPage() {
  const { supabase } = await getMe();
  const { data: all } = await supabase.from("game_bests").select("game,level,stars,best_cost,runs");
  const data = (all ?? []).filter((b) => b.game === "truss"), cpmData = (all ?? []).filter((b) => b.game === "cpm"), beamData = (all ?? []).filter((b) => b.game === "beam"), qtyData = (all ?? []).filter((b) => b.game === "qty"), hzData = (all ?? []).filter((b) => b.game === "hazard"), ppData = (all ?? []).filter((b) => b.game === "pipe"), szData = (all ?? []).filter((b) => b.game === "splice");
  const szBest = new Map(szData.map((b) => [b.level as number, b])), szTotal = szData.reduce((s, b) => s + (b.stars as number), 0);
  const ppBest = new Map(ppData.map((b) => [b.level as number, b]));
  const ppTotal = ppData.reduce((s, b) => s + (b.stars as number), 0);
  const hzBest = new Map(hzData.map((b) => [b.level as number, b]));
  const hzTotal = hzData.reduce((s, b) => s + (b.stars as number), 0);
  const qtyBest = new Map(qtyData.map((b) => [b.level as number, b]));
  const qtyTotal = qtyData.reduce((s, b) => s + (b.stars as number), 0);
  const best = new Map(data.map((b) => [b.level as number, b]));
  const cpmBest = new Map(cpmData.map((b) => [b.level as number, b]));
  const beamBest = new Map(beamData.map((b) => [b.level as number, b]));
  const beamTotal = beamData.reduce((s, b) => s + (b.stars as number), 0);
  const total = data.reduce((s, b) => s + (b.stars as number), 0);
  const cpmTotal = cpmData.reduce((s, b) => s + (b.stars as number), 0);
  const starsOf = (slug: string) => (slug === "truss" ? `${total} / ${LEVELS.length * 3}` : slug === "cpm" ? `${cpmTotal} / ${CPM_LEVELS.length * 3}` : slug === "beam" ? `${beamTotal} / ${BEAM_LEVELS.length * 3}` : slug === "qty" ? `${qtyTotal} / ${QTY_LEVELS.length * 3}` : slug === "hazard" ? `${hzTotal} / ${SCENES.length * 3}` : slug === "pipe" ? `${ppTotal} / ${(PIPE_LEVELS.length + SUPPLY_LEVELS.length) * 3}` : slug === "splice" ? `${szTotal} / ${SPLICE_LEVELS.length * 3}` : "–");
  return (
    <div>
      <div className="lib-head">
        <div>
          <h1>Games</h1>
          <p className="sub" style={{ margin: 0 }}>Practice engineering judgement with real code checks under the hood. Scores sync when you are online.</p>
        </div>
      </div>

      <div className="game-grid">
        {GAMES.map((g) => {
          const body = (
            <>
              <span className="g-ico"><GameIcon name={g.icon} size={38} /></span>
              <span className="g-name">{g.name}</span>
              <span className="g-blurb">{g.blurb}</span>
              <span className="g-foot">
                {g.live ? <><span>★ {starsOf(g.slug)}</span><span className="g-play">Play →</span></> : <span className="g-soon">Coming soon</span>}
              </span>
            </>
          );
          return g.live && g.href
            ? <Link key={g.slug} href={g.href} className="game-card">{body}</Link>
            : <div key={g.slug} className="game-card soon" aria-disabled>{body}</div>;
        })}
      </div>

      <section className="panel tb-hub" id="truss" style={{ marginTop: "1.2rem" }}>
        <div className="tb-hub-head">
          <div>
            <h2 style={{ margin: 0 }}>Truss Builder levels</h2>
            <p className="sub" style={{ margin: ".2rem 0 0" }}>Every member is checked to AISC 360-10 / NSCP 2015 (tension, compression buckling, slenderness) under 1.4D and 1.2D + 1.6L, with live-load deflection ≤ L/360. Pass under budget for stars.</p>
          </div>
          <div className="tb-total">★ {total} / {LEVELS.length * 3}</div>
        </div>
        <div className="tb-levels">
          {LEVELS.map((l) => {
            const b = best.get(l.id);
            return (
              <Link key={l.id} href={`/games/truss?l=${l.id}`} className="tb-level-card">
                <span className="tb-lnum">{l.id}</span>
                <span className="tb-lbody"><strong>{l.name}</strong><small>{l.span} m span · budget {peso(l.budget)}</small></span>
                <span className="tb-lstars">{[1, 2, 3].map((i) => <span key={i} className={b && i <= (b.stars as number) ? "on" : ""}>★</span>)}<small>{b?.best_cost != null ? peso(Number(b.best_cost)) : b ? `${b.runs} run(s)` : "not played"}</small></span>
              </Link>
            );
          })}
        </div>
        <div style={{ marginTop: ".8rem" }}><OfflineButton urls={["/games", "/games/truss"]} label="Save Truss Builder for offline" /></div>
      </section>

      <section className="panel tb-hub" id="cpm" style={{ marginTop: "1.2rem" }}>
        <div className="tb-hub-head">
          <div>
            <h2 style={{ margin: 0 }}>Critical Path Rush levels</h2>
            <p className="sub" style={{ margin: ".2rem 0 0" }}>Levels 1–3: tap the critical activities and give the project duration against the clock. Levels 4–6: crash the programme to the deadline at the lowest total cost (crashing, overhead, liquidated damages).</p>
          </div>
          <div className="tb-total">★ {cpmTotal} / {CPM_LEVELS.length * 3}</div>
        </div>
        <div className="tb-levels">
          {CPM_LEVELS.map((l) => {
            const b = cpmBest.get(l.id);
            return (
              <Link key={l.id} href={`/games/cpm?l=${l.id}`} className="tb-level-card">
                <span className="tb-lnum">{l.id}</span>
                <span className="tb-lbody"><strong>{l.name}</strong><small>{l.acts.length} activities · {l.mode === "find" ? `find the path, 3★ in ${l.timeLimit} s` : `crash to day ${l.terms!.deadline}`}</small></span>
                <span className="tb-lstars">{[1, 2, 3].map((i) => <span key={i} className={b && i <= (b.stars as number) ? "on" : ""}>★</span>)}<small>{b?.best_cost != null ? (l.mode === "find" ? `${b.best_cost} s` : peso(Number(b.best_cost))) : b ? `${b.runs} run(s)` : "not played"}</small></span>
              </Link>
            );
          })}
        </div>
        <div style={{ marginTop: ".8rem" }}><OfflineButton urls={["/games", "/games/cpm"]} label="Save Critical Path Rush for offline" /></div>
      </section>

      <section className="panel tb-hub" id="beam" style={{ marginTop: "1.2rem" }}>
        <div className="tb-hub-head">
          <div>
            <h2 style={{ margin: 0 }}>Beam Optimizer levels</h2>
            <p className="sub" style={{ margin: ".2rem 0 0" }}>Choose b, h, bars and stirrups. Every load test checks NSCP 2015 bending (φMn, εt ≥ 0.004, As,min), shear (φVn, spacing, Av,min), bar fit and deflection (minimum depth or computed Branson). Pass under budget for 2★; within 2% of the cheapest passing beam for 3★.</p>
          </div>
          <div className="tb-total">★ {beamTotal} / {BEAM_LEVELS.length * 3}</div>
        </div>
        <div className="tb-levels">
          {BEAM_LEVELS.map((l) => {
            const b = beamBest.get(l.id);
            return (
              <Link key={l.id} href={`/games/beam?l=${l.id}`} className="tb-level-card">
                <span className="tb-lnum">{l.id}</span>
                <span className="tb-lbody"><strong>{l.name}</strong><small>{l.L} m {l.support === "simple" ? "simple span" : "cantilever"} · budget {peso(budgetOf(l))}</small></span>
                <span className="tb-lstars">{[1, 2, 3].map((i) => <span key={i} className={b && i <= (b.stars as number) ? "on" : ""}>★</span>)}<small>{b?.best_cost != null ? peso(Number(b.best_cost)) : b ? `${b.runs} run(s)` : "not played"}</small></span>
              </Link>
            );
          })}
        </div>
        <div style={{ marginTop: ".8rem" }}><OfflineButton urls={["/games", "/games/beam"]} label="Save Beam Optimizer for offline" /></div>
      </section>
      <section className="panel tb-hub" id="qty" style={{ marginTop: "1.2rem" }}>
        <div className="tb-hub-head">
          <div>
            <h2 style={{ margin: 0 }}>Guess the Quantity levels</h2>
            <p className="sub" style={{ margin: ".2rem 0 0" }}>Read the job, guess one quantity, then see the answer worked out by CEMP&apos;s own estimators (PH-practice factors). 3★ within 5%, 2★ within 15%, 1★ within 30%; the hint caps a level at 2★.</p>
          </div>
          <div className="tb-total">★ {qtyTotal} / {QTY_LEVELS.length * 3}</div>
        </div>
        <div className="tb-levels">
          {QTY_LEVELS.map((l) => {
            const b = qtyBest.get(l.id);
            return (
              <Link key={l.id} href={`/games/qty?l=${l.id}`} className="tb-level-card">
                <span className="tb-lnum">{l.id}</span>
                <span className="tb-lbody"><strong>{l.name}</strong><small>Guess: {l.ask}</small></span>
                <span className="tb-lstars">{[1, 2, 3].map((i) => <span key={i} className={b && i <= (b.stars as number) ? "on" : ""}>★</span>)}<small>{b?.best_cost != null ? `best ±${Number(b.best_cost)}%` : b ? `${b.runs} run(s)` : "not played"}</small></span>
              </Link>
            );
          })}
        </div>
        <div style={{ marginTop: ".8rem" }}><OfflineButton urls={["/games", "/games/qty"]} label="Save Guess the Quantity for offline" /></div>
      </section>
      <section className="panel tb-hub" id="hazard" style={{ marginTop: "1.2rem" }}>
        <div className="tb-hub-head">
          <div>
            <h2 style={{ margin: 0 }}>Spot the Hazard scenes</h2>
            <p className="sub" style={{ margin: ".2rem 0 0" }}>Tap every unsafe act or condition; tapping something safe counts as a miss. Each hazard comes with why it is dangerous, the fix and the OSHA 1926 clause (check local limits under RA 11058 / DO 252 s.2025). 3★ all found with ≤ 1 miss.</p>
          </div>
          <div className="tb-total">★ {hzTotal} / {SCENES.length * 3}</div>
        </div>
        <div className="tb-levels">
          {SCENES.map((l) => {
            const b = hzBest.get(l.id);
            return (
              <Link key={l.id} href={`/games/hazard?l=${l.id}`} className="tb-level-card">
                <span className="tb-lnum">{l.id}</span>
                <span className="tb-lbody"><strong>{l.name}</strong><small>{hazardsOf(l).length} hazards</small></span>
                <span className="tb-lstars">{[1, 2, 3].map((i) => <span key={i} className={b && i <= (b.stars as number) ? "on" : ""}>★</span>)}<small>{b?.best_cost != null ? `best ${Number(b.best_cost)} s` : b ? `${b.runs} run(s)` : "not played"}</small></span>
              </Link>
            );
          })}
        </div>
        <div style={{ marginTop: ".8rem" }}><OfflineButton urls={["/games", "/games/hazard"]} label="Save Spot the Hazard for offline" /></div>
      </section>
      <section className="panel tb-hub" id="pipe" style={{ marginTop: "1.2rem" }}>
        <div className="tb-hub-head">
          <div>
            <h2 style={{ margin: 0 }}>Pipe Puzzle levels</h2>
            <p className="sub" style={{ margin: ".2rem 0 0" }}>Levels 1–5, drainage: size every trap arm and drain, choose 2% or 1% slope and a sanitary tee or wye at each junction. Levels 6–9, water supply: size every pipe from the meter by its fixture units, the pressure left and the longest run. Checks follow the UPC fixture-unit tables that the Philippine plumbing code is based on (verify locally). 3★ within 2% of the cheapest passing layout, 2★ within budget.</p>
          </div>
          <div className="tb-total">★ {ppTotal} / {(PIPE_LEVELS.length + SUPPLY_LEVELS.length) * 3}</div>
        </div>
        <div className="tb-levels">
          {PIPE_LEVELS.map((l) => {
            const b = ppBest.get(l.id);
            return (
              <Link key={l.id} href={`/games/pipe?l=${l.id}`} className="tb-level-card">
                <span className="tb-lnum">{l.id}</span>
                <span className="tb-lbody"><strong>{l.name}</strong><small>{l.fixtures.length} fixtures · budget {peso(pipeBudget(l))}</small></span>
                <span className="tb-lstars">{[1, 2, 3].map((i) => <span key={i} className={b && i <= (b.stars as number) ? "on" : ""}>★</span>)}<small>{b?.best_cost != null ? `best ${peso(Number(b.best_cost))}` : b ? `${b.runs} run(s)` : "not played"}</small></span>
              </Link>
            );
          })}
          {SUPPLY_LEVELS.map((l) => {
            const b = ppBest.get(l.id);
            return (
              <Link key={l.id} href={`/games/pipe?l=${l.id}`} className="tb-level-card">
                <span className="tb-lnum">{l.id}</span>
                <span className="tb-lbody"><strong>{l.name}</strong><small>{l.outlets.length} outlets · budget {peso(sbudgetOf(l))}</small></span>
                <span className="tb-lstars">{[1, 2, 3].map((i) => <span key={i} className={b && i <= (b.stars as number) ? "on" : ""}>★</span>)}<small>{b?.best_cost != null ? `best ${peso(Number(b.best_cost))}` : b ? `${b.runs} run(s)` : "not played"}</small></span>
              </Link>
            );
          })}
        </div>
        <div style={{ marginTop: ".8rem" }}><OfflineButton urls={["/games", "/games/pipe"]} label="Save Pipe Puzzle for offline" /></div>
      </section>
      <section className="panel tb-hub" id="splice" style={{ marginTop: "1.2rem" }}>
        <div className="tb-hub-head">
          <div>
            <h2 style={{ margin: 0 }}>Splice Zone levels</h2>
            <p className="sub" style={{ margin: ".2rem 0 0" }}>Add laps so that every piece fits the stock bar, then slide them to where the code and the moment diagram allow. Lap length, seismic zones and hoops follow NSCP 2015. 3★ for the cheapest layout, 2★ within budget.</p>
          </div>
          <div className="tb-total">★ {szTotal} / {SPLICE_LEVELS.length * 3}</div>
        </div>
        <div className="tb-levels">
          {SPLICE_LEVELS.map((l) => {
            const b = szBest.get(l.id);
            return (
              <Link key={l.id} href={`/games/splice?l=${l.id}`} className="tb-level-card">
                <span className="tb-lnum">{l.id}</span>
                <span className="tb-lbody"><strong>{l.name}</strong><small>{l.seismic ? "seismic" : "ordinary"} {l.kind} · budget {peso(spliceBudget(l))}</small></span>
                <span className="tb-lstars">{[1, 2, 3].map((i) => <span key={i} className={b && i <= (b.stars as number) ? "on" : ""}>★</span>)}<small>{b?.best_cost != null ? `best ${peso(Number(b.best_cost))}` : b ? `${b.runs} run(s)` : "not played"}</small></span>
              </Link>
            );
          })}
        </div>
        <div style={{ marginTop: ".8rem" }}><OfflineButton urls={["/games", "/games/splice"]} label="Save Splice Zone for offline" /></div>
      </section>
    </div>
  );
}
