import { Suspense } from "react";
import HazardHunt from "@/components/HazardHunt";

export const metadata = { title: "Spot the Hazard" };

// One page for every scene (?l=), so a single cached copy plays all scenes offline.
export default function HazardPage() {
  return <Suspense fallback={<p className="sub">Loading Spot the Hazard…</p>}><HazardHunt /></Suspense>;
}
