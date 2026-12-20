"use client";
// v3.24.0 (SA-35): NSCP 2015 Section 207 wind forces on the walls of a 3D building frame (lib/sa/wind3d.ts), put in
// as load case W.
import { useMemo } from "react";
import type { Sa3Model } from "@/lib/sa/frame3d";
import { EXPOSURE, wind3, withWind3, withoutWind3, type Exposure, type Wind3Ui, type WindDir } from "@/lib/sa/wind3d";

const f = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : "–");

export default function Sa3dWind({ model, edit, say, ui, setUi }: { model: Sa3Model; edit: (fn: (m: Sa3Model) => Sa3Model) => void; say: (msg: string) => void; ui: Wind3Ui; setUi: (u: Wind3Ui) => void }) {
  const { o, dir } = ui;
  const set = (p: Partial<Wind3Ui["o"]>) => setUi({ ...ui, o: { ...o, ...p } });
  const clean = useMemo(() => withoutWind3(model), [model]);
  const res = useMemo(() => (ui.open ? wind3(clean, o, dir) : null), [ui.open, clean, o, dir]);
  const mine = model.loads.filter((l) => l.src === "wind"), others = model.loads.filter((l) => (l.lc ?? "D") === "W" && l.src !== "wind").length + (model.memberLoads ?? []).filter((l) => (l.lc ?? "D") === "W").length;
  const applied = !!res?.ok && mine.length === res.loads.length && res.loads.every((l) => mine.some((x) => x.node === l.node && Math.abs((x.Fx ?? 0) - (l.Fx ?? 0)) < 1e-6 && Math.abs((x.Fz ?? 0) - (l.Fz ?? 0)) < 1e-6));
  return (
    <div className="sa3-seis">
      <label className="sa-sw"><input type="checkbox" checked={ui.open} onChange={(e) => setUi({ ...ui, open: e.target.checked })} /> Work out the wind forces on the walls (NSCP 2015 Sec. 207B, directional procedure)</label>
      {ui.open && (<>
        <div className="sa-modal-row">
          <label className="sa-pair">Basic wind speed V (km/h, Figure 207A.5-1) <input className="sa-num" type="number" min={0} step={5} value={o.V || ""} onChange={(e) => set({ V: Math.max(0, +e.target.value || 0) })} /></label>
          <label className="sa-pair">Exposure (207A.7) <select value={o.exposure} onChange={(e) => set({ exposure: e.target.value as Exposure })}>{(Object.keys(EXPOSURE) as Exposure[]).map((k) => <option key={k} value={k}>{EXPOSURE[k].label}</option>)}</select></label>
          <label className="sa-pair">Kzt (207A.8) <input className="sa-num" type="number" min={1} step={0.05} value={o.Kzt} onChange={(e) => set({ Kzt: Math.max(1, +e.target.value || 1) })} /></label>
          <label className="sa-pair">Direction <select value={dir} onChange={(e) => setUi({ ...ui, dir: e.target.value as WindDir })}><option value="X">Along X</option><option value="Z">Along Z</option></select></label>
        </div>
        {res && !res.ok && <p className="err">{res.reason}</p>}
        {res?.ok && (<>
          <ul className="sa-steel-steps">
            <li>V = {f(o.V, 0)} km/h = {f(o.V / 3.6, 2)} m/s; Kd = {f(o.Kd, 2)} (Table 207A.6-1); Kzt = {f(o.Kzt, 2)}; G = {f(o.G, 2)}, rigid building (207A.9.1); exposure {o.exposure}: α = {EXPOSURE[o.exposure].alpha}, zg = {EXPOSURE[o.exposure].zg} m (Table 207A.9-1).</li>
            <li>Mean roof height h = {f(res.h, 2)} m; width across the wind B = {f(res.B, 2)} m; length along it L = {f(res.L, 2)} m; L/B = {f(res.LB, 3)}.</li>
            <li>Kz = 2.01(z/zg)^(2/α), z ≥ 4.6 m (Table 207B.3-1); qz = 0.613 Kz Kzt Kd V² (eq. 207B.3-1). At h: Kh = {f(res.Kh, 3)}, qh = {f(res.qh, 3)} kPa.</li>
            <li>Windward wall Cp = 0.8 with qz; leeward wall Cp = {f(res.cpl, 3)} with qh (Figure 207B.4-1), so p,leeward = G·|Cp|·qh = {f(res.pl, 3)} kPa over the whole height. Internal pressure acts on both walls and cancels in the net force.</li>
            <li>Each level takes the walls from halfway down to halfway up; force = B ∫ (0.8 G qz + G|Cp| qh) dz. The bottom strip, {f(res.base, 2)} kN, goes straight into the supports. Total on the walls {f(res.total, 2)} kN; minimum 0.77 kPa × B × h = {f(res.minimum, 2)} kN (207B.4.7){res.scale > 1 ? `, so the forces are raised by ${f(res.scale, 3)}` : ""}.</li>
          </ul>
          <div className="tb-table"><table>
            <thead><tr><th>Level z (m)</th><th>Strip (m)</th><th>Kz</th><th>qz (kPa)</th><th>Windward p (kPa)</th><th>Force F{dir.toLowerCase()} (kN)</th><th>Nodes</th></tr></thead>
            <tbody>{res.levels.map((l) => <tr key={l.y}><td>{f(l.z, 2)}</td><td>{f(l.from, 2)} to {f(l.to, 2)}</td><td>{f(l.Kz, 3)}</td><td>{f(l.qz, 3)}</td><td>{f(l.pw, 3)}</td><td>{f(l.F, 2)}</td><td>{l.nodes.length}</td></tr>)}</tbody>
          </table></div>
          {res.notes.map((t) => <p key={t} className="fine">{t}</p>)}
          <p className="fine">Walls only: roof pressures (uplift, Figure 207B.4-1 roof zones) are not worked out here, and neither are the wind load cases with eccentricity (Figure 207B.4-8). Each level&apos;s force is shared equally by its nodes. Check V, the exposure, Kd, the tables and the equation numbers against your code copy.</p>
          <div className="sa-modal-row">
            <button type="button" className="chip on" onClick={() => { edit((m) => withWind3(m, res)); say(`Put in ${f(res.total - res.base, 2)} kN of wind along ${dir} as load case W, at ${res.loads.length} nodes (${f(res.base, 2)} kN of the bottom strip goes straight to the supports).`); }}>{applied ? "Put them in again" : "Put these in as load case W"}</button>
            {mine.length > 0 && <button type="button" className="chip" onClick={() => { edit(withoutWind3); say(`Took out the ${mine.length} wind forces the panel put in.`); }}>Take the wind forces out</button>}
            <span className="fine">{others ? `The model has ${others} other wind (W) loads; they stay and add to these. ` : ""}Forces go along +{dir}; the combinations take W reversed too. For the other direction, work it out along {dir === "X" ? "Z" : "X"} and check it separately.</span>
          </div>
        </>)}
      </>)}
    </div>
  );
}
