"use client";
// v3.9.0 (SA-21): the 2D / 3D switch on the Structural Analysis page. The 2D editor stays mounted while 3D is shown
// (hidden), so switching back keeps its undo history and selection. The choice is remembered on this device.
import { Suspense, useEffect, useState } from "react";
import FrameAnalyzer from "./FrameAnalyzer";
import Sa3dEditor from "./Sa3dEditor";

const LS = "cemp.sa.mode";
export default function SaWorkspace() {
  const [mode, setMode] = useState<"2d" | "3d">("2d");
  useEffect(() => { if (window.localStorage.getItem(LS) === "3d") setMode("3d"); }, []);
  const pick = (m: "2d" | "3d") => { setMode(m); try { window.localStorage.setItem(LS, m); } catch { /* storage blocked */ } };
  return (
    <>
      <div className="sa-mode" role="tablist" aria-label="2D or 3D">
        <button type="button" role="tab" aria-selected={mode === "2d"} className={`sa-mode-btn${mode === "2d" ? " on" : ""}`} onClick={() => pick("2d")}>2D frame</button>
        <button type="button" role="tab" aria-selected={mode === "3d"} className={`sa-mode-btn${mode === "3d" ? " on" : ""}`} onClick={() => pick("3d")}>3D frame</button>
      </div>
      <div hidden={mode !== "2d"}><Suspense fallback={<p className="sub">Loading Structural Analysis…</p>}><FrameAnalyzer /></Suspense></div>
      {mode === "3d" && <Sa3dEditor />}
    </>
  );
}
