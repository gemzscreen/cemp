import Link from "next/link";
import { getMe } from "@/lib/auth";
import SubmitButton from "@/components/SubmitButton";
import { createProject } from "../actions";
import ProjectsOverview from "@/components/ProjectsOverview";
import { summarise, type ProjectRow, type RevRow } from "@/lib/dashboard";

export const metadata = { title: "My estimates" };

export default async function Projects({ searchParams }: { searchParams: Promise<{ err?: string; ok?: string }> }) {
  const sp = await searchParams;
  const { supabase, user } = await getMe();
  const [{ data: projects }, { data: rates }, { data: issued }] = await Promise.all([
    supabase.from("estimate_projects").select("id,name,client,location,items,prices,costing,updated_at").order("updated_at", { ascending: false }),
    supabase.from("user_rates").select("materials,labour,sets").eq("user_id", user!.id).maybeSingle(),
    supabase.from("quote_revisions").select("project_id,rev,created_at,total:snapshot->r->total,cur:snapshot->>cur"),
  ]);
  const list = ((projects ?? []) as ProjectRow[]).map((p) => summarise(p, rates, (issued ?? []) as unknown as RevRow[]));
  return (
    <>
      <p className="sub" style={{ marginBottom: ".5rem" }}><Link href="/estimate">← Calculators</Link></p>
      <h1>My estimates</h1>
      <p className="sub">Each project collects calculator results into one bill of materials. Private to you.</p>
      {sp.err && <div className="msg err" style={{ marginBottom: "1rem" }}>{sp.err}</div>}
      {sp.ok && <div className="msg ok" style={{ marginBottom: "1rem" }}>Project deleted.</div>}
      <form action={createProject} className="panel tool-grid" style={{ marginBottom: "1rem", alignItems: "end" }}>
        <label className="fld"><span>New project</span><input name="name" required maxLength={120} placeholder="e.g. Mahilum water tank" /></label>
        <label className="fld"><span>Client</span><input name="client" maxLength={120} /></label>
        <label className="fld"><span>Location</span><input name="location" maxLength={120} /></label>
        <div><SubmitButton style={{ width: "auto", marginTop: 0 }} pending="Creating…">Create project</SubmitButton></div>
      </form>
      {list.length ? <ProjectsOverview list={list} />
        : <div className="empty"><strong>No projects yet.</strong> Create one above, or add a calculator result to a new project.</div>}
    </>
  );
}
