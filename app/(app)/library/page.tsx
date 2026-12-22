// v3.26.0: everything to look up, learn from or play, moved off the home page.
import Link from "next/link";
import { getMe } from "@/lib/auth";
import { MODULES } from "@/lib/modules";
import { CATEGORIES } from "@/lib/taxonomy";
import { ESTIMATOR_META } from "@/lib/calc/estimate";
import { GAMES } from "@/lib/games";
import NavIcon from "@/components/NavIcon";

export const metadata = { title: "Library" };

export default async function LibraryPage() {
  const { supabase } = await getMe();
  const [{ data: entries }, { count: clauses }, { count: units }] = await Promise.all([
    supabase.from("entries").select("module").neq("status", "deprecated"),
    supabase.from("code_clauses").select("id", { count: "exact", head: true }),
    supabase.from("units").select("id", { count: "exact", head: true }),
  ]);
  const n = (kind: string) => (entries ?? []).filter((e) => e.module === kind).length;
  const meta: Record<string, string> = { tool: `${n("tool")} tools`, practice: `${n("practice")} cards`, code: `${clauses ?? 0} clauses`, education: `${n("education")} lessons`, conversion: `${units ?? 0} units` };
  return (
    <>
      <h1>Library</h1>
      <form action="/search" className="search-big"><input name="q" placeholder="Search tools, codes, practices and lessons" aria-label="Search" /><button className="btn" style={{ width: "auto", marginTop: 0 }}>Search</button></form>
      <div className="grid lib-tiles">
        {MODULES.map((m) => (
          <Link key={m.slug} href={`/${m.slug}`} className="tile">
            <span className="icon">{m.icon}</span><span className="name">{m.name}</span><span className="blurb">{m.blurb}</span><span className="meta"><span>{meta[m.kind]}</span></span>
          </Link>
        ))}
        <Link href="/analysis" className="tile"><span className="icon"><NavIcon name="analyse" size={22} /></span><span className="name">Structural Analysis</span><span className="blurb">Draw a 2D or 3D frame: reactions, shear, moment, deflection and code checks.</span><span className="meta"><span>2D and 3D</span></span></Link>
        <Link href="/estimate" className="tile"><span className="icon"><NavIcon name="estimate" size={22} /></span><span className="name">Estimate</span><span className="blurb">Quantity calculators, projects and quotations.</span><span className="meta"><span>{ESTIMATOR_META.length} calculators</span></span></Link>
        <a href="/scroll" className="tile scroll">
          <span className="icon"><svg viewBox="0 0 32 32" width="26" height="26" aria-hidden><rect width="32" height="32" rx="7" fill="#ffcf1f" /><path d="M8 7H24V11H18V21H24V25H8V21H14V11H8Z" fill="#0a1524" /></svg></span>
          <span className="name">darkwiz<b>scroll</b></span><span className="blurb">Site knowledge one card at a time, with quizzes, streaks and sparks.</span><span className="meta"><span>Feed · library · creator</span></span>
        </a>
        <Link href="/games" className="tile dark">
          <span className="icon"><NavIcon name="games" size={22} /></span><span className="name">Games</span><span className="blurb">Learn trusses, critical path, beams, take-off, hazards, plumbing and splices by playing.</span>
          <span className="meta"><span>{GAMES.filter((g) => g.live).length} games</span></span>
        </Link>
      </div>
      <section className="section">
        <h2>Browse by topic</h2>
        <div className="topic-grid">
          {CATEGORIES.map((c, ci) => (
            <div key={c.slug} className="panel topic">
              <h3><span className="ico">{c.icon}</span> {ci + 1}. {c.name}</h3>
              <div className="chips">{c.children.map((l) => <Link key={l.slug} className="chip" href={`/practices?cat=${l.slug}`}>{l.name}</Link>)}</div>
              <div className="fine"><Link href={`/tools?cat=${c.slug}`}>Tools</Link> · <Link href={`/practices?cat=${c.slug}`}>Practices</Link> · <Link href={`/codes?cat=${c.slug}`}>Codes</Link></div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
