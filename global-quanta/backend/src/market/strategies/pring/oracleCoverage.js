// T-066 PR2/PR3: LOẠI mô hình × khung ĐÃ qua bộ đối chiếu (test/pringOracle.test.js: chuỗi giả lập có đáp án, ca suýt đạt, phát lại tiền tố;
// đỉnh/đáy đôi có thêm kiểm đột biến 7/7). Loại khác = "chưa đối chiếu" (VẪN HIỂN THỊ, theo yêu cầu người dùng 20/12: tích hợp mọi mô hình).
// Khoá "TYPE|tf". Thêm một khoá CHỈ khi bộ đối chiếu của loại đó đạt; test pringOracle.test.js kiểm danh sách này khớp ORACLE_TYPES.
// Khung W chưa có bộ đối chiếu -> mọi mô hình khung tuần ghi "chưa đối chiếu".
export const ORACLE_COVERAGE = new Set(["DOUBLE_TOP|D", "DOUBLE_BOTTOM|D", "RECTANGLE|D", "TRIPLE_TOP|D", "TRIPLE_BOTTOM|D", "ASC_TRIANGLE|D", "DESC_TRIANGLE|D"]);
