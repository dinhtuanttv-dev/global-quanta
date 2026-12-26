// Lớp "Nền giá": tính docs { D, W } trên trình duyệt từ chuỗi nến NGÀY đã điều chỉnh mà biểu đồ đang giữ (không gọi thêm API).
// Kèm tham số người dùng (bảng chỉnh của tab) -> BmConfigPatch từng khung.
import { useMemo } from "react";
import { buildBaseMaps, type BaseMapsOptions } from "../lib/quant-core/base-map/frames";
import { mondayOf } from "../lib/quant-core/base-map/weekly";
import type { BaseMapDoc } from "../lib/quant-core/base-map/types";
import type { OhlcvBar } from "../lib/ta-command-center/types";

export { BM_PARAMS, DEFAULT_BM_PARAMS, bmConfigFrom, cleanBmParams, type BmParams } from "../lib/quant-core/base-map/params";

export interface UseBaseMapArgs {
  dailyBars: readonly OhlcvBar[]; enabled: boolean;
  /** false = phiên cuối còn đang chạy. */ lastClosed?: boolean;
  /** Bỏ trống = suy theo thứ Sáu; tuần nghỉ lễ kết thúc sớm phải truyền true. */ weekClosed?: boolean;
  priceBasis?: string | null; /** Biên độ sàn (%): xem BaseMapOptions. */ dailyLimitPct?: number | null; dailyLimitBefore?: BaseMapsOptions["dailyLimitBefore"]; listingDate?: string | null;
  config?: BaseMapsOptions["config"]; stages?: BaseMapsOptions["stages"];
  /** Phát lại: chỉ số nến ngày cuối được phép biết; null = xem tới hiện tại. */ replayIndex?: number | null;
}
export type BaseMapDocs = { D: BaseMapDoc; W: BaseMapDoc };
export interface UseBaseMap { docs: BaseMapDocs | null; error: string | null }

export function computeBaseMaps(a: UseBaseMapArgs): UseBaseMap {
  if (!a.enabled || !a.dailyBars.length) return { docs: null, error: null };
  const n = a.dailyBars.length, end = a.replayIndex == null ? n - 1 : Math.min(n - 1, Math.max(0, Math.floor(a.replayIndex))), past = end < n - 1;
  try {
    const bars = past ? a.dailyBars.slice(0, end + 1) : [...a.dailyBars];
    return {
      docs: buildBaseMaps(bars, {
        // Nến trong quá khứ chắc chắn đã đóng; tuần đã hết khi phiên kế tiếp thuộc tuần sau (chỉ là lịch, không dùng giá của phiên đó).
        lastClosed: past ? true : a.lastClosed, weekClosed: past ? mondayOf(a.dailyBars[end + 1].date) > mondayOf(a.dailyBars[end].date) : a.weekClosed,
        priceBasis: a.priceBasis, dailyLimitPct: a.dailyLimitPct, dailyLimitBefore: a.dailyLimitBefore, listingDate: a.listingDate, config: a.config,
        // Giai đoạn tuần tính sẵn không cắt theo ngày được (tuần dở dang) -> khi phát lại để bộ tính tự suy từ nến đã cắt.
        stages: past ? (a.stages?.D ? { D: a.stages.D.slice(0, end + 1) } : undefined) : a.stages,
      }),
      error: null,
    };
  } catch (e) { return { docs: null, error: e instanceof Error ? e.message : String(e) }; }
}

export function useBaseMap(args: UseBaseMapArgs): UseBaseMap {
  const { dailyBars, enabled, lastClosed, weekClosed, priceBasis, dailyLimitPct, dailyLimitBefore, listingDate, config, stages, replayIndex } = args;
  const configKey = JSON.stringify(config ?? null); // nơi gọi dựng object mới mỗi lần vẽ cũng không tính lại
  return useMemo(() => computeBaseMaps({ dailyBars, enabled, lastClosed, weekClosed, priceBasis, dailyLimitPct, dailyLimitBefore, listingDate, config, stages, replayIndex }),
    [dailyBars, enabled, lastClosed, weekClosed, priceBasis, dailyLimitPct, dailyLimitBefore, listingDate, configKey, stages, replayIndex]); // eslint-disable-line react-hooks/exhaustive-deps
}
