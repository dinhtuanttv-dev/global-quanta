// T-049 PI-2: độ rộng thị trường cho Pring Insight — cùng định nghĩa với nghiên cứu T-047 / ghi trước BT-BR-r1 (BR-1):
//   br(d) = tỷ lệ mã đạt validate.eligibility có đóng cửa > MA50 tại d; breadthChg10(d) = br(d) − br(10 phiên trước).
// Hàm thuần, point-in-time (chỉ nến ≤ d). Nhãn: Mô tả, chưa kiểm định.
import { eligibility } from "./validate.js";

export const BREADTH_KV = "pring:breadth";
export const BREADTH_ENGINE = "pring-breadth/PI-2";
export const BREADTH_STATS = Object.freeze({
  // T-047 (2022–2024, ĐÃ NHÌN): tín hiệu mua Pring khi breadthChg10 ≤ 0 / > 0
  down: { excessPct: -1.56, pf: 0.75, note: "2022–2024 đã nhìn: tín hiệu mua khi độ rộng giảm xấu cả 3/3 năm" },
  up: { excessPct: 0.0, note: "2022–2024 đã nhìn: khi độ rộng tăng, tín hiệu mua chỉ ngang thị trường" },
  prereg: "BR-1 (BT-BR-r1, docs/pring/t050) KHÔNG ĐẠT trên 2014–2021: chênh danh mục +0,23 / +0,44 điểm %/tháng, p 0,22",
});

/**
 * @param seriesList mảng chuỗi nến ngày (đã điều chỉnh) — mỗi phần tử [{date, close, volume, value}]
 * @param keep số phiên cuối giữ lại trong tài liệu
 */
export function marketBreadth(seriesList, { keep = 30 } = {}) {
  const agg = new Map();
  for (const bars of seriesList) {
    if (!Array.isArray(bars) || bars.length < 50) continue;
    const elig = eligibility(bars);
    let s = 0;
    for (let t = 0; t < bars.length; t++) {
      s += bars[t].close; if (t >= 50) s -= bars[t - 50].close;
      if (t < 49 || !elig[t]) continue;
      const a = agg.get(bars[t].date) ?? [0, 0];
      a[1]++; if (bars[t].close > s / 50) a[0]++;
      agg.set(bars[t].date, a);
    }
  }
  const dates = [...agg.keys()].sort();
  const br = dates.map((d) => ({ date: d, br: agg.get(d)[0] / agg.get(d)[1], n: agg.get(d)[1] }));
  const days = br.map((x, i) => ({ date: x.date, n: x.n, br: r4(x.br), chg10: i >= 10 ? r4(x.br - br[i - 10].br) : null })).slice(-keep);
  const last = days.at(-1) ?? null;
  return {
    engine: BREADTH_ENGINE, label: "Mô tả, chưa kiểm định", dataAsOf: last?.date ?? null,
    br: last?.br ?? null, chg10: last?.chg10 ?? null, n: last?.n ?? 0,
    state: last?.chg10 == null ? null : last.chg10 > 0 ? "UP" : "DOWN",
    days, stats: BREADTH_STATS,
  };
}

const r4 = (x) => (Number.isFinite(x) ? Math.round(x * 10000) / 10000 : null);
