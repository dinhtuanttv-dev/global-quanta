// T-253 (cờ taSeason) — dữ liệu và lựa chọn của Mùa vụ. Dùng lịch sử giá NGÀY điều chỉnh sẵn có (cổ phiếu từ 2013, VN-Index từ 2000), chỉ tải khi
// lớp bật. Lớp tắt: không tải, không tính, `items` luôn là cùng một mảng rỗng nên chart không vẽ lại.
import { useCallback, useMemo, useState } from "react";
import { useElliottHistory } from "../../../../hooks/useElliottHistory";
import { futureDates } from "../../../../lib/ta-command-center/chart/futureDates";
import type { SceneItem } from "../../../../lib/ta-command-center/chart/scene";
import { vnDay } from "../../../../lib/ta-command-center/liveBar";
import { isIntradayTf, type Timeframe } from "../../../../lib/ta-command-center/TimeframeController";
import type { OhlcvBar } from "../../../../lib/ta-command-center/types";
import { SEASON_PREFS_KEY, buildSeason, parseSeasonPrefs, seasonBands, type SeasonData, type SeasonPrefs } from "./seasonModel";

const NONE: SceneItem[] = [], NO_BARS: OhlcvBar[] = [];
const read = (): SeasonPrefs => { try { return parseSeasonPrefs(window.localStorage.getItem(SEASON_PREFS_KEY)); } catch { return parseSeasonPrefs(null); } };

export interface Season { on: boolean; prefs: SeasonPrefs; set: (p: Partial<SeasonPrefs>) => void; data: SeasonData | null; /** Lý do chưa có đường; null = có. */ status: string | null; today: string; items: SceneItem[] }

export function useSeason(a: { on: boolean; ticker: string; dailyBars: OhlcvBar[]; chartBars: OhlcvBar[]; timeframe: Timeframe }): Season {
  const { on, ticker, timeframe } = a, [prefs, setPrefs] = useState<SeasonPrefs>(read), today = vnDay();
  const set = useCallback((p: Partial<SeasonPrefs>) => setPrefs((q) => {
    const n = { ...q, ...p };
    try { window.localStorage.setItem(SEASON_PREFS_KEY, JSON.stringify(n)); } catch { /* bộ nhớ bị chặn: chỉ mất phần nhớ */ }
    return n;
  }), []);
  const hist = useElliottHistory(on ? ticker : null, "D"), history = on && hist.data?.symbol === ticker ? hist.data.bars : null;
  const daily = on ? a.dailyBars : NO_BARS, chartBars = on && prefs.zones && prefs.onChart && !isIntradayTf(timeframe) ? a.chartBars : NO_BARS;
  const data = useMemo(() => (history ? buildSeason({ history, daily, today, mode: prefs.mode }) : null), [history, daily, today, prefs.mode]);
  const items = useMemo(() => {
    if (!data?.zones.length || !chartBars.length) return NONE;
    const dates = chartBars.map((b) => b.date), ahead = futureDates(dates);
    return seasonBands(data, dates[0], ahead[ahead.length - 1] ?? dates[dates.length - 1]);
  }, [data, chartBars]);
  const status = !on ? null : hist.isLoading ? "Đang tải lịch sử giá…" : hist.error || !hist.enabled || !history ? "Chưa tải được lịch sử giá dài của mã này." : !data?.years.length ? `Mã chưa có năm trọn vẹn nào trong ${prefs.mode} năm trước ${data?.current}.` : null;
  return { on, prefs, set, data, status, today, items };
}
