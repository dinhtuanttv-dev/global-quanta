// Wyckoff Pro · G2 (docs/wyckoff-pro/21) — lớp CHÚ THÍCH nhân quả chạy SAU engine: PS/PSY, Creek/ICE, JAC/phá ICE, Test, LPS/LPSY.
//   • KHÔNG đổi pha, phía, biên hay sự kiện của engine (wy-pro-1.0 giữ nguyên, WY-r1 không bị ảnh hưởng). Chỉ để mô tả / vẽ.
//   • Nhân quả: mỗi chú thích có nến xác nhận; chỉ dùng nến ≤ nến xác nhận. Đỉnh/đáy phụ = zigzag nhân quả k × ATR14 (mặc định 1,5),
//     xác nhận ở nến đảo chiều đủ k × ATR (khác bộ nhãn G4: R8–R12 được nhìn cả kết cục).
//   • Mức Creek / ICE: trung vị ≤ 3 đỉnh (đáy) phụ cuối cùng TRONG range ở Phase B–C, nửa trên (dưới) range; có từ đỉnh thứ 2.
import { atrSeries, type Bar } from "../math";
import type { ProResult, ProStructure } from "./engine";

export type AnnType = "PS" | "PSY" | "JAC" | "ICE-break" | "Test" | "LPS" | "LPSY";
export interface ProAnnotation { structureId: string; type: AnnType; index: number; date: string; price: number; confirmedIndex: number; confirmedDate: string }
export interface ProLevel { structureId: string; kind: "creek" | "ice"; price: number; fromIndex: number; from: string; points: { index: number; date: string; price: number }[] }
export interface ProAnnotations { events: ProAnnotation[]; levels: ProLevel[] }

/**
 * Chú thích ĐƯỢC VẼ trên chart: chỉ loại có độ chính xác trong mẫu ≥ 25% so với nhãn G4 (docs/wyckoff-pro/21 §2).
 * PS/PSY/Test vẫn tính (để đo / phát triển) nhưng không vẽ: độ chính xác 4–13% — phần lớn là nhiễu.
 */
export const ANN_DISPLAY: ReadonlySet<AnnType> = new Set<AnnType>(["JAC", "ICE-break", "LPS", "LPSY"]);

export const ANN_PARAMS = {
  minorK: 1.5,
  psLookback: { D: 30, W: 15 }, psVol: 1.5,
  jacVol: 1.2,
  testBars: { D: 15, W: 6 },
  lpsBars: { D: 30, W: 12 },
} as const;

interface Piv { kind: "H" | "L"; index: number; price: number; conf: number }

/** Zigzag nhân quả: pivot xác nhận ở nến i khi giá đảo chiều ≥ k × ATR từ cực trị. */
function causalPivots(bars: Bar[], k: number): Piv[] {
  const atr = atrSeries(bars, 14);
  const at = (i: number) => atr[i] || bars[i].high - bars[i].low || 1;
  const out: Piv[] = [];
  let dir = 0, hi = 0, lo = 0;
  for (let i = 1; i < bars.length; i++) {
    if (bars[i].high >= bars[hi].high && dir >= 0) hi = i;
    if (bars[i].low <= bars[lo].low && dir <= 0) lo = i;
    if (dir >= 0 && hi < i && bars[hi].high - bars[i].low >= k * at(hi) && (dir === 1 || hi > lo)) {
      out.push({ kind: "H", index: hi, price: bars[hi].high, conf: i }); dir = -1; lo = hi + 1;
      for (let j = hi + 1; j <= i; j++) if (bars[j].low <= bars[lo].low) lo = j;
    } else if (dir <= 0 && lo < i && bars[i].high - bars[lo].low >= k * at(lo) && (dir === -1 || lo > hi)) {
      out.push({ kind: "L", index: lo, price: bars[lo].low, conf: i }); dir = 1; hi = lo + 1;
      for (let j = lo + 1; j <= i; j++) if (bars[j].high >= bars[hi].high) hi = j;
    }
  }
  return out;
}

export function wyckoffAnnotate(bars: Bar[], result: ProResult, tf: "D" | "W"): ProAnnotations {
  const P = ANN_PARAMS;
  const n = bars.length;
  const piv = causalPivots(bars, P.minorK);
  const medVol = (i: number) => { const w = bars.slice(Math.max(0, i - 50), i).map((b) => b.volume).sort((x, y) => x - y); return w.length ? w[w.length >> 1] : 0; };
  const volAt = (i: number) => Math.max(...bars.slice(Math.max(0, i - 1), i + 2).map((b) => b.volume));
  const events: ProAnnotation[] = [];
  const levels: ProLevel[] = [];
  const push = (s: ProStructure, type: AnnType, index: number, price: number, conf: number) =>
    events.push({ structureId: s.id, type, index, date: bars[index].date, price, confirmedIndex: conf, confirmedDate: bars[conf].date });

  for (const s of result.structures) {
    const endI = s.endIndex ?? n - 1;
    const h = s.resistance - s.support;
    const evIdx = (t: string) => s.events.find((e) => e.type === t);
    // PS (trước SC) / PSY (trước BC): biết được khi cấu trúc được lập (nến createdIndex).
    for (const [cl, ps, pk] of [["SC", "PS", "L"], ["BC", "PSY", "H"]] as const) {
      const c = evIdx(cl);
      if (!c || (ps === "PS" && s.side === "short") || (ps === "PSY" && s.side === "long")) continue;
      const lo = Math.max(0, c.index - P.psLookback[tf]);
      const cand = piv.filter((p) => p.kind === pk && p.index >= lo && p.index <= c.index - 3 && volAt(p.index) >= P.psVol * medVol(p.index)
        && (pk === "L" ? p.price > c.price : p.price < c.price));
      const p = cand[cand.length - 1];
      if (p) push(s, ps, p.index, p.price, Math.max(s.createdIndex, p.conf));
    }
    // Creek / ICE theo Phase B–C (tới nến vào Phase D hoặc kết thúc).
    const bMark = s.phases.find((p) => p.phase === "B");
    const dMark = s.phases.find((p) => p.phase === "D");
    const lvl: Partial<Record<"creek" | "ice", ProLevel>> = {};
    if (bMark) {
      const stop = Math.min(endI, dMark ? dMark.fromIndex - 1 : endI);
      for (const kind of ["creek", "ice"] as const) {
        if ((kind === "creek" && s.side === "short") || (kind === "ice" && s.side === "long")) continue;
        const pts = piv.filter((p) => p.kind === (kind === "creek" ? "H" : "L") && p.index >= bMark.fromIndex && p.conf <= stop
          && (kind === "creek" ? p.price < s.resistance && p.price > s.support + 0.5 * h : p.price > s.support && p.price < s.support + 0.5 * h));
        if (pts.length < 2) continue;
        const last = pts.slice(-3);
        const sorted = last.map((p) => p.price).sort((a, b) => a - b);
        const L: ProLevel = { structureId: s.id, kind, price: sorted[sorted.length >> 1], fromIndex: pts[1].conf, from: bars[pts[1].conf].date,
          points: last.map((p) => ({ index: p.index, date: bars[p.index].date, price: p.price })) };
        levels.push(L); lvl[kind] = L;
      }
    }
    // JAC (cắt lên creek, vẫn trong range, trước SOS) / phá ICE (cắt xuống ice, trước SOW): xác nhận ở chính nến đóng cửa.
    for (const [kind, type, outT, up] of [["creek", "JAC", "SOS", true], ["ice", "ICE-break", "SOW", false]] as const) {
      const L = lvl[kind];
      if (!L) continue;
      const out = evIdx(outT);
      const cMark = s.phases.find((p) => p.phase === "C");
      const i0 = Math.max(L.fromIndex, (cMark ?? bMark)!.fromIndex) + 1;
      const i1 = Math.min(endI, out ? out.index - 1 : endI);
      for (let i = i0; i <= i1; i++) {
        const cl = bars[i].close, pc = bars[i - 1].close;
        const cross = up ? cl > L.price && pc <= L.price && cl <= s.resistance : cl < L.price && pc >= L.price && cl >= s.support;
        if (cross && bars[i].volume >= P.jacVol * medVol(i)) { push(s, type, i, up ? bars[i].high : bars[i].low, i); break; }
      }
    }
    // Test sau Spring (UTAD): đỉnh/đáy phụ đầu tiên, không vượt cực trị C, KL thấp hơn nến C.
    for (const [c, pk] of [["Spring", "L"], ["UTAD", "H"]] as const) {
      const e = evIdx(c);
      if (!e || s.events.some((x) => x.type === "Test" && x.index > e.index)) continue;
      const p = piv.find((q) => q.kind === pk && q.index > e.index && q.index <= Math.min(endI, e.index + P.testBars[tf]) && q.conf <= endI
        && (pk === "L" ? q.price > e.price : q.price < e.price) && bars[q.index].volume < bars[e.index].volume);
      if (p) push(s, "Test", p.index, p.price, p.conf);
    }
    // LPS (sau SOS, đáy phụ nửa trên range) / LPSY (sau SOW, đỉnh phụ nửa dưới) — khi engine chưa có.
    for (const [o, l, pk] of [["SOS", "LPS", "L"], ["SOW", "LPSY", "H"]] as const) {
      const e = evIdx(o);
      if (!e || s.events.some((x) => x.type === l && x.index > e.index)) continue;
      const p = piv.find((q) => q.kind === pk && q.index > e.index && q.index <= Math.min(endI, e.index + P.lpsBars[tf]) && q.conf <= endI
        && (pk === "L" ? q.price >= s.support + 0.5 * h : q.price <= s.support + 0.5 * h));
      if (p) push(s, l, p.index, p.price, p.conf);
    }
  }
  events.sort((a, b) => a.index - b.index);
  return { events, levels };
}
