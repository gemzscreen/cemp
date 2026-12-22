"use client";
// v3.32.0: which lessons this person has opened, kept on this device only (localStorage "cemp.learn": slug → { title, module, at }).
// OpenedMark records a visit from the entry page; the rest read it for the dashboard and the subject pages.
import { useEffect, useState } from "react";
import Link from "next/link";

const KEY = "cemp.learn", MAX = 300;
type Seen = Record<string, { t: string; m: string; at: number }>;
const read = (): Seen => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? "{}"); return v && typeof v === "object" ? v : {}; } catch { return {}; } };

export function OpenedMark({ slug, title, module }: { slug: string; title: string; module: string }) {
  useEffect(() => {
    try {
      const all = Object.entries({ ...read(), [slug]: { t: title, m: module, at: Date.now() } }).sort((a, b) => b[1].at - a[1].at).slice(0, MAX);
      localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(all)));
    } catch { /* storage blocked */ }
  }, [slug, title, module]);
  return null;
}

/** null until the device's record has been read, so the server and the first paint agree. */
function useSeen() {
  const [seen, setSeen] = useState<Seen | null>(null);
  useEffect(() => setSeen(read()), []);
  return seen;
}

/** The lesson opened last on this device, or a suggested first one. `live` guards against entries that were archived since. */
export function ContinueLesson({ live, first }: { live: string[]; first: { slug: string; title: string } | null }) {
  const seen = useSeen();
  const last = Object.entries(seen ?? {}).filter(([s, v]) => v.m === "education" && live.includes(s)).sort((a, b) => b[1].at - a[1].at)[0];
  const go = last ? { slug: last[0], title: last[1].t } : first;
  if (!go) return <Link href="/education" className="lh-go"><span>Open the lessons</span></Link>;
  return <Link href={`/entry/${go.slug}`} className="lh-go"><small>{last ? "Continue" : "Start with"}</small><span>{go.title}</span></Link>;
}

export function OpenedCount({ slugs }: { slugs: string[] }) {
  const seen = useSeen(), n = slugs.filter((s) => seen?.[s]).length;
  if (!n) return null;
  return <span className="lh-prog"><i aria-hidden><i style={{ width: `${(100 * n) / slugs.length}%` }} /></i><small>{n} of {slugs.length} opened</small></span>;
}

export function OpenedTick({ slug }: { slug: string }) {
  const seen = useSeen();
  return seen?.[slug] ? <small className="lh-tick">Opened</small> : null;
}
