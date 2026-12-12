// @gq/quant-core · cycle3d v1.3 — trường phái Wyckoff (đặc tả mục 4.3), engine wyckoffPro v1.1, khung D và W (M = KHONG_RO).
// Nhân quả: engine chạy trên đúng chuỗi đã cắt ở asOf (khung W chỉ gồm tuần đã đóng) và chỉ đọc cấu trúc ĐANG HOẠT ĐỘNG ở nến cuối.
// Không đọc nhãn loại cấu trúc của chuỗi đầy đủ cho nến cũ, vì engine phân loại hồi tố (prefixReplay.test.ts ghi rõ Wyckoff không thuộc diện
// "không vẽ lại"). Muốn chuỗi lịch sử thì chạy lại trên từng tiền tố (validate/), tốn hơn nhưng trung thực.
import type { Bar } from "../../math";
import { PRO_PARAMS_V11, wyckoffPro, type ProResult, type ProStructure } from "../../wyckoffPro/engine";
import { weekSideFn } from "../../wyckoffPro/dw";
import { fromWyckoff } from "../../phaseCore/canonical";
import type { Cycle3DView, Frame, SchoolInput } from "../core/contract";
import type { Cycle3DConfig } from "../core/config";
import { clip, nz, unclear } from "./common";

const VERSION = "wy-pro-1.1";
const X_OF: Record<ProStructure["phase"], number> = { A: 0, B: 0.25, C: 0.5, D: 0.75, E: 1 };
const SHORT: Record<string, string> = { accumulation: "acc", "re-accumulation": "reacc", distribution: "dist", "re-distribution": "redist", undetermined: "und" };

function median(xs: number[]) { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : NaN; }

/** Nỗ lực và kết quả: trung bình 5 nến của (log biên độ tương đối − log khối lượng tương đối) × hướng cấu trúc, cắt về [−1, 1]. */
export function effortResult(bars: Bar[], dir: 1 | -1, win: number): number | null {
  const n = bars.length; if (n < 25) return null;
  const vals: number[] = [];
  for (let i = n - win; i < n; i++) {
    const past = bars.slice(Math.max(0, i - 20), i);
    const mr = median(past.map((b) => b.high - b.low)), mv = median(past.map((b) => b.volume));
    const rng = bars[i].high - bars[i].low, vol = bars[i].volume;
    if (!(mr > 0) || !(mv > 0) || !(rng > 0) || !(vol > 0)) continue;
    vals.push(Math.log(rng / mr) - Math.log(vol / mv));
  }
  if (!vals.length) return null;
  return nz(clip((dir * vals.reduce((s, v) => s + v, 0)) / vals.length, -1, 1));
}

// Như Bộ lọc Hợp lưu (wyckoffPro/screen.ts): tối đa 750 nến mỗi khung; khung Ngày v1.1 cần phía cấu trúc Tuần (G3d).
const LIMIT = 750;

function view(bars: Bar[], frame: "D" | "W", cfg: Cycle3DConfig, res: ProResult | null): Cycle3DView {
  if (!res) return unclear("wyckoff", VERSION, frame, "CHUA_DU_DU_LIEU");
  const s = res.current, i = bars.length - 1;
  if (!s) return { ...unclear("wyckoff", res.version, frame, "KHONG_CO_CAU_TRUC"), barIndex: i, barDate: bars[i].date };
  const state = fromWyckoff(s.kind, s.phase);
  const h = s.resistance - s.support, c = bars[i].close;
  const dir = s.side === "short" ? -1 : 1;
  const warnings = s.kind === "undetermined" ? ["CHUA_PHAN_LOAI"] : [];
  return { school: "wyckoff", ruleVersion: res.version, frame, barIndex: i, barDate: bars[i].date,
    x: X_OF[s.phase], y: h > 0 ? nz(clip((2 * (c - s.support)) / h - 1, -1, 1)) : null, z: effortResult(bars, dir as 1 | -1, cfg.wyckoffZWindow),
    state, nativeLabel: `${SHORT[s.kind] ?? s.kind}-${s.phase}`, window: null,
    invalidation: nz(s.side === "short" ? s.resistance : s.support), confidence: s.kind === "undetermined" ? 0.3 : 1, status: "MO_TA", votes: true, warnings };
}

export function wyckoffViews(input: SchoolInput, cfg: Cycle3DConfig, opts: { skipD?: boolean } = {}): Cycle3DView[] {
  const wk = input.weekly.slice(0, input.wClosed + 1).slice(-LIMIT), d = input.daily.slice(-LIMIT);
  const wr = wk.length >= 30 ? wyckoffPro(wk, "W", PRO_PARAMS_V11.W) : null;
  if (opts.skipD) {
    const W = view(wk, "W", cfg, wr);
    if (W.barIndex >= 0) W.barIndex = input.wClosed;
    return [unclear("wyckoff", VERSION, "M" as Frame, "KHUNG_KHONG_HO_TRO"), W, unclear("wyckoff", VERSION, "D", "BO_QUA_KHUNG_D")];
  }
  const dr = d.length >= 60 ? wyckoffPro(d, "D", PRO_PARAMS_V11.D, { weekSide: wr ? weekSideFn(wr, wk, d) : () => null }) : null;
  const W = view(wk, "W", cfg, wr), D = view(d, "D", cfg, dr);
  if (W.barIndex >= 0) W.barIndex = input.wClosed;       // chỉ số trên chuỗi đầy đủ, không phải trên phần đã cắt 750 nến
  if (D.barIndex >= 0) D.barIndex = input.daily.length - 1;
  return [unclear("wyckoff", VERSION, "M" as Frame, "KHUNG_KHONG_HO_TRO"), W, D];
}
