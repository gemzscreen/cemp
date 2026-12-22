// v3.26.0: settings, records and admin, in one list. The display switch lives here instead of the top bar.
import Link from "next/link";
import { getMe } from "@/lib/auth";
import ThemeSwitch from "@/components/ThemeSwitch";
import { BATCHES } from "@/content";

export const metadata = { title: "More" };

export default async function MorePage() {
  const { supabase, role } = await getMe();
  const isAdmin = role === "admin", canReview = isAdmin || role === "editor";
  const [{ count: review }, { data: rels }] = await Promise.all([
    canReview ? supabase.from("entries").select("id", { count: "exact", head: true }).eq("status", "review") : Promise.resolve({ count: 0 }),
    isAdmin ? supabase.from("releases").select("version,released_at") : Promise.resolve({ data: null }),
  ]);
  const synced = new Set((rels ?? []).filter((r) => r.released_at).map((r) => r.version));
  const unsynced = isAdmin ? BATCHES.filter((b) => !synced.has(b.version)).length : 0;
  const Row = ({ href, name, note, n }: { href: string; name: string; note: string; n?: number }) => (
    <Link href={href} className="mrow"><span><strong>{name}</strong><small>{note}</small></span>{n ? <b className="mcount">{n}</b> : null}<i aria-hidden>›</i></Link>
  );
  return (
    <div className="more">
      <h1>More</h1>
      <section className="panel more-display"><strong>Display</strong><ThemeSwitch /></section>
      {canReview && <section className="panel mlist"><h2>Admin</h2>
        <Row href="/admin/review/guided" name="Guided review" note="Check entries one at a time, with the code reference beside them" n={review ?? 0} />
        <Row href="/admin/review" name="Review list" note="Filter, compare and publish several at once" />
        {isAdmin && <Row href="/admin" name="Sync and API keys" note="Load new content and record releases" n={unsynced} />}
        {isAdmin && <Row href="/admin/audit" name="Content audit" note="Blockers and warnings in the live content" />}
        <Row href="/entry/new" name="New entry" note="Draft a practice, code or lesson" />
      </section>}
      <section className="panel mlist"><h2>Yours</h2>
        <Row href="/estimate/projects" name="Projects" note="Saved estimates, bills of materials and quotations" />
        <Row href="/estimate/rates" name="My rates" note="Labour and material prices" />
        <Row href="/saved" name="Saved and notes" note="Entries you saved and your private notes" />
        <Row href="/account" name="Account" note="Name, photo, home standard and password" />
      </section>
      <section className="panel mlist"><h2>About</h2>
        <Row href="/help" name="Help" note="How each part works" />
        <Row href="/releases" name="Releases" note="What changed in each version" />
        {canReview && <Row href="/api-docs" name="API docs" note="For connecting other apps" />}
        <form action="/auth/signout" method="post"><button className="mrow"><span><strong>Sign out</strong></span></button></form>
      </section>
    </div>
  );
}
