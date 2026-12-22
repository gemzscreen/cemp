"use client";
// v3.29.0: the app's main navigation, learning first since v3.32.0. Computers get a grouped sidebar with every place in it (from 861 px); it folds to an icon rail
// below 1,200 px, on Structural Analysis (the drawing needs the width) and when the person folds it. Phones keep five tabs along the bottom.
import Link from "next/link";
import { usePathname } from "next/navigation";
import NavIcon from "@/components/NavIcon";

type Item = { href: string; label: string; icon: string; match: RegExp; plain?: boolean };
const GROUPS: { name: string | null; items: Item[] }[] = [
  { name: null, items: [{ href: "/", label: "Dashboard", icon: "dashboard", match: /^\/$/ }] },
  { name: "Learn", items: [
    { href: "/education", label: "Lessons", icon: "learn", match: /^\/(education|subjects)/ },
    { href: "/scroll", label: "darkwizscroll", icon: "scroll", match: /^\/scroll/, plain: true },
    { href: "/games", label: "Games", icon: "games", match: /^\/games/ },
  ] },
  { name: "Reference", items: [
    { href: "/tools", label: "Tools", icon: "tools", match: /^\/(tools|conversions)/ },
    { href: "/practices", label: "Practices", icon: "practices", match: /^\/practices/ },
    { href: "/codes", label: "Codes", icon: "codes", match: /^\/codes/ },
    { href: "/analysis", label: "Structural Analysis", icon: "analyse", match: /^\/analysis/ },
    { href: "/library", label: "Library", icon: "topics", match: /^\/library/ },
  ] },
  { name: "Estimating", items: [
    { href: "/estimate", label: "Estimate", icon: "estimate", match: /^\/estimate(?!\/(projects|rates))/ },
    { href: "/estimate/projects", label: "Projects", icon: "projects", match: /^\/estimate\/projects/ },
    { href: "/estimate/rates", label: "My rates", icon: "rates", match: /^\/estimate\/rates/ },
  ] },
];

const TABS = [
  { href: "/", label: "Home", icon: "home", match: /^\/$/ },
  { href: "/education", label: "Lessons", icon: "learn", match: /^\/(education|subjects)/ },
  { href: "/games", label: "Games", icon: "games", match: /^\/games/ },
  { href: "/library", label: "Library", icon: "topics", match: /^\/(library|tools|practices|codes|conversions|entry|search|analysis|estimate)/ },
  { href: "/more", label: "More", icon: "more", match: /^\/(more|admin|account|saved|help|releases|api-docs)/ },
] as const;

/** Folds or opens the sidebar. The choice is kept on this device and applied before paint (script in app/layout.tsx). */
function fold() {
  const d = document.documentElement.dataset, mini = d.nav !== "mini";
  if (mini) d.nav = "mini"; else delete d.nav;
  try { localStorage.setItem("cemp.nav", mini ? "mini" : "full"); } catch { /* storage blocked */ }
}

export default function SideNav({ todo = 0, canReview = false }: { todo?: number; canReview?: boolean }) {
  const path = usePathname();
  const foot: Item[] = [
    ...(canReview ? [{ href: "/admin/review", label: "Review", icon: "review", match: /^\/admin\/review/ }] : []),
    { href: "/more", label: "More", icon: "settings", match: /^\/(more|admin(?!\/review)|account|saved|help|releases|api-docs)/ },
  ];
  const row = (t: Item) => {
    const on = t.match.test(path), n = t.icon === "review" ? todo : 0;
    const inner = <><NavIcon name={t.icon} size={19} /><span className="sd-t">{t.label}</span>{n > 0 && <b className="sd-n">{n}<span className="sr-only"> waiting</span></b>}</>;
    const props = { href: t.href, title: t.label, className: on ? "on" : "", "aria-current": on ? ("page" as const) : undefined };
    return t.plain ? <a key={t.href} {...props}>{inner}</a> : <Link key={t.href} {...props}>{inner}</Link>; // darkwizscroll is its own document
  };
  return (
    <>
      <nav className="side" aria-label="Main">
        <Link href="/" className="sd-brand" title="CEMP: Construction Estimating and Management Platform">
          <img src="/icons/logo.svg" alt="" width={34} height={34} /><span className="sd-t"><b>CEMP</b><small>Estimating and management</small></span>
        </Link>
        <div className="sd-scroll">
          {GROUPS.map((g) => <div key={g.name ?? "top"} className="sd-g">{g.name && <p className="sd-h"><span>{g.name}</span></p>}{g.items.map(row)}</div>)}
        </div>
        <div className="sd-g sd-foot">
          {foot.map(row)}
          <button type="button" className="sd-fold" onClick={fold} title="Fold or open the menu"><NavIcon name="fold" size={19} /><span className="sd-t">Fold menu</span></button>
        </div>
      </nav>
      <nav className="sidenav" aria-label="Main, phone">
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
    </>
  );
}

/** The name of the place you're in, for the top bar. */
export function PageName() {
  const path = usePathname();
  const special: [RegExp, string][] = [[/^\/$/, "Dashboard"], [/^\/analysis/, "Structural Analysis"], [/^\/estimate\/projects/, "Projects"], [/^\/estimate\/rates/, "My rates"], [/^\/games/, "Games"], [/^\/admin\/review/, "Review"], [/^\/admin/, "Admin"],
    [/^\/tools/, "Tools"], [/^\/practices/, "Practices"], [/^\/codes/, "Codes"], [/^\/education/, "Lessons"], [/^\/subjects/, "Subjects"], [/^\/estimate/, "Estimate"], [/^\/conversions/, "Conversions"], [/^\/search/, "Search"], [/^\/account/, "Account"], [/^\/saved/, "Saved"], [/^\/releases/, "Releases"], [/^\/help/, "Help"]];
  return <span className="page-name">{special.find(([r]) => r.test(path))?.[1] ?? TABS.find((t) => t.match.test(path))?.label ?? "CEMP"}</span>;
}
