"use client";
// v3.0.0 (SA-15): preview of the 3D frame engine on the Structural Analysis page. Built-in models only; a 3D
// editor comes later. Everything runs in the browser.
// v3.1.0 (SA-16): the drawing is the rotating viewer (components/Sa3dViewer.tsx): pick a member there or in the
// table to see its forces; colour members by a result.
import { useMemo, useState } from "react";
import { analyse3, type Sa3MemberForces } from "@/lib/sa";
import { EXAMPLES_3D } from "@/lib/sa/examples3d";
import Sa3dViewer, { COLOUR_BY, type ColourBy } from "./Sa3dViewer";

const f = (x: number, d = 2) => (Number.isFinite(x) ? (Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toFixed(d) : "–");
const kN = (v: number) => v / 1000, kNm = (v: number) => v / 1e6;
const big = (p: [number, number]) => (Math.abs(p[0]) > Math.abs(p[1]) ? p[0] : p[1]);

export default function Sa3dPreview() {
  const [key, setKey] = useState(EXAMPLES_3D[0].key), [open, setOpen] = useState(false);
  const [sel, setSel] = useState<string | null>(null), [colourBy, setColourBy] = useState<ColourBy>("Mz"), [deflected, setDeflected] = useState(true);
  const ex = EXAMPLES_3D.find((e) => e.key === key)!;
  const res = useMemo(() => (open ? analyse3(ex.model) : null), [ex, open]);
  const top = res?.ok ? Object.entries(res.disp).map(([id, d]) => ({ id, d, t: Math.hypot(d.ux, d.uy, d.uz) })).sort((p, q) => q.t - p.t).slice(0, 8) : [];
  return (
    <details className="panel sa-3d" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary className="sa-h3">3D frames (preview)</summary>
      <p className="fine">The 3D engine: six movements at every node, bending about both axes, torsion and truss bars, solved with a banded matrix. Pick a built-in model; drawing and editing your own 3D models comes in a later version.</p>
      <label className="fine">Model <select value={key} onChange={(e) => { setKey(e.target.value); setSel(null); }}>{EXAMPLES_3D.map((e) => <option key={e.key} value={e.key}>{e.name}</option>)}</select></label>
      <p className="fine">{ex.note}</p>
      {res && !res.ok && <p className="err">{res.reason}</p>}
      {res?.ok && (
        <>
          <div className="sa-3d-opts">
            <label className="fine">Colour <select value={colourBy} onChange={(e) => setColourBy(e.target.value as ColourBy)}>{COLOUR_BY.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}</select></label>
            <label className="fine"><input type="checkbox" checked={deflected} onChange={(e) => setDeflected(e.target.checked)} /> Deflected shape</label>
          </div>
          <Sa3dViewer model={ex.model} res={res} sel={sel} onSelect={setSel} colourBy={colourBy} deflected={deflected} />
          <p className="fine">Drag to turn the model (one finger on a phone), pinch or scroll to zoom, and click or tap a member to see its forces.</p>
          {sel && res.members[sel] && <MemberCard id={sel} m={res.members[sel]} onClose={() => setSel(null)} />}
          <p className="fine">{ex.model.nodes.length} nodes, {ex.model.members.length} members, {res.free} unknowns; band {res.band.used} wide after renumbering ({res.band.given} as entered); solved in {res.ms} ms.{res.auto.length ? ` ${res.auto.length} rotations at truss joints held automatically.` : ""}</p>
          <div className="sa-res-grid">
            <div className="tb-table">
              <h3 className="sa-h3">Reactions</h3>
              <table><thead><tr><th>Node</th><th>Fx</th><th>Fy</th><th>Fz (kN)</th><th>Mx</th><th>My</th><th>Mz (kN·m)</th></tr></thead>
                <tbody>{Object.entries(res.reactions).map(([id, r]) => <tr key={id}><td>{id}</td><td>{f(kN(r.Fx))}</td><td>{f(kN(r.Fy))}</td><td>{f(kN(r.Fz))}</td><td>{f(kNm(r.Mx))}</td><td>{f(kNm(r.My))}</td><td>{f(kNm(r.Mz))}</td></tr>)}</tbody></table>
            </div>
            <div className="tb-table">
              <h3 className="sa-h3">Largest node movements</h3>
              <table><thead><tr><th>Node</th><th>ux</th><th>uy</th><th>uz (mm)</th><th>Twist rx (mrad)</th></tr></thead>
                <tbody>{top.map(({ id, d }) => <tr key={id}><td>{id}</td><td>{f(d.ux, 3)}</td><td>{f(d.uy, 3)}</td><td>{f(d.uz, 3)}</td><td>{f(d.rx * 1000, 3)}</td></tr>)}</tbody></table>
            </div>
          </div>
          <div className="tb-table">
            <h3 className="sa-h3">Members, largest values</h3>
            <table><thead><tr><th>Member</th><th>N (kN)</th><th>Vy</th><th>Vz (kN)</th><th>Torsion T</th><th>My</th><th>Mz (kN·m)</th></tr></thead>
              <tbody>{Object.entries(res.members).slice(0, 40).map(([id, m]) => <tr key={id} className={sel === id ? "on" : ""} onClick={() => setSel(id)}><td>{id}</td><td>{f(kN(big(m.max.N)))}</td><td>{f(kN(big(m.max.Vy)))}</td><td>{f(kN(big(m.max.Vz)))}</td><td>{f(kNm(big(m.max.T)))}</td><td>{f(kNm(big(m.max.My)))}</td><td>{f(kNm(big(m.max.Mz)))}</td></tr>)}</tbody></table>
            {Object.keys(res.members).length > 40 && <p className="fine">First 40 of {Object.keys(res.members).length} members shown.</p>}
            <p className="fine">N is tension positive. My and Mz are moments about the member&apos;s own y and z axes: for a beam, Mz is the usual vertical bending (sagging positive) and My is sideways bending. Each value is the one with the largest size along the member.</p>
          </div>
        </>
      )}
    </details>
  );
}

function MemberCard({ id, m, onClose }: { id: string; m: Sa3MemberForces; onClose: () => void }) {
  const e = m.end, ax = (v: number[]) => `(${v.map((c) => f(c, 3)).join(", ")})`;
  const rows: [string, number, number, (v: number) => number, string][] = [
    ["Axial N, tension +", -e[0], e[6], kN, "kN"], ["Shear Vy", -e[1], e[7], kN, "kN"], ["Shear Vz", -e[2], e[8], kN, "kN"],
    ["Torsion T", -e[3], e[9], kNm, "kN·m"], ["Moment My", -e[4], e[10], kNm, "kN·m"], ["Moment Mz", -e[5], e[11], kNm, "kN·m"],
  ];
  return (
    <div className="tb-table sa-3d-card">
      <h3 className="sa-h3">Member {id} <button type="button" className="chip" onClick={onClose}>Close</button></h3>
      <p className="fine">Length {f(m.L / 1000, 3)} m. Local x {ax(m.axes[0])}, y {ax(m.axes[1])}, z {ax(m.axes[2])} in global X, Y, Z.</p>
      <table><thead><tr><th>Internal force</th><th>At end a</th><th>At end b</th><th>Smallest</th><th>Largest</th></tr></thead>
        <tbody>{rows.map(([name, a, b, u, unit], i) => {
          const k = (["N", "Vy", "Vz", "T", "My", "Mz"] as const)[i];
          return <tr key={name}><td>{name} ({unit})</td><td>{f(u(a))}</td><td>{f(u(b))}</td><td>{f(u(m.max[k][0]))}</td><td>{f(u(m.max[k][1]))}</td></tr>;
        })}</tbody></table>
      <p className="fine">Values are the forces on the cut face looking from end a towards end b, as in the table below.</p>
    </div>
  );
}
