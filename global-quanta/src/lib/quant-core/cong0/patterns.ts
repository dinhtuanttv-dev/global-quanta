// @gq/quant-core · Cổng 0 v0.4 — mẫu hình MH-VDV (vai đầu vai và bản ngược ở đáy) và MH-3D (ba đỉnh / đáy bằng nhau), mục 9.
// Ở Cổng 1 chỉ đo tần suất và xuất cờ mô tả: không tạo sự kiện, không đổi mức phù hợp.
import type { Cong0Config } from "./config";
import type { FrameSeries, PatternFlag, SwingPoint } from "./types";
import { fractalSwings } from "./swings";

export interface PatternHit { flag: PatternFlag; points: number[]; neckAt: number; confirmIndex: number; date: string }

/** Giá trị đường cổ (nối hai đáy / đỉnh giữa) tại chỉ số t. */
const lineAt = (i1: number, p1: number, i2: number, p2: number, t: number) => (i2 === i1 ? p2 : p1 + ((p2 - p1) * (t - i1)) / (i2 - i1));

export function detectPatterns(d1: FrameSeries, cfg: Cong0Config, swings?: SwingPoint[]): PatternHit[] {
  const sw = swings ?? fractalSwings(d1.bars, cfg.SWING_K);
  const hits: PatternHit[] = [];
  const scan = (kind: "H" | "L") => {
    const peaks = sw.filter((s) => s.kind === kind).sort((a, b) => a.index - b.index);
    const troughs = sw.filter((s) => s.kind !== kind).sort((a, b) => a.index - b.index);
    const top = kind === "H";
    for (let i = 0; i + 2 < peaks.length; i++) {
      const [a, h, c] = [peaks[i], peaks[i + 1], peaks[i + 2]];
      const t1 = troughs.filter((x) => x.index > a.index && x.index < h.index), t2 = troughs.filter((x) => x.index > h.index && x.index < c.index);
      if (!t1.length || !t2.length) continue;
      const n1 = top ? t1.reduce((m, x) => (x.price < m.price ? x : m)) : t1.reduce((m, x) => (x.price > m.price ? x : m));
      const n2 = top ? t2.reduce((m, x) => (x.price < m.price ? x : m)) : t2.reduce((m, x) => (x.price > m.price ? x : m));
      const atr = d1.atr[c.index];
      if (!Number.isFinite(atr) || !(atr > 0)) continue;
      const sgn = top ? 1 : -1;
      const head = sgn * (h.price - (top ? Math.max(a.price, c.price) : Math.min(a.price, c.price))) / atr;
      const shoulders = Math.abs(a.price - c.price) / atr;
      const equal3 = (Math.max(a.price, h.price, c.price) - Math.min(a.price, h.price, c.price)) / atr <= cfg.SZ_TOL;
      const vdv = head >= cfg.HEAD_MIN && shoulders <= cfg.SZ_TOL;
      if (!vdv && !equal3) continue;
      // xác nhận: đóng cửa phá đường cổ quá BREAK_BUF × ATR, sau khi vai phải đã được biết
      // dừng khi đỉnh / đáy kế tiếp đã được XÁC NHẬN (không dùng chỉ số cực trị để tránh nhìn trước)
      const stop = peaks[i + 3]?.confirmedIndex ?? d1.bars.length;
      for (let t = c.confirmedIndex; t < Math.min(d1.bars.length, stop); t++) {
        const neck = lineAt(n1.index, n1.price, n2.index, n2.price, t), at = d1.atr[t];
        if (!Number.isFinite(at)) continue;
        const broke = top ? d1.bars[t].close < neck - cfg.BREAK_BUF * at : d1.bars[t].close > neck + cfg.BREAK_BUF * at;
        if (!broke) continue;
        const base = { points: [a.index, h.index, c.index], neckAt: neck, confirmIndex: t, date: d1.bars[t].date };
        if (vdv) hits.push({ flag: top ? "MH-VDV-DINH" : "MH-VDV-DAY", ...base });
        if (equal3) hits.push({ flag: top ? "MH-3D-DINH" : "MH-3D-DAY", ...base });
        break;
      }
    }
  };
  scan("H"); scan("L");
  return hits.sort((x, y) => x.confirmIndex - y.confirmIndex);
}

/** Cờ mẫu hình tại phiên t: mẫu đã xác nhận trong HORIZON phiên gần nhất. */
export function patternFlagsAt(hits: readonly PatternHit[], t: number, cfg: Cong0Config): PatternFlag[] {
  const s = new Set<PatternFlag>();
  for (const h of hits) if (h.confirmIndex <= t && t - h.confirmIndex < cfg.HORIZON) s.add(h.flag);
  return [...s];
}
