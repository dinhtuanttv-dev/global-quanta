// Nhật ký (J1 + JK): trạng thái mở / khoá, dữ liệu đã giải mã và tự khoá khi rời trang.
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import useSWR from "swr";
import { HIDDEN_LOCK_MS, isJournalUnlocked, journalApi, subscribeJournal } from "../../../services/journalApi";
import { DEFAULT_JOURNAL_SETTINGS, buildEpisodes, checkRules, journalStats, parseNumberVN, type Fill, type JournalSettings } from "../../../lib/quant-core/journal";

const OPTS = { revalidateOnFocus: false, shouldRetryOnError: false } as const;
export const JOURNAL_KEYS = { status: "journal-status", fills: "journal-fills", settings: "journal-settings", eod: "journal-eod", events: "journal-events", intake: "journal-intake" } as const;

export function useJournalUnlocked(): boolean {
  return useSyncExternalStore(subscribeJournal, isJournalUnlocked, () => false);
}

export function useJournalStatus() {
  return useSWR(JOURNAL_KEYS.status, () => journalApi.status(), OPTS);
}

/** Lệnh + cài đặt + các phép tính dẫn xuất. Chỉ tải khi đã mở khoá; khoá lại -> SWR không còn khoá -> dữ liệu rời bộ nhớ hiển thị. */
export function useJournalData() {
  const unlocked = useJournalUnlocked();
  const fills = useSWR<Fill[]>(unlocked ? JOURNAL_KEYS.fills : null, () => journalApi.fills(), OPTS);
  const settings = useSWR<JournalSettings>(unlocked ? JOURNAL_KEYS.settings : null, () => journalApi.settings(), OPTS);
  const s = settings.data ?? DEFAULT_JOURNAL_SETTINGS;
  const derived = useMemo(() => {
    const list = fills.data ?? [];
    const episodes = buildEpisodes(list, s);
    return { episodes, stats: journalStats(episodes), rules: checkRules(episodes, list, s) };
  }, [fills.data, s]);
  return {
    unlocked, fills: fills.data ?? [], settings: s, ...derived,
    isLoading: unlocked && (fills.isLoading || settings.isLoading),
    error: fills.error ?? settings.error ?? null,
    reloadFills: fills.mutate, reloadSettings: settings.mutate,
  };
}

/** Khoá khi tab bị ẩn quá 5 phút (đổi ứng dụng, khoá màn hình). Không khoá khi chỉ chuyển cửa sổ ngắn. */
export function useAutoLockWhenHidden(enabled: boolean) {
  const lock = useCallback(() => { void journalApi.lock(); }, []);
  useEffect(() => {
    if (!enabled || typeof document === "undefined") return;
    let hiddenAt: number | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onVis = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        timer = setTimeout(lock, HIDDEN_LOCK_MS);
      } else {
        if (timer) clearTimeout(timer);
        timer = null;
        if (hiddenAt != null && Date.now() - hiddenAt >= HIDDEN_LOCK_MS) lock();
        hiddenAt = null;
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => { document.removeEventListener("visibilitychange", onVis); if (timer) clearTimeout(timer); };
  }, [enabled, lock]);
}

/** Ô số nhập tay: "95.500", "95,5", "95.5", "500,000,000" theo cùng quy tắc với file CSV; trống -> null, không đọc được -> NaN (Gateway từ chối). */
export const numVN = (v: string): number | null => (v.trim() === "" ? null : parseNumberVN(v) ?? NaN);
export const fmtVnd = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "—" : `${Math.round(v).toLocaleString("vi-VN")} đ`);
export const fmtPct = (v: number | null | undefined, d = 1) => (v == null || !Number.isFinite(v) ? "—" : `${(v * 100).toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d })}%`);
export const fmtNum = (v: number | null | undefined, d = 2) => (v == null || !Number.isFinite(v) ? "—" : v.toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d }));
export const fmtDateVi = (d?: string | null) => (d ? d.split("-").reverse().join("/") : "—");
export const fmtTimeVi = (iso?: string | null) => (iso ? new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "—");
