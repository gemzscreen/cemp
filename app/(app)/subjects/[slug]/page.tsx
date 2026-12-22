// v3.32.0: everything CEMP has on one subject: lessons, worked problems, flashcards, games, calculators and site practice.
import Link from "next/link";
import { notFound } from "next/navigation";
import { getMe } from "@/lib/auth";
import GameIcon from "@/components/GameIcon";
import SubjectIcon from "@/components/SubjectIcon";
import { OpenedTick } from "@/components/LearnProgress";
import { GAMES } from "@/lib/games";
import { gameStars } from "@/lib/game-stars";
import { LEARN_COLS, SUBJECTS, inSubject, learnKind, shortTitle, subjectBySlug, toLearnEntry, type LearnEntry } from "@/lib/subjects";

type P = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: P) { return { title: subjectBySlug((await params).slug)?.name ?? "Not found" }; }

export default async function SubjectPage({ params }: P) {
  const s = subjectBySlug((await params).slug);
  if (!s) notFound();
  const { supabase } = await getMe();
  const [{ data }, { data: bests }] = await Promise.all([
    supabase.from("entries").select(LEARN_COLS).in("module", ["education", "tool", "practice"]).neq("status", "deprecated").order("title"),
    supabase.from("game_bests").select("game,stars"),
  ]);
  const mine = (data ?? []).map(toLearnEntry).filter((e) => inSubject(s, e)), learn = mine.filter((e) => e.module === "education");
  const of = (k: ReturnType<typeof learnKind>) => learn.filter((e) => learnKind(e.slug) === k);
  const stars = gameStars(bests), games = GAMES.filter((g) => g.live && g.href && s.games.includes(g.slug));

  return (
    <div className="lh lh-subject">
      <nav className="lh-pills" aria-label="Subjects">{SUBJECTS.map((x) => <Link key={x.slug} href={`/subjects/${x.slug}`} aria-current={x === s ? "page" : undefined}>{x.name}</Link>)}</nav>
      <header className="lh-shead"><span className="lh-ico"><SubjectIcon name={s.icon} size={34} /></span><div><h1>{s.name}</h1><p>{s.blurb}</p></div></header>
      <div className="lh-scols">
        <div>
          <List name="Lessons" items={of("lesson")} />
          <List name="Worked problems" items={of("problems")} />
          <List name="Flashcards" items={of("cards")} />
          <List name="Site practice" items={mine.filter((e) => e.module === "practice")} />
          <List name="Calculators and checklists" items={mine.filter((e) => e.module === "tool")} />
        </div>
        <aside>
          <a href={`/scroll?topic=${s.scroll}`} className="lh-tile lh-scroll"><h2>darkwiz<b>scroll</b></h2><p>Open the feed on this subject.</p></a>
          {games.map((g) => { const n = stars(g.slug); return <Link key={g.slug} href={g.href!} className="lh-game"><GameIcon name={g.icon} size={40} /><span><b>{g.name}</b><small>{g.blurb}</small><small>{n.got} of {n.max} stars</small></span></Link>; })}
          {s.links?.map((l) => <Link key={l.href} href={l.href} className="panel lh-link"><b>{l.name}</b><small>{l.note}</small></Link>)}
        </aside>
      </div>
    </div>
  );
}

function List({ name, items }: { name: string; items: LearnEntry[] }) {
  if (!items.length) return null;
  return (
    <section className="panel lh-list">
      <h2>{name}</h2>
      <ul>{items.map((e) => (
        <li key={e.slug}><Link href={`/entry/${e.slug}`}><span><b>{shortTitle(e.title)}</b>{e.summary && <small>{e.summary}</small>}</span>{e.status !== "published" && <span className={`badge b-${e.status}`}>{e.status}</span>}<OpenedTick slug={e.slug} /></Link></li>))}</ul>
    </section>
  );
}
