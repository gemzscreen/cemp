"use client";
// v3.26.0: after a server action that redirects, React sometimes has the new page ready but doesn't draw it until something else on the
// screen updates (measured: up to 15 s, when the footer clock ticked). After any form is sent, this makes a few tiny updates so it draws at once.
import { useEffect, useState } from "react";

export default function FormNudge() {
  const [, tick] = useState(0);
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = () => {
      clearInterval(timer);
      const until = Date.now() + 8000;
      timer = setInterval(() => { tick((n) => n + 1); if (Date.now() > until) clearInterval(timer); }, 200);
    };
    document.addEventListener("submit", start, true);
    return () => { document.removeEventListener("submit", start, true); clearInterval(timer); };
  }, []);
  return null;
}
