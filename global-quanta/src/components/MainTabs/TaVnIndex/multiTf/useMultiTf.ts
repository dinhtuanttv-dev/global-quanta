// T-254 (cờ taMultiTf) — trạng thái đa khung, nhớ trên máy. Cờ tắt: luôn tắt, không ghi khoá nào.
import { useCallback, useMemo, useState } from "react";
import { isIntradayTf, type Timeframe } from "../../../../lib/ta-command-center/TimeframeController";
import { MAX_COMPANIONS, MULTI_TF_KEY, nextFrame, normalizeFrames, parseMultiTf, swapFrames, type MultiTfPrefs } from "./multiTfModel";

const read = (): MultiTfPrefs => { try { return parseMultiTf(window.localStorage.getItem(MULTI_TF_KEY)); } catch { return parseMultiTf(null); } };

export interface MultiTf {
  on: boolean; frames: Timeframe[]; /** Có chart phụ cần nến phút / nến giờ. */ needMinutes: boolean; needHours: boolean;
  toggle: () => void; setFrame: (k: number, tf: Timeframe) => void; add: (() => void) | null; /** Đóng chart phụ cuối cùng = thoát đa khung. */ remove: (k: number) => void;
}
export function useMultiTf(enabled: boolean, main: Timeframe, fourHour: boolean): MultiTf {
  const [prefs, setPrefs] = useState<MultiTfPrefs>(read);
  const save = useCallback((next: MultiTfPrefs) => {
    setPrefs(next);
    try { window.localStorage.setItem(MULTI_TF_KEY, JSON.stringify(next)); } catch { /* bộ nhớ bị chặn: chỉ mất phần nhớ */ }
  }, []);
  // Chart chính đổi sang khung của một chart phụ -> hai bên đổi chỗ ngay trong lần vẽ này (không nhấp nháy hai chart cùng khung).
  const [seen, setSeen] = useState(main);
  let frames = prefs.frames;
  if (seen !== main) {
    frames = swapFrames(frames, seen, main);
    setSeen(main);
    if (frames.some((f, k) => f !== prefs.frames[k])) setPrefs({ ...prefs, frames });
  }
  const on = enabled && prefs.on;
  const shown = useMemo(() => (on ? normalizeFrames(frames, main, fourHour) : []), [on, frames, main, fourHour]);
  return {
    on, frames: shown,
    needMinutes: shown.some((f) => isIntradayTf(f) && f !== "4H"), needHours: shown.includes("4H"),
    toggle: () => save({ on: !prefs.on, frames: prefs.on ? prefs.frames : normalizeFrames(prefs.frames, main, fourHour) }),
    // Chọn khung mà chart phụ khác đang dùng -> hai chart phụ đổi chỗ.
    setFrame: (k, tf) => save({ on: true, frames: shown.map((f, j) => (j === k ? tf : f === tf ? shown[k] : f)) }),
    add: shown.length < MAX_COMPANIONS ? () => save({ on: true, frames: [...shown, nextFrame([main, ...shown], fourHour)] }) : null,
    remove: (k) => (shown.length > 1 ? save({ on: true, frames: shown.filter((_, j) => j !== k) }) : save({ on: false, frames: prefs.frames })),
  };
}
