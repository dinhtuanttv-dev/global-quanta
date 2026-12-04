// Wyckoff Pro (wy-pro) — lớp chart "Wyckoff Pro" (mặc định TẮT, ghim vào nến). THỬ NGHIỆM · MÔ TẢ: WY-r1 không đạt
//   (docs/wyckoff-pro/18) → không phải tín hiệu. Engine chạy trên lịch sử dài Gateway (giá điều chỉnh, nến Tuần mang ngày
//   phiên cuối tuần); lớp này quy về nến của chart: ngày → nến chart chứa ngày đó, giá → nhân hệ số close_chart / close_lịch_sử
//   tại đúng nến đó (chart và lịch sử dài có thể điều chỉnh giá khác nhau).
import type { ProKind, ProResult, ProStructure } from "../../quant-core/wyckoffPro/engine";
import type { OhlcvBar } from "../types";
import { barDateAt } from "./elliottV4Scene";
import { rgba, type SceneItem } from "./scene";

export interface WyckoffProSceneInput { result: ProResult; hist: { date: string; close: number }[] }

const KIND_VI: Record<ProKind, string> = {
  accumulation: "Tích luỹ", "re-accumulation": "Tái tích luỹ", distribution: "Phân phối", "re-distribution": "Tái phân phối", undetermined: "Range chưa rõ phía",
};
const COLOR = { long: "#34d399", short: "#f87171", none: "#a78bfa" } as const;
/** Số cấu trúc tối đa vẽ (cấu trúc hiện tại + gần nhất), tránh rối chart. */
export const WYCKOFF_PRO_MAX_STRUCTURES = 3;

function scaler(bars: OhlcvBar[], hist: { date: string; close: number }[]) {
  const hd = hist.map((h) => h.date);
  const histAt = (d: string) => { let lo = 0, hi = hd.length - 1, k = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (hd[m] <= d) { k = m; lo = m + 1; } else hi = m - 1; } return k >= 0 ? hist[k].close : null; };
  const chartAt = (d: string) => { const t = barDateAt(bars, d); if (!t) return null; let lo = 0, hi = bars.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (bars[m].date === t) return bars[m].close; if (bars[m].date < t) lo = m + 1; else hi = m - 1; } return null; };
  // Hệ số giá tại ngày `d`, kẹp vào vùng nến của chart (cấu trúc bắt đầu trước nến đầu tiên → dùng nến đầu tiên).
  // Không đối chiếu được → hệ số của nến cuối (không bao giờ trả 1 mù: chart cổ phiếu tính bằng đồng, lịch sử dài bằng nghìn đồng).
  const lastK = (() => { const a = bars[bars.length - 1].close, b = histAt(bars[bars.length - 1].date); return a && b ? a / b : 1; })();
  return (d: string) => { const dd = d < bars[0].date ? bars[0].date : d; const a = chartAt(dd), b = histAt(dd); return a && b ? a / b : lastK; };
}

export function wyckoffProItems(inp: WyckoffProSceneInput | null, bars: OhlcvBar[]): SceneItem[] {
  if (!inp || bars.length < 2) return [];
  const first = bars[0].date, last = bars[bars.length - 1].date;
  const k = scaler(bars, inp.hist);
  const { result } = inp;
  const shown: ProStructure[] = result.structures.filter((s) => (s.end ?? "9999") >= first).slice(-WYCKOFF_PRO_MAX_STRUCTURES);
  const out: SceneItem[] = [];
  for (const s of shown) {
    const current = s === result.current;
    const col = s.side === "long" ? COLOR.long : s.side === "short" ? COLOR.short : COLOR.none;
    const a = current ? 1 : 0.45;
    const t1 = barDateAt(bars, s.start) ?? first;
    const t2 = current ? null : s.end ? barDateAt(bars, s.end) ?? last : last;
    const f = k(s.start);
    const top = s.resistance * f, bottom = s.support * f;
    const tag = s.status === "failed" ? " · thất bại" : current ? ` · Phase ${s.phase}` : "";
    out.push({ kind: "zone", t1, t2, top, bottom, fill: rgba(col, 0.05 * a), stroke: rgba(col, 0.7 * a), dash: current ? [5, 3] : [2, 4],
      label: { text: `Wyckoff Pro · ${KIND_VI[s.kind]}${tag} (thử nghiệm)`, color: col, priority: 46 } });
    for (const e of s.events) {
      if (e.date < first) continue;
      const t = barDateAt(bars, e.date);
      if (!t) continue;
      const below = ["SC", "ST", "Spring", "LPS", "Test", "ST-B", "SOW", "Spring-fail", "SOS-fail"].includes(e.type) && !(s.side === "short" && (e.type === "ST" || e.type === "Test"));
      out.push({ kind: "text", t, price: e.price * k(e.date), dy: below ? 14 : -14, label: { text: e.type, color: rgba(col, current ? 1 : 0.6), priority: current ? 44 : 30 } });
    }
    // Dải pha A–E ngay dưới đáy range (chỉ cấu trúc hiện tại), mỗi pha một đoạn ghim theo nến.
    if (current && s.phases.length) {
      const h = top - bottom;
      for (const [i, p] of s.phases.entries()) {
        const from = barDateAt(bars, p.from) ?? (p.from < first ? first : null);
        if (!from) continue;
        const next = s.phases[i + 1];
        const to = next ? barDateAt(bars, next.from) ?? last : null;
        const isNow = !next;
        out.push({ kind: "zone", t1: from, t2: to, top: bottom - 0.03 * h, bottom: bottom - 0.09 * h, fill: rgba(col, isNow ? 0.35 : 0.15), stroke: rgba(col, 0.5),
          label: { text: `Phase ${p.phase}`, color: col, priority: isNow ? 43 : 25 } });
      }
    }
  }
  return out;
}
