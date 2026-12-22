import { Suspense } from "react";
import SpliceZone from "@/components/SpliceZone";

export const metadata = { title: "Splice Zone" };

// One page for every level (?l=), so a single cached copy plays all levels offline.
export default function SplicePage() {
  return <Suspense fallback={<p className="sub">Loading Splice Zone…</p>}><SpliceZone /></Suspense>;
}
