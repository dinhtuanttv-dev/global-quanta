// Wyckoff Pro · WP0: BẢN NHÁP nhãn chuẩn để người dùng duyệt (docs/wyckoff-pro/02 §2.2).
//   Cố ý ĐƠN GIẢN và KHÁC engine sẽ được chấm (dùng hindsight, ngưỡng cố định) — chỉ là điểm xuất phát; mọi cấu trúc đều
//   confidence "low" cho tới khi người dùng duyệt. Các bước:
//     1. Pivot zigzag đảo chiều ≥ k × ATR14 (D: 3, W: 2).
//     2. Điểm dừng xu hướng P = pivot kết thúc nhịp ≥ minLeg (D 15%, W 25%) trong ≤ legBars nến. Có KL ≥ 1,8× trung vị 50 nến
//        quanh P (±2) -> SC / BC; không có -> chỉ là điểm bắt đầu Phase A.
//     3. AR = pivot ngược chiều đầu tiên sau P. Range = [SC, AR] (tích luỹ) hoặc [AR, BC] (phân phối).
//     4. Range kéo dài khi giá đóng cửa trong biên ± 15% chiều cao; phá vỡ = đóng cửa ngoài biên đó (D: 2 phiên liền, W: 1).
//     5. Kiểu theo xu hướng trước × hướng phá: giảm→lên = tích luỹ; giảm→xuống = tái phân phối; tăng→xuống = phân phối;
//        tăng→lên = tái tích luỹ.
//     6. Sự kiện: ST, Spring/UT(AD) (thủng biên rồi đóng cửa lại trong ≤ 3 nến), Test, SOS/SOW (nến phá), LPS/LPSY.
//     7. Pha: A (P→ST), B (→ sự kiện C), C (→ SOS/SOW), D (→ hết range), E (→ hết nhịp: giá trả 50% nhịp sau phá vỡ).
import { atrSeries, type Bar } from "../../math";
import type { GoldEvent, GoldFrame, GoldPhaseMark, GoldStructure, WyKind } from "./gold";

export const DRAFT_PARAMS = {
  D: { atrK: 3, minLeg: 0.15, legBars: 120, minRange: 15, breakBars: 2, from: "2021-01-01", inSampleUntil: "2023-12-31" },
  W: { atrK: 2, minLeg: 0.25, legBars: 60, minRange: 6, breakBars: 1, from: "2013-01-01", inSampleUntil: "2021-12-31" },
} as const;
export const DRAFT_METHOD =
  "wp0-draft-1: zigzag k×ATR14 (D 3, W 2); điểm dừng sau nhịp ≥ 15% (D) / 25% (W); climax = KL ≥ 1,8× trung vị 50; range [climax, AR] ± 15%; " +
  "kiểu theo xu hướng trước × hướng phá; sự kiện theo quy tắc cố định. KHÁC engine được chấm; mọi cấu trúc confidence = low tới khi duyệt.";

interface Pivot { i: number; type: "H" | "L"; price: number }

export function zigzag(bars: Bar[], k: number): Pivot[] {
  const atr = atrSeries(bars, 14);
  const out: Pivot[] = [];
  let dir = 0, extI = 0, hiI = 0, loI = 0;
  for (let i = 1; i < bars.length; i++) {
    const th = k * (atr[i] || bars[i].high - bars[i].low || 1);
    const b = bars[i];
    if (dir === 0) {
      if (b.high >= bars[hiI].high) hiI = i;
      if (b.low <= bars[loI].low) loI = i;
      if (hiI < i && bars[hiI].high - b.low >= th) { out.push({ i: hiI, type: "H", price: bars[hiI].high }); dir = -1; extI = i; }
      else if (loI < i && b.high - bars[loI].low >= th) { out.push({ i: loI, type: "L", price: bars[loI].low }); dir = 1; extI = i; }
    } else if (dir === 1) {
      if (b.high >= bars[extI].high) extI = i;
      else if (bars[extI].high - b.low >= th) { out.push({ i: extI, type: "H", price: bars[extI].high }); dir = -1; extI = i; }
    } else {
      if (b.low <= bars[extI].low) extI = i;
      else if (b.high - bars[extI].low >= th) { out.push({ i: extI, type: "L", price: bars[extI].low }); dir = 1; extI = i; }
    }
  }
  return out;
}

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };

export function draftFrame(bars: Bar[], tf: "D" | "W"): GoldFrame {
  const P = DRAFT_PARAMS[tf];
  const piv = zigzag(bars, P.atrK);
  const structures: GoldStructure[] = [];
  const n = bars.length;
  let busyUntil = -1;
  for (let pi = 1; pi < piv.length - 1; pi++) {
    const p = piv[pi];
    if (p.i <= busyUntil || bars[p.i].date < P.from) continue;
    // Nhịp trước: từ pivot ngược chiều gần nhất (trong legBars) tới P.
    const prev = piv[pi - 1];
    if (p.i - prev.i > P.legBars) continue;
    const leg = (p.price - prev.price) / prev.price;
    const priorDown = p.type === "L" && leg <= -P.minLeg;
    const priorUp = p.type === "H" && leg >= P.minLeg;
    if (!priorDown && !priorUp) continue;
    const ar = piv[pi + 1];
    const support = priorDown ? p.price : ar.price;
    const resistance = priorDown ? ar.price : p.price;
    const h = resistance - support;
    if (!(h > 0)) continue;
    const lo = support - 0.15 * h, hi = resistance + 0.15 * h;
    // Phá vỡ: breakBars phiên liền đóng cửa ngoài biên ± 15%.
    let brk = -1, brkDir = 0;
    for (let j = ar.i + 1; j < n && brk < 0; j++) {
      for (const d of [1, -1]) {
        let ok = true;
        for (let q = 0; q < P.breakBars; q++) { const c = bars[j + q]?.close; if (c == null || (d > 0 ? c <= hi : c >= lo)) { ok = false; break; } }
        if (ok) { brk = j; brkDir = d; break; }
      }
    }
    const endRange = brk < 0 ? n - 1 : brk - 1;
    if (brk >= 0 && brk - ar.i < 3) continue; // phá ngay sau AR -> chưa thành range
    if (endRange - p.i + 1 < P.minRange) continue;
    const kind: WyKind = brk < 0 ? (priorDown ? "accumulation" : "distribution")
      : priorDown ? (brkDir > 0 ? "accumulation" : "re-distribution") : (brkDir < 0 ? "distribution" : "re-accumulation");
    const long = kind === "accumulation" || kind === "re-accumulation";
    const vols = bars.slice(Math.max(0, p.i - 50), p.i).map((b) => b.volume);
    const climaxVol = Math.max(...bars.slice(Math.max(0, p.i - 2), p.i + 3).map((b) => b.volume));
    const climax = median(vols) > 0 && climaxVol >= 1.8 * median(vols);
    const ev: GoldEvent[] = [];
    const add = (type: GoldEvent["type"], i: number, price: number) => ev.push({ type, date: bars[i].date, price: Math.round(price * 100) / 100 });
    // Phase A: climax (chỉ khi cùng phía với kiểu cấu trúc) + AR.
    if (climax && priorDown && long) add("SC", p.i, p.price);
    if (climax && priorUp && !long) add("BC", p.i, p.price);
    add("AR", ar.i, ar.price);
    // ST: pivot cùng phía P đầu tiên sau AR, trong 1/3 range gần P.
    const later = piv.filter((x) => x.i > ar.i && x.i <= endRange);
    const st = later.find((x) => x.type === p.type && (priorDown ? x.price <= support + h / 3 : x.price >= resistance - h / 3));
    if (st) add("ST", st.i, st.price);
    // Sự kiện C: thủng biên (phía đối diện hướng phá dự kiến) rồi đóng cửa lại trong ≤ 3 nến, sau ST.
    let cI = -1;
    const from = (st ? st.i : Math.min(endRange, ar.i + 1)) + 1; // sau mốc Phase B -> sự kiện C luôn nằm trong Phase C
    for (let j = from; j <= endRange; j++) {
      const b = bars[j];
      const pierce = long ? b.low < support && b.low >= lo : b.high > resistance && b.high <= hi;
      if (!pierce) continue;
      let back = false;
      for (let q = j; q <= Math.min(n - 1, j + 3); q++) if (long ? bars[q].close > support : bars[q].close < resistance) back = true;
      if (back) cI = j; // lấy lần cuối (gần phá vỡ nhất)
    }
    if (cI >= 0) {
      add(long ? "Spring" : priorUp ? "UTAD" : "UT", cI, long ? bars[cI].low : bars[cI].high);
      const test = piv.find((x) => x.i > cI && x.i <= endRange && x.type === (long ? "L" : "H"));
      if (test) add("Test", test.i, test.price);
    }
    // Phá vỡ + LPS/LPSY.
    let lpsI = -1;
    if (brk >= 0) {
      add(long ? "SOS" : "SOW", brk, bars[brk].close);
      const lp = piv.find((x) => x.i > brk && x.type === (long ? "L" : "H"));
      if (lp && (long ? lp.price >= resistance - 0.25 * h : lp.price <= support + 0.25 * h)) { add(long ? "LPS" : "LPSY", lp.i, lp.price); lpsI = lp.i; }
    }
    // Kết thúc Phase E: giá trả 50% nhịp kể từ phá vỡ (hoặc hết dữ liệu -> còn mở).
    let end: number | null = null;
    let failed = false;
    if (brk >= 0) {
      let ext = bars[brk].close;
      for (let j = brk + 1; j < n; j++) {
        ext = long ? Math.max(ext, bars[j].high) : Math.min(ext, bars[j].low);
        const base = long ? resistance : support;
        const back = long ? bars[j].close < ext - 0.5 * (ext - base) : bars[j].close > ext + 0.5 * (base - ext);
        if (back && Math.abs(ext - base) > 0.5 * h) { end = j; break; }
        // Phá vỡ thất bại: đóng cửa ngược qua biên bên kia (± 15%) trước khi đi đủ xa -> kết thúc, kết cục "failed".
        if (long ? bars[j].close < support - 0.15 * h : bars[j].close > resistance + 0.15 * h) { end = j; failed = true; break; }
      }
    }
    const phases: GoldPhaseMark[] = [{ phase: "A", from: bars[p.i].date }];
    const bAt = st ? st.i : ar.i + 1;
    if (bAt > p.i) phases.push({ phase: "B", from: bars[bAt].date });
    if (cI > bAt) phases.push({ phase: "C", from: bars[cI].date });
    if (brk >= 0) {
      // D: lần cuối giá đóng cửa cắt nửa range theo hướng phá (sau mốc pha trước); không có -> ngay nến phá. E: nến phá (rời range).
      const mid = (support + resistance) / 2;
      const lastFrom = phases[phases.length - 1].from;
      let dAt = -1;
      for (let j = brk - 1; j > p.i; j--) {
        if (bars[j].date <= lastFrom) break;
        if (long ? bars[j].close > mid && bars[j - 1].close <= mid : bars[j].close < mid && bars[j - 1].close >= mid) { dAt = j; break; }
      }
      if (dAt > 0) phases.push({ phase: "D", from: bars[dAt].date });
      if (bars[brk].date > phases[phases.length - 1].from) phases.push({ phase: "E", from: bars[brk].date });
    }
    void lpsI;
    const stop = end ?? n - 1;
    // Sự kiện phải nằm trong cấu trúc (LPS có thể sau end hiếm khi -> bỏ).
    const evIn = ev.filter((e) => e.date <= bars[stop].date);
    structures.push({
      id: `${tf}-${bars[p.i].date}`, kind, schematic: cI >= 0 ? 1 : 2, slope: "flat",
      start: bars[p.i].date, end: end == null ? null : bars[end].date,
      support: Math.round(support * 100) / 100, resistance: Math.round(resistance * 100) / 100,
      phases, events: evIn,
      outcome: brk < 0 ? "open" : end == null ? "open" : failed ? "failed" : long ? "up" : "down",
      confidence: "low", note: climax ? undefined : "Không có KL climax — điểm dừng xu hướng thường (kiểm tra lại Phase A).",
    });
    busyUntil = stop;
  }
  return { tf, from: P.from, inSampleUntil: P.inSampleUntil, structures };
}
