// T-198: gọi giọng đọc Chirp 3: HD qua Gateway (/api/genie/tts). Khoá nằm ở Gateway, trình duyệt chỉ nhận MP3.
// Gateway báo tắt / chưa có khoá / hết hạn mức (404, 503) → nghỉ 10 phút, trong lúc đó sân khấu dùng ngay giọng trình duyệt (không chờ lỗi mỗi câu).
import { marketUrl } from "../../services/marketDataClient";

export const TTS_BACKOFF_MS = 10 * 60_000;
let offUntil = 0;

export async function fetchGenieTts(text: string, signal: AbortSignal, now: () => number = Date.now): Promise<Blob> {
  if (now() < offUntil) throw new Error("tts nghỉ");
  const r = await fetch(marketUrl("/api/genie/tts"), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }), signal });
  if (!r.ok) { if (r.status === 404 || r.status === 503) offUntil = now() + TTS_BACKOFF_MS; throw new Error(`tts ${r.status}`); }
  const b = await r.blob();
  if (!b.size) throw new Error("tts rỗng");
  return b;
}
export function __resetTtsBackoff(): void { offUntil = 0; }
