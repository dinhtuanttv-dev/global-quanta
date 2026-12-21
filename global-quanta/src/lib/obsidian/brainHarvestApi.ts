// T-109: gọi /api/brain/harvest trên Gateway (FEATURE_BRAIN_HARVEST). Chỉ chủ dự án, chỉ người đã hỏi câu đó.
import { getAccessToken } from "../../services/api";
import { marketUrl, MarketApiError } from "../../services/marketDataClient";

/** Lưu câu trả lời bậc D (Gateway giữ bản đã kiểm theo answerId) → đường dẫn ghi chú trong kho. */
export async function saveHarvest(answerId: string, title?: string): Promise<{ path: string }> {
  const token = await getAccessToken();
  if (!token) throw new MarketApiError("Cần đăng nhập để lưu vào Thu hoạch.", 401, {});
  const res = await fetch(marketUrl("/api/brain/harvest/save"), { method: "POST", cache: "no-store", signal: AbortSignal.timeout(15_000),
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ answerId, ...(title ? { title } : {}) }) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new MarketApiError(body?.error ?? `Lỗi ${res.status}`, res.status, body ?? {});
  return body as { path: string };
}
