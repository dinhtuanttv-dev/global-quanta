// T-066 PR4 (frontend): đọc `map` (MapItemV1) của Gateway (FEATURE_INSIGHT_MAP) và gắn nhãn bằng chứng + "chưa rõ hướng" lên các hình Pring.
// Yêu cầu người dùng 20/12: MỌI mô hình vẫn hiển thị; mô hình chưa qua bộ đối chiếu mang nhãn "chưa đối chiếu", KHÔNG bị ẩn. Cờ tắt -> không có `map`
// -> hàm này không đổi gì (trả đúng mảng đầu vào), giao diện y như trước. Mô tả, chưa kiểm định; không phải tín hiệu mua.
import type { PringInsightShape } from "./pringScene";

export type EvidenceLevel = "unverified" | "engine-match";
export interface MapItemLite { id: string; tf: "D" | "W"; direction: "up" | "down" | "unclear"; evidence: { level: EvidenceLevel; note: string } }
export interface InsightMapDoc { v: number; items: MapItemLite[] }

/** Chữ ngắn của nhãn bằng chứng, dùng trên thẻ và trên chart. */
export const EVIDENCE_VI: Record<EvidenceLevel, string> = { "engine-match": "khớp engine", unverified: "chưa đối chiếu" };
export const UNCLEAR_VI = "chưa rõ hướng";

/**
 * Gắn `evidence` và `unclear` vào từng hình theo `map` (khoá `pring|<tf>|<key>`). Không có `map` hoặc không có mục khớp -> hình giữ nguyên.
 * Trả mảng MỚI chỉ khi có thay đổi; không sửa mảng đầu vào.
 */
export function attachMapEvidence<T extends PringInsightShape>(patterns: T[], map: InsightMapDoc | null | undefined, tf: "D" | "W"): T[] {
  if (!map?.items?.length || !patterns.length) return patterns;
  const byId = new Map(map.items.map((i) => [i.id, i]));
  let changed = false;
  const out = patterns.map((p) => {
    const it = byId.get(`pring|${tf}|${p.key}`);
    if (!it) return p;
    changed = true;
    return { ...p, evidence: it.evidence.level, unclear: it.direction === "unclear" } as T;
  });
  return changed ? out : patterns;
}
