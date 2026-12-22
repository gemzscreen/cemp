"use client";
// v3.28.0: Pipe Puzzle shell. Levels 1–5 are drainage (PipePuzzle), 6 and up water supply (SupplyPuzzle); the level
// is kept in client state so switching works offline, and mirrored in ?l= without a navigation.
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import PipePuzzle from "@/components/PipePuzzle";
import SupplyPuzzle from "@/components/SupplyPuzzle";
import { pipeLevelById } from "@/lib/pipe";
import { supplyLevelById } from "@/lib/pipe/supply";

export default function PipeGame() {
  const sp = useSearchParams();
  const first = Number(sp.get("l") ?? 1);
  const [id, setId] = useState(() => (supplyLevelById(first) ? first : pipeLevelById(first).id));
  const go = (n: number) => { setId(n); try { window.history.replaceState(null, "", `/games/pipe?l=${n}`); } catch {} };
  return supplyLevelById(id) ? <SupplyPuzzle key={id} id={id} go={go} /> : <PipePuzzle key={id} id={id} go={go} />;
}
