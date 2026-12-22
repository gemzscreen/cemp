// Line icons for the subjects (v3.32.0). 32-unit grid, currentColor.
const P: Record<string, React.ReactNode> = {
  bridge: <><path d="M2 22h28M7 22V8M25 22V8" /><path d="M2 17C5 15 6.5 11 7 8c1.5 7 5 10 9 10s7.5-3 9-10c.5 3 2 7 5 9" /><path d="M11.5 16.500V22M16 18v4M20.5 16.500V22M7 22v5M25 22v5" /></>,
  crane: <><path d="M10 28V5M10 5l19 4H4l6-4ZM10 9v0" /><path d="M6 28h9M25 9v7M22.5 16h5v4h-5Z" /><path d="M8 13h4M8 18h4M8 23h4" /></>,
  takeoff: <><path d="M5 4h15l5 5v7M5 4v24h9" /><path d="M9 11h9M9 16h7M9 21h4" /><path d="M17 27.5 28 16.500l2 2-11 11h-2Z" /></>,
  frame: <><path d="M5 28V7h22v21M5 17h22M2 28h6M24 28h6" /><path d="M5 7c5 6 17 6 22 0" /></>,
  gantt: <><path d="M4 4v24h25" /><path d="M8 8h9v3H8ZM13 14.500h9v3h-9ZM19 21h9v3h-9Z" /></>,
  sums: <><rect x="4" y="4" width="24" height="24" rx="3" /><path d="M16 4v24M4 16h24M7.5 10h5M10 7.500v5M19.5 10h5M8 20l4 4M12 20l-4 4M19.5 20.500h5M19.5 23.500h5" /></>,
  tap: <><path d="M4 11h13a7 7 0 0 1 7 7v2h-6v-1.500a1.5 1.5 0 0 0-1.5-1.500H4Z" /><path d="M12 11V6M7 6h10" /><path d="M21 24c-1.3 1.8-1.8 2.6-1.8 3.400a1.8 1.8 0 0 0 3.6 0c0-.8-.5-1.6-1.8-3.400Z" /></>,
  soil: <><path d="M2 12h9v6h10v-6h9" /><path d="M13 18V5h6v13" /><path d="M4 18l3 3M4 23l5 5M13 23l4 4M21 22l5 5M26 17l3 3" /></>,
  waves: <><path d="M3 8v20M3 28h26" /><path d="M3 9c3-2.5 5-2.5 7.5 0s5 2.5 7.5 0" /><path d="M8 15h6M8 20h11M8 25h17" /><path d="m12 13 2 2-2 2M17 18l2 2-2 2M23 23l2 2-2 2" /></>,
};
export default function SubjectIcon({ name, size = 28 }: { name: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{P[name]}</svg>;
}
