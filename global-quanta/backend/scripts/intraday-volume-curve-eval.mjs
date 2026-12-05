// IA1 (05/12/2026): đo quyết định "KL cả phiên ≥ 1,4× TB" tại các mốc trong phiên — tuyến tính (s.270) vs đường cong trung vị / p75 / p90.
// Dữ liệu: thư mục JSON từ /api/market/ta-intraday?ticker=X&days=20. Bỏ-một-phiên. Chạy: node backend/scripts/intraday-volume-curve-eval.mjs <dir> <global-quanta>
// Kết quả 05/12/2026: docs/intraday-alerts/01_IA1_KL_THEO_PHA.md.
import fs from "node:fs";
const [dir, root] = process.argv.slice(2);
const vc = await import(`file:///${root}/backend/src/market/strategies/intradayVolumeCurve.js`);
const EX = { NTP: "HNX", SHS: "HNX", PVS: "HNX", CEO: "HNX", BSR: "UPCOM", ACV: "UPCOM", VEA: "UPCOM" };
const SM = { HOSE: 255, HNX: 270, UPCOM: 270 };
const CK = [15, 30, 60, 90, 150, 180, 225];
const R = 1.4, stat = {};
const S = (m, k) => (stat[`${m}|${k}`] ??= { tp: 0, fp: 0, fn: 0, tn: 0 });
for (const f of fs.readdirSync(dir)) {
  const t = f.replace(".json", ""), ex = EX[t] ?? "HOSE";
  const bars = JSON.parse(fs.readFileSync(`${dir}/${f}`, "utf8")).bars ?? [];
  const days = [...new Set(bars.map((b) => b.date.slice(0, 10)))];
  const tot = Object.fromEntries(days.map((d) => [d, bars.filter((b) => b.date.startsWith(d)).reduce((a, b) => a + (b.volume || 0), 0)]));
  for (const day of days) {
    const others = days.filter((d) => d !== day);
    const avg = others.reduce((a, d) => a + tot[d], 0) / others.length; // "TB" thay cho TB50
    const curve = vc.buildVolumeCurve(bars.filter((b) => !b.date.startsWith(day)), ex);
    const fr = vc.dayFractions(bars.filter((b) => b.date.startsWith(day)), ex);
    if (!curve || !fr || !(avg > 0)) continue;
    const truth = tot[day] >= R * avg;
    for (const m of CK) {
      const cum = fr[Math.round(m / 5)] * tot[day];
      const F = vc.fractionAt(curve, m);
      const q = (p) => { const xs = bars.filter((b) => !b.date.startsWith(day)); const ds = [...new Set(xs.map((b) => b.date.slice(0, 10)))].map((d) => vc.dayFractions(xs.filter((b) => b.date.startsWith(d)), ex)).filter(Boolean).map((a) => a[Math.round(m / 5)]).sort((a, b) => a - b); return ds[Math.floor(p * (ds.length - 1))]; };
      const preds = { lin: (cum * SM[ex]) / m, cur: cum / Math.max(F, 1e-6), p75: cum / Math.max(q(0.75), 1e-6), p90: cum / Math.max(q(0.9), 1e-6) };
      for (const [k, p] of Object.entries(preds)) { const s = S(m, k), hit = p >= R * avg; s[hit ? (truth ? "tp" : "fp") : (truth ? "fn" : "tn")]++; }
    }
  }
}
const pc = (x) => (Number.isFinite(x) ? (x * 100).toFixed(0).padStart(3) + "%" : "  — ");
console.log("phút | cách         | báo đạt | đúng khi báo (precision) | bắt được (recall)");
for (const m of CK) for (const k of ["lin", "cur", "p75", "p90"]) {
  const s = stat[`${m}|${k}`]; if (!s) continue;
  const name = { lin: "tuyến tính", cur: "đ.cong trung vị", p75: "đ.cong p75", p90: "đ.cong p90" }[k];
  console.log(String(m).padStart(4), "|", name.padEnd(12), "|", String(s.tp + s.fp).padStart(5), "  |", pc(s.tp / (s.tp + s.fp)).padStart(12), "            |", pc(s.tp / (s.tp + s.fn)));
}
const any = stat["15|lin"]; console.log("phiên thật ≥ 1,4× TB:", any.tp + any.fn, "/", any.tp + any.fn + any.fp + any.tn);
