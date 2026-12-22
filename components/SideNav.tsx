"use client";
// v3.26.0: the app's main navigation. One set of five places: tabs along the bottom on phones (thumb reach), a slim rail on the left
// from 861 px. Everything that isn't one of the first four lives on /library or /more.
import Link from "next/link";
import { usePathname } from "next/navigation";
import NavIcon from "@/components/NavIcon";

const TABS = [
  { href: "/", label: "Home", icon: "home", match: /^\/$/ },
  { href: "/estimate", label: "Estimate", icon: "estimate", match: /^\/estimate/ },
  { href: "/analysis", label: "Analyse", icon: "analyse", match: /^\/analysis/ },
  { href: "/library", label: "Library", icon: "learn", match: /^\/(library|tools|practices|codes|education|conversions|entry|search|games)/ },
  { href: "/more", label: "More", icon: "more", match: /^\/(more|admin|account|saved|help|releases|api-docs)/ },
] as const;

export default function SideNav({ todo = 0 }: { todo?: number }) {
  const path = usePathname();
  return (
    <nav className="sidenav" aria-label="Main">
      <img src="/icons/logo.svg" alt="" className="logo" width={40} height={40} />
      {TABS.map((t) => {
        const on = t.match.test(path);
        return (
          <Link key={t.href} href={t.href} className={on ? "on" : ""} aria-current={on ? "page" : undefined}>
            <span className="sn-ico"><NavIcon name={t.icon} size={23} />{t.href === "/more" && todo > 0 && <i className="sn-dot" aria-label={`${todo} to review`} />}</span>
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** The name of the place you're in, for the top bar. */
export function PageName() {
  const path = usePathname();
  const special: [RegExp, string][] = [[/^\/$/, "CEMP"], [/^\/analysis/, "Structural Analysis"], [/^\/estimate\/projects/, "Projects"], [/^\/estimate\/rates/, "My rates"], [/^\/games/, "Games"], [/^\/admin\/review/, "Review"], [/^\/admin/, "Admin"],
    [/^\/tools/, "Tools"], [/^\/practices/, "Practices"], [/^\/codes/, "Codes"], [/^\/education/, "Learn"], [/^\/conversions/, "Conversions"], [/^\/search/, "Search"], [/^\/account/, "Account"], [/^\/saved/, "Saved"], [/^\/releases/, "Releases"], [/^\/help/, "Help"]];
  return <span className="page-name">{special.find(([r]) => r.test(path))?.[1] ?? TABS.find((t) => t.match.test(path))?.label ?? "CEMP"}</span>;
}
