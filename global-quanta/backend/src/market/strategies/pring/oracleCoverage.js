// T-066 PR2/PR3: LOẠI mô hình × khung ĐÃ qua bộ đối chiếu (test/pringOracle.test.js: chuỗi giả lập có đáp án, ca suýt đạt, phát lại tiền tố;
// đỉnh/đáy đôi có thêm kiểm đột biến 7/7). Loại khác = "chưa đối chiếu" (VẪN HIỂN THỊ, theo yêu cầu người dùng 20/12: tích hợp mọi mô hình).
// Khoá "TYPE|tf". Thêm một khoá CHỈ khi bộ đối chiếu của loại đó đạt; test pringOracle.test.js kiểm danh sách này khớp ORACLE_TYPES.
// Khung W chưa có bộ đối chiếu -> mọi mô hình khung tuần ghi "chưa đối chiếu".
export const ORACLE_COVERAGE = new Set(["DOUBLE_TOP|D", "DOUBLE_BOTTOM|D", "RECTANGLE|D", "TRIPLE_TOP|D", "TRIPLE_BOTTOM|D", "ASC_TRIANGLE|D", "DESC_TRIANGLE|D"]);

/**
 * T-066 GĐ2: mô hình của bộ lọc KHÁC đã qua bộ đối chiếu HÌNH HỌC (chỉ trạng thái ĐÃ PHÁ VỠ — xem mapItem.js) (test/mapOracleNotes.test.js): chuỗi giả lập có đáp án, ca suýt đạt, phát lại tiền tố,
 * kiểm đột biến. Khoá "source|template". CAN SLIM: chỉ bậc "oneil" (bậc "extended" nới độ tròn đáy, chưa đối chiếu). SEPA: chỉ VCP; các nền khác chưa.
 */
export const ORACLE_NOTE_COVERAGE = new Set(["camslim|CUP_HANDLE", "ihs|IHS_CONT", "ihs|IHS_BOTTOM", "base-breakout|BASE_BOX", "sepa|VCP"]);
export const noteModelCovered = (m) => ORACLE_NOTE_COVERAGE.has(`${m.source}|${m.template}`) && !(m.source === "camslim" && (m.cup?.tier ?? "oneil") !== "oneil");
