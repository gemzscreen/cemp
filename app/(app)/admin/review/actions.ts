"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

/** Bulk review & publish (admin). Each entry still passes the DB publish_gate; failures are reported, not hidden. */
export async function bulkAction(formData: FormData) {
  const slugs = formData.getAll("slug").map(String).slice(0, 100);
  const action = String(formData.get("action"));
  const back = String(formData.get("back") || "/admin/review");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: me } = await supabase.from("profiles").select("role").eq("id", user?.id ?? "").maybeSingle();
  const sep = back.includes("?") ? "&" : "?";
  if (!slugs.length) redirect(`${back}${sep}err=${encodeURIComponent("Select at least one entry")}`);
  if (action === "publish" && me?.role !== "admin") redirect(`${back}${sep}err=${encodeURIComponent("Only the admin publishes")}`);
  if (action === "to-review" && me?.role !== "admin" && me?.role !== "editor") redirect(`${back}${sep}err=${encodeURIComponent("Editors and admins only")}`);

  const { data: entries } = await supabase.from("entries").select("id,slug,status,current_revision_id").in("slug", slugs);
  let ok = 0; const failed: string[] = [];
  for (const e of entries ?? []) {
    if (action === "publish") {
      if (!e.current_revision_id) { failed.push(`${e.slug}: no revision`); continue; }
      const { error: r } = await supabase.from("entry_revisions").update({ reviewed_by: user!.id, reviewed_at: new Date().toISOString() }).eq("id", e.current_revision_id);
      if (r) { failed.push(`${e.slug}: ${r.message}`); continue; }
      const { error: p } = await supabase.from("entries").update({ status: "published" }).eq("id", e.id);
      if (p) { failed.push(`${e.slug}: ${p.message.replace(/^Cannot publish: /, "")}`); continue; }
    } else if (action === "to-review") {
      if (e.status !== "draft") continue;
      const { error } = await supabase.from("entries").update({ status: "review" }).eq("id", e.id);
      if (error) { failed.push(`${e.slug}: ${error.message}`); continue; }
    } else if (action === "to-draft") {
      const { error } = await supabase.from("entries").update({ status: "draft" }).eq("id", e.id);
      if (error) { failed.push(`${e.slug}: ${error.message}`); continue; }
    }
    ok++;
  }
  revalidatePath("/", "layout");
  const msg = `${ok} done${failed.length ? ` · ${failed.length} failed: ${failed.join(" | ")}` : ""}`;
  redirect(`${back}${sep}${failed.length ? "err" : "ok"}=${encodeURIComponent(msg)}`);
}

/** v3.26.0 guided review: one entry per press, then on to the next. Every approval still passes the DB publish_gate. */
export async function guidedAction(formData: FormData) {
  const slug = String(formData.get("slug") ?? ""), next = String(formData.get("next") ?? ""), action = String(formData.get("action") ?? "");
  const module = String(formData.get("module") ?? "");
  const go = (q: Record<string, string>): never => redirect(`/admin/review/guided?${new URLSearchParams(Object.entries({ ...q, module }).filter(([, v]) => v)).toString()}`);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: me } = await supabase.from("profiles").select("role").eq("id", user?.id ?? "").maybeSingle();
  if (!user || me?.role !== "admin") go({ at: slug, err: "Only the admin approves entries" });
  const { data: e } = await supabase.from("entries").select("id,status,current_revision_id").eq("slug", slug).maybeSingle();
  if (!e) return go({ err: "That entry no longer exists" });
  if (action === "approve") {
    if (e.status !== "review") return go({ at: next, err: "That entry was already handled" });
    if (!e.current_revision_id) return go({ at: slug, err: "This entry has no content to approve" });
    const { error: r } = await supabase.from("entry_revisions").update({ reviewed_by: user!.id, reviewed_at: new Date().toISOString() }).eq("id", e.current_revision_id);
    if (r) return go({ at: slug, err: r.message });
  }
  const status = action === "approve" ? "published" : action === "draft" ? "draft" : action === "undo" ? "review" : null;
  if (!status) return go({ at: slug });
  const { data: changed, error } = await supabase.from("entries").update({ status }).eq("id", e.id).select("id");
  if (error || !changed?.length) return go({ at: slug, err: error?.message.replace(/^Cannot publish: /, "Can't publish: ") ?? "Nothing was changed" });
  revalidatePath("/", "layout");
  return action === "undo" ? go({ at: slug, undone: "1" }) : go({ at: next, ...(action === "approve" ? { done: slug } : { back: slug }) });
}
