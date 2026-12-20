// v3.24.0 (SA-35): NSCP 2015 Section 207 wind forces on a 3D building (lib/sa/wind3d.ts).
// npx tsx scripts/sa-3d-wind-check.ts must print ALL PASS. Part 6 needs LibreOffice (soffice).
// 1. Kz against the published table (ASCE 7-10 Table 27.3-1, which NSCP Table 207B.3-1 follows), metres for feet.
// 2. qz = 0.613 Kz Kzt Kd V² by hand; leeward Cp by L/B.
// 3. A 12 × 5 m, two-storey grid frame: the level forces plus the strip into the supports equal B ∫ (0.8Gqz + G|Cp|qh) dz
//    done independently; the loads sum to the forces above the base strip, along X only, in case W, marked as the panel's.
// 4. The minimum 0.77 kPa × B × h raises a low wind; wind along Z uses the other plan width.
// 5. Putting the forces in replaces earlier ones; settings and loads come back through a 3D save.
// 6. The Excel Wind sheet's qz formulas recalculate in LibreOffice to the page's values.
import { execFileSync } from "child_process";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import ExcelJS from "exceljs";
import { analyse3, type Sa3Ok } from "@/lib/sa/frame3d";
import { cases3, combos3 } from "@/lib/sa/design3d";
import { GRID_DEFAULT, gridFrame } from "@/lib/sa/grid3d";
import { Kz, WIND_DEFAULT, cpLeeward, parseWind3Ui, qz, wind3, withWind3, type WindOpts } from "@/lib/sa/wind3d";
import { parse3, stored3 } from "@/lib/sa/store3d";
import { buildSa3Workbook } from "@/lib/sa/xlsx3d";

let fails = 0;
const ok = (c: boolean, msg: string) => { console.log(`${c ? "ok  " : "FAIL"} ${msg}`); if (!c) fails++; };
const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const csv = (l: string) => { const out: string[] = []; let cur = "", q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === "," && !q) { out.push(cur); cur = ""; } else cur += ch; } out.push(cur); return out; };

// 1. Kz table (ft → m: 15 ft 4.572 m, 30 ft 9.144, 60 ft 18.288, 100 ft 30.48)
const table: [string, number, number][] = [["B", 9.144, 0.70], ["B", 18.288, 0.85], ["C", 4.572, 0.85], ["C", 9.144, 0.98], ["C", 18.288, 1.13], ["C", 30.48, 1.26], ["D", 9.144, 1.16], ["D", 30.48, 1.43]];
for (const [e, z, want] of table) ok(Math.abs(Kz(z, e as "B" | "C" | "D") - want) <= 0.011, `1 Kz exposure ${e} at ${z} m: ${Kz(z, e as "B").toFixed(3)} (table ${want})`);
ok(near(Kz(2, "C"), Kz(4.6, "C")) && near(Kz(1000, "C"), 2.01), "1 below 4.6 m Kz is taken at 4.6 m; above zg it stays 2.01");

// 2. qz, Cp
const o: WindOpts = { ...WIND_DEFAULT, V: 240, exposure: "C" };
const hand = 0.613 * 2.01 * (10 / 274.32) ** (2 / 9.5) * 1 * 0.85 * (240 / 3.6) ** 2 / 1000;
ok(near(qz(10, o), hand, 1e-12) && Math.abs(qz(10, o) - 2.318) < 0.002, `2 qz at 10 m, V = 240 km/h, exposure C: ${qz(10, o).toFixed(4)} kPa`);
ok(cpLeeward(0.5) === -0.5 && near(cpLeeward(1.5), -0.4) && near(cpLeeward(2), -0.3) && near(cpLeeward(3), -0.25) && cpLeeward(6) === -0.2, "2 leeward Cp −0.5, −0.3 at L/B = 2, −0.2 at 4 and more, straight lines between");

// 3. grid frame
const m = gridFrame({ ...GRID_DEFAULT, x: [6000, 6000], z: [5000], h: [3500, 3200], windX: 0 });
const w = wind3(m, o, "X");
if (!w.ok) { ok(false, `3 ${w.reason}`); } else {
  ok(near(w.B, 5) && near(w.L, 12) && near(w.h, 6.7) && near(w.cpl, -0.3 + 0.05 * (12 / 5 - 2)), `3 B = 5 m, L = 12 m, h = 6.7 m, L/B = 2.4, leeward Cp = ${w.cpl.toFixed(3)}`);
  const n = 20000, d = w.h / n; let s = 0;
  for (let i = 0; i < n; i++) { const z = (i + 0.5) * d; s += (0.85 * 0.8 * qz(z, o) + 0.85 * Math.abs(w.cpl) * qz(w.h, o)) * d; }
  ok(near(w.total, s * 5, 1e-6), `3 total wall force ${w.total.toFixed(3)} kN = B ∫ p dz (midpoint rule, 20000 parts: ${(s * 5).toFixed(3)} kN)`);
  const sumLoads = w.loads.reduce((a, l) => a + (l.Fx ?? 0), 0) / 1000, sumLev = w.levels.reduce((a, l) => a + l.F, 0);
  ok(near(sumLoads, sumLev, 1e-9) && near(sumLev + w.base, w.total, 1e-9), `3 the node loads add up to the level forces (${sumLev.toFixed(3)} kN) and with the bottom strip (${w.base.toFixed(3)} kN) to the total`);
  ok(w.loads.every((l) => l.lc === "W" && l.src === "wind" && !l.Fz && !l.Fy) && w.levels.length === 2 && w.levels.every((l) => l.nodes.length === 6), "3 forces along X only, case W, the panel's, shared by the 6 nodes at each level");
  ok(near(w.levels[0].from, 1.75) && near(w.levels[0].to, 5.1) && near(w.levels[1].to, 6.7), "3 strips: 1.75 to 5.1 m and 5.1 to 6.7 m (halfway between levels at 3.5 and 6.7 m)");
  const r = analyse3({ ...withWind3(m, w), loads: withWind3(m, w).loads }) as Sa3Ok;
  const bx = Object.values(r.reactions).reduce((a, q) => a + q.Fx, 0) / 1000;
  ok(near(-bx, sumLev, 1e-6), `3 the base reactions take it: ΣRx = ${bx.toFixed(3)} kN`);
  ok(combos3(withWind3(m, w)).some((c) => c.f.W) && cases3(withWind3(m, w)).has("W"), "3 the W combinations pick it up");
}
// 4. minimum and direction
{
  const low = wind3(m, { ...o, V: 60 }, "X");
  ok(low.ok && low.scale > 1 && near(low.total, 0.77 * low.B * low.h, 1e-9), `4 V = 60 km/h is raised to the minimum: total = 0.77 × B × h = ${low.ok ? low.total.toFixed(2) : "–"} kN`);
  const z = wind3(m, o, "Z");
  ok(z.ok && near(z.B, 12) && near(z.L, 5) && z.cpl === -0.5 && z.loads.every((l) => !l.Fx && (l.Fz ?? 0) > 0), "4 along Z: B = 12 m, L/B < 1 so Cp = −0.5, forces along Z");
}
// 5. replace and save
if (w.ok) {
  const once = withWind3(m, w), twice = withWind3(once, w);
  ok(twice.loads.filter((l) => l.src === "wind").length === w.loads.length, "5 putting them in twice replaces, not adds");
  const back = parse3(JSON.parse(JSON.stringify(stored3({ ...once, wind: { open: true, o: { ...o, exposure: "D", Kzt: 1.2 }, dir: "Z" } }))))!;
  ok(back.loads.filter((l) => l.src === "wind").length === w.loads.length && back.wind?.dir === "Z" && back.wind.o.exposure === "D" && back.wind.o.Kzt === 1.2, "5 the forces and the panel settings come back through a 3D save");
  ok(parseWind3Ui({ o: { V: -4, exposure: "Q", Kzt: 9 } }).o.V === 0 && parseWind3Ui({ o: { exposure: "Q" } }).o.exposure === "C" && parseWind3Ui({ o: { Kzt: 9 } }).o.Kzt === 3, "5 bad settings are kept in range");
}
// 6. workbook
async function book() {
  if (!w.ok) return;
  const buf = await buildSa3Workbook({ name: "wind", date: "20 December 2026", version: "test", model: m, cases: cases3(m), caseRes: {}, combos: [], comboRes: {}, shown: { label: "x", res: analyse3(m) as Sa3Ok }, wind: w, cache: false }, ExcelJS);
  const dir = mkdtempSync(join(tmpdir(), "sa-wind-"));
  writeFileSync(join(dir, "book.xlsx"), Buffer.from(buf));
  execFileSync("soffice", ["--headless", "--calc", "--convert-to", 'csv:Text - txt - csv (StarCalc):44,34,76,1,,0,false,true,false,false,false,-1', "--outdir", dir, join(dir, "book.xlsx")], { stdio: "ignore" });
  const f = readdirSync(dir).find((x) => x.includes("Wind"));
  ok(!!f, "6 the workbook has a Wind sheet");
  if (!f) return;
  const rows = readFileSync(join(dir, f), "utf8").split(/\r?\n/).map(csv);
  const good = w.levels.every((l, i) => near(parseFloat(rows[12 + i][2]), l.qz, 1e-3));
  ok(good, `6 qz recalculated in LibreOffice: ${w.levels.map((_, i) => rows[12 + i][2]).join(", ")} kPa`);
}
book().then(() => { console.log(fails ? `${fails} FAILED` : "ALL PASS"); process.exit(fails ? 1 : 0); }, (e) => { console.error(e); process.exit(1); });
