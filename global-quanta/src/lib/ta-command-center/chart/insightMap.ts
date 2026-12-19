// T-066 PR4 (frontend): đọc `map` (MapItemV1) của Gateway (FEATURE_INSIGHT_MAP) và gắn nhãn bằng chứng + "chưa rõ hướng" lên các hình Pring.
// Yêu cầu người dùng 20/12: MỌI mô hình vẫn hiển thị; mô hình chưa qua bộ đối chiếu mang nhãn "chưa đối chiếu", KHÔNG bị ẩn. Cờ tắt -> không có `map`
// -> hàm này không đổi gì (trả đúng mảng đầu vào), giao diện y như trước. Mô tả, chưa kiểm định; không phải tín hiệu mua.
import type { PringInsightShape } from "./pringScene";

export type EvidenceLevel = "unverified" | "engine-match";
export type MapStatus = "forming" | "breakout" | "confirmed" | "failed" | "target";
export interface MapItemLite {
  id: string; tf: "D" | "W"; direction: "up" | "down" | "unclear"; evidence: { level: EvidenceLevel; note: string; filterLabel?: string | null; passed?: string[] };
  /** Các trường dưới đây chỉ cần cho mục của bộ lọc khác (CAN SLIM, IHS, Base): liệt kê trong thẻ. */
  source?: string; label?: string; status?: MapStatus; knownAt?: string; levels?: { named?: { label: string; kind: string; price: number }[] }; series?: { stale?: boolean };
}
export interface InsightMapDoc { v: number; items: MapItemLite[] }

export const MAP_STATUS_VI: Record<MapStatus, string> = { forming: "đang hình thành", breakout: "đã phá vỡ", confirmed: "đã xác nhận", failed: "thất bại", target: "đạt mục tiêu" };
export const SOURCE_VI: Record<string, string> = { camslim: "CAN SLIM", ihs: "Vai đầu vai ngược", "base-breakout": "Base Breakout", sepa: "SEPA Minervini" };
/** Các mục của bộ lọc KHÁC Pring (Pring đã có thẻ riêng). */
export const otherSourceItems = (map: InsightMapDoc | null | undefined): MapItemLite[] => (map?.items ?? []).filter((i) => i.source && i.source !== "pring");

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
