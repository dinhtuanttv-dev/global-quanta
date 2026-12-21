// Máy trạng thái AI Thần đèn — đặc tả mục 9. Thuần, nhận đồng hồ từ ngoài để test.
// Luật: hai lần chuyển cách ≥ 1,5 s (trừ hành động người dùng); bullish/bearish/alert tự về idle sau 8 s;
// speaking ưu tiên cao nhất (sự kiện hệ thống không cắt ngang); 10 phút không tương tác -> returning -> dormant.
import type { GenieState } from "./types";

export const SM = Object.freeze({ guardMs: 1500, moodHoldMs: 8000, idleTimeoutMs: 10 * 60_000, summonMs: 2500, returnMs: 1500 });
const AWAKE = new Set<GenieState>(["idle", "listening", "thinking", "speaking", "granting", "bullish", "bearish", "alert"]);
const TRANSIENT = new Set<GenieState>(["bullish", "bearish", "alert"]);

export interface SmSnapshot { state: GenieState; since: number; lastInput: number }
export type SmEvent =
  | { type: "SUMMON" } | { type: "DISMISS" } | { type: "TICK" } | { type: "INPUT" }
  | { type: "SET"; state: GenieState; user?: boolean } | { type: "OFFLINE"; offline: boolean };

export const initial = (now: number): SmSnapshot => ({ state: "dormant", since: now, lastInput: now });
export const isAwake = (s: GenieState) => AWAKE.has(s);

export function step(s: SmSnapshot, e: SmEvent, now: number): SmSnapshot {
  const go = (state: GenieState, user = false): SmSnapshot => (state === s.state ? s : { state, since: now, lastInput: user ? now : s.lastInput });
  switch (e.type) {
    case "SUMMON": return s.state === "dormant" || s.state === "returning" || s.state === "offline" ? go("summoning", true) : { ...s, lastInput: now };
    // "offline" (khói xám khi Gateway báo dữ liệu cũ, vd ban đêm) cũng phải đóng được bằng X / Esc / dẫn đường (lỗi có từ #522, sửa 16/12).
    case "DISMISS": return isAwake(s.state) || s.state === "summoning" || s.state === "offline" ? go("returning", true) : s;
    case "INPUT": return { ...s, lastInput: now };
    case "OFFLINE": return e.offline ? (s.state === "dormant" ? s : go("offline")) : s.state === "offline" ? go("idle") : s;
    case "SET": {
      // Đang khép lại / đã ngủ: không SET nào đánh thức lại (kể cả của người dùng) — chỉ SUMMON. Trước đây hẹn giờ "đọc xong"
      // (SET idle, user) rơi vào 1,5 s khép lại thì kéo sân khấu dậy, nên "Mở phân tích" lúc được lúc không (sửa 17/12).
      if (s.state === "returning" || s.state === "dormant") return s;
      if (!e.user) {
        if (now - s.since < SM.guardMs) return s; // guard 1,5 s cho sự kiện hệ thống
        if (s.state === "speaking" && e.state !== "idle") return s; // speaking ưu tiên
        if (!isAwake(s.state)) return s; // không đánh thức đèn đang ngủ bằng sự kiện hệ thống
      }
      return go(e.state, Boolean(e.user));
    }
    case "TICK": {
      const age = now - s.since;
      if (s.state === "summoning" && age >= SM.summonMs) return go("idle");
      if (s.state === "returning" && age >= SM.returnMs) return go("dormant");
      if (TRANSIENT.has(s.state) && age >= SM.moodHoldMs) return go("idle");
      if (isAwake(s.state) && s.state !== "speaking" && now - s.lastInput >= SM.idleTimeoutMs) return go("returning");
      return s;
    }
  }
}
