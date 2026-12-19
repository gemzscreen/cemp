import SaWorkspace from "@/components/SaWorkspace";

export const metadata = { title: "Structural Analysis" };

// v2.16.0 (SA-03): 2D frame analysis. Everything runs in the browser.
// v3.0.0 (SA-15): the 3D engine's preview with built-in models sat under the 2D analyser.
// v3.9.0 (SA-21): a 2D / 3D switch at the top; the 3D side is a full editor (components/Sa3dEditor.tsx) that also
// holds the built-in 3D models, so the separate preview panel is gone.
export default function AnalysisPage() {
  return <SaWorkspace />;
}
