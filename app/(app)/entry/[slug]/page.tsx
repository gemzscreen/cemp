import Link from "next/link";
import SubmitButton from "@/components/SubmitButton";
import { notFound } from "next/navigation";
import { getMe } from "@/lib/auth";
import { moduleByKind } from "@/lib/modules";
import Diagram from "@/components/Diagram";
import ToolRunner from "@/components/ToolRunner";
import Sections from "@/components/Sections";
import { OpenedMark } from "@/components/LearnProgress";
import MathText from "@/components/MathText";
import StandardsCompare, { type StdRow } from "@/components/StandardsCompare";
import type { Section } from "@/content/types";
import { reviewAndPublish, sendBackToDraft, archiveEntry, restoreEntry, deleteEntry } from "./actions";
import { toggleBookmark, addNote, deleteNote } from "./saved-actions";
import { day } from "@/lib/when";


export default async function EntryPage({
  params, searchParams,
}: { params: Promise<{ slug: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const { slug } = await params;
  const { ok, err } = await searchParams;
  const { supabase, user, role, homeStd } = await getMe();
  const me = { role };
  const isAdmin = me?.role === "admin";
  const canEdit = isAdmin || me?.role === "editor";

  // One round of parallel queries: the entry (with its tool), the user's bookmark and notes (matched by slug).
  const [{ data: entry }, { data: bm }, { data: notes }] = await Promise.all([
    supabase.from("entries")
      .select(`id,module,title,slug,summary,status,published_at,updated_at,
        specializations(name),
        current:entry_revisions!entries_current_revision_fk(rev_no,body,diagram,code_edition,reviewed_at,change_note,created_at),
        entry_clause_refs(note, code_clauses(section_no,title,code_documents(short_name,edition))),
        entry_tags(tags(name,kind)),
        tools(calc_key,hand_check),
        entry_standards(std,code,points,refs,verified)`)
      .eq("slug", slug)
      .maybeSingle(),
    supabase.from("bookmarks").select("entry_id, entries!inner(slug)").eq("entries.slug", slug).eq("user_id", user?.id ?? "").maybeSingle(),
    supabase.from("user_notes").select("id,body,updated_at, entries!inner(slug)").eq("entries.slug", slug).eq("user_id", user?.id ?? "").order("created_at"),
  ]);
  if (!entry) notFound();

  // Supabase returns to-one joins as objects; normalise defensively.
  const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);
  const rev = one(entry.current as any) as any;
  const spec = one(entry.specializations as any) as any;
  const mod = moduleByKind(entry.module);
  const sections: Section[] = rev?.body?.sections ?? [];
  const tool = entry.module === "tool" ? (one(entry.tools as any) as { calc_key: string; hand_check: any } | null) : null;

  return (
    <article>
      <OpenedMark slug={entry.slug} title={entry.title} module={entry.module} />
      <p className="sub" style={{ marginBottom: ".5rem" }}>
        <Link href={`/${mod?.slug}`}>{mod?.name}</Link>{spec?.name ? ` · ${spec.name}` : ""}
      </p>
      <h1>{entry.title} <span className={`badge b-${entry.status}`}>{entry.status === "deprecated" ? "archived" : entry.status}</span></h1>
      <form action={toggleBookmark} className="no-print" style={{ margin: "-.3rem 0 .6rem" }}>
        <input type="hidden" name="entry_id" value={entry.id} /><input type="hidden" name="slug" value={entry.slug} />
        <input type="hidden" name="on" value={bm ? "1" : "0"} />
        <SubmitButton className="btn ghost" style={{ width: "auto", marginTop: 0 }} pending="Saving…">{bm ? "★ Saved (remove)" : "☆ Save to my list"}</SubmitButton>
        {" "}<Link href={`/entry/${entry.slug}/history`} className="btn ghost" style={{ width: "auto", marginTop: 0 }}>History</Link>
        {canEdit && <>{" "}<Link href={`/entry/${entry.slug}/edit`} className="btn ghost" style={{ width: "auto", marginTop: 0 }}>✎ Edit</Link></>}
      </form>
      {entry.summary && <p className="sub">{entry.summary}</p>}

      {(entry.entry_tags as any[])?.length > 0 && (
        <div className="chips" style={{ marginBottom: "1rem" }}>
          {(entry.entry_tags as any[]).map((t, i) => { const tag = one(t.tags) as any; return <span key={i} className="chip">{tag?.name}</span>; })}
        </div>
      )}

      {ok && <div className="msg ok" style={{ marginBottom: "1rem" }}>{ok === "published" ? "Reviewed and published." : ok === "archived" ? "Archived: hidden from lists and the API. Restore it any time from here." : ok === "restored" ? "Restored to review." : "Moved back to draft."}</div>}
      {err && <div className="msg err" style={{ marginBottom: "1rem" }}>{err}</div>}

      {rev?.diagram && (
        <div className="panel diagram" style={{ marginBottom: "1rem" }}>
          <Diagram spec={rev.diagram} />
        </div>
      )}

      {tool?.calc_key && <ToolRunner calcKey={tool.calc_key} handCheck={tool.hand_check} />}

      {sections.length > 0 ? <Sections sections={sections} /> : !tool && <div className="empty"><strong>No content in this revision yet.</strong></div>}

      <StandardsCompare rows={((entry as any).entry_standards ?? []) as StdRow[]} home={homeStd} />

      {(entry.entry_clause_refs as any[])?.length > 0 && (
        <div className="panel">
          <h2>Code references</h2>
          <ul className="refs">
            {(entry.entry_clause_refs as any[]).map((r, i) => {
              const c = one(r.code_clauses) as any; const d = one(c?.code_documents) as any;
              return <li key={i}><code>{d?.short_name} {d?.edition ? `(${d.edition}) ` : ""}§{c?.section_no}</code> {c?.title}{r.note ? ` · ${r.note}` : ""}</li>;
            })}
          </ul>
        </div>
      )}

      <div className="panel no-print" style={{ marginBottom: ".8rem" }}>
        <h2>My notes <span className="muted" style={{ fontWeight: 400, fontSize: ".8rem" }}>(private to you)</span></h2>
        {(notes ?? []).length > 0 && (
          <ul className="notes">
            {(notes ?? []).map((nt) => (
              <li key={nt.id}>
                <span style={{ whiteSpace: "pre-wrap" }}><MathText text={nt.body} /></span>{" "}
                <span className="fine">· {day(nt.updated_at)}</span>
                <form action={deleteNote} style={{ display: "inline" }}>
                  <input type="hidden" name="id" value={nt.id} /><input type="hidden" name="slug" value={entry.slug} />
                  <button className="linkbtn" title="Delete note">delete</button>
                </form>
              </li>
            ))}
          </ul>
        )}
        <form action={addNote} className="note-form">
          <input type="hidden" name="entry_id" value={entry.id} /><input type="hidden" name="slug" value={entry.slug} />
          <textarea name="body" rows={2} maxLength={4000} placeholder="Add a note: site experience, project reference, a reminder…" required />
          <SubmitButton style={{ width: "auto", marginTop: ".4rem" }} pending="Adding…">Add note</SubmitButton>
        </form>
      </div>

      {isAdmin && (
        <div className="panel admin-bar">
          <strong>Admin</strong>
          {entry.status === "review" && <Link href={`/admin/review/guided?at=${entry.slug}`} className="btn ghost" style={{ width: "auto", marginTop: 0 }}>Continue guided review</Link>}
          {entry.status !== "published" ? (
            <form action={reviewAndPublish}>
              <input type="hidden" name="slug" value={entry.slug} />
              <SubmitButton style={{ width: "auto", marginTop: 0 }} pending="Publishing…">✓ Mark reviewed &amp; publish</SubmitButton>
            </form>
          ) : (
            <form action={sendBackToDraft}>
              <input type="hidden" name="slug" value={entry.slug} />
              <SubmitButton className="btn ghost" style={{ width: "auto", marginTop: 0 }} pending="Updating…">Unpublish (back to draft)</SubmitButton>
            </form>
          )}
          <span className="fine" style={{ margin: 0 }}>Publishing stamps this revision as reviewed by you. Check the values against your NSCP copy first.</span>
          <div className="danger-zone">
            {entry.status === "deprecated" ? (
              <form action={restoreEntry}><input type="hidden" name="slug" value={entry.slug} />
                <SubmitButton className="btn ghost" style={{ width: "auto", marginTop: 0 }} pending="Restoring…">↺ Restore from archive</SubmitButton></form>
            ) : (
              <form action={archiveEntry}><input type="hidden" name="slug" value={entry.slug} />
                <SubmitButton className="btn ghost" style={{ width: "auto", marginTop: 0 }} pending="Archiving…">Archive (hide, restorable)</SubmitButton></form>
            )}
            <details>
              <summary className="fine">Delete permanently…</summary>
              <form action={deleteEntry} className="del-form">
                <input type="hidden" name="slug" value={entry.slug} />
                <span className="fine">Removes this entry, all its revisions, bookmarks and notes. Content sync will not bring it back. Type <strong>DELETE</strong>:</span>
                <input name="confirm" required pattern="DELETE" autoComplete="off" placeholder="DELETE" />
                <SubmitButton className="btn danger" style={{ width: "auto", marginTop: 0 }} pending="Deleting…">Delete permanently</SubmitButton>
              </form>
            </details>
          </div>
        </div>
      )}

      <div className="stamp">
        <span>rev {rev?.rev_no ?? "–"}</span>
        <span>code edition: {rev?.code_edition ?? "–"}</span>
        <span>{rev?.reviewed_at ? `reviewed ${day(rev.reviewed_at)}` : "not yet reviewed"}</span>
        <span>updated {day(entry.updated_at)}</span>
      </div>
    </article>
  );
}
