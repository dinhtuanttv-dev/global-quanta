// Elliott Pro v5 · EV0 — dải tỷ lệ theo dữ liệu VN (Y-6). Bảng tĩnh sinh bởi scripts/elliott-v5-bands.ts (dữ liệu < 2025).
import { BANDS_V1, BANDS_V1_HASH } from "./bandsV1";

export type BandKind = "W2/W1" | "W3/W1" | "W4/W3" | "W5/W1" | "B/A" | "C/A";
export interface Band {
  kind: BandKind; n: number;
  p10: number; p25: number; p50: number; p75: number; p90: number;
  /** Số cấu trúc 2020–2024 dùng để kiểm độ phủ; coverage = tỉ lệ rơi trong p25–p75 (danh nghĩa 50%). */
  nTest: number; coverage: number | null; coverage1090: number | null;
  /** Mức "theo sách" (tâm tham chiếu) + số trang. */
  book: number; page: string;
}
export { BANDS_V1_HASH };
export const BAND_TITLE: Record<BandKind, string> = {
  "W2/W1": "sóng 2 / sóng 1", "W3/W1": "sóng 3 / sóng 1", "W4/W3": "sóng 4 / sóng 3", "W5/W1": "sóng 5 / sóng 1", "B/A": "B / A (zigzag)", "C/A": "C / A",
};

export function empiricalBands(kind: BandKind): Band | null {
  return ((BANDS_V1 as unknown as Record<string, Band | null>)[kind] ?? null);
}

/** Vị trí một tỷ lệ trong dải VN: "dưới p10" | "p10–p25" | "p25–p75" | "p75–p90" | "trên p90". */
export function bandZone(b: Band, r: number): "below-p10" | "p10-p25" | "p25-p75" | "p75-p90" | "above-p90" {
  if (r < b.p10) return "below-p10";
  if (r < b.p25) return "p10-p25";
  if (r <= b.p75) return "p25-p75";
  if (r <= b.p90) return "p75-p90";
  return "above-p90";
}
export const BAND_ZONE_VI = { "below-p10": "dưới p10", "p10-p25": "p10–p25", "p25-p75": "trong dải 25–75%", "p75-p90": "p75–p90", "above-p90": "trên p90" } as const;
