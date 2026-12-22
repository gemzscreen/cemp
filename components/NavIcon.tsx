// Small line icons for the header (v2.1.0). Replaces the ⌂ / ✎ / ▲ text glyphs, which render differently
// (or as colour emoji) on each phone and PC. 18 px, currentColor, so they follow the link colour.
const PATHS: Record<string, React.ReactNode> = {
  // dashboard: 2 × 2 tiles, one tall
  dashboard: <><rect x="3" y="3" width="7.5" height="10" rx="1.6" /><rect x="13.5" y="3" width="7.5" height="6" rx="1.6" /><rect x="13.5" y="12" width="7.5" height="9" rx="1.6" /><rect x="3" y="16" width="7.5" height="5" rx="1.6" /></>,
  // v3.26.0, main navigation
  home: <><path d="M3.5 11 12 4l8.5 7" /><path d="M5.5 9.5V20h13V9.5" /><path d="M10 20v-5.5h4V20" /></>,
  estimate: <><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M8.5 7h7M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01M8.5 15h.01M12 15h.01M15.5 15v2.5M8.5 18h3.5" /></>,
  analyse: <><path d="M5 20V6.5h14V20" /><path d="M3 20h4M17 20h4" /><path d="M5 6.5c3 5 11 5 14 0" /></>,
  more: <><path d="M4 7h16M4 12h16M4 17h16" /></>,
  search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></>,
  // v3.29.0, sidebar
  rates: <><path d="M12.6 3.5H20v7.4l-9.1 9.1a1.5 1.5 0 0 1-2.1 0L3.5 14.7a1.5 1.5 0 0 1 0-2.1Z" /><circle cx="16" cy="7.8" r="1.2" /></>,
  tools: <><path d="M4 20V4l16 16Z" /><path d="M8.5 15.5v-3l3 3ZM4 8.5h1.8M4 12h1.8M4 15.5h1.8" /></>,
  practices: <><path d="M3 17.5h18M5 17.5v-2a7 7 0 0 1 14 0v2" /><path d="M9.7 9V6.8a1 1 0 0 1 1-1h2.6a1 1 0 0 1 1 1V9M9.7 9v3.5M14.3 9v3.5" /></>,
  codes: <><path d="M6 3.5h9l4 4V20.5H6Z" /><path d="M14.5 3.5V8H19M9 12h7M9 15.5h7" /></>,
  convert: <><path d="M4 8.5h15M15.5 5 19 8.5l-3.5 3.5M20 15.5H5M8.5 12 5 15.5 8.5 19" /></>,
  topics: <><path d="M4 5h6v5H4ZM14 9.5h6v4h-6ZM14 16h6v4h-6Z" /><path d="M7 10v8h7M7 11.5h7" /></>,
  review: <><path d="m4 6.5 1.5 1.5L8.5 5M4 13l1.5 1.5 3-3M4 19.5 5.5 21l3-3" /><path d="M12 7h8M12 13.5h8M12 19.5h8" /></>,
  settings: <><path d="M4 7h9M17.5 7H20M4 17h2.5M11 17h9" /><circle cx="15.2" cy="7" r="2.2" /><circle cx="8.8" cy="17" r="2.2" /></>,
  fold: <><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><path d="M9.5 4.5v15M16 9.5 13.5 12l2.5 2.5" /></>,
  // learn: open book
  learn: <><path d="M12 6.5C10.2 5 7.4 4.5 3.5 4.8v13.4c3.9-.3 6.7.2 8.5 1.8 1.8-1.6 4.6-2.1 8.5-1.8V4.8C16.6 4.5 13.8 5 12 6.5Z" /><path d="M12 6.5V20" /></>,
  // games: game pad
  games: <><path d="M7 8h10a4 4 0 0 1 3.9 4.9l-.8 3.6a2.4 2.4 0 0 1-4.2 1L14.5 16h-5l-1.4 1.5a2.4 2.4 0 0 1-4.2-1l-.8-3.6A4 4 0 0 1 7 8Z" /><path d="M8 11v3M6.5 12.5h3" /><circle cx="15.8" cy="11.6" r=".6" fill="currentColor" /><circle cx="17.4" cy="13.4" r=".6" fill="currentColor" /></>,
  // scroll: phone with a card and a swipe arrow
  scroll: <><rect x="6" y="2.5" width="12" height="19" rx="2.5" /><rect x="8.5" y="6" width="7" height="8" rx="1" /><path d="M12 16.5v2.5M10.6 17.8 12 19l1.4-1.2" /></>,
  // projects: clipboard with lines
  projects: <><rect x="5" y="4.5" width="14" height="16.5" rx="2" /><path d="M9 4.5V3.5h6v1M8.5 10h7M8.5 13.5h7M8.5 17h4.5" /></>,
};

export default function NavIcon({ name, size = 18 }: { name: keyof typeof PATHS | string; size?: number }) {
  return (
    <svg className="nav-ico" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {PATHS[name]}
    </svg>
  );
}
