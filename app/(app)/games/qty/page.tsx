import { Suspense } from "react";
import QtyGuess from "@/components/QtyGuess";

export const metadata = { title: "Guess the Quantity" };

// One page for every level (?l=), so a single cached copy plays all levels offline.
export default function QtyPage() {
  return <Suspense fallback={<p className="sub">Loading Guess the Quantity…</p>}><QtyGuess /></Suspense>;
}
