// Wyckoff Pro · WP0 — BẢN MÔ TẢ DUYỆT bộ nhãn giai đoạn 1 (10 mã × Ngày/Tuần).
// Người dùng giao Claude duyệt thay (04/12/2026) và cho phép điều phối GPT. Quy trình + quy ước: docs/wyckoff-pro/10_DUYET_AI.md.
// Mỗi sự kiện: [loại, ngày gần đúng | "từ..đến" | ">mức@ngày" / "<mức@ngày" (nến đầu tiên đóng cửa vượt mức), cạnh?]. Resolver (resolve.ts) lấy nến cực trị trong cửa sổ (±4 phiên Ngày / ±2 tuần Tuần
// nếu chỉ ghi một ngày), cạnh mặc định theo vai trò (SC/ST/Spring/LPS = đáy; AR/SOS = đỉnh ở tích luỹ; ngược lại ở phân phối).
// src: "draft" = giữ gần như nguyên bản nháp; "edit" = sửa bản nháp; "new" = range bản nháp bỏ sót.
import type { Confidence, WyEventType, WyKind } from "../../src/lib/quant-core/wyckoffPro/eval/gold";

export type SpecEvent = [WyEventType, string, ("L" | "H" | "C")?];
export interface SpecStructure {
  kind: WyKind;
  schematic?: 1 | 2 | null;
  slope?: "flat" | "up" | "down";
  /** Mặc định = ngày sự kiện đầu tiên. */
  start?: string;
  ev: SpecEvent[];
  /** Ghi đè biên (mặc định: SC/BC + AR). */
  support?: number;
  resistance?: number;
  creek?: number;
  ice?: number;
  /** Ghi đè ngày bắt đầu pha (null = không có pha đó). */
  B?: string;
  C?: string | null;
  D?: string | null;
  E?: string;
  /** Cuối Phase E: đỉnh/đáy đầu tiên của nhịp xu hướng sau phá vỡ đạt ≥ 1 lần chiều cao range (hoặc trước cấu trúc kế tiếp). null/undefined = còn mở. */
  end?: string;
  outcome: "up" | "down" | "failed" | "open";
  conf: Confidence;
  src: "draft" | "edit" | "new";
  note?: string;
}
export type SpecFrame = { D: SpecStructure[]; W: SpecStructure[] };

export const REVIEW_META = {
  version: "wp0-gold-ai-3",
  status: "draft" as const,
  approvedBy: null,
  approvedAt: null,
  sha256: null,
  rubric: "docs/wyckoff-pro/02_NHAN_CHUAN.md §3 + quy ước docs/wyckoff-pro/10_DUYET_AI.md + quy tắc gold-ai-2 docs/wyckoff-pro/12_GOLD_AI_2.md + sửa sau kiểm mù GPT T-006 docs/wyckoff-pro/17_GOLD_AI_3.md",
};
export const REVIEW_APPROVED_BY = "AI (Claude duyệt lại sau kiểm toán GPT T-005 và kiểm mù T-006, người dùng cho phép 04/12/2026 — docs/wyckoff-pro/12_GOLD_AI_2.md, 17_GOLD_AI_3.md)";

export const REVIEW: Record<string, SpecFrame> = {
  VNINDEX: {
    W: [
      { kind: "re-accumulation", start: "2013-04-12", ev: [["SC", "2013-04-19"], ["AR", "2013-06-14"], ["ST", "2013-08-30"], ["SOS", "2013-10-25..2013-12-27"]], E: "2014-01-10", end: "2014-03-28", outcome: "up", conf: "low", src: "edit", note: "range 462–533 sau nhịp tăng 39%" },
      { kind: "re-accumulation", start: "2014-09-05", ev: [["SC", "2014-12-19"], ["AR", "2015-03-06"], ["ST", "2015-05-22"], ["Spring", "2015-08-28"], ["Test", "2016-01-22"], ["SOS", "2016-07-15"], ["LPS", "2016-08-12"]], resistance: 641.06, D: "2016-05-06", E: "2016-09-02", end: "2017-12-08", outcome: "up", conf: "medium", src: "edit", note: "Spring 08/2015 (cú sốc NDT), Test 01/2016" },
      { kind: "distribution", start: "2018-04-13", ev: [["BC", "2018-04-13"], ["AR", "2018-07-13"], ["ST", "2018-10-05"], ["UT", "2019-11-08"], ["SOW", "2020-01-31..2020-02-07"], ["LPSY", "2020-02-14..2020-02-21"]], resistance: 1045.6, B: "2018-08-03", D: "2020-01-31", E: "2020-02-28", end: "2020-03-27", outcome: "down", conf: "medium", src: "new", note: "BC 04/2018, range 860–1045 tới 2020; phá xuống trùng cú sốc COVID" },
      { kind: "accumulation", ev: [["SC", "2020-04-03"], ["AR", "2020-06-12"], ["ST", "2020-07-31"], ["SOS", "2020-11-06..2020-11-27"], ["LPS", "2020-12-04..2020-12-11"]], E: "2020-12-18", end: "2021-01-22", outcome: "up", conf: "high", src: "edit", note: "sơ đồ #2, không Spring" },
      { kind: "re-accumulation", start: "2021-07-02", ev: [["SC", "2021-07-23"], ["AR", "2021-08-13..2021-08-20"], ["ST", "2021-08-27..2021-09-03"], ["SOS", "2021-10-29..2021-11-12"]], end: "2021-11-19", outcome: "up", conf: "low", src: "new" },
      { kind: "distribution", ev: [["BC", "2022-01-14"], ["AR", "2022-01-28"], ["ST", "2022-02-25"], ["ST", "2022-04-08", "H"], ["SOW", "2022-04-22..2022-04-29"], ["LPSY", "2022-05-06"]], support: 1400.87, C: null, start: "2021-11-26", end: "2022-05-20", E: "2022-05-13", outcome: "down", conf: "medium", src: "new", note: "đỉnh 2022; UTAD 04/2022 không vượt BC rõ" },
      { kind: "accumulation", ev: [["SC", "2022-11-18"], ["AR", "2022-12-09"], ["ST", "2022-12-30"], ["ST-B", "2023-03-03"], ["SOS", "2023-06-02..2023-06-30"], ["LPS", "2023-07-07..2023-07-14"]], E: "2023-07-14", end: "2023-09-08", outcome: "up", conf: "high", src: "draft" },
      { kind: "re-accumulation", start: "2024-03-29", ev: [["SC", "2024-04-19"], ["AR", "2024-06-14"], ["ST", "2024-08-09"], ["ST-B", "2024-11-22"], ["UA", "2025-03-14"], ["Spring", "2025-04-11"], ["Test", "2025-04-25"], ["SOS", "2025-06-27..2025-07-25"]], D: "2025-05-09", E: "2025-07-04", end: "2025-10-17", outcome: "up", conf: "high", src: "edit", note: "Spring/Shakeout = cú sốc thuế quan 04/2025; bản nháp để 'còn mở' sai" },
      { kind: "undetermined", start: "2025-10-17", ev: [["AR", "2025-11-14", "L"], ["ST", "2026-01-16", "H"], ["ST-B", "2026-03-27", "L"], ["UA", "2026-05-22", "H"]], support: 1578.42, resistance: 1933.11, B: "2025-12-12", C: null, D: null, outcome: "open", conf: "low", src: "new", note: "range rộng 1578–1933, chưa đủ dữ kiện phân định tích luỹ/phân phối" },
    ],
    D: [
      { kind: "re-accumulation", start: "2021-01-18", ev: [["SC", "2021-01-29"], ["AR", "2021-02-08"], ["ST", "2021-02-09..2021-03-01"], ["SOS", "2021-04-06..2021-04-20"], ["LPS", "2021-04-27"]], C: null, E: "2021-05-04", end: "2021-06-07", outcome: "up", conf: "medium", src: "edit", note: "SC 28–29/01/2021 KL lớn" },
      { kind: "re-accumulation", start: "2021-07-02", ev: [["SC", "2021-07-20"], ["AR", "2021-08-17"], ["ST", "2021-08-27"], ["ST-B", "2021-09-28..2021-10-08"], ["SOS", "2021-10-25..2021-11-10"]], E: "2021-11-11", end: "2021-11-26", outcome: "up", conf: "medium", src: "new" },
      { kind: "distribution", start: "2021-11-26", ev: [["BC", "2021-11-26"], ["AR", "2021-12-06"], ["ST", "2022-01-10"], ["ST-B", "2022-02-23"], ["ST", "2022-04-04", "H"], ["SOW", "2022-04-11..2022-04-26"], ["LPSY", "2022-04-29"]], resistance: 1536.45, C: null, E: "2022-05-04", end: "2022-05-17", outcome: "down", conf: "high", src: "edit", note: "bản nháp gán 'tái tích luỹ thất bại' — sai phía" },
      { kind: "re-distribution", start: "2022-05-17", ev: [["AR", "2022-06-08", "H"], ["ST", "2022-06-28"], ["ST-B", "2022-07-07", "L"], ["UT", "2022-08-26"], ["SOW", "2022-09-21..2022-09-30"], ["LPSY", "2022-10-03..2022-10-07"]], support: 1142.8, resistance: 1316.78, B: "2022-06-15", C: null, D: "2022-09-21", E: "2022-10-04", end: "2022-11-16", outcome: "down", conf: "medium", src: "edit", note: "dừng giảm 17/05 làm mốc Phase A" },
      { kind: "accumulation", ev: [["SC", "2022-11-16"], ["AR", "2022-12-05"], ["ST", "2022-12-27"], ["ST-B", "2023-03-01..2023-03-21"], ["ST-B", "2023-04-24..2023-04-28"], ["SOS", "2023-05-29..2023-06-12"], ["LPS", "2023-06-26..2023-07-07"]], resistance: 1124.3, E: "2023-07-10", end: "2023-08-08", outcome: "up", conf: "medium", src: "edit", C: null, note: "bản nháp bắt đầu 05/12 (bỏ SC 16/11); sơ đồ #2, các đáy 2023 đều cao hơn SC" },
      { kind: "accumulation", ev: [["SC", "2023-11-01"], ["AR", "2023-11-15"], ["ST", "2023-11-24"], ["ST-B", "2023-12-19"], ["SOS", "2024-01-08..2024-01-22"]], C: null, E: "2024-02-01", end: "2024-03-06", outcome: "up", conf: "medium", src: "draft" },
      { kind: "re-accumulation", start: "2024-03-28", ev: [["SC", "2024-04-19"], ["AR", "2024-06-13"], ["ST", "2024-08-05"], ["ST-B", "2024-11-20"], ["UA", "2025-03-12"], ["Spring", "2025-04-09"], ["Test", "2025-04-22"], ["SOS", "2025-06-20..2025-07-04"], ["LPS", "2025-07-07..2025-07-18"]], D: "2025-05-12", E: "2025-07-08", end: "2025-07-29", outcome: "up", conf: "high", src: "new" },
      { kind: "re-accumulation", start: "2025-08-21", ev: [["SC", "2025-08-26"], ["AR", "2025-09-05"], ["ST", "2025-09-11"], ["ST-B", "2025-09-22"], ["SOS", "2025-10-08..2025-10-14"]], C: null, D: "2025-10-08", E: "2025-10-14", end: "2025-10-14", outcome: "failed", conf: "low", src: "new", note: "phá lên 14/10 rồi quay lại range ngay — thất bại" },
      { kind: "undetermined", start: "2025-10-21", ev: [["AR", "2025-11-11", "L"], ["ST", "2026-01-14", "H"], ["ST-B", "2026-03-23", "L"], ["UA", "2026-05-19", "H"], ["ST-B", "2026-07-28", "L"]], support: 1578.42, resistance: 1933.11, B: "2025-11-12", C: null, D: null, outcome: "open", conf: "low", src: "new" },
    ],
  },
  FPT: {
    W: [
      { kind: "re-accumulation", start: "2014-03-21", ev: [["SC", "2014-05-16"], ["AR", "2014-09-12"], ["ST", "2014-12-19"], ["ST-B", "2015-08-28"], ["SOS", "2015-11-20"], ["LPS", "2016-01-22"]], E: "2016-02-26", end: "2016-09-30", outcome: "up", conf: "medium", src: "edit", note: "climax KL 5× tuần 21/03/2014" },
      { kind: "re-accumulation", start: "2017-12-01", ev: [["SC", "2017-12-15"], ["AR", "2018-02-02"], ["ST", "2018-02-09"], ["ST-B", "2018-04-27"], ["Spring", "2018-07-13"], ["Test", "2018-10-26"], ["SOS", "2019-03-01..2019-05-31"], ["LPS", "2019-06-07..2019-07-05"]], E: "2019-07-12", end: "2019-11-15", outcome: "up", conf: "medium", src: "edit", note: "gộp 2 cấu trúc bản nháp; Spring 07/2018 KL thấp" },
      { kind: "re-accumulation", start: "2019-11-15", ev: [["SC", "2020-04-03"], ["AR", "2020-06-12"], ["ST", "2020-07-31"], ["SOS", "2020-11-06..2020-12-04"], ["LPS", "2020-12-11..2021-01-29"]], resistance: 19.413, B: "2020-06-19", E: "2021-02-05", end: "2021-07-09", outcome: "up", conf: "medium", src: "edit", note: "bản nháp kéo range tới 2026 — sai" },
      { kind: "re-accumulation", start: "2021-07-09", ev: [["SC", "2021-07-16"], ["AR", "2021-08-06..2021-08-20"], ["ST", "2021-08-27"], ["ST-B", "2022-01-28"], ["SOS", "2022-03-04..2022-04-08"]], resistance: 45.293, D: "2022-03-04", E: "2022-04-01", end: "2022-04-08", outcome: "up", conf: "low", src: "new" },
      { kind: "distribution", ev: [["BC", "2022-04-15"], ["AR", "2022-05-13"], ["ST", "2022-06-10"], ["SOW", "2022-09-23..2022-10-14"], ["LPSY", "2022-10-21..2022-11-04"]], E: "2022-10-28", end: "2022-11-11", outcome: "down", conf: "low", src: "new" },
      { kind: "accumulation", ev: [["SC", "2022-11-18"], ["AR", "2022-12-02..2023-01-27"], ["ST", "2023-03-03..2023-04-28"], ["SOS", "2023-06-16..2023-07-21"]], D: "2023-06-16", E: "2023-07-28", end: "2023-09-08", outcome: "up", conf: "low", src: "new" },
      { kind: "distribution", slope: "up", ev: [["BC", "2024-07-05"], ["AR", "2024-08-09"], ["ST", "2024-10-11"], ["UTAD", "2025-01-24"], ["SOW", "2025-02-28..2025-03-28"], ["LPSY", "2025-03-28..2025-04-04"]], resistance: 106.076, D: "2025-02-28", E: "2025-04-04", end: "2025-04-11", outcome: "down", conf: "medium", src: "new", note: "UTAD 24/01/2025" },
      { kind: "re-distribution", start: "2025-04-11", ev: [["AR", "2025-05-16", "H"], ["ST", "2025-07-25"], ["ST-B", "2025-10-24", "L"], ["UT", "2026-01-23"], ["SOW", "2026-02-27..2026-03-13"], ["LPSY", "2026-03-20..2026-04-10"]], support: 73.154, resistance: 97.858, B: "2025-05-23", C: "2026-01-23", D: "2026-03-06", E: "2026-04-17", end: "2026-07-31", outcome: "down", conf: "medium", src: "new", note: "range sau cú sập 04/2025, phá xuống 03/2026" },
    ],
    D: [
      { kind: "re-accumulation", start: "2021-01-13", ev: [["SC", "2021-01-20"], ["AR", "2021-01-25"], ["ST", "2021-01-28"], ["SOS", "2021-02-08..2021-02-26"]], C: null, E: "2021-03-01", end: "2021-03-17", outcome: "up", conf: "low", src: "edit" },
      { kind: "re-accumulation", start: "2021-07-05", ev: [["SC", "2021-07-12"], ["AR", "2021-08-10"], ["ST", "2021-08-24"], ["ST-B", "2021-10-26"], ["UA", "2021-11-25"], ["ST-B", "2022-01-25"], ["SOS", "2022-03-01..2022-03-31"]], resistance: 45.293, D: "2022-03-01", E: "2022-03-25", end: "2022-04-06", outcome: "up", conf: "medium", src: "new" },
      { kind: "distribution", start: "2022-04-07", ev: [["BC", "2022-04-14"], ["AR", "2022-05-10"], ["ST", "2022-06-08"], ["ST-B", "2022-08-18"], ["SOW", "2022-09-26..2022-10-12"], ["LPSY", "2022-10-20"]], C: null, D: "2022-09-26", E: "2022-10-21", end: "2022-11-15", outcome: "down", conf: "medium", src: "edit", note: "bản nháp gán tái phân phối nhỏ 10/2022" },
      { kind: "accumulation", ev: [["SC", "2022-11-16"], ["AR", "2022-11-17..2022-12-20"], ["ST", "2022-12-21..2023-01-10"], ["ST-B", "2023-03-21"], ["SOS", "2023-06-15..2023-07-14"]], resistance: 46.601, C: null, D: "2023-06-15", E: "2023-07-17", end: "2023-09-07", outcome: "up", conf: "low", src: "edit", note: "bản nháp gán 'phân phối thất bại' 01/2023 — sai phía" },
      { kind: "re-accumulation", start: "2023-09-07", ev: [["SC", "2023-11-01"], ["AR", "2023-11-02..2023-12-15"], ["ST", "2023-12-18..2024-01-22"], ["SOS", "2024-02-01..2024-02-29"]], C: null, D: "2024-02-01", E: "2024-02-29", end: "2024-03-14", outcome: "up", conf: "medium", src: "edit", note: "bản nháp kéo range tới 04/2025 — sai" },
      { kind: "distribution", slope: "up", start: "2024-07-05", ev: [["BC", "2024-07-05"], ["AR", "2024-08-05"], ["ST", "2024-10-11"], ["ST-B", "2024-11-20", "L"], ["UTAD", "2025-01-23"], ["SOW", "2025-03-03..2025-03-14"], ["LPSY", "2025-03-17..2025-03-31"]], resistance: 106.076, D: "2025-03-03", E: "2025-04-01", end: "2025-04-08", outcome: "down", conf: "medium", src: "new" },
      { kind: "re-distribution", start: "2025-04-09", ev: [["AR", "2025-05-15", "H"], ["ST", "2025-07-23"], ["ST-B", "2025-10-20", "L"], ["UT", "2026-01-19"], ["SOW", "2026-02-02..2026-03-06"], ["LPSY", "2026-03-17"]], support: 73.154, resistance: 97.858, B: "2025-05-16", C: "2026-01-19", D: "2026-02-02", E: "2026-03-18", end: "2026-03-23", outcome: "down", conf: "medium", src: "edit", note: "bản nháp gán 'tích luỹ thất bại' — đúng biên, sai phía" },
      { kind: "re-distribution", slope: "down", start: "2026-03-24", ev: [["AR", "2026-04-09", "H"], ["ST", "2026-06-03"], ["ST-B", "2026-05-13", "L"], ["SOW", "2026-07-28"], ["LPSY", "2026-09-18"]], support: 61.359, resistance: 69.424, B: "2026-04-10", C: null, E: "2026-10-01", end: "2026-11-03", outcome: "down", conf: "low", src: "edit", note: "gộp 2 tái phân phối của bản nháp" },
    ],
  },
  HPG: {
    W: [
      { kind: "re-accumulation", start: "2014-09-05", ev: [["SC", "2014-12-19"], ["AR", "2015-01-16"], ["ST-B", "2015-05-22"], ["ST-B", "2015-08-28"], ["Spring", "2016-01-22"], ["SOS", ">3.195@2016-01-29"]], support: 2.189, resistance: 3.195, E: "2016-06-17", end: "2016-09-30", outcome: "up", conf: "medium", src: "edit", note: "Spring 01/2016 thủng đáy 05/2015" },
      { kind: "distribution", start: "2018-02-02", ev: [["BC", "2018-03-02"], ["AR", "2018-06-01"], ["ST", "2018-06-08"], ["ST-B", "2018-07-13", "L"], ["UT", "2018-10-05"], ["SOW", "<7.862@2018-10-12"], ["LPSY", "2019-03-08"]], support: 7.862, C: null, E: "2019-03-15", end: "2019-07-26", outcome: "down", conf: "medium", src: "new" },
      { kind: "re-distribution", start: "2019-08-02", ev: [["AR", "2019-08-02..2019-10-04", "H"], ["ST", "2020-01-22"], ["SOW", "<6.249@2020-01-31"]], support: 6.249, resistance: 8.43, C: null, end: "2020-03-27", outcome: "down", conf: "low", src: "new", note: "range 2019 phá xuống cùng cú sốc COVID" },
      { kind: "accumulation", ev: [["SC", "2020-04-03"], ["AR", "2020-05-29"], ["ST", "2020-06-12"], ["ST", "2020-07-31"], ["SOS", ">8.90@2020-08-01"]], support: 4.70, resistance: 8.90, C: null, outcome: "up", conf: "low", src: "new", note: "gold-ai-3 (T-006): tích luỹ sau đáy COVID — trước đây cấu trúc tái phân phối 2019 kéo dài tới 05/2021" },
      { kind: "distribution", start: "2021-06-04", ev: [["BC", "2021-06-04"], ["AR", "2021-07-23"], ["UTAD", "2021-10-22"], ["SOW", "<22.52@2021-11-01"], ["LPSY", "2022-03-11"]], E: "2022-04-08", end: "2022-06-24", outcome: "down", conf: "high", src: "new", note: "UTAD 10/2021 vượt BC; LPSY 03/2022" },
      { kind: "accumulation", ev: [["SC", "2022-11-18"], ["AR", "2022-12-23"], ["ST", "2022-12-30"], ["ST-B", "2023-03-03"], ["SOS", ">15.318@2023-03-10"]], resistance: 15.318, C: null, E: "2023-06-16", end: "2023-09-15", outcome: "up", conf: "medium", src: "edit" },
      { kind: "re-accumulation", start: "2023-09-15", ev: [["SC", "2023-10-27"], ["AR", "2023-11-17"], ["UA", "2024-06-21"], ["ST", "2024-09-06"], ["ST-B", "2025-04-11"], ["SOS", ">22.28@2025-04-18"]], resistance: 22.28, C: null, B: "2023-11-24", E: "2025-07-25", end: "2025-09-19", outcome: "up", conf: "medium", src: "edit", note: "rũ bỏ 04/2025 KL 2× nhưng không thủng SC" },
      { kind: "distribution", ev: [["BC", "2025-09-19"], ["AR", "2025-10-03"], ["ST", "2025-10-10"], ["ST-B", "2026-01-09", "L"], ["SOW", "<22.542@2026-03-06"]], support: 22.542, C: null, outcome: "down", conf: "low", src: "new", note: "đang Phase D/E, chưa đạt 1× chiều cao range" },
    ],
    D: [
      { kind: "re-accumulation", start: "2021-01-13", ev: [["SC", "2021-01-20"], ["AR", "2021-01-25"], ["Spring", "2021-01-29"], ["SOS", ">17.102@2021-02-01"]], E: "2021-03-01", end: "2021-06-01", outcome: "up", conf: "low", src: "new" },
      { kind: "distribution", start: "2021-06-01", ev: [["BC", "2021-06-01"], ["AR", "2021-07-19"], ["ST", "2021-08-19"], ["UTAD", "2021-10-18"], ["SOW", "<22.52@2021-10-25"], ["LPSY", "2022-03-07"]], E: "2022-04-11", end: "2022-06-15", outcome: "down", conf: "high", src: "new" },
      { kind: "re-distribution", start: "2022-06-21", ev: [["AR", "2022-06-30", "H"], ["ST-B", "2022-07-27", "L"], ["UT", "2022-08-16"], ["SOW", "<13.864@2022-08-22"], ["LPSY", "2022-10-14"]], support: 13.864, resistance: 16.704, B: "2022-07-01", C: null, E: "2022-10-17", end: "2022-11-15", outcome: "down", conf: "medium", src: "new" },
      { kind: "accumulation", ev: [["SC", "2022-11-16"], ["AR", "2022-11-22..2022-12-05"], ["ST", "2022-12-27"], ["ST-B", "2023-03-01"], ["SOS", ">15.318@2023-03-02"]], resistance: 15.318, C: null, E: "2023-06-12", end: "2023-08-17", outcome: "up", conf: "medium", src: "new" },
      { kind: "re-accumulation", start: "2023-09-13", ev: [["SC", "2023-10-26"], ["AR", "2023-11-15"], ["ST", "2023-11-24"], ["SOS", ">19.883@2023-11-27"]], resistance: 19.883, C: null, E: "2024-02-29", end: "2024-03-04", outcome: "up", conf: "low", src: "new" },
      { kind: "re-accumulation", start: "2024-03-05", ev: [["SC", "2024-04-23"], ["AR", "2024-06-17"], ["ST", "2024-09-06"], ["ST-B", "2025-02-10"], ["Spring", "2025-04-09"], ["Test", "2025-04-22"], ["SOS", ">22.28@2025-04-23"], ["LPS", "2025-07-31"]], support: 18.412, E: "2025-08-01", end: "2025-09-15", outcome: "up", conf: "high", src: "new", note: "Spring 09/04/2025 KL 3,8×" },
      { kind: "distribution", start: "2025-09-15", ev: [["BC", "2025-09-15"], ["AR", "2025-10-03"], ["ST", "2025-10-10"], ["ST-B", "2026-01-06", "L"], ["UT", "2026-02-25"], ["UT", "2026-04-21"], ["SOW", "<22.542@2026-04-22"], ["LPSY", "2026-08-03"]], support: 22.542, C: "2026-04-21", outcome: "down", conf: "medium", src: "new", note: "đang Phase D/E" },
    ],
  },
  VCB: {
    W: [
      { kind: "accumulation", ev: [["PS", "2013-04-19"], ["SC", "2013-08-30"], ["AR", "2013-10-25"], ["ST", "2014-01-03"], ["UA", "2014-03-28"], ["ST-B", "2014-05-16"], ["SOS", ">7.811@2014-05-23"]], C: null, end: "2014-12-12", outcome: "up", conf: "medium", src: "edit", note: "đáy 05/2014 không thủng SC → sơ đồ #2" },
      { kind: "re-accumulation", start: "2015-07-10", ev: [["SC", "2015-08-28"], ["AR", "2015-11-13"], ["ST", "2015-12-11"], ["ST-B", "2016-01-22"], ["SOS", ">14.683@2016-01-29"]], C: null, end: "2016-09-01", outcome: "up", conf: "medium", src: "edit" },
      { kind: "re-accumulation", start: "2016-09-02", ev: [["SC", "2016-12-09"], ["AR", "2017-02-10"], ["ST", "2017-04-28"], ["SOS", ">18.018@2017-05-05"]], resistance: 18.018, C: null, end: "2017-12-08", outcome: "up", conf: "low", src: "new" },
      { kind: "re-accumulation", start: "2018-03-23", ev: [["SC", "2018-06-01"], ["AR", "2018-06-29"], ["ST", "2018-07-13"], ["ST-B", "2018-12-28"], ["SOS", ">32.057@2019-01-04"]], resistance: 32.057, C: null, end: "2020-01-22", outcome: "up", conf: "medium", src: "new", note: "bản nháp không có; range 19,6–32 rồi lên 40" },
      { kind: "accumulation", ev: [["SC", "2020-03-27"], ["AR", "2020-06-12"], ["ST", "2020-07-31"], ["SOS", "2020-11-20"]], resistance: 38.624, C: null, outcome: "up", conf: "high", src: "edit", note: "gold-ai-2: biên trên = AR 38,624 (T-005)" },
      { kind: "re-accumulation", start: "2021-01-08", ev: [["SC", "2021-01-29"], ["AR", "2021-02-05..2021-03-05"], ["ST", "2021-07-23"], ["UA", "2022-01-28"], ["ST-B", "2022-07-08"], ["Spring", "2022-10-14"], ["SOS", ">48.234@2022-10-21"]], resistance: 48.234, end: "2023-07-28", outcome: "up", conf: "medium", src: "edit", note: "Spring 10/2022 thủng SC 01/2021" },
      { kind: "distribution", slope: "up", start: "2023-07-28", ev: [["PSY", "2023-07-28"], ["AR", "2023-12-22"], ["ST", "2024-03-01"], ["ST-B", "2024-06-28", "L"], ["ST", "2025-03-14"], ["ST-B", "2025-04-11", "L"], ["UT", "2025-08-29"], ["UTAD", "2026-01-16"], ["SOW", "2026-03-27"], ["LPSY", "2026-05-22"], ["SOW-minor", "2026-07-24"], ["LPSY", "2026-08-28"], ["ICE-break", "<51.197@2026-08-28"]], support: 51.197, resistance: 69.51, B: "2024-01-05", outcome: "down", conf: "low", src: "new", note: "range dốc lên 3 năm; tuần 08/2025 không đóng cửa trên 67,5 (UT), UTAD 01/2026 KL 5,6×; khung Ngày đọc khác (tái tích luỹ thất bại + phân phối)" },
    ],
    D: [
      { kind: "re-accumulation", start: "2021-01-07", ev: [["SC", "2021-01-29"], ["AR", "2021-02-22"], ["ST", "2021-03-09"], ["UA", "2021-04-22"], ["ST-B", "2021-05-19"], ["SOS", ">46.84@2021-05-20"]], C: null, end: "2021-06-30", outcome: "up", conf: "medium", src: "edit" },
      { kind: "re-accumulation", start: "2021-07-01", ev: [["SC", "2021-07-20"], ["AR", "2021-08-17"], ["ST", "2021-10-04"], ["UA", "2021-11-26"], ["ST-B", "2021-12-06"], ["SOS", "2022-01-25"]], resistance: 46.71, C: null, outcome: "up", conf: "low", src: "new", note: "gold-ai-2: biên trên = UA 46,71, B từ lần test 04/10, chưa quy thất bại riêng (T-005)" },
      { kind: "accumulation", start: "2022-05-13", ev: [["SC", "2022-05-13"], ["AR", "2022-05-30"], ["ST", "2022-06-14"], ["ST-B", "2022-07-06"], ["UA", "2022-08-31"], ["Spring", "2022-10-11"], ["Test", "2022-11-04"], ["SOS", ">48.234@2022-11-05"]], support: 38.42, resistance: 48.234, end: "2023-01-19", outcome: "up", conf: "medium", src: "new", note: "Spring 11/10/2022" },
      { kind: "re-accumulation", start: "2023-01-20", ev: [["SC", "2023-01-30..2023-02-03"], ["AR", "2023-02-06"], ["ST", "2023-03-20"], ["SOS", ">53.698@2023-03-21"]], support: 47.453, C: null, end: "2023-07-27", outcome: "up", conf: "low", src: "new" },
      { kind: "re-accumulation", start: "2023-07-28", ev: [["SC", "2023-12-19"], ["AR", "2024-02-29"], ["ST", "2024-06-28"], ["UA", "2025-03-12"], ["Spring", "2025-04-09"], ["Test", "2025-04-22"], ["SOS", ">67.541@2025-04-23"]], end: "2025-08-27", outcome: "failed", conf: "low", src: "new", note: "phá lên 08/2025, thất bại sau UTAD 01/2026" },
      { kind: "distribution", ev: [["BC", "2025-08-28"], ["AR", "2025-12-16"], ["UTAD", "2026-01-14"], ["SOW", "2026-03-09"], ["LPSY", "2026-05-21"], ["LPSY", "2026-08-27"]], outcome: "down", conf: "medium", src: "new", note: "UTAD 14/01/2026 KL 9×" },
    ],
  },
  SSI: {
    W: [
      { kind: "re-accumulation", start: "2014-04-11", ev: [["SC", "2014-05-16"], ["AR", "2014-10-03"], ["ST", "2015-05-22"], ["UA", "2015-09-04"], ["ST-B", "2016-01-22"], ["ST-B", "2016-12-16"], ["SOS", ">5.905@2016-12-23"]], resistance: 5.905, C: null, end: "2018-02-02", outcome: "up", conf: "medium", src: "edit" },
      { kind: "distribution", ev: [["BC", "2018-04-13"], ["AR", "2018-06-01"], ["ST", "2018-06-15"], ["ST-B", "2018-07-06", "L"], ["UT", "2018-10-05"], ["LPSY", "2019-03-15"], ["SOW", "<6.142@2019-03-22"]], support: 6.142, C: null, D: "2019-03-15", end: "2020-03-27", outcome: "down", conf: "medium", src: "new" },
      { kind: "accumulation", ev: [["SC", "2020-04-03"], ["AR", "2020-04-17..2020-04-24"], ["ST", "2020-05-08"], ["UA", "2020-07-24"], ["ST", "2020-07-31"], ["SOS", ">5.18@2020-08-01"]], support: 2.91, resistance: 5.18, C: null, outcome: "up", conf: "low", src: "new", note: "gold-ai-3 (T-006): tích luỹ sau đáy COVID — trước đây cấu trúc phân phối 2018 kéo dài tới 01/2021" },
      { kind: "re-accumulation", start: "2021-01-15", ev: [["SC", "2021-02-05"], ["AR", "2021-03-05"], ["ST", "2021-03-26"], ["SOS", ">12.063@2021-04-02"]], C: null, end: "2021-06-04", outcome: "up", conf: "low", src: "new" },
      { kind: "distribution", ev: [["BC", "2021-12-03"], ["AR", "2022-01-14..2022-01-28"], ["ST", "2022-03-11"], ["SOW", "<19.705@2022-03-18"]], C: null, end: "2022-05-13", outcome: "down", conf: "medium", src: "new" },
      { kind: "accumulation", ev: [["SC", "2022-11-18"], ["AR", "2022-12-23"], ["ST", "2022-12-30"], ["ST-B", "2023-02-10..2023-03-03"], ["SOS", ">11.653@2023-01-06"]], C: null, end: "2023-09-22", outcome: "up", conf: "medium", src: "edit" },
      { kind: "re-accumulation", start: "2023-09-22", ev: [["SC", "2023-11-03"], ["AR", "2023-11-24"], ["UA", "2024-03-29"], ["ST", "2024-08-09"], ["Shakeout", "2025-04-11"], ["SOS", ">21.757@2025-04-18"]], resistance: 21.757, B: "2023-12-15", end: "2025-10-17", outcome: "up", conf: "medium", src: "edit", note: "rũ bỏ 04/2025 KL 2,9×" },
      { kind: "distribution", start: "2025-08-29", ev: [["BC", "2025-08-29"], ["AR", "2025-10-03"], ["ST", "2025-10-17"], ["ST-B", "2025-11-07", "L"], ["ST-B", "2025-12-19", "L"], ["UT", "2026-03-06"], ["SOW", "<22.38@2026-03-13"], ["LPSY", "2026-04-10"]], support: 22.38, resistance: 31.526, C: "2026-03-06", outcome: "down", conf: "medium", src: "new", note: "đỉnh đôi 08 + 10/2025" },
    ],
    D: [
      { kind: "re-accumulation", start: "2021-01-15", ev: [["SC", "2021-01-29..2021-02-02"], ["AR", "2021-03-02"], ["ST", "2021-03-26"], ["ST-B", "2021-04-27"], ["SOS", ">12.063@2021-04-28"]], resistance: 12.063, C: null, end: "2021-06-04", outcome: "up", conf: "medium", src: "edit" },
      { kind: "re-accumulation", start: "2021-07-02", ev: [["SC", "2021-07-20"], ["AR", "2021-09-09"], ["ST", "2021-10-04"], ["ST-B", "2021-10-26"], ["SOS", ">21.825@2021-10-27"]], C: null, end: "2021-11-29", outcome: "up", conf: "low", src: "new" },
      { kind: "distribution", ev: [["BC", "2021-11-30"], ["AR", "2021-12-06"], ["ST", "2021-12-20"], ["SOW-minor", "2022-01-18"], ["LPSY", "2022-03-08"], ["ICE-break", "<19.705@2022-03-09"]], support: 19.705, C: null, D: "2022-01-14", end: "2022-05-12", outcome: "down", conf: "medium", src: "edit" },
      { kind: "re-distribution", start: "2022-05-13", ev: [["AR", "2022-05-18", "H"], ["ST-B", "2022-05-24", "L"], ["UT", "2022-05-30"], ["SOW", "<12.069@2022-06-01"]], support: 12.069, resistance: 14.791, B: "2022-05-19", C: null, end: "2022-06-20", outcome: "down", conf: "low", src: "new" },
      { kind: "re-distribution", start: "2022-06-21", ev: [["AR", "2022-06-29", "H"], ["ST-B", "2022-07-27", "L"], ["UT", "2022-08-25"], ["SOW", "<8.696@2022-08-26"]], support: 8.696, resistance: 11.706, B: "2022-07-05", C: null, end: "2022-11-15", outcome: "down", conf: "low", src: "new" },
      { kind: "accumulation", ev: [["SC", "2022-11-16"], ["AR", "2022-12-06"], ["ST", "2022-12-27"], ["ST-B", "2023-02-13..2023-03-01"], ["SOS", ">11.653@2023-03-02"], ["LPS", "2023-04-26"]], resistance: 11.653, C: null, end: "2023-09-20", outcome: "up", conf: "medium", src: "edit" },
      { kind: "re-accumulation", start: "2023-09-21", ev: [["SC", "2023-10-31"], ["AR", "2023-11-23"], ["ST", "2023-11-28"], ["UA", "2024-03-28"], ["ST-B", "2024-08-05"], ["ST-B", "2024-12-05"], ["Shakeout", "2025-04-09"], ["Test", "2025-04-22"], ["SOS", ">21.757@2025-04-23"], ["LPS", "2025-08-04"]], resistance: 21.757, end: "2025-08-28", outcome: "up", conf: "medium", src: "edit", note: "rũ bỏ 09/04/2025 KL 4,2× nhưng không thủng SC" },
      { kind: "distribution", ev: [["BC", "2025-08-29"], ["AR", "2025-09-29"], ["ST", "2025-10-14"], ["ST-B", "2025-11-04", "L"], ["ST-B", "2025-12-16", "L"], ["ST", "2026-01-13"], ["UT", "2026-03-05"], ["SOW", "<22.38@2026-03-06"], ["LPSY", "2026-04-08"]], support: 22.38, resistance: 31.526, C: "2026-03-05", outcome: "down", conf: "medium", src: "new" },
    ],
  },
  MWG: {
    W: [
      { kind: "re-accumulation", start: "2017-11-24", ev: [["SC", "2018-04-20"], ["AR", "2018-06-15"], ["ST", "2018-07-06"], ["UA", "2018-10-12"], ["ST-B", "2018-11-02"], ["SOS", "2018-11-09"]], resistance: 29.602, C: null, end: "2019-10-04", outcome: "up", conf: "medium", src: "new" },
      { kind: "accumulation", ev: [["SC", "2020-04-03"], ["AR", "2020-06-12"], ["ST", "2020-07-31"], ["SOS", ">27.981@2020-08-07"]], C: null, end: "2021-01-15", outcome: "up", conf: "high", src: "edit" },
      { kind: "distribution", ev: [["BC", "2022-04-15"], ["AR", "2022-05-20"], ["ST", "2022-06-17"], ["ST-B", "2022-07-22", "L"], ["UT", "2022-09-16"], ["SOW", "<54.784@2022-09-23"]], support: 54.784, C: null, end: "2022-11-18", outcome: "down", conf: "high", src: "new" },
      { kind: "accumulation", ev: [["SC", "2022-11-18"], ["AR", "2023-02-03"], ["ST", "2023-04-28"], ["UA", "2023-09-15"], ["Spring", "2023-11-03"], ["Test", "2023-11-24"], ["SOS", ">46.971@2023-11-10"]], resistance: 46.971, end: "2024-08-30", outcome: "up", conf: "medium", src: "edit", note: "Spring 11/2023 KL 4,1× thủng SC 11/2022" },
      { kind: "re-accumulation", start: "2024-09-06", ev: [["SC", "2024-11-22"], ["AR", "2024-12-27"], ["ST", "2025-02-21"], ["UA", "2025-03-14"], ["Spring", "2025-04-11"], ["SOS", ">60.54@2025-04-18"]], resistance: 60.54, end: "2025-10-17", outcome: "up", conf: "medium", src: "edit" },
      { kind: "distribution", start: "2025-10-24", ev: [["BC", "2025-10-24"], ["AR", "2025-11-07"], ["ST", "2025-12-05"], ["UTAD", "2026-02-06"], ["SOW", "2026-03-27"], ["LPSY", "2026-04-24"], ["SOW", "<72.1@2026-05-01"], ["LPSY", "2026-08-28"]], support: 72.1, resistance: 85.413, outcome: "down", conf: "medium", src: "new", note: "UTAD 02/2026" },
    ],
    D: [
      { kind: "re-accumulation", start: "2021-01-15", ev: [["SC", "2021-01-20"], ["AR", "2021-01-27"], ["ST", "2021-01-29"], ["UA", "2021-02-18"], ["ST-B", "2021-03-26"], ["SOS", ">43.476@2021-03-29"]], resistance: 43.476, C: null, end: "2021-07-06", outcome: "up", conf: "low", src: "edit" },
      { kind: "re-accumulation", start: "2021-07-09", ev: [["SC", "2021-07-29"], ["AR", "2021-08-11"], ["ST", "2021-08-23"], ["SOS", ">55.906@2021-08-24"]], resistance: 55.906, C: null, end: "2021-11-26", outcome: "up", conf: "low", src: "new" },
      { kind: "distribution", start: "2022-04-06", ev: [["BC", "2022-04-06"], ["AR", "2022-04-12"], ["ST", "2022-04-14", "H"], ["ST-B", "2022-05-16", "L"], ["ST", "2022-06-17"], ["ST-B", "2022-07-20", "L"], ["UT", "2022-09-12"], ["SOW", "<54.784@2022-09-13"], ["LPSY", "2022-10-18"]], support: 54.784, resistance: 76.124, C: null, end: "2022-11-15", outcome: "down", conf: "high", src: "new" },
      { kind: "accumulation", ev: [["SC", "2022-11-16"], ["AR", "2022-12-05"], ["ST", "2022-12-27"], ["ST-B", "2023-03-23"], ["ST-B", "2023-04-25"], ["SOS", ">46.971@2023-04-26"]], resistance: 46.971, C: null, outcome: "up", conf: "medium", src: "edit", note: "phá lên 07/2023; 02/11/2023 quay sâu (L thủng SC nhưng đóng cửa trên) — gold-ai-2: không phải thất bại (T-005)" },
      { kind: "accumulation", ev: [["SC", "2023-11-02"], ["AR", "2023-11-17"], ["ST", "2023-11-24"], ["ST-B", "2023-12-19"], ["SOS", ">40.389@2023-12-20"], ["LPS", "2024-02-26"]], C: null, end: "2024-04-10", outcome: "up", conf: "medium", src: "new" },
      { kind: "re-accumulation", start: "2024-08-26", ev: [["SC", "2024-11-20"], ["AR", "2024-12-26"], ["ST", "2025-02-18"], ["UA", "2025-03-11"], ["Spring", "2025-04-09"], ["Test", "2025-04-22"], ["SOS", ">60.54@2025-04-23"]], resistance: 60.54, end: "2025-10-20", outcome: "up", conf: "medium", src: "new", note: "Spring 09/04/2025 KL 4,8×" },
      { kind: "distribution", start: "2025-10-20", ev: [["BC", "2025-10-20"], ["AR", "2025-11-07"], ["ST", "2025-12-04"], ["ST-B", "2025-12-16", "L"], ["UTAD", "2026-02-03"], ["SOW", "2026-03-09"], ["LPSY", "2026-04-20"], ["SOW", "<72.1@2026-05-21"], ["LPSY", "2026-08-27"]], support: 72.1, outcome: "down", conf: "medium", src: "new" },
    ],
  },
  DGC: {
    W: [
      { kind: "accumulation", ev: [["SC", "2019-06-21"], ["AR", "2019-08-02"], ["ST", "2019-10-25"], ["ST-B", "2020-01-10"], ["Spring", "2020-04-03"], ["SOS", "2020-05-15"], ["LPS", "2020-07-31"]], support: 5.324, outcome: "up", conf: "low", src: "new", note: "gold-ai-2: sàn hạ về ST-B 5,324 (01/2020) — 12/2019–03/2020 vẫn đi ngang 5,3–6,0; Spring = đáy COVID 04/2020 thủng sàn mới. GPT (T-005) đề xuất tách nền — bất đồng còn lại, độ tin thấp" },
      { kind: "distribution", ev: [["BC", "2022-04-22"], ["AR", "2022-05-20"], ["UT", "2022-06-17"], ["ST-B", "2022-08-05", "L"], ["LPSY", "2022-09-09"], ["SOW", "<56.275@2022-09-16"], ["LPSY", "2022-10-21"]], C: null, D: "2022-09-09", end: "2022-11-18", outcome: "down", conf: "medium", src: "new" },
      { kind: "accumulation", ev: [["SC", "2022-11-25"], ["AR", "2022-12-16"], ["ST", "2023-03-03"], ["SOS", ">48.779@2023-03-10"]], C: null, end: "2023-10-13", outcome: "up", conf: "medium", src: "edit" },
      { kind: "distribution", ev: [["BC", "2024-06-21"], ["AR", "2024-08-09"], ["ST", "2024-12-27"], ["SOW", "2025-04-11"], ["LPSY", "2025-08-15"], ["ICE-break", "<58.054@2025-08-22"]], support: 58.054, C: null, E: "2025-12-26", end: "2025-12-26", outcome: "down", conf: "low", src: "new" },
      { kind: "re-distribution", start: "2026-01-02", ev: [["AR", "2026-01-23", "H"], ["ST-B", "2026-02-06..2026-02-06", "L"], ["UT", "2026-03-13"], ["SOW", "<48.242@2026-03-14"]], support: 48.242, resistance: 67.97, B: "2026-01-30", C: null, end: "2026-07-24", outcome: "down", conf: "low", src: "new" },
      { kind: "undetermined", start: "2026-07-31", ev: [["AR", "2026-08-07", "H"], ["ST-B", "2026-08-21..2026-08-21", "L"], ["UA", "2026-09-11", "H"], ["ST-B", "2026-11-27", "L"]], support: 29.716, resistance: 39.746, B: "2026-08-21", C: null, D: null, outcome: "open", conf: "low", src: "new" },
    ],
    D: [
      { kind: "re-accumulation", start: "2021-09-23", ev: [["SC", "2021-09-29"], ["AR", "2021-10-04"], ["ST", "2021-10-05..2021-10-12"], ["UA", "2021-12-13"], ["Spring", "2022-01-18"], ["Test", "2022-01-28"], ["SOS", ">58.497@2022-01-29"]], end: "2022-03-29", outcome: "up", conf: "medium", src: "edit", note: "Spring 18/01/2022 KL thấp" },
      { kind: "distribution", ev: [["BC", "2022-04-19"], ["AR", "2022-05-17"], ["UT", "2022-06-17"], ["ST-B", "2022-07-07", "L"], ["SOW-minor", "2022-08-01"], ["LPSY", "2022-09-06"], ["SOW", "<56.275@2022-09-07"], ["LPSY", "2022-10-18"]], C: null, D: "2022-08-02", end: "2022-11-15", outcome: "down", conf: "medium", src: "new" },
      { kind: "accumulation", ev: [["SC", "2022-11-16..2022-11-22"], ["AR", "2022-12-14"], ["ST", "2022-12-27"], ["ST-B", "2023-02-28"], ["ST-B", "2023-05-22"], ["SOS", ">48.779@2023-05-23"], ["LPS", "2023-08-22"]], C: null, end: "2023-09-22", outcome: "up", conf: "medium", src: "edit" },
      { kind: "re-accumulation", start: "2023-09-25", ev: [["SC", "2023-11-01"], ["AR", "2024-01-04"], ["ST", "2024-01-26"], ["SOS", ">76.539@2024-01-27"]], C: null, end: "2024-03-13", outcome: "up", conf: "low", src: "new" },
      { kind: "distribution", ev: [["BC", "2024-03-14"], ["AR", "2024-04-19"], ["UT", "2024-06-21"], ["ST-B", "2024-08-06", "L"], ["ST", "2024-12-25"], ["SOW", "2025-04-09"], ["LPSY", "2025-08-12"], ["SOW-minor", "2025-10-20"], ["LPSY", "2025-11-14"], ["ICE-break", "<58.054@2025-11-15"]], support: 58.054, B: "2024-04-22", C: null, E: "2025-12-22", end: "2025-12-29", outcome: "down", conf: "low", src: "new", note: "phân phối dài; SOW 04/2025, phá đáy 12/2025 KL 22×" },
      { kind: "re-distribution", start: "2025-12-30", ev: [["AR", "2026-01-23", "H"], ["ST-B", "2026-02-06", "L"], ["UT", "2026-03-12"], ["SOW", "<48.242@2026-03-13"]], support: 48.242, resistance: 67.97, B: "2026-01-26", C: null, end: "2026-07-27", outcome: "down", conf: "low", src: "new" },
      { kind: "undetermined", start: "2026-07-28", ev: [["AR", "2026-08-07", "H"], ["ST-B", "2026-08-17", "L"], ["ST", "2026-09-07", "H"], ["ST-B", "2026-11-27", "L"]], support: 29.716, resistance: 39.746, B: "2026-08-10", C: null, D: null, outcome: "open", conf: "low", src: "new" },
    ],
  },
  VHM: {
    W: [
      { kind: "distribution", ev: [["BC", "2021-08-20"], ["AR", "2021-09-24"], ["ST", "2021-11-05"], ["ST", "2021-12-24"], ["SOW-minor", "2022-01-28"], ["LPSY", "2022-02-11"], ["SOW", "<35.414@2022-02-18"]], support: 35.414, C: null, D: "2022-01-28", end: "2022-04-29", outcome: "down", conf: "medium", src: "new" },
      { kind: "re-distribution", start: "2022-05-06", ev: [["AR", "2022-06-03", "H"], ["ST-B", "2022-07-08", "L"], ["UT", "2022-08-05"], ["SOW", "<27.695@2022-08-12"]], support: 27.695, resistance: 33.849, B: "2022-06-10", C: null, end: "2022-11-04", outcome: "down", conf: "low", src: "new" },
      { kind: "accumulation", ev: [["SC", "2022-11-11"], ["AR", "2022-12-09"], ["ST", "2022-12-30"], ["ST-B", "2023-03-03"], ["SOS", ">28.071@2023-03-10"]], C: null, end: "2023-10-27", outcome: "failed", conf: "low", src: "edit", note: "gold-ai-3 (T-006): phá lên 21/07/2023 rồi đóng cửa thủng sàn 27/10/2023 (thất bại); trước đây gộp với nền sau thành một nền 2,5 năm" },
      { kind: "accumulation", ev: [["SC", "2023-11-03..2023-11-03"], ["AR", "2023-11-10..2023-11-10"], ["ST", "2023-11-24"], ["UA", "2024-02-23"], ["ST", "2024-06-28"], ["ST", "2024-08-09"], ["UA", "2024-10-25"], ["ST", "2025-02-14"], ["SOS", ">23.38@2025-03-01"]], support: 16.37, resistance: 23.38, C: null, outcome: "up", conf: "low", src: "edit", note: "gold-ai-3 (T-006): nền mới sau thất bại 10/2023; đáy 08/2024 đóng cửa tuần dưới SC (17,33 < 17,70) → ST, không gọi Spring" },
      { kind: "re-accumulation", start: "2025-10-17", ev: [["SC", "2025-11-14"], ["AR", "2025-12-12"], ["ST", "2025-12-19"], ["UA", "2026-01-09"], ["ST-B", "2026-02-06"], ["ST-B", "2026-03-06"], ["SOS", ">63.317@2026-03-13"]], resistance: 63.317, C: null, end: "2026-05-08", outcome: "up", conf: "low", src: "new", note: "range biên độ rất rộng" },
      { kind: "distribution", ev: [["BC", "2026-05-15"], ["AR", "2026-06-19"], ["ST", "2026-07-10"], ["ST-B", "2026-07-24", "L"], ["UT", "2026-08-07"], ["SOW", "<62.114@2026-08-14"]], C: null, outcome: "down", conf: "low", src: "new" },
    ],
    D: [
      { kind: "distribution", start: "2021-06-30", ev: [["PSY", "2021-06-30"], ["BC", "2021-08-16"], ["AR", "2021-09-22"], ["ST", "2021-11-01"], ["ST", "2021-12-22"], ["SOW-minor", "2022-01-25"], ["LPSY", "2022-02-09"], ["SOW", "<35.414@2022-02-10"]], support: 35.414, C: null, D: "2022-01-25", end: "2022-04-26", outcome: "down", conf: "medium", src: "new", note: "BC 16/08/2021 KL 5,5×" },
      { kind: "re-distribution", start: "2022-04-27", ev: [["AR", "2022-05-11", "H"], ["ST-B", "2022-05-17", "L"], ["UT", "2022-06-01"], ["ST-B", "2022-07-07", "L"], ["UT", "2022-08-04"], ["SOW", "<27.695@2022-08-05"]], support: 27.695, resistance: 33.849, B: "2022-05-12", C: null, end: "2022-10-24", outcome: "down", conf: "low", src: "new" },
      { kind: "accumulation", ev: [["SC", "2022-10-25"], ["AR", "2022-12-06"], ["ST", "2022-12-27"], ["ST-B", "2023-02-27"], ["SOS", ">28.071@2023-02-28"]], C: null, end: "2023-10-27", outcome: "failed", conf: "low", src: "edit", note: "gold-ai-3 (T-006): phá lên 17/07/2023 rồi đóng cửa thủng sàn 27/10/2023 (thất bại)" },
      { kind: "accumulation", ev: [["SC", "2023-11-01"], ["AR", "2023-11-10"], ["ST", "2023-11-24"], ["UA", "2024-02-20"], ["ST", "2024-08-05"], ["UA", "2024-10-22"], ["ST", "2025-02-11"], ["SOS", ">23.377@2025-03-01"]], support: 16.371, resistance: 23.377, C: null, outcome: "up", conf: "low", src: "edit", note: "gold-ai-3 (T-006): nền mới sau thất bại 10/2023; SOS 24/03/2025" },
      { kind: "re-accumulation", start: "2025-07-21", ev: [["SC", "2025-07-24"], ["AR", "2025-07-28"], ["ST", "2025-08-01"], ["SOS", ">47.187@2025-08-04"]], resistance: 47.187, C: null, end: "2025-10-14", outcome: "up", conf: "low", src: "new" },
      { kind: "re-accumulation", start: "2025-10-15", ev: [["SC", "2025-11-11"], ["AR", "2025-12-09"], ["ST", "2025-12-16"], ["UA", "2026-01-08"], ["ST-B", "2026-02-04"], ["ST-B", "2026-03-04"], ["SOS", ">63.317@2026-03-05"]], resistance: 63.317, C: null, end: "2026-05-08", outcome: "up", conf: "low", src: "new" },
      { kind: "distribution", ev: [["BC", "2026-05-11"], ["AR", "2026-06-15"], ["ST", "2026-07-06"], ["ST-B", "2026-07-23", "L"], ["UT", "2026-08-06"], ["ST", "2026-09-07"], ["SOW", "<62.114@2026-09-08"], ["LPSY", "2026-10-22"]], C: null, outcome: "down", conf: "low", src: "new" },
    ],
  },
  PNJ: {
    W: [
      { kind: "distribution", ev: [["BC", "2018-04-06"], ["AR", "2018-04-20"], ["ST", "2018-06-08"], ["ST-B", "2018-07-06", "L"], ["ST", "2018-10-12"], ["ST-B", "2019-01-04", "L"], ["UT", "2020-01-22"], ["SOW", "<23.658@2020-01-31"]], support: 23.658, C: null, end: "2020-03-27", outcome: "down", conf: "low", src: "new", note: "phá xuống cùng cú sốc COVID" },
      { kind: "accumulation", ev: [["SC", "2020-04-03"], ["AR", "2020-06-12"], ["ST", "2020-07-31"], ["SOS", ">29.589@2020-08-07"]], C: null, end: "2021-05-21", outcome: "up", conf: "high", src: "edit" },
      { kind: "re-accumulation", start: "2021-07-09", ev: [["SC", "2021-09-01"], ["AR", "2021-11-19"], ["ST", "2021-12-10"], ["UA", "2022-06-10"], ["ST-B", "2022-11-18"], ["ST-B", "2023-06-02"], ["LPS", "2023-11-03"], ["SOS", ">59.875@2023-11-10"]], resistance: 59.875, C: null, D: "2023-11-03", end: "2024-08-23", outcome: "up", conf: "low", src: "edit", note: "range dài 38–60" },
      { kind: "distribution", start: "2024-08-23", ev: [["BC", "2024-08-23"], ["AR", "2024-11-22"], ["LPSY", "2025-02-07"], ["SOW", "<58.495@2025-02-14"]], resistance: 70.139, C: null, D: "2025-02-07", end: "2025-04-04", outcome: "down", conf: "low", src: "new" },
      { kind: "accumulation", ev: [["SC", "2025-04-11"], ["AR", "2025-05-16"], ["ST", "2025-06-13"], ["ST-B", "2025-08-29"], ["UA", "2025-10-31"], ["SOS", ">63.521@2025-11-07"]], resistance: 63.521, C: null, end: "2026-01-23", outcome: "up", conf: "medium", src: "edit" },
      { kind: "distribution", ev: [["BC", "2026-01-30"], ["AR", "2026-02-13"], ["ST", "2026-03-06"], ["ST-B", "2026-04-10", "L"], ["LPSY", "2026-04-24"], ["SOW", "<66.67@2026-05-01"]], support: 66.67, C: null, D: "2026-04-24", end: "2026-07-31", outcome: "down", conf: "medium", src: "new", note: "BC 30/01/2026 KL 5,6×; sập 07/2026" },
    ],
    D: [
      { kind: "re-accumulation", start: "2021-07-09", ev: [["SC", "2021-07-20"], ["AR", "2021-08-04"], ["ST", "2021-09-01"], ["UA", "2021-11-15"], ["ST-B", "2021-12-06"], ["ST-B", "2022-01-14"], ["SOS", ">50.55@2022-01-17"]], resistance: 50.55, C: null, end: "2022-04-18", outcome: "up", conf: "low", src: "edit" },
      { kind: "re-accumulation", start: "2022-04-19", ev: [["SC", "2022-05-10"], ["AR", "2022-06-08"], ["ST", "2022-06-15"], ["ST-B", "2022-10-10"], ["Spring", "2022-11-16"], ["Test", "2023-06-01"], ["LPS", "2023-11-01"], ["SOS", ">59.875@2023-11-02"]], D: "2023-11-01", end: "2024-03-14", outcome: "up", conf: "low", src: "new", note: "Spring 16/11/2022 thủng SC 2,5%" },
      { kind: "distribution", start: "2024-03-15", ev: [["BC", "2024-04-12"], ["AR", "2024-04-19"], ["ST", "2024-05-21"], ["UTAD", "2024-08-22"], ["SOW-minor", "2024-11-18"], ["LPSY", "2025-02-06"], ["SOW", "<56.773@2025-02-07"]], resistance: 66.193, D: "2024-11-18", end: "2025-04-08", outcome: "down", conf: "medium", src: "new", note: "UTAD 22/08/2024 KL 6×" },
      { kind: "accumulation", ev: [["SC", "2025-04-09"], ["AR", "2025-05-15"], ["ST", "2025-06-09"], ["ST-B", "2025-08-26"], ["UA", "2025-10-30"], ["ST-B", "2025-11-21"], ["SOS", ">63.521@2025-11-24"]], resistance: 63.521, C: null, end: "2026-01-29", outcome: "up", conf: "medium", src: "edit" },
      { kind: "distribution", ev: [["BC", "2026-01-30"], ["AR", "2026-02-10"], ["ST", "2026-03-02"], ["ST-B", "2026-03-27", "L"], ["LPSY", "2026-04-21"], ["SOW", "<66.67@2026-04-22"]], support: 66.67, C: null, D: "2026-04-21", end: "2026-07-08", outcome: "down", conf: "medium", src: "new", note: "BC KL 11,6×" },
    ],
  },
  DXG: {
    W: [
      { kind: "re-accumulation", start: "2015-08-14", ev: [["SC", "2015-08-28"], ["AR", "2015-10-30"], ["Spring", "2016-05-13"], ["SOS", ">5.322@2016-05-20"]], end: "2017-05-19", outcome: "up", conf: "low", src: "new", note: "Spring 05/2016 KL thấp" },
      { kind: "distribution", ev: [["BC", "2018-04-13"], ["AR", "2018-05-04"], ["ST", "2018-06-08"], ["SOW-minor", "2018-07-13"], ["LPSY", "2018-09-28"], ["LPSY", "2019-03-08"], ["SOW", "<9.149@2019-03-15"]], support: 9.149, C: null, D: "2018-07-13", end: "2019-08-09", outcome: "down", conf: "medium", src: "new" },
      { kind: "accumulation", ev: [["SC", "2020-04-03"], ["AR", "2020-06-12"], ["ST", "2020-07-31"], ["SOS", ">7.729@2020-08-07"]], C: null, end: "2021-01-29", outcome: "up", conf: "high", src: "edit" },
      { kind: "re-accumulation", start: "2021-06-04", ev: [["SC", "2021-07-23"], ["AR", "2021-08-20"], ["ST", "2021-10-08"], ["SOS", ">17.441@2021-10-15"]], resistance: 17.441, C: null, end: "2022-01-07", outcome: "up", conf: "medium", src: "new" },
      { kind: "distribution", ev: [["BC", "2022-01-14"], ["AR", "2022-01-21"], ["UTAD", "2022-03-25"], ["SOW", "<19.412@2022-04-01"]], end: "2022-06-24", outcome: "down", conf: "medium", src: "new", note: "UTAD 03/2022 vượt BC" },
      { kind: "re-distribution", start: "2022-07-01", ev: [["AR", "2022-08-19", "H"], ["SOW", "<11.715@2022-08-26"]], support: 11.715, resistance: 20.195, B: "2022-08-26", C: null, end: "2022-11-11", outcome: "down", conf: "low", src: "new" },
      { kind: "accumulation", ev: [["SC", "2022-11-18"], ["AR", "2022-12-16"], ["ST", "2022-12-30"], ["ST-B", "2023-02-17..2023-03-03"], ["SOS", ">10.693@2023-03-10"]], C: null, end: "2023-09-22", outcome: "up", conf: "medium", src: "edit" },
      { kind: "re-accumulation", start: "2023-09-29", ev: [["SC", "2023-10-20"], ["AR", "2023-11-24..2023-12-08"], ["ST-B", "2024-08-09"], ["ST-B", "2025-04-11"], ["SOS", ">15.802@2025-04-18"]], support: 8.668, resistance: 15.802, C: null, end: "2025-09-12", outcome: "up", conf: "low", src: "edit" },
      { kind: "distribution", ev: [["BC", "2025-09-19"], ["AR", "2025-10-03"], ["LPSY", "2025-10-17"], ["SOW", "<17.281@2025-10-24"]], C: null, D: "2025-10-17", end: "2026-03-13", outcome: "down", conf: "low", src: "new" },
      { kind: "undetermined", start: "2026-03-20", ev: [["ST", "2026-05-15", "H"], ["ST-B", "2026-07-31", "L"], ["ST", "2026-08-28", "H"], ["ST-B", "2026-10-09", "L"]], support: 9.3, resistance: 14.474, B: "2026-05-15", C: null, D: null, outcome: "open", conf: "low", src: "new" },
    ],
    D: [
      { kind: "re-accumulation", start: "2021-02-24", ev: [["SC", "2021-03-05"], ["AR", "2021-03-22"], ["ST", "2021-03-26"], ["ST-B", "2021-04-27"], ["UA", "2021-06-03"], ["ST-B", "2021-06-10"], ["Spring", "2021-07-20"], ["Test", "2021-08-25"], ["LPS", "2021-10-04"], ["SOS", ">15.605@2021-10-05"]], resistance: 15.605, D: "2021-10-04", end: "2021-12-01", outcome: "up", conf: "medium", src: "edit", note: "phá lên giả 06/2021 (UA), Spring 20/07/2021" },
      { kind: "distribution", ev: [["BC", "2022-01-10"], ["AR", "2022-01-19"], ["ST", "2022-03-04"], ["UTAD", "2022-03-24"], ["SOW", "<19.412@2022-03-25"]], end: "2022-06-21", outcome: "down", conf: "medium", src: "new" },
      { kind: "re-distribution", start: "2022-06-22", ev: [["AR", "2022-06-28", "H"], ["ST-B", "2022-07-01..2022-07-01", "L"], ["UT", "2022-08-19"], ["ST", "2022-09-15"], ["SOW", "<11.715@2022-09-16"]], support: 11.715, resistance: 20.195, B: "2022-06-30", C: null, end: "2022-11-15", outcome: "down", conf: "low", src: "new" },
      { kind: "accumulation", ev: [["SC", "2022-11-16"], ["AR", "2022-12-05"], ["ST", "2022-12-27"], ["ST-B", "2023-02-14"], ["ST-B", "2023-02-27"], ["SOS", ">10.693@2023-02-28"], ["LPS", "2023-07-07"]], resistance: 10.693, C: null, end: "2023-09-21", outcome: "up", conf: "medium", src: "edit" },
      { kind: "re-accumulation", start: "2023-09-22", ev: [["SC", "2023-10-18"], ["AR", "2023-11-23"], ["ST", "2024-03-12"], ["UA", "2024-04-03"], ["ST-B", "2024-08-06"], ["ST-B", "2025-04-09"], ["SOS", ">15.802@2025-04-10"]], support: 8.668, resistance: 15.802, C: null, end: "2025-09-03", outcome: "up", conf: "low", src: "edit" },
      { kind: "distribution", ev: [["BC", "2025-09-04"], ["AR", "2025-09-08"], ["ST", "2025-09-15"], ["SOW", "<19.255@2025-09-16"], ["LPSY", "2025-10-17"]], C: null, end: "2026-03-10", outcome: "down", conf: "medium", src: "new" },
      { kind: "undetermined", start: "2026-03-11", ev: [["AR", "2026-04-01", "H"], ["ST", "2026-05-12", "H"], ["ST-B", "2026-07-28", "L"], ["ST", "2026-08-28", "H"], ["ST-B", "2026-10-06", "L"], ["ST", "2026-11-10", "H"]], support: 9.3, resistance: 14.474, B: "2026-04-02", C: null, D: null, outcome: "open", conf: "low", src: "new" },
    ],
  },
};
