// IH5 (16/12/2026): kiểu dữ liệu bộ lọc Vai đầu vai ngược — khớp đầu ra Gateway `ihsV1.js` (engine ihs-1.0.0) / KV strategies:ihs.
// Chỉ mô tả, chưa kiểm định (prereg IHS-r1: docs/ihs/05_PREREG_IHS-r1.md).

export type IhsStatus = "FORMING" | "SETUP" | "WEAK_BREAKOUT" | "BREAKOUT" | "POST_BREAKOUT" | "EXTENDED" | "TARGET" | "FAILED";
export type IhsKind = "CONTINUATION" | "BOTTOM" | "OTHER";

export interface IhsPoint { date: string; price: number | null; idx: number }
export interface IhsCheck { key: string; label: string; norm: string; ok: boolean | null; value: number | null }

export interface IhsGeometry {
  engine: string;
  status: IhsStatus;
  statusLabel: string;
  label: string;
  kind: IhsKind;
  kindLabel: string;
  variant: "SIMPLE" | "COMPLEX";
  rsShape: "base" | null;
  level: "mid" | "large";
  leftShoulder: IhsPoint;
  neckA: IhsPoint;
  head: IhsPoint;
  neckB: IhsPoint;
  rightShoulder: IhsPoint;
  neckline: { from: IhsPoint; to: IhsPoint; flat: boolean; slopePct: number | null; touches: IhsPoint[] };
  headDepthPct: number | null;
  patternBars: number;
  months: number | null;
  timeRatio: number | null;
  caption: string;
  neck: number | null;
  trigger: number | null;
  buyZoneTop: number | null;
  target: number | null;
  stops: { type2: number | null; type3: number | null; type3Date: string; type3Fallback: boolean; type4: number | null } | null;
  targetBars: number;
  stages: { n: number; key: "left" | "head" | "right"; label: string; from: string; to: string }[];
  breakout: { date: string; idx: number; close: number | null; volRatio: number | null } | null;
  checklist: IhsCheck[];
  std: number | null;
  daysSinceBreakout?: number;
}

export interface IhsResult {
  ticker: string;
  name: string | null;
  sector: string | null;
  status: IhsStatus;
  statusLabel: string;
  date: string;
  kind: IhsKind;
  variant: "SIMPLE" | "COMPLEX";
  metrics: { score: number; std: number | null; close: number; neck: number | null; trigger: number | null; headDepthPct: number | null; patternBars: number; volRatio: number | null };
  ihs: IhsGeometry;
  liquidity: { price: number; avgValue20: number };
}

export interface IhsDoc {
  strategy: "ihs";
  engine: string;
  evidence?: { label: string; reason: string };
  statusCounts: Partial<Record<IhsStatus, number>>;
  kindCounts: Partial<Record<IhsKind, number>>;
  generatedAt: string;
  dataAsOf: string;
  universeCount: number;
  scannedCount: number;
  resultCount: number;
  results: IhsResult[];
  disclaimer: string;
}

export const IHS_STATUS_SHORT: Record<IhsStatus, string> = {
  FORMING: "Đang hình thành", SETUP: "Chờ phá vỡ", WEAK_BREAKOUT: "Vượt cổ < 3%", BREAKOUT: "Phá vỡ",
  POST_BREAKOUT: "Sau phá vỡ", EXTENDED: "Quá vùng mua", TARGET: "Đạt mục tiêu", FAILED: "Phủ nhận mẫu",
};
export const IHS_STATUS_TONE: Record<IhsStatus, "up" | "info" | "warn" | "down" | "muted"> = {
  FORMING: "muted", SETUP: "info", WEAK_BREAKOUT: "warn", BREAKOUT: "up", POST_BREAKOUT: "up", EXTENDED: "warn", TARGET: "info", FAILED: "down",
};
export const IHS_KIND_SHORT: Record<IhsKind, string> = { CONTINUATION: "Tiếp diễn", BOTTOM: "Đáy", OTHER: "Khác" };

export function isIhsStatus(s: string | null | undefined): s is IhsStatus {
  return !!s && s in IHS_STATUS_SHORT;
}

/** Giá đường cổ tại một ngày (nội suy tuyến tính theo thứ tự phiên giữa hai đầu mút đã gửi). */
export function neckAt(g: IhsGeometry, idx: number): number | null {
  const a = g.neckline.from, b = g.neckline.to;
  if (a.price == null || b.price == null) return null;
  if (b.idx === a.idx) return a.price;
  return a.price + ((b.price - a.price) * (idx - a.idx)) / (b.idx - a.idx);
}
