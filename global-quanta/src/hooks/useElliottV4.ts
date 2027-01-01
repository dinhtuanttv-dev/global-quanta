// Elliott Pro v4 · EW5: mô hình ew-v4.2 trên lịch sử dài Gateway (Ngày) — dùng chung cho panel và lớp chart.
//   Mỗi bộ dữ liệu lịch sử chỉ dựng cây một lần (bộ nhớ đệm theo đối tượng dữ liệu SWR; ~0,1 giây cho 6.400 phiên).
import { useMemo, useSyncExternalStore } from "react";
import { buildV4Model, type V4Model } from "../lib/quant-core/elliott/v4/panelModel";
import { officialCount, type OfficialCount } from "../lib/quant-core/elliott/v52/panel";
import { useElliottHistory, type ElliottHistory } from "./useElliottHistory";
import { useElliottMapUser } from "./useElliottMapUser";
import { useMarketFeatures } from "./useMarketFeatures";
import type { PinSnap } from "../lib/quant-core/elliott/v52/pin";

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

const candlesOf = (h: ElliottHistory) => h.bars.map((b) => ({ time: b.date, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume }));
const official = new WeakMap<ElliottHistory, Map<string, OfficialCount>>();
/** EW-55: một cách đếm v5.3 cho mỗi (bộ dữ liệu, danh sách ghim); thẻ, lớp chart và Bản tin dùng lại cùng một kết quả. */
export function officialOf(h: ElliottHistory, pins: readonly string[], more: { snap?: PinSnap | null; pick?: string | null; std?: boolean; clear?: boolean; read?: boolean } = {}): OfficialCount {
  const per = official.get(h) ?? new Map<string, OfficialCount>(), key = [...pins].sort().join(",") + (more.std ? `|std${more.clear ? "|clear" : ""}|${more.pick ?? ""}|${more.snap ? `${more.snap.id}@${JSON.stringify(more.snap.root)}` : ""}` : "");
  official.set(h, per);
  let m = per.get(key);
  if (!m) { m = officialCount(candlesOf(h), { symbol: h.symbol, pins, closeOnlyUntil: h.closeOnlyUntil, ...(more.std ? more : {}) }); per.set(key, m); }
  return m;
}
const NO_PINS: string[] = [];

/** EW-56: cách đếm đang XEM của từng mã, dùng chung cho thẻ, Bản đồ và lớp chart. Chỉ trong phiên đang mở; muốn giữ lâu dài thì ghim. */
const picks = new Map<string, string>(), subs = new Set<() => void>();
export function setElliottPick(symbol: string, id: string | null) { if (id) picks.set(symbol, id); else picks.delete(symbol); subs.forEach((f) => f()); }
export const useElliottPick = (symbol: string | null) => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => (symbol ? picks.get(symbol) ?? null : null), () => null);

/** symbol = null -> không tải (VD lớp đang tắt và panel đang đóng). `useOfficial` = đọc cách đếm v5.3 thay cây v4.2 (cờ elliottOfficial). */
export function useElliottV4(symbol: string | null, useOfficial = false) {
  const h = useElliottHistory(symbol, "D"), user = useElliottMapUser(useOfficial ? symbol : null), pins = user.data?.pins ?? NO_PINS;
  const feat = useMarketFeatures(), std = feat.elliottStyle && useOfficial, clear = std && feat.elliottClear, read = clear && feat.elliottRead, pick = useElliottPick(std ? symbol : null), snap = (std && user.data?.snap) || null;
  const count = useMemo(() => (useOfficial && h.data ? officialOf(h.data, pins, { std, pick, snap, clear, read }) : null), [useOfficial, h.data, pins, std, pick, snap, clear, read]);
  const model = useMemo(() => (useOfficial ? count?.model ?? null : h.data ? v4ModelOf(h.data) : null), [useOfficial, count, h.data]);
  return { model, official: count, history: h.data, error: h.error, isLoading: h.isLoading, enabled: h.enabled };
}
