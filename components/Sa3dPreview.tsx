"use client";
// v3.0.0 (SA-15): preview of the 3D frame engine on the Structural Analysis page. Built-in models only; a 3D
// editor and a rotating viewer come later (SA-16). Everything runs in the browser.
import { useMemo, useState } from "react";
import { analyse3, type Sa3Model, type Sa3Ok } from "@/lib/sa";
import { EXAMPLES_3D } from "@/lib/sa/examples3d";

const f = (x: number, d = 2) => (Number.isFinite(x) ? (Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toFixed(d) : "–");
const kN = (v: number) => v / 1000, kNm = (v: number) => v / 1e6;
const big = (p: [number, number]) => (Math.abs(p[0]) > Math.abs(p[1]) ? p[0] : p[1]);

function Iso({ model, res, w = 420, h = 300 }: { model: Sa3Model; res: Sa3Ok; w?: number; h?: number }) {
  const c = Math.cos(Math.PI / 6), s = 0.5;
  const pr = (x: number, y: number, z: number) => [c * (x - z), y - s * (x + z)];
  const pts = model.nodes.map((n) => pr(n.x, n.y, n.z)), xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 1);
  const dmax = Math.max(1e-9, ...Object.values(res.disp).map((d) => Math.hypot(d.ux, d.uy, d.uz))), amp = (0.08 * span) / dmax;
  const sc = Math.min((w - 30) / (Math.max(...xs) - Math.min(...xs) + 0.2 * span), (h - 30) / (Math.max(...ys) - Math.min(...ys) + 0.2 * span));
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  const P = (x: number, y: number, z: number) => { const [u, v] = pr(x, y, z); return [w / 2 + (u - cx) * sc, h / 2 - (v - cy) * sc]; };
  const nd = new Map(model.nodes.map((n) => [n.id, n]));
  const at = (id: string, k: number) => { const n = nd.get(id)!, d = res.disp[id]; return P(n.x + k * amp * d.ux, n.y + k * amp * d.uy, n.z + k * amp * d.uz); };
  return (
    <svg className="sa-buckle" viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label="3D model, isometric view, with the deflected shape">
      {model.members.map((m) => { const [a, b] = [at(m.a, 0), at(m.b, 0)]; return <line key={m.id} className="sa-buckle-frame" x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />; })}
      {model.members.map((m) => { const [a, b] = [at(m.a, 1), at(m.b, 1)]; return <line key={`d${m.id}`} className="sa-buckle-mode" x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />; })}
      <text x={8} y={h - 8} className="sa-pm-lbl">Isometric view; deflections drawn ×{f(amp, amp < 10 ? 1 : 0)}</text>
    </svg>
  );
}

export default function Sa3dPreview() {
  const [key, setKey] = useState(EXAMPLES_3D[0].key), [open, setOpen] = useState(false);
  const ex = EXAMPLES_3D.find((e) => e.key === key)!;
  const res = useMemo(() => (open ? analyse3(ex.model) : null), [ex, open]);
  const top = res?.ok ? Object.entries(res.disp).map(([id, d]) => ({ id, d, t: Math.hypot(d.ux, d.uy, d.uz) })).sort((p, q) => q.t - p.t).slice(0, 8) : [];
  return (
    <details className="panel sa-3d" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary className="sa-h3">3D frames (preview)</summary>
      <p className="fine">The 3D engine: six movements at every node, bending about both axes, torsion and truss bars, solved with a banded matrix. Pick a built-in model; drawing and editing your own 3D models comes in a later version.</p>
      <label className="fine">Model <select value={key} onChange={(e) => setKey(e.target.value)}>{EXAMPLES_3D.map((e) => <option key={e.key} value={e.key}>{e.name}</option>)}</select></label>
      <p className="fine">{ex.note}</p>
      {res && !res.ok && <p className="err">{res.reason}</p>}
      {res?.ok && (
        <>
          <Iso model={ex.model} res={res} />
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
              <tbody>{Object.entries(res.members).slice(0, 40).map(([id, m]) => <tr key={id}><td>{id}</td><td>{f(kN(big(m.max.N)))}</td><td>{f(kN(big(m.max.Vy)))}</td><td>{f(kN(big(m.max.Vz)))}</td><td>{f(kNm(big(m.max.T)))}</td><td>{f(kNm(big(m.max.My)))}</td><td>{f(kNm(big(m.max.Mz)))}</td></tr>)}</tbody></table>
            {Object.keys(res.members).length > 40 && <p className="fine">First 40 of {Object.keys(res.members).length} members shown.</p>}
            <p className="fine">N is tension positive. My and Mz are moments about the member&apos;s own y and z axes: for a beam, Mz is the usual vertical bending (sagging positive) and My is sideways bending. Each value is the one with the largest size along the member.</p>
          </div>
        </>
      )}
    </details>
  );
}
