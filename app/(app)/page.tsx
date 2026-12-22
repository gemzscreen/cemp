// v3.32.0: the dashboard, built around learning: lessons, darkwizscroll and a daily question, the subjects, the games,
// then what is new and what to look up. Projects and estimating keep their pages and sit in the sidebar.
import Link from "next/link";
import { getMe, displayName } from "@/lib/auth";
import Greeting from "@/components/Greeting";
import WhatsNew from "@/components/WhatsNew";
import GameIcon from "@/components/GameIcon";
import NavIcon from "@/components/NavIcon";
import SubjectIcon from "@/components/SubjectIcon";
import DailyQuestion, { type Question } from "@/components/DailyQuestion";
import ScrollStreak from "@/components/ScrollStreak";
import { ContinueLesson, OpenedCount } from "@/components/LearnProgress";
import { GAMES } from "@/lib/games";
import { gameStars } from "@/lib/game-stars";
import { KIND_NAME, LEARN_COLS, SUBJECTS, inSubject, learnKind, shortTitle, toLearnEntry, type LearnKind } from "@/lib/subjects";
import { BATCHES } from "@/content";
import type { Section } from "@/content/types";

export const metadata = { title: "Dashboard" };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const HOW_MANY = (n: Record<LearnKind, number>) => [n.lesson && plural(n.lesson, "lesson"), n.problems && plural(n.problems, "problem set"), n.cards && plural(n.cards, "deck")].filter(Boolean).join(", ");

type Deck = { slug: string; title: string; current: { body: { sections?: Section[] } | null } | { body: { sections?: Section[] } | null }[] | null };
/** Ten cards for today, the same all day (UTC+8) and spread over the decks. Cards still marked "verify" are left out. */
function pickQuestions(decks: Deck[]): Question[] {
  const today = Math.floor((Date.now() + 8 * 36e5) / 864e5);
  const pools = decks.map((d) => {
    const rev = Array.isArray(d.current) ? d.current[0] : d.current;
    return (rev?.body?.sections ?? []).filter((s) => s.kind === "cards" && s.verified !== false).flatMap((s) => s.cards ?? []).map((c) => ({ q: c.q, a: c.a, deck: shortTitle(d.title), slug: d.slug }));
  }).filter((p) => p.length);
  return pools.length ? Array.from({ length: 10 }, (_, k) => { const p = pools[(today + k) % pools.length]; return p[(today * 7 + k * 5) % p.length]; }) : [];
}

export default async function Dashboard() {
  const { supabase, user, fullName, role } = await getMe();
  const canReview = role === "admin" || role === "editor", isAdmin = role === "admin";
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
  const [{ data: entries }, { data: decks }, { count: clauses }, { data: release }, { data: rels }, { data: bests }, { data: scrollNew }] = await Promise.all([
    supabase.from("entries").select(LEARN_COLS).in("module", ["education", "tool", "practice"]).neq("status", "deprecated").order("created_at", { ascending: false }),
    supabase.from("entries").select("slug,title,current:entry_revisions!entries_current_revision_fk(body)").like("slug", "flashcards-%").neq("status", "deprecated").order("slug"),
    supabase.from("code_clauses").select("id", { count: "exact", head: true }),
    supabase.from("releases").select("version,batch_name").not("released_at", "is", null).order("id", { ascending: false }).limit(1).maybeSingle(),
    isAdmin ? supabase.from("releases").select("version,released_at") : Promise.resolve({ data: null }),
    supabase.from("game_bests").select("game,stars"),
    supabase.from("scroll_docs").select("doc_id").eq("collection", "cards").gt("updated_at", weekAgo).neq("doc_id", user!.id),
  ]);

  const all = (entries ?? []).map(toLearnEntry), learn = all.filter((e) => e.module === "education");
  const count = (list: typeof learn) => list.reduce((n, e) => { n[learnKind(e.slug)]++; return n; }, { lesson: 0, problems: 0, cards: 0 } as Record<LearnKind, number>);
  const nAll = count(learn), nTools = all.filter((e) => e.module === "tool").length, nPractices = all.filter((e) => e.module === "practice").length;
  const lessons = learn.filter((e) => e.slug.startsWith("lesson-")), newest = learn.slice(0, 6);
  const questions = pickQuestions((decks ?? []) as unknown as Deck[]);
  const stars = gameStars(bests), games = GAMES.filter((g) => g.live && g.href);
  const got = games.reduce((s, g) => s + stars(g.slug).got, 0), max = games.reduce((s, g) => s + stars(g.slug).max, 0);
  const review = canReview ? all.filter((e) => e.status === "review").length : 0;
  const synced = new Set((rels ?? []).filter((r) => r.released_at).map((r) => r.version));
  const unsynced = isAdmin ? BATCHES.filter((b) => !synced.has(b.version)).length : 0;

  return (
    <div className="lh">
      {release && <WhatsNew version={release.version} name={release.batch_name} />}
      <header className="lh-head">
        <Greeting name={displayName(fullName, user?.email)} />
        {(review > 0 || unsynced > 0) && <p className="lh-admin">
          {review > 0 && <Link href="/admin/review/guided">{plural(review, "entry", "entries")} to review</Link>}
          {unsynced > 0 && <Link href="/admin">{plural(unsynced, "release")} to sync</Link>}
        </p>}
      </header>

      <div className={`lh-top ${questions.length ? "" : "two"}`}>
        <section className="lh-tile lh-lessons">
          <h2><Link href="/education">Lessons</Link></h2>
          <p>Short lessons in plain words, problems worked step by step, and flashcards to test yourself.</p>
          <span className="lh-nums"><span><b>{nAll.lesson}</b>lessons</span><span><b>{nAll.problems}</b>problem sets</span><span><b>{nAll.cards}</b>flashcard decks</span></span>
          <ContinueLesson live={learn.map((e) => e.slug)} first={lessons.at(-1) ?? learn[0] ?? null} />
        </section>
        <a href="/scroll" className="lh-tile lh-scroll">
          <h2>darkwiz<b>scroll</b></h2>
          <p>Site knowledge one card at a time, with quizzes and a daily streak.</p>
          <ScrollStreak fresh={(scrollNew ?? []).length} />
          <span className="lh-start">Start scrolling</span>
        </a>
        {questions.length > 0 && <DailyQuestion list={questions} />}
      </div>

      <section className="lh-sec" aria-labelledby="lh-sub">
        <h2 id="lh-sub">Subjects</h2>
        <div className="lh-subs">
          {SUBJECTS.map((s) => {
            const mine = learn.filter((e) => inSubject(s, e));
            return (
              <Link key={s.slug} href={`/subjects/${s.slug}`} className="lh-sub">
                <span className="lh-ico"><SubjectIcon name={s.icon} /></span>
                <span className="lh-st"><b>{s.name}</b><small>{HOW_MANY(count(mine)) || "Calculators and site practice"}</small><OpenedCount slugs={mine.map((e) => e.slug)} /></span>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="lh-games" aria-labelledby="lh-play">
        <div className="lh-gh"><h2 id="lh-play"><Link href="/games">Games</Link></h2><p>{got} of {max} stars earned</p></div>
        <div className="lh-gl">
          {games.map((g) => { const s = stars(g.slug); return (
            <Link key={g.slug} href={g.href!}>
              <GameIcon name={g.icon} size={44} /><b>{g.name}</b>
              <span className="lh-stars"><i aria-hidden><i style={{ width: `${(100 * s.got) / s.max}%` }} /></i><small>{s.got ? `${s.got} of ${s.max} stars` : plural(s.levels, "level")}</small></span>
            </Link>); })}
        </div>
      </section>

      <div className="lh-low">
        {newest.length > 0 && <section className="panel lh-new-l">
          <div className="lh-ch"><h2>Newest lessons</h2><Link href="/education">All lessons</Link></div>
          <ul>{newest.map((e) => <li key={e.slug}><Link href={`/entry/${e.slug}`}><span>{shortTitle(e.title)}</span><small>{KIND_NAME[learnKind(e.slug)]}</small></Link></li>)}</ul>
        </section>}
        <section className="lh-look" aria-labelledby="lh-look">
          <h2 id="lh-look">Look it up</h2>
          <div>
            {([["/tools", "tools", "Tools", plural(nTools, "calculator and checklist", "calculators and checklists")], ["/practices", "practices", "Practices", plural(nPractices, "site practice card")], ["/codes", "codes", "Codes", plural(clauses ?? 0, "clause") + " summarised"], ["/analysis", "analyse", "Structural Analysis", "2D and 3D frames"], ["/conversions", "convert", "Conversions", "Units and steel tables"], ["/estimate", "estimate", "Estimate", "Quantity calculators"]] as const).map(([href, icon, name, note]) =>
              <Link key={href} href={href}><NavIcon name={icon} size={22} /><span><b>{name}</b><small>{note}</small></span></Link>)}
          </div>
        </section>
      </div>
    </div>
  );
}
