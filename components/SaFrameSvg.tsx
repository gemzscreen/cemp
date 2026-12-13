"use client";
// v2.20.0 (SA-07): the frame drawing, split out of FrameAnalyzer so the printed calculation sheet can draw the model
// and each diagram on its own. Same drawing as v2.16.0-v2.19.0: model, deflected shape, N, V, M, or an envelope.
import { useMemo } from "react";
import type { SaOk } from "@/lib/sa";
import type { Env, LoadCase } from "@/lib/sa/combos";
import type { SupportKind, UModel } from "@/lib/sa/ui";

export type View = "model" | "defl" | "N" | "V" | "M";
type Sel = { kind: "node" | "member"; id: string } | null;

const W = 800, PAD = 78;
const f = (x: number, d = 2) => (Number.isFinite(x) ? (Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toFixed(d) : "–");
const kN = (n: number) => n / 1000, kNm = (n: number) => n / 1e6;

function Arrow({ x1, y1, x2, y2, cls }: { x1: number; y1: number; x2: number; y2: number; cls: string }) {
  const a = Math.atan2(y2 - y1, x2 - x1), h = 8;
  return (
    <g className={cls}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} />
      <path d={`M${x2},${y2} L${x2 - h * Math.cos(a - 0.4)},${y2 - h * Math.sin(a - 0.4)} L${x2 - h * Math.cos(a + 0.4)},${y2 - h * Math.sin(a + 0.4)} Z`} />
    </g>
  );
}

export default function FrameSvg({ model, ok, env, view, only = null, cases, sel = null, setSel, caption }: {
  model: UModel; ok: SaOk | null; env: Env | null; view: View; only?: LoadCase | null; cases: Set<LoadCase>;
  sel?: Sel; setSel?: (s: Sel) => void; caption?: (note: string) => string;
}) {
  const shownView = view;
  const pick = (s: Sel) => setSel?.(s);
  // ---- geometry: model metres → screen px (y up in the model, down on screen) ----
  const geo = useMemo(() => {
    const xs = model.nodes.map((n) => n.x), ys = model.nodes.map((n) => n.y);
    const minx = Math.min(...xs, 0), maxx = Math.max(...xs, 1), miny = Math.min(...ys, 0), maxy = Math.max(...ys, 0);
    const dx = Math.max(maxx - minx, 1e-6), dy = maxy - miny;
    const sc = Math.min((W - 2 * PAD) / dx, dy > 1e-6 ? 380 / dy : Infinity);
    const H = Math.max(260, dy * sc + 2 * PAD);
    const ox = (W - dx * sc) / 2 - minx * sc;
    return { sc, H, X: (x: number) => ox + x * sc, Y: (y: number) => H / 2 + ((maxy + miny) / 2 - y) * sc };
  }, [model.nodes]);
  const nodeAt = (id: string) => model.nodes.find((n) => n.id === id);

  // ---- drawing helpers ----
  const memberGeom = (id: string) => {
    const b = model.members.find((x) => x.id === id); if (!b) return null;
    const A = nodeAt(b.a), B = nodeAt(b.b); if (!A || !B) return null;
    const L = Math.hypot(B.x - A.x, B.y - A.y); if (L < 1e-9) return null;
    const c = (B.x - A.x) / L, s = (B.y - A.y) / L;
    return { A, B, L, c, s };
  };
  // screen point at distance x (m) along a member, offset d px towards its local +y
  const along = (g: NonNullable<ReturnType<typeof memberGeom>>, x: number, d = 0) => ({
    X: geo.X(g.A.x + g.c * x) - g.s * d, Y: geo.Y(g.A.y + g.s * x) - g.c * d,
  });

  const diagramScale = useMemo(() => {
    if (!ok) return 1;
    let mx = 0;
    if (env) for (const e of Object.values(env.members)) {
      const arr = shownView === "N" ? [...e.Nmax, ...e.Nmin] : shownView === "V" ? [...e.Vmax, ...e.Vmin] : [...e.Mmax, ...e.Mmin];
      for (const v of arr) mx = Math.max(mx, Math.abs(v));
    }
    else for (const r of Object.values(ok.members)) {
      const arr = shownView === "N" ? r.diagram.N : shownView === "V" ? r.diagram.V : r.diagram.M;
      for (const v of arr) mx = Math.max(mx, Math.abs(v));
    }
    // below 0.001 kN or 0.001 kN·m everywhere is round-off (a truss bar's moment): draw nothing
    return mx > (shownView === "M" ? 1000 : 1) ? 60 / mx : 0;
  }, [ok, env, shownView]);
  const deflScale = useMemo(() => {
    if (!ok) return 0;
    let mx = 0;
    for (const r of Object.values(ok.members)) mx = Math.max(mx, Math.abs(r.diagram.max.v[0]), Math.abs(r.diagram.max.v[1]));
    for (const d of Object.values(ok.disp)) mx = Math.max(mx, Math.abs(d.ux), Math.abs(d.uy));
    return mx > 1e-6 ? 45 / (mx * geo.sc / 1000) : 0; // px of the largest movement / (px per mm)
  }, [ok, geo.sc]);

  const supportGlyph = (id: string, kind: SupportKind) => {
    const n = nodeAt(id); if (!n) return null;
    const x = geo.X(n.x), y = geo.Y(n.y);
    if (kind === "fixed") return (
      <g key={`s${id}`} className="sa-sup"><rect x={x - 16} y={y + 1} width={32} height={9} className="hatch" /><line x1={x - 18} y1={y + 1} x2={x + 18} y2={y + 1} /></g>
    );
    if (kind === "rollerX") return (
      <g key={`s${id}`} className="sa-sup"><path d={`M${x},${y} L${x - 15},${y - 9} L${x - 15},${y + 9} Z`} /><line x1={x - 22} y1={y - 12} x2={x - 22} y2={y + 12} /></g>
    );
    return (
      <g key={`s${id}`} className="sa-sup">
        <path d={`M${x},${y} L${x - 10},${y + 15} L${x + 10},${y + 15} Z`} />
        {kind === "rollerY" ? <line x1={x - 13} y1={y + 21} x2={x + 13} y2={y + 21} /> : <line x1={x - 14} y1={y + 16} x2={x + 14} y2={y + 16} />}
      </g>
    );
  };

  const loadGlyphs = () => {
    const out: React.ReactNode[] = [];
        const tag = (lc?: LoadCase) => (cases.size > 1 || (lc ?? "D") !== "D" ? ` ${lc ?? "D"}` : "");
    for (const l of model.loads) {
      if (only && (l.lc ?? "D") !== only) continue;
      const n = nodeAt(l.node); if (!n) continue;
      const x = geo.X(n.x), y = geo.Y(n.y), F = Math.hypot(l.Fx, l.Fy);
      if (F > 0) {
        const ux = l.Fx / F, uy = -l.Fy / F; // screen direction
        out.push(<g key={l.key}><Arrow x1={x - ux * 46} y1={y - uy * 46} x2={x - ux * 4} y2={y - uy * 4} cls="sa-load" />
          <text className="sa-lt" x={x - ux * 52} y={y - uy * 52 - 3} textAnchor="middle">{f(F, 1)} kN{tag(l.lc)}</text></g>);
      }
      if (l.Mz) {
        const r = 18, ccw = l.Mz > 0;
        out.push(<g key={l.key + "m"} className="sa-load"><path fill="none" d={`M${x + r},${y} A${r},${r} 0 1 ${ccw ? 0 : 1} ${x},${y - r}`} />
          <Arrow x1={x + (ccw ? 4 : -4)} y1={y - r} x2={x} y2={y - r} cls="sa-load" />
          <text className="sa-lt" x={x + r + 4} y={y - r} >{f(Math.abs(l.Mz), 1)} kN·m{tag(l.lc)}</text></g>);
      }
    }
    for (const l of model.mloads) {
      if (only && (l.lc ?? "D") !== only) continue;
      const g = memberGeom(l.member); if (!g) continue;
      const dirv = (sign: number): [number, number] => { // unit vector of the load in screen axes
        switch (l.dir) { case "gY": return [0, -sign]; case "gX": return [sign, 0]; case "ly": return [-g.s * sign, -g.c * sign]; default: return [g.c * sign, -g.s * sign]; }
      };
      if (l.kind === "point") {
        if (!l.P) continue;
        const p = along(g, Math.min(Math.max(l.at, 0), g.L)), [ux, uy] = dirv(Math.sign(l.P));
        out.push(<g key={l.key}><Arrow x1={p.X - ux * 46} y1={p.Y - uy * 46} x2={p.X - ux * 3} y2={p.Y - uy * 3} cls="sa-load" />
          <text className="sa-lt" x={p.X - ux * 52} y={p.Y - uy * 52 - 3} textAnchor="middle">{f(Math.abs(l.P), 1)} kN{tag(l.lc)}</text></g>);
        continue;
      }
      const a = Math.max(0, l.from), b = Math.min(g.L, l.to ?? g.L), wm = Math.max(Math.abs(l.w1), Math.abs(l.w2));
      if (!(b > a) || wm === 0) continue;
      const nA = Math.max(2, Math.round(((b - a) / g.L) * 9) + 1), tips: string[] = [];
      const arrows: React.ReactNode[] = [];
      for (let i = 0; i < nA; i++) {
        const xx = a + ((b - a) * i) / (nA - 1), w = l.w1 + ((l.w2 - l.w1) * (xx - a)) / (b - a);
        const len = 8 + (26 * Math.abs(w)) / wm, p = along(g, xx), [ux, uy] = dirv(Math.sign(w) || 1);
        tips.push(`${p.X - ux * len},${p.Y - uy * len}`);
        if (Math.abs(w) > 1e-9) arrows.push(<Arrow key={i} x1={p.X - ux * len} y1={p.Y - uy * len} x2={p.X - ux * 3} y2={p.Y - uy * 3} cls="sa-load thin" />);
      }
      const mid = along(g, (a + b) / 2), [ux, uy] = dirv(Math.sign(l.w1 || l.w2) || 1);
      out.push(<g key={l.key}>{arrows}<polyline className="sa-load-line" points={tips.join(" ")} />
        <text className="sa-lt" x={mid.X - ux * 44} y={mid.Y - uy * 44} textAnchor="middle">{(l.w1 === l.w2 ? `${f(Math.abs(l.w1), 1)} kN/m` : `${f(l.w1, 1)} → ${f(l.w2, 1)} kN/m`) + tag(l.lc)}</text></g>);
    }
    return out;
  };

  const diagramGlyphs = () => {
    if (!ok || !["N", "V", "M"].includes(shownView)) return null;
    const out: React.ReactNode[] = [];
    for (const b of model.members) {
      const g = memberGeom(b.id), r = ok.members[b.id]; if (!g || !r) continue;
      if (!diagramScale) continue;
      const sg = shownView === "M" ? -1 : 1;
      const e = env?.members[b.id];
      if (e) { // envelope: the max and the min curve, each filled to the member line
        const a0 = along(g, 0), b0 = along(g, g.L);
        const curves = shownView === "N" ? [e.Nmax, e.Nmin] : shownView === "V" ? [e.Vmax, e.Vmin] : [e.Mmax, e.Mmin];
        curves.forEach((vals, ci) => {
          const pts = e.x.map((x, i) => along(g, x / 1000, sg * vals[i] * diagramScale));
          out.push(<polygon key={`${b.id}e${ci}`} className={`sa-dg ${shownView} env${ci}`} points={[`${a0.X},${a0.Y}`, ...pts.map((p) => `${p.X},${p.Y}`), `${b0.X},${b0.Y}`].join(" ")} />);
          const i = ci === 0 ? vals.indexOf(Math.max(...vals)) : vals.indexOf(Math.min(...vals)), v = vals[i];
          if (Math.abs(v) * diagramScale < 6) return;
          const p = along(g, e.x[i] / 1000, sg * v * diagramScale + Math.sign(sg * v) * 12);
          out.push(<text key={`${b.id}et${ci}`} className="sa-dt" x={p.X} y={p.Y + 4} textAnchor="middle">{shownView === "M" ? f(kNm(v), 1) : f(kN(v), 1)}</text>);
        });
        continue;
      }
      const dg = r.diagram, vals = shownView === "N" ? dg.N : shownView === "V" ? dg.V : dg.M;
      const sign = shownView === "M" ? -1 : 1; // moment drawn on the tension side
      const pts = dg.x.map((x, i) => along(g, x / 1000, sign * vals[i] * diagramScale));
      const a0 = along(g, 0), b0 = along(g, g.L);
      const poly = [`${a0.X},${a0.Y}`, ...pts.map((p) => `${p.X},${p.Y}`), `${b0.X},${b0.Y}`].join(" ");
      out.push(<polygon key={b.id} className={`sa-dg ${shownView}`} points={poly} />);
      // label the largest values on this member
      const idx = [vals.indexOf(Math.max(...vals)), vals.indexOf(Math.min(...vals))];
      [...new Set(idx)].forEach((i, k) => {
        const v = vals[i]; if (Math.abs(v) * diagramScale < 6) return;
        const p = along(g, dg.x[i] / 1000, sign * v * diagramScale + Math.sign(sign * v) * 12);
        out.push(<text key={`${b.id}t${k}`} className="sa-dt" x={p.X} y={p.Y + 4} textAnchor="middle">{shownView === "M" ? f(kNm(v), 1) : f(kN(v), 1)}</text>);
      });
    }
    return out;
  };

  const deflGlyphs = () => {
    if (!ok || shownView !== "defl" || env) return null;
    return model.members.map((b) => {
      const g = memberGeom(b.id), r = ok.members[b.id]; if (!g || !r) return null;
      const da = ok.disp[b.a], db = ok.disp[b.b];
      const pts = r.diagram.x.map((xmm, i) => {
        const t = xmm / (g.L * 1000);
        const ua = da.ux * g.c + da.uy * g.s, ub = db.ux * g.c + db.uy * g.s; // axial end movement, mm
        const u = ua + (ub - ua) * t, v = r.diagram.v[i];
        const dxm = (u * g.c - v * g.s) * deflScale / 1000, dym = (u * g.s + v * g.c) * deflScale / 1000;
        return `${geo.X(g.A.x + g.c * xmm / 1000 + dxm)},${geo.Y(g.A.y + g.s * xmm / 1000 + dym)}`;
      });
      return <polyline key={b.id} className="sa-defl" points={pts.join(" ")} />;
    });
  };
  const viewNote = (shownView === "M" ? "Bending moment, drawn on the tension side (kN·m)"
    : shownView === "V" ? "Shear force (kN)" : shownView === "N" ? "Axial force, tension positive (kN)"
    : shownView === "defl" ? (deflScale ? `Deflected shape, magnified ×${f(deflScale, 0)}` : "Nothing moves") : "Model");
  const zeroNote = ["N", "V", "M"].includes(shownView) && !diagramScale ? " · zero in every member" : "";
  const note = viewNote + zeroNote;

  return (
    <>
        <svg viewBox={`0 0 ${W} ${geo.H}`} role="img" aria-label={viewNote}>
          <defs><pattern id="sa-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" /></pattern></defs>
          {diagramGlyphs()}
          {model.members.map((b) => {
            const g = memberGeom(b.id); if (!g) return null;
            const a = along(g, 0), z = along(g, g.L), on = sel?.kind === "member" && sel.id === b.id;
            const mid = along(g, g.L / 2, 13);
            const hinge = (x: number) => { const p = along(g, x); return <circle cx={p.X} cy={p.Y} r={4.5} className="sa-hinge" />; };
            return (
              <g key={b.id} onClick={() => pick({ kind: "member", id: b.id })} className={`sa-mem${on ? " on" : ""}${shownView === "defl" ? " ghost" : ""}`}>
                <line x1={a.X} y1={a.Y} x2={z.X} y2={z.Y} />
                <line x1={a.X} y1={a.Y} x2={z.X} y2={z.Y} className="hit" />
                {b.ra && hinge(Math.min(0.12 * g.L, 14 / geo.sc))}
                {b.rb && hinge(g.L - Math.min(0.12 * g.L, 14 / geo.sc))}
                {shownView === "model" && <text className="sa-mt" x={mid.X} y={mid.Y + 4} textAnchor="middle">{b.id}</text>}
              </g>
            );
          })}
          {deflGlyphs()}
          {model.supports.map((s) => supportGlyph(s.node, s.kind))}
          {shownView === "model" && loadGlyphs()}
          {model.nodes.map((n) => {
            const on = sel?.kind === "node" && sel.id === n.id;
            return (
              <g key={n.id} onClick={() => pick({ kind: "node", id: n.id })} className={`sa-node${on ? " on" : ""}`}>
                <circle cx={geo.X(n.x)} cy={geo.Y(n.y)} r={on ? 6 : 4.5} />
                <circle cx={geo.X(n.x)} cy={geo.Y(n.y)} r={14} className="hit" />
                <text x={geo.X(n.x) + 8} y={geo.Y(n.y) - 8}>{n.id}</text>
              </g>
            );
          })}
        </svg>
      {caption && <div className="tb-hint">{caption(note)}</div>}
    </>
  );
}
