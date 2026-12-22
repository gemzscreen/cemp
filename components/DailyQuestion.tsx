"use client";
// v3.32.0: a question from the flashcard decks. The server picks the day's ten; the answer shows when asked for.
import { useState } from "react";
import Link from "next/link";

export type Question = { q: string; a: string; deck: string; slug: string };
export default function DailyQuestion({ list }: { list: Question[] }) {
  const [i, setI] = useState(0), [open, setOpen] = useState(false);
  const c = list[i % list.length];
  return (
    <section className="lh-tile lh-ask" aria-labelledby="lh-ask">
      <div className="lh-askh"><h2 id="lh-ask">Question of the day</h2><Link href={`/entry/${c.slug}`}>{c.deck}</Link></div>
      <p className="lh-q">{c.q}</p>
      <div aria-live="polite">{open && <p className="lh-a">{c.a}</p>}</div>
      <div className="lh-acts">
        {!open && <button type="button" className="lh-btn" onClick={() => setOpen(true)}>Show answer</button>}
        {list.length > 1 && <button type="button" className={`lh-btn ${open ? "" : "quiet"}`} onClick={() => { setI(i + 1); setOpen(false); }}>{open ? "Next question" : "Skip"}</button>}
      </div>
    </section>
  );
}
