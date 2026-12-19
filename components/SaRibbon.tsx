"use client";
// v3.6.0 (SA-18): the toolbar along the top of the Structural Analysis editor, grouped like a desktop analysis
// program: View, Draw, Properties, Conditions, Analyze, Results and File. Own icons (24 px line drawings,
// currentColor); every button is a plain <button> with a text label, so it works by touch, mouse and keyboard.
import type { ReactNode } from "react";

const P: Record<string, ReactNode> = {
  panel: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16" /><path d="M5 8h2M5 11h2M5 14h2" /></>,
  new: <><path d="M6 3h8l4 4v14H6Z" /><path d="M14 3v4h4M12 11v6M9 14h6" /></>,
  select: <><path d="M6 3.5 18 12l-5.2 1.2 3 6-2.3 1.1-3-6L6 18Z" /></>,
  move: <><path d="M12 3v18M3 12h18" /><path d="m9 6 3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" /></>,
  undo: <><path d="M9 7 4.5 11.5 9 16" /><path d="M4.5 11.5H15a4.5 4.5 0 0 1 0 9h-3" /></>,
  redo: <><path d="m15 7 4.5 4.5L15 16" /><path d="M19.5 11.5H9a4.5 4.5 0 0 0 0 9h3" /></>,
  del: <><path d="M4.5 6.5h15M9.5 6.5V4h5v2.5M6.5 6.5l1 13.5h9l1-13.5M10 10v6.5M14 10v6.5" /></>,
  node: <><circle cx="12" cy="12" r="3.2" /><path d="M12 3v4M12 17v4M3 12h4M17 12h4" /></>,
  member: <><circle cx="5.5" cy="18.5" r="2" /><circle cx="18.5" cy="5.5" r="2" /><path d="M7 17 17 7" /></>,
  material: <><path d="M4 20h16" /><path d="M6 20V9l6-5 6 5v11" /><path d="M9.5 20v-6h5v6" /></>,
  section: <><path d="M6 4h12M6 20h12M12 4v16" /><path d="M6 4v2M18 4v2M6 20v-2M18 20v-2" /></>,
  support: <><path d="M12 5v6" /><path d="M12 11 6.5 18h11Z" /><path d="M5 20.5h14M7 20.5l-1.5 1.5M11 20.5l-1.5 1.5M15 20.5l-1.5 1.5M19 20.5l-1.5 1.5" /></>,
  load: <><path d="M12 3v13" /><path d="m7 11.5 5 5 5-5" /><path d="M5 20.5h14" /></>,
  steps: <><path d="M5 5h9M5 9.5h14M5 14h11M5 18.5h7" /><path d="m16 17 2 2 3.5-4" /></>,
  sw: <><rect x="4" y="9" width="16" height="6" rx="1" /><path d="M7 15v4M12 15v4M17 15v4" /></>,
  none: <><path d="M4 18 20 6" /><circle cx="4" cy="18" r="1.6" /><circle cx="20" cy="6" r="1.6" /></>,
  defl: <><path d="M3 8h18" strokeDasharray="2 2.2" /><path d="M3 8c4 9 14 9 18 0" /></>,
  N: <><path d="M3 12h18" /><path d="m6.5 8.5-3.5 3.5 3.5 3.5M17.5 8.5l3.5 3.5-3.5 3.5" /></>,
  V: <><path d="M4 6h16M4 18h16" /><path d="M4 6v5h8v7" /></>,
  M: <><path d="M3 7h18" /><path d="M3 7c3 11 15 11 18 0" /><path d="M7 7v4M12 7v6M17 7v4" /></>,
  save: <><path d="M5 4h11l3 3v13H5Z" /><path d="M8 4v5h7V4M8 20v-6h8v6" /></>,
  open: <><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v1" /><path d="M3 7v11a2 2 0 0 0 2 2h12.5l3.5-9H7l-4 7" /></>,
  down: <><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5" /><path d="M5 19.5h14" /></>,
  up: <><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" /><path d="M5 19.5h14" /></>,
  xls: <><rect x="4" y="3.5" width="16" height="17" rx="2" /><path d="M4 9h16M4 14.5h16M10 3.5v17" /></>,
  print: <><path d="M7 9V4h10v5" /><rect x="4" y="9" width="16" height="7" rx="1.5" /><path d="M7 14h10v6H7Z" /></>,
};

export function SaIcon({ name, size = 22 }: { name: keyof typeof P | string; size?: number }) {
  return (
    <svg className="sa-ico" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {P[name]}
    </svg>
  );
}

export type RibbonBtn = { id: string; icon: string; label: string; on?: boolean; disabled?: boolean; title?: string; onClick?: () => void; file?: (f: File | undefined) => void };
export type RibbonGroup = { name: string; items: RibbonBtn[] };

export default function SaRibbon({ groups }: { groups: RibbonGroup[] }) {
  return (
    <nav className="sa-ribbon" aria-label="Structural Analysis tools">
      {groups.map((g) => (
        <div className="sa-rg" key={g.name} role="group" aria-label={g.name}>
          <div className="sa-rg-btns">
            {g.items.map((b) => b.file ? (
              <label key={b.id} className={`sa-rb${b.disabled ? " off" : ""}`} title={b.title}>
                <SaIcon name={b.icon} /><span>{b.label}</span>
                <input type="file" accept="application/json,.json" disabled={b.disabled} onChange={(e) => { b.file?.(e.target.files?.[0]); e.target.value = ""; }} />
              </label>
            ) : (
              <button key={b.id} type="button" className={`sa-rb${b.on ? " on" : ""}`} disabled={b.disabled} title={b.title} aria-pressed={b.on ?? undefined} onClick={b.onClick}>
                <SaIcon name={b.icon} /><span>{b.label}</span>
              </button>
            ))}
          </div>
          <div className="sa-rg-name">{g.name}</div>
        </div>
      ))}
    </nav>
  );
}
