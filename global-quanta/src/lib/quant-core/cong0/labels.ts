// @gq/quant-core · Cổng 0 v0.4 — nhãn hiển thị tiếng Việt cho các mã nội bộ.
import type { AgreeCode, Phase, Stage4, Suit, Trend, ZoneDepth } from "./types";

export const TREND_VI: Record<Trend, string> = { TANG: "TĂNG", GIAM: "GIẢM", NGANG: "NGANG" };
export const SUIT_VI: Record<Suit, string> = {
  RAT_PHU_HOP: "Rất phù hợp", PHU_HOP: "Phù hợp", CO_DIEU_KIEN: "Có điều kiện", CHI_DE_THOAT: "Chỉ để thoát", KHONG_PHU_HOP: "Không phù hợp",
};
export const PHASE_VI: Record<Phase, string> = {
  P0: "P0 · Khởi động", P1: "P1 · Tích lũy đáy", P2: "P2 · Tăng", P3: "P3 · Điều chỉnh trong tăng", P4: "P4 · Phân phối / đỉnh", P5: "P5 · Bắt đầu giảm", P6: "P6 · Giảm xác lập",
};
export const STAGE_VI: Record<Stage4, string> = { S1: "Giai đoạn 1", S2: "Giai đoạn 2", S3: "Giai đoạn 3", S4: "Giai đoạn 4", NA: "Chưa đủ dữ liệu" };
export const AGREE_VI: Record<AgreeCode, string> = {
  DONG_THUAN_TANG: "ĐỒNG THUẬN TĂNG", DONG_THUAN_GIAM: "ĐỒNG THUẬN GIẢM",
  DIEU_CHINH_TRONG_XU_HUONG_TANG: "ĐIỀU CHỈNH TRONG XU HƯỚNG TĂNG", HOI_TRONG_XU_HUONG_GIAM: "HỒI TRONG XU HƯỚNG GIẢM",
  NGUOC_KHUNG_TUAN_GIAM_THANG_TANG: "NGƯỢC KHUNG: TUẦN GIẢM, THÁNG TĂNG", NGUOC_KHUNG_TUAN_TANG_THANG_GIAM: "NGƯỢC KHUNG: TUẦN TĂNG, THÁNG GIẢM",
  TUAN_CHUNG_THANG_TANG: "TUẦN CHỮNG, THÁNG TĂNG", TUAN_CHUNG_THANG_GIAM: "TUẦN CHỮNG, THÁNG GIẢM",
  THANG_DI_NGANG: "THÁNG ĐI NGANG", CHUA_DU_DU_LIEU: "CHƯA ĐỦ DỮ LIỆU",
};
/** Nhãn ngắn viết thường cho cột "Khung T·T·N" (mục 7A.7; QUANTA UI v2 không dùng chữ in hoa trong bảng). */
export const AGREE_SHORT_VI: Record<AgreeCode, string> = {
  DONG_THUAN_TANG: "Đồng thuận tăng", DONG_THUAN_GIAM: "Đồng thuận giảm",
  DIEU_CHINH_TRONG_XU_HUONG_TANG: "Điều chỉnh trong tăng", HOI_TRONG_XU_HUONG_GIAM: "Hồi trong giảm",
  NGUOC_KHUNG_TUAN_GIAM_THANG_TANG: "Ngược khung · tuần giảm", NGUOC_KHUNG_TUAN_TANG_THANG_GIAM: "Ngược khung · tuần tăng",
  TUAN_CHUNG_THANG_TANG: "Tuần chững · tháng tăng", TUAN_CHUNG_THANG_GIAM: "Tuần chững · tháng giảm",
  THANG_DI_NGANG: "Tháng đi ngang", CHUA_DU_DU_LIEU: "Chưa đủ dữ liệu",
};
export const ZONE_VI: Record<ZoneDepth, string> = { NONG: "Nông", VUA: "Vừa", SAU: "Sâu" };

/** Tuyên bố giới hạn (mục 8.4) — hiển thị cùng mọi đầu ra. */
export const TUYEN_BO =
  "Mức phù hợp cấu trúc mô tả mức độ tín hiệu khớp với cấu trúc giá theo quy tắc đã công bố. Đây không phải khuyến nghị mua, bán hay nắm giữ, không tính đến tình hình tài chính của người dùng, và kết quả quá khứ không bảo đảm kết quả tương lai. Trước khi qua Cổng 1, mọi thống kê chỉ có tính mô tả.";
