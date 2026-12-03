// Elliott Pro v4 · EW5: mô hình ew-v4.2 trên lịch sử dài Gateway (Ngày) — dùng chung cho panel và lớp chart.
//   Mỗi bộ dữ liệu lịch sử chỉ dựng cây một lần (bộ nhớ đệm theo đối tượng dữ liệu SWR; ~0,1 giây cho 6.400 phiên).
import { useMemo } from "react";
import { buildV4Model, type V4Model } from "../lib/quant-core/elliott/v4/panelModel";
import { useElliottHistory, type ElliottHistory } from "./useElliottHistory";

const cache = new WeakMap<ElliottHistory, V4Model | null>();

export function v4ModelOf(h: ElliottHistory): V4Model | null {
  let m = cache.get(h);
  if (m === undefined) {
    try { m = buildV4Model(h.bars.map((b) => ({ time: b.date, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume }))); }
    catch { m = null; }
    cache.set(h, m);
  }
  return m;
}

/** symbol = null -> không tải (VD lớp đang tắt và panel đang đóng). */
export function useElliottV4(symbol: string | null) {
  const h = useElliottHistory(symbol, "D");
  const model = useMemo(() => (h.data ? v4ModelOf(h.data) : null), [h.data]);
  return { model, history: h.data, error: h.error, isLoading: h.isLoading, enabled: h.enabled };
}
