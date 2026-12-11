import { Suspense } from "react";
import PipePuzzle from "@/components/PipePuzzle";

export const metadata = { title: "Pipe Puzzle" };

// One page for every level (?l=), so a single cached copy plays all levels offline.
export default function PipePage() {
  return <Suspense fallback={<p className="sub">Loading Pipe Puzzle…</p>}><PipePuzzle /></Suspense>;
}
