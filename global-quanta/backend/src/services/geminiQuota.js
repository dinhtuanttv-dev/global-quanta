// Ngắt chuỗi Gemini khi hết hạn mức (23/12/2026). Công tắc GEMINI_QUOTA_STOP=1, mặc định tắt = y như main.
// Vì sao: gặp 429 "exceeded your current quota", callGeminiJSON từng thử lần lượt mọi mô hình rồi thử lại mỗi mô hình một lần
// (tới 8 yêu cầu cho một việc), chuỗi chat chuyển sang mô hình kế tiếp. Mỗi mô hình có hạn mức riêng nên lỗi ở một mô hình
// kéo các mô hình khác cạn theo. Khi bật: lỗi 429 dừng cả chuỗi, mọi lời gọi Gemini nghỉ tới hết thời gian chờ Google trả về
// (RetryInfo.retryDelay, hoặc 60 giây; trần 1 giờ) rồi mới gọi lại. 503 / quá tải / hết giờ vẫn chuyển mô hình như cũ.

const ON = /^(1|true|on|yes)$/i;
export const GEMINI_QUOTA_DEFAULT_MS = 60_000;
export const GEMINI_QUOTA_MAX_MS = 3_600_000;

let quotaUntil = 0;

export const geminiQuotaStopOn = (env = process.env) => ON.test(String(env?.GEMINI_QUOTA_STOP ?? "").trim());

/** Lỗi 429 / hết hạn mức (không tính 503 quá tải). */
export function isGeminiQuotaError(e) {
  if (e?.status === 429 || e?.statusCode === 429) return true;
  return /\b429\b|resource.?exhausted|exceeded your current quota|quota exceeded/i.test(String(e?.message ?? e ?? ""));
}

/** Thời gian chờ từ phần thân lỗi của Google ("retryDelay": "37s" hoặc "retry in 37.2s"). Không đọc được → mặc định. */
export function quotaDelayMs(text) {
  const s = String(text ?? "");
  const m = s.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i) ?? s.match(/retry in (\d+(?:\.\d+)?)\s*s/i);
  const ms = m ? Math.ceil(Number(m[1]) * 1000) : GEMINI_QUOTA_DEFAULT_MS;
  return Math.min(Math.max(ms, 1_000), GEMINI_QUOTA_MAX_MS);
}

export function noteGeminiQuota(ms, now = Date.now()) {
  quotaUntil = Math.max(quotaUntil, now + Math.min(Math.max(ms, 0), GEMINI_QUOTA_MAX_MS));
  return quotaUntil;
}

/** > 0 khi đang nghỉ vì hết hạn mức (số mili giây còn lại). */
export const geminiQuotaWaitMs = (now = Date.now()) => Math.max(0, quotaUntil - now);

export const resetGeminiQuota = () => { quotaUntil = 0; };

/** Lỗi "đang nghỉ vì hết hạn mức": status 429 để các bộ phân loại lỗi sẵn có (quota / RATE_LIMIT) nhận đúng. */
export function geminiQuotaError(waitMs) {
  const sec = Math.ceil(waitMs / 1000);
  return Object.assign(new Error(`Gemini 429: hết hạn mức (quota), nghỉ thêm ${sec} giây trước khi gọi lại.`), { status: 429, quota: true, retryAfter: sec });
}
