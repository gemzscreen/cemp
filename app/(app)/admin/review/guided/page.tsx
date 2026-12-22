// v3.26.0: guided review. One waiting entry at a time with its code references beside it: approve, edit, send back or skip.
import Link from "next/link";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/auth";
import { moduleByKind } from "@/lib/modules";
import SubmitButton from "@/components/SubmitButton";
import Diagram from "@/components/Diagram";
import ToolRunner from "@/components/ToolRunner";
import Sections from "@/components/Sections";
import StandardsCompare, { type StdRow } from "@/components/StandardsCompare";
import type { Section } from "@/content/types";
import { guidedAction } from "../actions";

export const metadata = { title: "Guided review" };
const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);

export default async function GuidedReview({ searchParams }: { searchParams: Promise<{ at?: string; module?: string; done?: string; back?: string; err?: string; undone?: string }> }) {
  const sp = await searchParams;
  const { supabase, role, homeStd } = await getMe();
  if (role !== "admin" && role !== "editor") redirect("/");
  const isAdmin = role === "admin";
  const [{ data: all }, { count: published }] = await Promise.all([
    supabase.from("entries").select("slug,title,module").eq("status", "review").order("module").order("title"),
    supabase.from("entries").select("id", { count: "exact", head: true }).eq("status", "published"),
  ]);
  const kinds = [...new Set((all ?? []).map((e) => e.module as string))];
  const module = kinds.includes(sp.module ?? "") ? sp.module! : "";
  const queue = (all ?? []).filter((e) => !module || e.module === module);
  const mq = module ? `&module=${module}` : "";
  const link = (slug: string) => `/admin/review/guided?at=${slug}${mq}`;

  // The entry just handled is named in the message, with a way back.
  const { data: prev } = sp.done || sp.back ? await supabase.from("entries").select("slug,title").eq("slug", (sp.done ?? sp.back)!).maybeSingle() : { data: null };
  const note = prev && (
    <div className="msg ok gr-note"><span>{sp.done ? <>Published <b>{prev.title}</b>.</> : <>Sent <b>{prev.title}</b> back to draft.</>}</span>
      <form action={guidedAction}><input type="hidden" name="slug" value={prev.slug} /><input type="hidden" name="module" value={module} /><SubmitButton name="action" value="undo" className="linkbtn" pending="…">Undo</SubmitButton></form></div>
  );
  if (!queue.length) return (
    <>
      {note}
      <h1>Everything is reviewed</h1>
      <p className="sub">{published ?? 0} entries are published and none are waiting.</p>
      <div className="h-acts">{module && <Link className="btn gold" href="/admin/review/guided">Review the other modules</Link>}<Link className="btn ghost" href="/library">Open the library</Link></div>
    </>
  );

  const i = Math.max(0, queue.findIndex((e) => e.slug === sp.at)), cur = queue[i];
  const next = queue[(i + 1) % queue.length], before = queue[(i - 1 + queue.length) % queue.length];
  const { data: entry, error } = await supabase.from("entries").select(`id,module,title,slug,summary, specializations(name),
    current:entry_revisions!entries_current_revision_fk(rev_no,source,body,diagram,change_note),
    entry_clause_refs(note, code_clauses(section_no,title,summary,code_documents(short_name,edition))),
    tools(calc_key,hand_check), entry_standards(std,code,points,refs,verified)`).eq("slug", cur.slug).single();
  if (error || !entry) return <div className="msg err">{error?.message ?? "This entry could not be opened."} <Link href={link(next.slug)}>Go to the next one</Link></div>;
  const rev = one(entry.current as any) as any, tool = one(entry.tools as any) as any;
  const refs = (entry.entry_clause_refs ?? []) as any[];
  const sections: Section[] = rev?.body?.sections ?? [];
  const gate = entry.module === "tool" ? (tool?.hand_check ? "" : "This tool has no recorded hand-check, so it can't be published yet. Sync its content batch first.")
    : ["practice", "code"].includes(entry.module) && !refs.length ? "This entry has no code reference, so it can't be published yet. Add one with Edit." : "";

  return (
    <div className="gr">
      {note}
      {sp.undone && <div className="msg ok gr-note">Undone. It&apos;s back in the review list.</div>}
      {sp.err && <div className="msg err gr-note">{sp.err}</div>}
      <div className="gr-top">
        <div><b>{i + 1} of {queue.length}</b> <span className="fine">waiting · {published ?? 0} already published</span></div>
        <div className="chips">
          {kinds.length > 1 && <><Link className={`chip${module ? "" : " on"}`} href="/admin/review/guided">All {all?.length}</Link>
            {kinds.map((k) => <Link key={k} className={`chip${module === k ? " on" : ""}`} href={`/admin/review/guided?module=${k}`}>{moduleByKind(k)?.name} {(all ?? []).filter((e) => e.module === k).length}</Link>)}</>}
        </div>
      </div>
      <div className="h-bar"><i style={{ width: `${(100 * (i + 1)) / queue.length}%` }} /></div>

      <div className="gr-grid">
        <article className="gr-main">
          <small className="muted">{moduleByKind(entry.module)?.name}{(one(entry.specializations as any) as any)?.name ? ` · ${(one(entry.specializations as any) as any).name}` : ""} · revision {rev?.rev_no ?? "–"}{rev?.source === "app" ? ", edited in the app" : ""}</small>
          <h1>{entry.title}</h1>
          {entry.summary && <p className="sub" style={{ marginBottom: "1rem" }}>{entry.summary}</p>}
          {rev?.diagram && <div className="panel diagram" style={{ marginBottom: ".8rem" }}><Diagram spec={rev.diagram} /></div>}
          {tool?.calc_key && <ToolRunner calcKey={tool.calc_key} handCheck={tool.hand_check} />}
          {sections.length > 0 ? <Sections sections={sections} /> : !tool && <div className="empty"><strong>No content in this revision.</strong></div>}
          <StandardsCompare rows={(entry.entry_standards ?? []) as StdRow[]} home={homeStd} />
        </article>
        <aside className="gr-side">
          <section className="panel">
            <h2>Check against</h2>
            {refs.length ? refs.map((r, k) => { const c = one(r.code_clauses) as any, d = one(c?.code_documents) as any; return (
              <div key={k} className="gr-ref"><b>{d?.short_name} §{c?.section_no}</b> {c?.title}<p>{c?.summary}</p>{r.note && <p className="fine">{r.note}</p>}</div>); })
              : <p className="fine">{entry.module === "education" ? "Lessons don't need a code reference. Check the figures and the wording." : "No code reference."}</p>}
          </section>
          {rev?.change_note && <p className="fine">Last change: {rev.change_note}. <Link href={`/entry/${entry.slug}/history`}>See what changed</Link></p>}
        </aside>
      </div>

      <form action={guidedAction} className="gr-acts">
        <input type="hidden" name="slug" value={entry.slug} /><input type="hidden" name="next" value={next.slug === entry.slug ? "" : next.slug} /><input type="hidden" name="module" value={module} />
        {gate && <p className="gr-gate">{gate}</p>}
        {!isAdmin && <p className="gr-gate">You can edit entries. Only the admin approves them.</p>}
        {isAdmin && <SubmitButton name="action" value="approve" className="btn gold" disabled={!!gate} pending="Publishing…">Approve and next</SubmitButton>}
        <Link className="btn ghost" href={`/entry/${entry.slug}/edit`}>Edit</Link>
        {isAdmin && <SubmitButton name="action" value="draft" className="btn ghost" pending="Sending…">Back to draft</SubmitButton>}
        {queue.length > 1 && <><Link className="btn ghost" href={link(before.slug)}>Previous</Link><Link className="btn ghost" href={link(next.slug)}>Skip</Link></>}
      </form>
    </div>
  );
}
