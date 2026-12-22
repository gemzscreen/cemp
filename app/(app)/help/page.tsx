import Link from "next/link";
import { APP_VERSION } from "@/lib/modules";

export const metadata = { title: "Help" };

export default function Help() {
  return (
    <div className="help">
      <h1>CEMP guide</h1>
      <p className="sub">Version {APP_VERSION}. How to use the library, edit it, and run it.</p>

      <section className="panel" style={{ marginBottom: "1rem" }} id="trust">
        <h2>Read this first: what CEMP is (and isn't)</h2>
        <ul>
          <li>CEMP (Construction Estimating and Management Platform) is an estimating, design-check and site-practice toolkit for construction and civil engineering work. It is <strong>not</strong> a copy of the codes: the Codes module indexes section numbers, formulas and limits with summaries in our own words. Always design from your own copy of the code in force.</li>
          <li>Every tool shows its step-by-step substitutions and a recorded hand-check, so you can verify the result by hand.</li>
          <li>A yellow <span className="badge b-review">verify</span> badge means the data still has to be confirmed against an official source. Treat it as a lead, not a fact.</li>
          <li>Each entry shows its revision, code-edition stamp and review date at the bottom.</li>
        </ul>
      </section>

      <section className="panel" style={{ marginBottom: "1rem" }} id="estimate">
        <h2>Estimating a job</h2>
        <ol>
          <li>Open <Link href="/estimate">Estimate</Link> and pick a calculator (footing, beam, column, slab, wall, stairs, CHB, plaster, water tank, septic tank, tank stand, lumber).</li>
          <li>Enter dimensions. Mix and mortar factors start from common PH practice tables (orange fields) and can be changed for your job, e.g. for 50 kg bags.</li>
          <li>Rebar is counted bar by bar from spacing and cover and cut from 6–12 m stock; bars longer than stock get 40db laps. The cutting list and step-by-step working are under the results.</li>
          <li>Give the item a label (e.g. “F-1 footings”) and <strong>Add to BOM</strong> of a project. The project page sums all items, lets you enter unit prices, and exports CSV or prints.</li>
        </ol>
      </section>

      <section className="panel" style={{ marginBottom: "1rem" }} id="use">
        <h2>Using CEMP</h2>
        <ul>
          <li><strong>Modules:</strong> Codes (clause index), Tools (calculators and checklists), Conversions (units and reference tables), Practices (site cards with safe/avoid zones and diagrams), Education (CELE outlines, flashcards, worked problems, PH ↔ global comparisons).</li>
          <li><strong>Finding things:</strong> Tools, Practices, Codes and Conversions share one numbered topic tree (Concrete, Masonry, Steel, Lumber, Earthworks, Water &amp; sanitary, Safety, Quality, Estimating, Review). Use the sidebar or the filter box on each page.</li>
          <li><strong>Getting around:</strong> Home, Estimate, Analyse, Library and More are along the bottom on a phone and on the left on a computer. Settings, the Night / Light switch, your projects, admin pages and sign out are under <Link href="/more">More</Link>.</li>
          <li><strong>Search</strong> (box in the header) covers entry titles, summaries, card text, code clauses and calculator names.</li>
          <li><strong>Tools:</strong> change any input and results update live. <em>Reset to example</em> restores the hand-check inputs. <em>Print / save as PDF</em> gives a clean printout; <em>Download CSV (Excel)</em> saves inputs, results, checks and steps.</li>
          <li><strong>Checklists</strong> (pre-pour, rebar, formwork, steel, scaffold, excavation, daily safety walk) start as “Not checked”. A form is accepted only when nothing fails and nothing is left unchecked. Print it for signatures.</li>
          <li><strong>Flashcards and worked problems</strong> (Education): tap a card or “Show solution”. Each problem links to its calculator so you can change the numbers.</li>
          <li><strong>Saved:</strong> “☆ Save to my list” on any entry; add private notes at the bottom of an entry. Both are visible only to you, on the <Link href="/saved">Saved</Link> page.</li>
          <li><strong>On site / offline:</strong> install CEMP (browser menu → Add to Home screen / Install). Before a site visit, open Saved → “Make available offline”. Saved pages and their calculators then work without signal. Signing out clears the offline copies on that device.</li>
        </ul>
      </section>

      <section className="panel" style={{ marginBottom: "1rem" }} id="edit">
        <h2>For editors</h2>
        <ol>
          <li>Open an entry → <strong>✎ Edit</strong>. Change title, summary, clause references (<code>DOC | section | note</code>, one per line), tags and sections (text, list, safe, avoid, table, flashcards, problem). Use <strong>Preview</strong> before saving.</li>
          <li>Tick “show a verify badge” on any section whose data is not yet confirmed.</li>
          <li>Write a change note and <strong>Save as new revision</strong>. Nothing is overwritten; a published entry goes back to review until the admin re-publishes it.</li>
          <li><strong>History</strong> lists every revision with author and change note; compare any two (green = added, red = removed) or restore an old one.</li>
          <li>New practice, code or education entries: <Link href="/entry/new">New entry</Link> creates a draft. Calculators are added in code (<code>lib/calc</code>), not in the app.</li>
          <li>When a draft is ready, send it to review from the <Link href="/admin/review">review list</Link>.</li>
        </ol>
      </section>

      <section className="panel" style={{ marginBottom: "1rem" }} id="admin">
        <h2>For the admin</h2>
        <ul>
          <li><strong>Content batches</strong> live in the repo (<code>content/batches</code>). Admin → <em>Sync content</em> loads a batch as review drafts, in version order. Entries you edited in the app are kept and listed in the sync log.</li>
          <li><strong>Archive or delete:</strong> on an entry, Admin → <em>Archive</em> hides it (restorable from “Archived entries” in the sidebar); <em>Delete permanently</em> (type DELETE) removes it with its revisions, and content sync will not bring it back.</li>
          <li><strong>Publishing:</strong> review each entry against your code copy, then publish. The <Link href="/admin/review/guided">guided review</Link> takes you through them one at a time; the review list can publish several at once. The database refuses entries without a clause reference (practice/code) or a hand-check (tools).</li>
          <li><strong><Link href="/admin/audit">Content audit &amp; release gate</Link></strong>: blockers (unsynced batches, unpublished entries, missing refs/hand-checks, hand-check drift, problems linking to unpublished tools) and warnings (verify flags, in-app edits not yet copied to the repo).</li>
          <li><strong>API keys</strong> for darkwizscroll / DARKWIZ CT: Admin → Integration API keys; docs at <Link href="/api-docs">API docs</Link>. Only published content is served.</li>
          <li><strong>Users:</strong> sign-ups are off; invite users from Supabase Auth. An invited user can also use <em>Continue with Google</em> with the invited email (once Google is set up; see CLAUDE.md); a Google account with no invite is refused. New users are viewers; promote an editor with SQL (<code>update public.profiles set role = &apos;editor&apos; where email = …</code>).</li>
        </ul>
      </section>
    </div>
  );
}
