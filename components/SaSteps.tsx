"use client";
// v2.17.0 (SA-04): the stiffness method worked step by step for the model on the Structural Analysis page.
// KaTeX is loaded only when this panel opens, so the page itself stays light; once loaded it is cached for offline use.
import { useEffect, useMemo, useState } from "react";
import { analyse, type SaModel, type SaOk } from "@/lib/sa";

type Katex = { renderToString: (tex: string, o?: object) => string };

// Display units: kN, m, kN·m, rad. Engine DOF scale f (trans 1, rot 1e-3) turns N/mm, N, N·mm into kN/m, kN, kN·m:
//   K_ij·f_i·f_j,  F_i·f_i/1000,  d_i·1e-3/f_i
const fOf = (d: number) => (d % 3 === 2 ? 1e-3 : 1);
const DOFN = ["u_x", "u_y", "\\theta"];

/** A number as TeX, 4 significant figures, ×10ⁿ when very small or large; tiny round-off → 0. */
function nx(x: number, ref = 1) {
  if (!Number.isFinite(x)) return "?";
  if (Math.abs(x) <= 1e-9 * Math.max(Math.abs(ref), 1e-12) || Math.abs(x) < 1e-12) return "0";
  const a = Math.abs(x);
  if (a >= 1e-3 && a < 1e6) return String(Number(x.toPrecision(4)));
  const [m, e] = x.toExponential(3).split("e");
  return `${Number(m)}\\times10^{${Number(e)}}`;
}
const mat = (M: number[][]) => {
  const ref = Math.max(...M.flat().map(Math.abs), 1e-30);
  return `\\begin{bmatrix}${M.map((r) => r.map((v) => nx(v, ref)).join(" & ")).join(" \\\\ ")}\\end{bmatrix}`;
};
const vec = (v: number[]) => mat(v.map((x) => [x]));

function Tex({ k, tex, block }: { k: Katex | null; tex: string; block?: boolean }) {
  if (!k) return <code className="sa-tex-raw">{tex}</code>;
  const html = k.renderToString(tex, { displayMode: !!block, throwOnError: false, output: "html" });
  return block ? <div className="sa-tex" dangerouslySetInnerHTML={{ __html: html }} /> : <span dangerouslySetInnerHTML={{ __html: html }} />;
}

export default function SaSteps({ model, nodeIds }: { model: SaModel; nodeIds: string[] }) {
  const [k, setK] = useState<Katex | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  useEffect(() => { import("katex").then((m) => setK(m.default as Katex)).catch(() => setLoadErr(true)); }, []);
  const r = useMemo(() => analyse(model, { steps: true }), [model]);
  if (!r.ok) return <p className="sa-err">{r.reason}</p>;
  return <Steps r={r} k={k} loadErr={loadErr} model={model} nodeIds={nodeIds} />;
}

function Steps({ r, k, loadErr, model, nodeIds }: { r: SaOk; k: Katex | null; loadErr: boolean; model: SaModel; nodeIds: string[] }) {
  const sys = r.system!, steps = r.steps!;
  const dofLabel = (d: number) => `${d + 1}`;
  const dofName = (d: number) => `${DOFN[d % 3]}^{${nodeIds[Math.floor(d / 3)]}}`;
  // global displacement vector (mm, rad) in DOF order
  const D = new Array(r.dof).fill(0);
  nodeIds.forEach((id, i) => { const u = r.disp[id]; D[3 * i] = u.ux; D[3 * i + 1] = u.uy; D[3 * i + 2] = u.rz; });
  const Ks = (rows: number[], cols: number[]) => rows.map((i) => cols.map((j) => sys.K[i][j] * fOf(i) * fOf(j)));
  const Fs = (rows: number[]) => rows.map((i) => (sys.F[i] * fOf(i)) / 1000);
  const Ds = (rows: number[]) => rows.map((i) => (D[i] * 1e-3) / fOf(i));
  const free = r.free, rigid = r.fixed.filter((d) => !sys.auto.includes(d));
  const small = free.length <= 12;
  const members = new Map(model.members.map((m) => [m.id, m]));
  const memLocal = (dofs: number[]) => dofs.map((d) => ((d % 3) === 2 ? 1e-3 : 1));

  return (
    <div className="sa-steps">
      {loadErr && <p className="fine">The formula renderer couldn't load (offline before it was ever opened?), so formulas show as TeX source.</p>}
      <h3 className="sa-h3">1. Units and degrees of freedom</h3>
      <p>Working units: kN, m, kN·m and radians. Each node has three degrees of freedom: <Tex k={k} tex="u_x" />, <Tex k={k} tex="u_y" /> and the rotation <Tex k={k} tex="\theta" /> (counterclockwise positive).</p>
      <div className="tbl-wrap"><table className="sa-tbl"><thead><tr><th>Node</th><th>u_x</th><th>u_y</th><th>θ</th></tr></thead><tbody>
        {nodeIds.map((id, i) => (
          <tr key={id}><td>{id}</td>{[0, 1, 2].map((j) => {
            const d = 3 * i + j, st = sys.auto.includes(d) ? "held (hinge)" : r.fixed.includes(d) ? "support" : "free";
            return <td key={j}>{dofLabel(d)} <small className={st === "free" ? "" : "sa-muted"}>{st}</small></td>;
          })}</tr>))}
      </tbody></table></div>

      <h3 className="sa-h3">2. Member stiffness</h3>
      <p>In member axes (x along the member from start to end), for a member of length L:</p>
      <Tex k={k} block tex={"k' = \\begin{bmatrix} \\frac{EA}{L} & 0 & 0 & -\\frac{EA}{L} & 0 & 0 \\\\ 0 & \\frac{12EI}{L^3} & \\frac{6EI}{L^2} & 0 & -\\frac{12EI}{L^3} & \\frac{6EI}{L^2} \\\\ 0 & \\frac{6EI}{L^2} & \\frac{4EI}{L} & 0 & -\\frac{6EI}{L^2} & \\frac{2EI}{L} \\\\ -\\frac{EA}{L} & 0 & 0 & \\frac{EA}{L} & 0 & 0 \\\\ 0 & -\\frac{12EI}{L^3} & -\\frac{6EI}{L^2} & 0 & \\frac{12EI}{L^3} & -\\frac{6EI}{L^2} \\\\ 0 & \\frac{6EI}{L^2} & \\frac{2EI}{L} & 0 & -\\frac{6EI}{L^2} & \\frac{4EI}{L} \\end{bmatrix}"} />
      <p>It is turned into global axes with <Tex k={k} tex="c=\cos\alpha,\ s=\sin\alpha" />: <Tex k={k} tex="k = T^{\mathsf T} k' T" />, where each 3×3 block of T is <Tex k={k} tex="\begin{bmatrix} c & s & 0 \\ -s & c & 0 \\ 0 & 0 & 1 \end{bmatrix}" />. A pinned end is removed by static condensation, so its row and column of <Tex k={k} tex="k'" /> become zero.</p>
      {steps.map((s) => {
        const m = members.get(s.id)!, f = memLocal(s.dofs);
        const kl = s.k.map((row, i) => row.map((v, j) => v * f[i] * f[j]));
        const kg = s.kg.map((row, i) => row.map((v, j) => v * f[i] * f[j]));
        const fef = s.fef.map((v, i) => (v * f[i]) / 1000);
        const hasLoad = fef.some((v) => Math.abs(v) > 1e-9);
        return (
          <details key={s.id} className="sa-step" open={steps.length <= 3}>
            <summary><b>{s.id}</b>: {m.a} → {m.b}, L = {nx(s.L / 1000)} m, c = {nx(s.c)}, s = {nx(s.s)}{s.released.length ? `, pinned at ${s.released.map((d) => (d === 2 ? "start" : "end")).join(" and ")}` : ""}</summary>
            <p>EA = {nx((m.E * m.A) / 1000)} kN, EI = {nx((m.E * m.I) / 1e9)} kN·m²</p>
            <Tex k={k} block tex={`k'_{${s.id}} = ${mat(kl)}`} />
            <Tex k={k} block tex={`k_{${s.id}} = T^{\\mathsf T}k'T = ${mat(kg)}`} />
            <p className="fine">Rows and columns are global DOFs {s.dofs.map(dofLabel).join(", ")}. Units: kN/m between translations, kN/rad and kN·m/m across, kN·m/rad between rotations.</p>
            {hasLoad && <>
              <p>Loads on the member are replaced by fixed-end forces (member axes, kN and kN·m); the nodes receive the opposite, turned to global axes:</p>
              <Tex k={k} block tex={`q_{F,${s.id}} = ${vec(fef)}`} />
            </>}
          </details>
        );
      })}

      <h3 className="sa-h3">3. Assemble and solve</h3>
      <p>Each member&apos;s <Tex k={k} tex="k" /> is added into the global stiffness <Tex k={k} tex="K" /> at its DOF numbers, and the joint loads plus the members&apos; equivalent loads make up <Tex k={k} tex="F" />. Splitting into free (f) and supported (s) DOFs:</p>
      <Tex k={k} block tex={"K_{ff}\\,d_f = F_f - K_{fs}\\,d_s,\\qquad d_s = 0"} />
      <p className="fine">Free DOFs: {free.map(dofLabel).join(", ") || "none"}{free.length ? <> (<Tex k={k} tex={free.map(dofName).join(",\\ ")} />)</> : null}.</p>
      {small ? (
        <Tex k={k} block tex={`${mat(Ks(free, free))}\\,d_f = ${vec(Fs(free))}`} />
      ) : <p className="fine">K_ff is {free.length}×{free.length}, too big to print here; the vectors follow.</p>}
      <p>Solved by Cholesky factorisation (<Tex k={k} tex="K_{ff} = LL^{\mathsf T}" />), displacements in m and rad:</p>
      <Tex k={k} block tex={`d_f = ${vec(Ds(free))}`} />

      <h3 className="sa-h3">4. Reactions</h3>
      <Tex k={k} block tex={"R_s = K_{sf}\\,d_f - F_s"} />
      {rigid.length ? <Tex k={k} block tex={`R_s = ${vec(rigid.map((d) => (r.reactions[nodeIds[Math.floor(d / 3)]] ? [r.reactions[nodeIds[Math.floor(d / 3)]].Rx, r.reactions[nodeIds[Math.floor(d / 3)]].Ry, r.reactions[nodeIds[Math.floor(d / 3)]].Mz][d % 3] * fOf(d) / 1000 : 0)))}\\quad(${rigid.map(dofName).join(",\\ ")})`} /> : <p>No rigid supports.</p>}

      <h3 className="sa-h3">5. Member end forces</h3>
      <p>For each member, the end displacements in member axes <Tex k={k} tex="d' = T\,d" /> give the end forces <Tex k={k} tex="q = k'd' + q_F" /> (on the member, member axes: N, V in kN, M in kN·m; start then end).</p>
      {steps.map((s) => {
        const e = r.members[s.id].end, f = memLocal(s.dofs);
        return <Tex key={s.id} k={k} block tex={`q_{${s.id}} = ${vec(e.map((v, i) => (v * f[i]) / 1000))}`} />;
      })}
      <p className="fine">Check: the loads and reactions balance to within {nx(Math.hypot(r.residual[0], r.residual[1]) / 1000)} kN and {nx(Math.abs(r.residual[2]) / 1e6)} kN·m.</p>
    </div>
  );
}
