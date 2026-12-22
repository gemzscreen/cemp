"use client";
import { useEffect, useState } from "react";
import Link from "next/link";

/** One line about the newest release, closed once per version on this device (v3.26.0). */
export default function WhatsNew({ version, name }: { version: string; name: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => { try { setShow(localStorage.getItem("cemp.seen") !== version); } catch { setShow(true); } }, [version]);
  if (!show) return null;
  return (
    <p className="newline"><Link href="/releases"><b>New in {version}</b> {name}</Link>
      <button type="button" aria-label="Close" onClick={() => { setShow(false); try { localStorage.setItem("cemp.seen", version); } catch { /* storage blocked */ } }}>×</button></p>
  );
}
