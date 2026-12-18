// @gq/quant-core · Cổng 0 v0.4 — kiểu dữ liệu dùng chung. Mã nội bộ không dấu (khớp khuôn JSON mục 13); nhãn tiếng Việt ở labels.ts.
import type { Bar } from "../math";

export type Trend = "TANG" | "GIAM" | "NGANG";
export type Exchange = "HOSE" | "HNX" | "UPCOM";
export type TradeStatus = "binh_thuong" | "canh_bao" | "kiem_soat" | "tam_ngung" | "huy_niem_yet";

/** Nến D1 theo hợp đồng dữ liệu mục 4. Giá mở/cao/thấp/đóng là giá ĐÃ điều chỉnh; ba trường danh nghĩa + tham chiếu là tùy chọn. */
export interface Cong0Bar extends Bar {
  closeNominal?: number; highNominal?: number; lowNominal?: number;
  refPrice?: number;
  status?: TradeStatus;
  /** Sàn của PHIÊN này khi khác sàn hiện tại của mã (mã đã chuyển sàn): biên độ trần/sàn của nến cũ theo sàn lúc đó. */
  exchange?: Exchange;
}

export type Signal = "M1" | "M2" | "M3" | "M4" | "B1" | "B2" | "B3" | "B4";
export const BUY_SIGNALS: readonly Signal[] = ["M3", "M2", "M1", "M4"]; // thứ tự ưu tiên
export const SELL_SIGNALS: readonly Signal[] = ["B3", "B2", "B1", "B4"];
export const ALL_SIGNALS: readonly Signal[] = ["M1", "M2", "M3", "M4", "B1", "B2", "B3", "B4"];

export type Phase = "P0" | "P1" | "P2" | "P3" | "P4" | "P5" | "P6";
export type TransitionKind = "T" | "H" | "E";
export type Stage4 = "S1" | "S2" | "S3" | "S4" | "NA";

export type Suit = "RAT_PHU_HOP" | "PHU_HOP" | "CO_DIEU_KIEN" | "CHI_DE_THOAT" | "KHONG_PHU_HOP";
export const SUIT_ORDER: readonly Suit[] = ["RAT_PHU_HOP", "PHU_HOP", "CO_DIEU_KIEN", "CHI_DE_THOAT", "KHONG_PHU_HOP"];

export type NzCode = "NZ-1" | "NZ-2" | "NZ-3";
export type DowngradeCode = NzCode | "PHA-LECH" | "PHA-LECH-S4";

export type AgreeCode =
  | "DONG_THUAN_TANG" | "DONG_THUAN_GIAM" | "DIEU_CHINH_TRONG_XU_HUONG_TANG" | "HOI_TRONG_XU_HUONG_GIAM"
  | "NGUOC_KHUNG_TUAN_GIAM_THANG_TANG" | "NGUOC_KHUNG_TUAN_TANG_THANG_GIAM" | "TUAN_CHUNG_THANG_TANG" | "TUAN_CHUNG_THANG_GIAM"
  | "THANG_DI_NGANG" | "CHUA_DU_DU_LIEU";

export type ZoneDepth = "NONG" | "VUA" | "SAU";
export type PatternFlag = "MH-VDV-DINH" | "MH-VDV-DAY" | "MH-3D-DINH" | "MH-3D-DAY";

/** Chuỗi chỉ báo của một khung (mục 5). null = chưa đủ dữ liệu (không dùng 0). */
export interface FrameSeries {
  bars: Bar[];
  ma: number[]; atr: number[]; slope: number[]; dev: number[];
  trend: (Trend | null)[];
  /** Hướng khung theo mục 7A.2 (xu hướng + vị trí so với MA). */
  dir: (Trend | null)[];
}

export interface SwingPoint { kind: "H" | "L"; index: number; confirmedIndex: number; price: number }

export interface PhaseTransition { from: Phase; to: Phase; kind: TransitionKind | "INIT"; wIndex: number; date: string }

export type { Bar };
