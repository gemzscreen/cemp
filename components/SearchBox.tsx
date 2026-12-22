"use client";
// v3.29.0: search in the top bar. "/" puts the cursor in it from anywhere on the page.
import { useEffect, useRef } from "react";
import NavIcon from "@/components/NavIcon";

export default function SearchBox() {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if (!ref.current?.offsetParent) return; // hidden on phones
      e.preventDefault(); ref.current.focus();
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  return (
    <form action="/search" className="nav-search">
      <NavIcon name="search" size={17} />
      <input ref={ref} name="q" placeholder="Search tools, codes, practices" aria-label="Search CEMP" aria-keyshortcuts="/" />
      <kbd aria-hidden>/</kbd>
    </form>
  );
}
