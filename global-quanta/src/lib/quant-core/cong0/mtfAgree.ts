// @gq/quant-core · Cổng 0 v0.4 — lớp đa khung Tháng / Tuần / Ngày (mục 7A). Không nhìn trước: tại phiên t dùng nến D1 t,
// tuần ĐÃ ĐÓNG trước tuần của t và tháng ĐÃ ĐÓNG trước tháng của t (closedIndex của mtf3).
import type { Frames } from "./indicators";
import type { AgreeCode, Trend } from "./types";

/** Bảng 27 tổ hợp (Tháng, Tuần, Ngày) -> 9 nhãn (BangDongThuan). Thứ tự khóa: tháng|tuần|ngày. */
export function agreeLabel(m: Trend | null, w: Trend | null, d: Trend | null): AgreeCode {
  if (!m || !w || !d) return "CHUA_DU_DU_LIEU";
  if (m === "NGANG") return "THANG_DI_NGANG";
  if (m === "TANG") {
    if (w === "TANG") return d === "TANG" ? "DONG_THUAN_TANG" : "DIEU_CHINH_TRONG_XU_HUONG_TANG";
    if (w === "NGANG") return "TUAN_CHUNG_THANG_TANG";
    return "NGUOC_KHUNG_TUAN_GIAM_THANG_TANG";
  }
  if (w === "GIAM") return d === "GIAM" ? "DONG_THUAN_GIAM" : "HOI_TRONG_XU_HUONG_GIAM";
  if (w === "NGANG") return "TUAN_CHUNG_THANG_GIAM";
  return "NGUOC_KHUNG_TUAN_TANG_THANG_GIAM";
}

/** Mã ngắn như cột "Mã" của BangDongThuan (để đối chiếu và để lọc). */
export const AGREE_SHORT: Record<AgreeCode, string> = {
  DONG_THUAN_TANG: "DT_TANG", DONG_THUAN_GIAM: "DT_GIAM", DIEU_CHINH_TRONG_XU_HUONG_TANG: "DC_TANG", HOI_TRONG_XU_HUONG_GIAM: "HOI_GIAM",
  NGUOC_KHUNG_TUAN_GIAM_THANG_TANG: "NK_TUAN_GIAM", NGUOC_KHUNG_TUAN_TANG_THANG_GIAM: "NK_TUAN_TANG",
  TUAN_CHUNG_THANG_TANG: "CH_TANG", TUAN_CHUNG_THANG_GIAM: "CH_GIAM", THANG_DI_NGANG: "THANG_NGANG", CHUA_DU_DU_LIEU: "CHUA_DU",
};

export interface AgreeRow { d: Trend | null; w: Trend | null; m: Trend | null; wIdx: number; mIdx: number; code: AgreeCode }

export function agreeAt(f: Frames, t: number): AgreeRow {
  const wIdx = f.wIdx[t], mIdx = f.mIdx[t];
  const d = f.d1.dir[t] ?? null, w = wIdx >= 0 ? f.w1.dir[wIdx] : null, m = mIdx >= 0 ? f.mn.dir[mIdx] : null;
  return { d, w, m, wIdx, mIdx, code: agreeLabel(m, w, d) };
}

export function agreeSeries(f: Frames): AgreeRow[] {
  return f.d1.bars.map((_, t) => agreeAt(f, t));
}
