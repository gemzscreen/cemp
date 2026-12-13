import { Suspense } from "react";
import FrameAnalyzer from "@/components/FrameAnalyzer";

export const metadata = { title: "Structural Analysis" };

// v2.16.0 (SA-03): 2D frame analysis. Everything runs in the browser; nothing is saved yet.
export default function AnalysisPage() {
  return <Suspense fallback={<p className="sub">Loading Structural Analysis…</p>}><FrameAnalyzer /></Suspense>;
}
