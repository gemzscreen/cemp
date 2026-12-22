// v3.26.0: the home page opens with your work: the project you last touched, what's waiting, then ways to start. The library moved to /library.
import Link from "next/link";
import { getMe, displayName } from "@/lib/auth";
import Greeting from "@/components/Greeting";
import WhatsNew from "@/components/WhatsNew";
import NavIcon from "@/components/NavIcon";
import { ESTIMATOR_META } from "@/lib/calc/estimate";
import { aggregate } from "@/lib/bom";
import { GAMES } from "@/lib/games";
import { BATCHES } from "@/content";
import { day } from "@/lib/when";
import type { EstItem } from "./estimate/actions";

export default async function Home() {
  const { supabase, user, fullName, role } = await getMe();
  const canReview = role === "admin" || role === "editor", isAdmin = role === "admin";
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
  const [{ data: projects }, { data: issued }, { data: release }, { count: review }, { data: rels }, { count: panels }, { data: bests }, { data: scrollNew }] = await Promise.all([
    supabase.from("estimate_projects").select("id,name,client,location,items,prices,updated_at").order("updated_at", { ascending: false }),
    supabase.from("quote_revisions").select("project_id"),
    supabase.from("releases").select("version,batch_name").not("released_at", "is", null).order("id", { ascending: false }).limit(1).maybeSingle(),
    canReview ? supabase.from("entries").select("id", { count: "exact", head: true }).eq("status", "review") : Promise.resolve({ count: 0 }),
    isAdmin ? supabase.from("releases").select("version,released_at") : Promise.resolve({ data: null }),
    isAdmin ? supabase.from("entry_standards").select("std", { count: "exact", head: true }).eq("std", "bn").eq("verified", false) : Promise.resolve({ count: 0 }),
    supabase.from("game_bests").select("stars"),
    supabase.from("scroll_docs").select("doc_id").eq("collection", "cards").gt("updated_at", weekAgo).neq("doc_id", user!.id),
  ]);
  const quoted = new Set((issued ?? []).map((q) => q.project_id));
  const list = (projects ?? []).map((p) => {
    const keys = aggregate((p.items ?? []) as EstItem[]).map((b) => b.key), prices = (p.prices ?? {}) as Record<string, number>;
    return { ...p, n: ((p.items ?? []) as unknown[]).length, total: keys.length, priced: keys.filter((k) => prices[k] != null).length };
  });
  const last = list[0], others = list.slice(1, 4);
  const noQuote = list.filter((p) => p.n > 0 && !quoted.has(p.id)).length;
  const synced = new Set((rels ?? []).filter((r) => r.released_at).map((r) => r.version));
  const unsynced = isAdmin ? BATCHES.filter((b) => !synced.has(b.version)).length : 0;
  const stars = (bests ?? []).reduce((s, b) => s + Number(b.stars ?? 0), 0);
  const todo = [
    review ? { href: "/admin/review/guided", t: "Entries to review", n: review } : null,
    unsynced ? { href: "/admin", t: "Releases to sync", n: unsynced } : null,
    noQuote ? { href: "/estimate/projects", t: "Projects without a quotation", n: noQuote } : null,
    panels ? { href: "/more", t: "Brunei panels to check", n: panels, plain: true } : null,
  ].filter((x): x is { href: string; t: string; n: number; plain?: boolean } => !!x);

  return (
    <>
      {release && <WhatsNew version={release.version} name={release.batch_name} />}
      <Greeting name={displayName(fullName, user?.email)} />
      <div className="home">
        <section className="panel h-last">
          {last ? (<>
            <small className="muted">Carry on with</small>
            <h2>{last.name}</h2>
            {last.total > 0 && <div className="h-bar" role="img" aria-label={`${last.priced} of ${last.total} materials priced`}><i style={{ width: `${(100 * last.priced) / last.total}%` }} /></div>}
            <p className="fine">{last.total ? `${last.priced} of ${last.total} materials priced` : "No items yet"} · updated {day(last.updated_at)}</p>
            <div className="h-acts"><Link href={`/estimate/projects/${last.id}`} className="btn gold">Open project</Link><Link href="/estimate" className="btn ghost">Add an item</Link></div>
          </>) : (<>
            <h2>Start your first estimate</h2>
            <p className="fine">Pick one of {ESTIMATOR_META.length} calculators, then add the result to a project to build its bill of materials.</p>
            <div className="h-acts"><Link href="/estimate" className="btn gold">Choose a calculator</Link></div>
          </>)}
        </section>

        <section className="panel h-todo">
          <h2>To do</h2>
          {todo.length ? todo.map((t) => t.plain
            ? <div key={t.t} className="mrow"><span>{t.t}</span><b className="mcount quiet">{t.n}</b></div>
            : <Link key={t.t} href={t.href} className="mrow"><span>{t.t}</span><b className="mcount">{t.n}</b><i aria-hidden>›</i></Link>)
            : <p className="fine">Nothing is waiting for you.</p>}
        </section>

        <section className="h-start">
          <Link href="/estimate" className="h-tile"><NavIcon name="estimate" size={26} /><span><b>New estimate</b><small>{ESTIMATOR_META.length} calculators</small></span></Link>
          <Link href="/analysis" className="h-tile"><NavIcon name="analyse" size={26} /><span><b>New frame</b><small>2D or 3D</small></span></Link>
          <Link href="/tools" className="h-tile"><NavIcon name="search" size={26} /><span><b>Design tools</b><small>Beams, columns, steel</small></span></Link>
        </section>

        {others.length > 0 && <section className="panel h-projs">
          <h2>Other projects</h2>
          {others.map((p) => <Link key={p.id} href={`/estimate/projects/${p.id}`} className="mrow"><span><strong>{p.name}</strong><small>{[p.location, `${p.n} item${p.n === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}</small></span><i aria-hidden>›</i></Link>)}
          <Link href="/estimate/projects" className="fine">All projects</Link>
        </section>}

        <section className={`panel h-learn${others.length ? "" : " wide"}`}>
          <h2>Learn and play</h2>
          <a href="/scroll" className="mrow"><span><strong>darkwizscroll</strong><small>Site knowledge, one card at a time</small></span>{(scrollNew ?? []).length > 0 && <b className="mcount">new</b>}<i aria-hidden>›</i></a>
          <Link href="/education" className="mrow"><span><strong>Lessons</strong><small>Worked problems and review decks</small></span><i aria-hidden>›</i></Link>
          <Link href="/games" className="mrow"><span><strong>Games</strong><small>{GAMES.filter((g) => g.live).length} games · ★ {stars} earned</small></span><i aria-hidden>›</i></Link>
        </section>
      </div>
    </>
  );
}
