import { Suspense } from "react";
import FrameAnalyzer from "@/components/FrameAnalyzer";
import Sa3dPreview from "@/components/Sa3dPreview";

export const metadata = { title: "Structural Analysis" };

// v2.16.0 (SA-03): 2D frame analysis. Everything runs in the browser; nothing is saved yet.
// v3.0.0 (SA-15): the 3D engine's preview with built-in models sits under the 2D analyser.
export default function AnalysisPage() {
  return (
    <>
      <Suspense fallback={<p className="sub">Loading Structural Analysis…</p>}><FrameAnalyzer /></Suspense>
      <Sa3dPreview />
    </>
  );
}
