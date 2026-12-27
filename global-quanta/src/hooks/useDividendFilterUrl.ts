// useDividendFilterUrl - va lo hong #7 (mat filter khi F5).
// Dong bo DividendFilter voi URL query params -> chia se link duoc,
// F5 khong mat trang thai. BAN VIET LAI CHO VITE: Project B khong co
// next.config, khong co react-router-dom -> khong the dung next/navigation.
// Thay bang URLSearchParams thuan + window.history.replaceState (khong
// router, khong reload trang, hanh vi tuong duong ban goc).

import { useEffect, useRef, useCallback } from "react";
import { DEFAULT_FILTER, type DividendFilter } from "../lib/quant-cotuc";
import { FILTER_ENUM, FILTER_NUM } from "../lib/cotuc/screenerPrefs";

export const FILTER_URL_KEYS: (keyof DividendFilter)[] = [
  "minYield", "minRoe", "maxPe", "maxDebt", "minFscore",
  "trend", "phase", "upcomingGDKHQ", "upcomingAGM", "hideRiskFlags", "hideTraps", "minQuintile", "searchQ",
  "hideStaleEvents", "onlyDividend12m", "showUnknown",
];

/** T-277: đọc bộ lọc từ query; giá trị hỏng / ngoài miền bị bỏ hoặc kẹp (trước: NaN lọt vào bộ lọc). */
export function filterFromQuery(search: string): Partial<DividendFilter> {
  const params = new URLSearchParams(search), out: Record<string, unknown> = {};
  for (const key of FILTER_URL_KEYS) {
    const raw = params.get(key);
    if (raw === null) continue;
    if (typeof DEFAULT_FILTER[key] === "boolean") { if (raw === "true" || raw === "false") out[key] = raw === "true"; }
    else if (FILTER_NUM[key]) { const v = raw.trim() === "" ? NaN : Number(raw), [lo, hi] = FILTER_NUM[key]!; if (Number.isFinite(v)) out[key] = Math.min(hi, Math.max(lo, v)); }
    else if (FILTER_ENUM[key]) { if (FILTER_ENUM[key]!.includes(raw)) out[key] = raw; }
    else out[key] = raw.slice(0, 60);
  }
  return out as Partial<DividendFilter>;
}
/** Query mới: chỉ đổi khoá của bộ lọc, giữ nguyên tham số khác (trước: xoá sạch). */
export function filterToQuery(search: string, f: DividendFilter): string {
  const params = new URLSearchParams(search);
  for (const key of FILTER_URL_KEYS) {
    const val = f[key];
    if (val !== DEFAULT_FILTER[key] && val !== "" && val !== undefined) params.set(key, String(val)); else params.delete(key);
  }
  return params.toString();
}

export function useDividendFilterUrl(filter: DividendFilter, setFilter: (f: DividendFilter) => void) {
  const didInit = useRef(false);

  // Doc filter tu URL khi mount lan dau (chi 1 lan, giong ban goc dung [])
  useEffect(() => {
    if (didInit.current) return;
    didInit.current = true;
    const fromUrl = filterFromQuery(window.location.search);
    if (Object.keys(fromUrl).length > 0) setFilter({ ...DEFAULT_FILTER, ...fromUrl });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const syncToUrl = useCallback((f: DividendFilter) => {
    const query = filterToQuery(window.location.search, f);
    const newUrl = `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`;
    // replaceState thay vi router.replace: khong reload, khong them history entry
    window.history.replaceState(null, "", newUrl);
  }, []);

  useEffect(() => { syncToUrl(filter); }, [filter, syncToUrl]);
}
