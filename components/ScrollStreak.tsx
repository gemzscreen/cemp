"use client";
// v3.32.0: today's darkwizscroll progress, read from the record the feed keeps on this device (localStorage "darkwizscroll.v2").
import { useEffect, useState } from "react";

export default function ScrollStreak({ fresh }: { fresh: number }) {
  const [s, setS] = useState<{ streak: number; today: number; seen: number } | null>(null);
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem("darkwizscroll.v2") ?? "null");
      if (!v) return;
      const d = new Date(), day = Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 864e5); // same day number as the feed
      const alive = v.streak?.dn === day || v.streak?.dn === day - 1;
      setS({ streak: alive ? Number(v.streak?.count) || 0 : 0, today: v.today?.dn === day ? Number(v.today?.count) || 0 : 0, seen: Array.isArray(v.seen) ? v.seen.length : 0 });
    } catch { /* storage blocked */ }
  }, []);
  const bits: [string | number, string][] = s ? [[s.streak, "day streak"], [s.today, "learned today"], [s.seen, "cards seen"]] : [];
  return (
    <>
      {bits.length > 0 && <span className="lh-nums">{bits.map(([n, l]) => <span key={l}><b>{n}</b>{l}</span>)}</span>}
      {fresh > 0 && <small className="lh-new">{fresh} new {fresh === 1 ? "card" : "cards"} from the community this week</small>}
    </>
  );
}
