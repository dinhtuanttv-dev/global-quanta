// FILE SINH TỰ ĐỘNG bởi scripts/elliott-v5-bands.ts (2026-12-24) — KHÔNG SỬA TAY.
// Dữ liệu < 2025-01-01; phân vị học trên cấu trúc kết thúc < 2020-01-01; độ phủ (coverage = tỉ lệ rơi trong p25–p75) kiểm trên 2020–2024.
// Bỏ 2 mốc buildJointV42 văng lỗi (lỗi có sẵn của engine, ghi trong PR).
// Mẫu: 31 mã (VNINDEX + VN30), cây ew-v4.2 chung Tuần -> Ngày dựng ở mỗi mốc cuối năm 2012–2024.
export const BANDS_V1_HASH = "8b2e740aa543d033";
export const BANDS_V1 = {
 "W2/W1": {
  "kind": "W2/W1",
  "n": 979,
  "p10": 0.297,
  "p25": 0.419,
  "p50": 0.571,
  "p75": 0.75,
  "p90": 0.869,
  "nTest": 933,
  "coverage": 0.471,
  "coverage1090": 0.763,
  "book": 0.618,
  "page": "tr. 41"
 },
 "W3/W1": {
  "kind": "W3/W1",
  "n": 979,
  "p10": 1,
  "p25": 1.379,
  "p50": 1.742,
  "p75": 2.591,
  "p90": 3.479,
  "nTest": 933,
  "coverage": 0.494,
  "coverage1090": 0.785,
  "book": 1.618,
  "page": "tr. 41"
 },
 "W4/W3": {
  "kind": "W4/W3",
  "n": 979,
  "p10": 0.2,
  "p25": 0.263,
  "p50": 0.342,
  "p75": 0.444,
  "p90": 0.541,
  "nTest": 933,
  "coverage": 0.496,
  "coverage1090": 0.794,
  "book": 0.382,
  "page": "tr. 42"
 },
 "W5/W1": {
  "kind": "W5/W1",
  "n": 979,
  "p10": 0.463,
  "p25": 0.722,
  "p50": 1.2,
  "p75": 2,
  "p90": 3.209,
  "nTest": 933,
  "coverage": 0.488,
  "coverage1090": 0.792,
  "book": 1,
  "page": "tr. 42"
 },
 "B/A": {
  "kind": "B/A",
  "n": 1948,
  "p10": 0.288,
  "p25": 0.391,
  "p50": 0.541,
  "p75": 0.712,
  "p90": 0.817,
  "nTest": 1809,
  "coverage": 0.534,
  "coverage1090": 0.789,
  "book": 0.618,
  "page": "tr. 42"
 },
 "C/A": {
  "kind": "C/A",
  "n": 2088,
  "p10": 0.543,
  "p25": 0.769,
  "p50": 1.072,
  "p75": 1.555,
  "p90": 2.281,
  "nTest": 1927,
  "coverage": 0.519,
  "coverage1090": 0.811,
  "book": 1,
  "page": "tr. 42"
 }
} as const;
