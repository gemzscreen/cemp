// v3.29.0: the dashboard. Key figures, the project you last touched with its cost build-up, the project register, and what is waiting.
import Link from "next/link";
import { getMe, displayName } from "@/lib/auth";
import Greeting from "@/components/Greeting";
import WhatsNew from "@/components/WhatsNew";
import { ESTIMATOR_META } from "@/lib/calc/estimate";
import { GAMES } from "@/lib/games";
import { BATCHES } from "@/content";
import { day } from "@/lib/when";
import { STATUS, breakdown, byCurrency, short, summarise, type ProjectRow, type ProjectSummary, type RevRow } from "@/lib/dashboard";

export const metadata = { title: "Dashboard" };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const Status = ({ p }: { p: ProjectSummary }) => <span className={`ds-st is-${p.status}`}>{STATUS[p.status]}</span>;

/** The one thing to do next on a project. */
function nextStep(p: ProjectSummary) {
  const at = `/estimate/projects/${p.id}`, missing = p.materials - p.priced;
  switch (p.status) {
    case "empty": return { text: "Add a calculator result to start its bill of materials.", href: "/estimate", cta: "Add an item" };
    case "pricing": return { text: `${plural(missing, "material has", "materials have")} no price yet, so the real total is higher.`, href: at, cta: "Add prices" };
    case "ready": return { text: "Every material is priced. The quotation has not been issued.", href: `${at}/quote`, cta: "Prepare quotation" };
    case "changed": return { text: `Quoted at ${short(p.quoted!.total, p.cur)} on ${day(p.quoted!.at)}. The estimate has changed since.`, href: `${at}/quote`, cta: "Revise quotation" };
    default: return { text: `Quoted at ${short(p.quoted!.total, p.cur)} on ${day(p.quoted!.at)}.`, href: `${at}/quote`, cta: "Open quotation" };
  }
}

export default async function Dashboard() {
  const { supabase, user, fullName, role } = await getMe();
  const canReview = role === "admin" || role === "editor", isAdmin = role === "admin";
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
  const [{ data: projects }, { data: rates }, { data: issued }, { data: models }, { data: release }, { count: review }, { data: rels }, { count: panels }, { data: bests }, { data: scrollNew }] = await Promise.all([
    supabase.from("estimate_projects").select("id,name,client,location,items,prices,costing,updated_at").order("updated_at", { ascending: false }),
    supabase.from("user_rates").select("materials,labour,sets").eq("user_id", user!.id).maybeSingle(),
    supabase.from("quote_revisions").select("project_id,rev,created_at,total:snapshot->r->total,cur:snapshot->>cur"),
    supabase.from("sa_models").select("id,name,updated_at,format:model->>format").order("updated_at", { ascending: false }),
    supabase.from("releases").select("version,batch_name").not("released_at", "is", null).order("id", { ascending: false }).limit(1).maybeSingle(),
    canReview ? supabase.from("entries").select("id", { count: "exact", head: true }).eq("status", "review") : Promise.resolve({ count: 0 }),
    isAdmin ? supabase.from("releases").select("version,released_at") : Promise.resolve({ data: null }),
    isAdmin ? supabase.from("entry_standards").select("std", { count: "exact", head: true }).eq("std", "bn").eq("verified", false) : Promise.resolve({ count: 0 }),
    supabase.from("game_bests").select("stars"),
    supabase.from("scroll_docs").select("doc_id").eq("collection", "cards").gt("updated_at", weekAgo).neq("doc_id", user!.id),
  ]);

  const revs = (issued ?? []) as unknown as RevRow[];
  const list = ((projects ?? []) as ProjectRow[]).map((p) => summarise(p, rates, revs));
  const last = list[0], frames = (models ?? []) as { id: string; name: string; updated_at: string; format: string | null }[];
  const value = byCurrency(list.filter((p) => p.items > 0).map((p) => ({ cur: p.cur, v: p.cost.total })));
  const quoted = byCurrency(list.filter((p) => p.quoted).map((p) => ({ cur: p.cur, v: p.quoted!.total })));
  const nQuoted = list.filter((p) => p.quoted).length, toQuote = list.filter((p) => p.items > 0 && !p.quoted).length, changed = list.filter((p) => p.status === "changed").length;
  const materials = list.reduce((s, p) => s + p.materials, 0), priced = list.reduce((s, p) => s + p.priced, 0);
  const synced = new Set((rels ?? []).filter((r) => r.released_at).map((r) => r.version));
  const unsynced = isAdmin ? BATCHES.filter((b) => !synced.has(b.version)).length : 0;
  const stars = (bests ?? []).reduce((s, b) => s + Number(b.stars ?? 0), 0);
  const todo = [
    changed ? { href: "/estimate/projects", t: "Quotations to revise", n: changed } : null,
    toQuote ? { href: "/estimate/projects", t: "Projects without a quotation", n: toQuote } : null,
    review ? { href: "/admin/review/guided", t: "Entries to review", n: review } : null,
    unsynced ? { href: "/admin", t: "Releases to sync", n: unsynced } : null,
    panels ? { href: null, t: "Brunei panels to check", n: panels } : null,
  ].filter((x): x is { href: string | null; t: string; n: number } => !!x);
  const others = (c: typeof value) => c.slice(1).map((x) => `${short(x.v, x.cur)} in ${plural(x.n, "other project")}`).join(", ");

  return (
    <div className="ds">
      {release && <WhatsNew version={release.version} name={release.batch_name} />}
      <header className="ds-head">
        <Greeting name={displayName(fullName, user?.email)} />
        <div className="ds-acts"><Link href="/estimate/projects" className="btn ghost">New project</Link><Link href="/estimate" className="btn gold">New estimate</Link></div>
      </header>

      {last && <section className="ds-kpis" aria-label="Key figures">
        <Link href="/estimate/projects"><span>Estimated value</span><b>{value[0] ? short(value[0].v, value[0].cur) : "₱0"}</b><small>{others(value) || plural(list.length, "project")}</small></Link>
        <Link href="/estimate/projects"><span>Quoted</span><b>{quoted[0] ? short(quoted[0].v, quoted[0].cur) : "None yet"}</b><small>{quoted.length > 1 ? others(quoted) : nQuoted ? `${nQuoted} of ${plural(list.length, "project")}` : `${plural(toQuote, "project")} waiting`}</small></Link>
        <Link href={last.priced < last.materials ? `/estimate/projects/${last.id}` : "/estimate/projects"}><span>Materials priced</span><b>{priced} <em>of {materials}</em></b>
          <i className="ds-meter" aria-hidden><i style={{ width: `${materials ? (100 * priced) / materials : 0}%` }} /></i></Link>
        <Link href="/analysis"><span>Structural models</span><b>{frames.length}</b><small>{frames[0] ? `Last saved ${day(frames[0].updated_at)}` : "None saved yet"}</small></Link>
      </section>}

      <div className="ds-grid">
        <div className="ds-col">
          {last ? <LatestProject p={last} /> : <FirstRun />}
          {list.length > 1 && <Register list={list} />}
        </div>
        <div className="ds-col">
          <section className="panel ds-card">
            <h2>Needs attention</h2>
            {todo.length ? <ul className="ds-list">{todo.map((t) => <li key={t.t}>{t.href ? <Link href={t.href}><span>{t.t}</span><b>{t.n}</b></Link> : <div><span>{t.t}</span><b>{t.n}</b></div>}</li>)}</ul>
              : <p className="fine">Nothing is waiting for you.</p>}
          </section>
          <section className="panel ds-card">
            <div className="ds-ch"><h2>Structural models</h2><Link href="/analysis">Open analysis</Link></div>
            {frames.length ? <ul className="ds-list">{frames.slice(0, 4).map((m) => <li key={m.id}><div><span>{m.name}<small>{m.format?.startsWith("cemp-sa3") ? "3D" : "2D"} frame, saved {day(m.updated_at)}</small></span></div></li>)}</ul>
              : <p className="fine">Draw a 2D or 3D frame and save it to your account to see it here.</p>}
          </section>
          <section className="panel ds-card">
            <h2>Learn</h2>
            <ul className="ds-list">
              <li><a href="/scroll"><span>darkwizscroll<small>Site knowledge, one card at a time</small></span>{(scrollNew ?? []).length > 0 && <b>New</b>}</a></li>
              <li><Link href="/education"><span>Lessons<small>Worked problems and review decks</small></span></Link></li>
              <li><Link href="/games"><span>Games<small>{plural(GAMES.filter((g) => g.live).length, "game")}, {plural(stars, "star")} earned</small></span></Link></li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

/** The project you last touched: what it comes to, what that is made of, and its items. */
function LatestProject({ p }: { p: ProjectSummary }) {
  const parts = breakdown(p.cost).filter((x) => x.v > 0), sum = parts.reduce((s, x) => s + x.v, 0), next = nextStep(p);
  const rows = [...p.cost.items].sort((a, b) => b.lump - a.lump), govt = p.cost.kind === "govt";
  return (
    <section className="panel ds-card ds-last">
      <div className="ds-ch">
        <div><h2><Link href={`/estimate/projects/${p.id}`}>{p.name}</Link></h2><p className="fine">{[p.client, p.location, `updated ${day(p.updated_at)}`].filter(Boolean).join(", ")}</p></div>
        <Status p={p} />
      </div>
      {sum > 0 && <>
        <div className="ds-total"><b>{short(p.cost.total, p.cur)}</b><span>{p.status === "pricing" ? "so far, " : ""}{p.cost.vat > 0 ? "VAT included" : "no VAT"}</span></div>
        <div className="ds-bar" aria-hidden>{parts.map((x) => <i key={x.key} className={`c-${x.key}`} style={{ flexGrow: x.v / sum }} title={`${x.name}: ${short(x.v, p.cur)}`} />)}</div>
        <dl className="ds-key">{parts.map((x) => <div key={x.key}><dt><i className={`c-${x.key}`} aria-hidden />{x.name}</dt><dd>{short(x.v, p.cur)} <small>{((100 * x.v) / sum).toFixed(0)}%</small></dd></div>)}</dl>
      </>}
      {rows.length > 0 && <table className="ds-tbl">
        <thead><tr><th>Item</th><th className="n opt">Direct cost</th><th className="n">{govt ? "Amount with VAT" : "Amount before VAT"}</th></tr></thead>
        <tbody>{rows.slice(0, 6).map((r) => <tr key={r.id}><td>{r.label}{r.unpriced > 0 && <small>{plural(r.unpriced, "price")} missing</small>}</td><td className="n opt">{r.direct > 0 ? short(r.direct, p.cur) : ""}</td><td className="n">{r.direct > 0 ? short(r.lump, p.cur) : "Not priced"}</td></tr>)}</tbody>
      </table>}
      {rows.length > 6 && <p className="fine">{plural(rows.length - 6, "more item")} in the project.</p>}
      <div className="ds-next"><p>{next.text}</p><Link href={next.href} className="btn">{next.cta}</Link></div>
    </section>
  );
}

function Register({ list }: { list: ProjectSummary[] }) {
  return (
    <section className="panel ds-card">
      <div className="ds-ch"><h2>Projects</h2><Link href="/estimate/projects">View all</Link></div>
      <table className="ds-tbl ds-reg">
        <thead><tr><th>Project</th><th className="opt">Status</th><th className="n opt">Priced</th><th className="n">Estimate</th><th className="n opt">Updated</th></tr></thead>
        <tbody>{list.slice(0, 8).map((p) => (
          <tr key={p.id}>
            <td><Link href={`/estimate/projects/${p.id}`}>{p.name}</Link>{(p.client || p.location) && <small>{[p.client, p.location].filter(Boolean).join(", ")}</small>}<span className="ds-sm"><Status p={p} /></span></td>
            <td className="opt"><Status p={p} /></td>
            <td className="n opt">{p.materials ? `${p.priced} of ${p.materials}` : ""}</td>
            <td className="n">{p.items ? short(p.cost.total, p.cur) : ""}</td>
            <td className="n opt">{day(p.updated_at)}</td>
          </tr>))}</tbody>
      </table>
    </section>
  );
}

function FirstRun() {
  return (
    <section className="panel ds-card ds-first">
      <h2>Set up your first estimate</h2>
      <ol>
        <li><b>Run a calculator</b><span>{ESTIMATOR_META.length} estimators, from footings and CHB to tiles and paint.</span></li>
        <li><b>Add the result to a project</b><span>CEMP builds the bill of materials as you add items.</span></li>
        <li><b>Price it and issue the quotation</b><span>Labour, overhead, profit and VAT are worked out for you.</span></li>
      </ol>
      <Link href="/estimate" className="btn">Choose a calculator</Link>
    </section>
  );
}
