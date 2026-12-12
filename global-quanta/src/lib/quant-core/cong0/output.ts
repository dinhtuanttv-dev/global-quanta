// @gq/quant-core · Cổng 0 v0.4 — khuôn JSON đầu ra (mục 13) bằng zod v4; schema/cong0-output.schema.json sinh từ đây (RQ-20, AC-24).
import { z } from "zod";

const trend = z.enum(["TANG", "GIAM", "NGANG"]).nullable();
const num = z.number().nullable();
const phase = z.enum(["P0", "P1", "P2", "P3", "P4", "P5", "P6"]);
const suitVi = z.enum(["Rất phù hợp", "Phù hợp", "Có điều kiện", "Chỉ để thoát", "Không phù hợp"]);
const frame = z.object({ huong: trend, do_doc: num, tren_ma: z.boolean().nullable(), tam: z.boolean() });

export const Cong0RecordSchema = z.object({
  ma: z.string().min(1),
  ngay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  as_of: z.string(),
  phien_ban: z.object({ quy_tac: z.literal("0.4"), cau_hinh: z.string().regex(/^sha256:[0-9a-f]{64}$/), du_lieu: z.string().nullable() }),
  chi_bao: z.object({
    d1: z.object({ ma: num, atr: num, do_doc: num, xu_huong: trend, do_lech: num }),
    w1: z.object({ ma: num, atr: num, do_doc: num, xu_huong: trend, do_lech: num, tam: z.boolean() }),
  }),
  tin_hieu: z.object({
    nhan: z.enum(["M1", "M2", "M3", "M4", "B1", "B2", "B3", "B4"]).nullable(),
    thoa: z.array(z.enum(["M1", "M2", "M3", "M4", "B1", "B2", "B3", "B4"])),
    su_kien: z.boolean(), xung_dot: z.boolean(),
  }),
  pha: z.object({
    ma: phase, so_nen_o_pha: z.number().int().nonnegative(),
    chuyen_gan_nhat: z.object({ tu: phase, kieu: z.enum(["T", "H", "E", "INIT"]), ngay: z.string() }).nullable(),
    bat_thuong: z.boolean(), tam: z.boolean(),
    /** Pha tạm của tuần đang chạy (chỉ có ở bản ghi mới nhất khi tuần chưa đóng). */
    pha_tam: phase.nullable(),
  }),
  weinstein: z.object({ giai_doan: z.number().int().min(1).max(4).nullable(), pha_lech: z.boolean() }),
  muc_phu_hop: z.object({ goc: suitVi, cuoi: suitVi, ly_do_ha_bac: z.array(z.enum(["NZ-1", "NZ-2", "NZ-3", "PHA-LECH", "PHA-LECH-S4"])) }).nullable(),
  co: z.object({
    ket_tran: z.boolean().nullable(), ket_san: z.boolean().nullable(), thanh_khoan_thap: z.boolean(),
    mau_hinh: z.array(z.enum(["MH-VDV-DINH", "MH-VDV-DAY", "MH-3D-DINH", "MH-3D-DAY"])),
    nz: z.array(z.enum(["NZ-1", "NZ-2", "NZ-3"])), pha_lech_s4: z.boolean(),
  }),
  vung_dieu_chinh: z.object({ muc: z.enum(["NONG", "VUA", "SAU"]), do_sau: z.number(), goc: z.number(), goc_ngay: z.string(), tam: z.boolean(), tuoi: z.number().int().positive(), bat_dau: z.string() }).nullable(),
  khung: z.object({
    thang: frame, tuan: frame, ngay: frame,
    dong_thuan: z.enum([
      "DONG_THUAN_TANG", "DONG_THUAN_GIAM", "DIEU_CHINH_TRONG_XU_HUONG_TANG", "HOI_TRONG_XU_HUONG_GIAM", "NGUOC_KHUNG_TUAN_GIAM_THANG_TANG",
      "NGUOC_KHUNG_TUAN_TANG_THANG_GIAM", "TUAN_CHUNG_THANG_TANG", "TUAN_CHUNG_THANG_GIAM", "THANG_DI_NGANG", "CHUA_DU_DU_LIEU",
    ]),
    tuoi_phien: z.number().int().positive(),
  }),
  nhan_bang_chung: z.enum(["MO_TA", "DA_KIEM_DINH"]),
  tuyen_bo: z.string().min(20),
});
export type Cong0Record = z.infer<typeof Cong0RecordSchema>;

/** Một dòng của /api/market/cong0-summary (phần 1 của Bộ Lọc). */
export const Cong0SummaryRowSchema = z.object({
  ma: z.string(), asOf: z.string(),
  pha: phase, phaTam: phase.nullable(), soNen: z.number().int(), batThuong: z.boolean(),
  giaiDoan: z.enum(["S1", "S2", "S3", "S4", "NA"]), phaLech: z.boolean(),
  vung: z.object({ muc: z.enum(["NONG", "VUA", "SAU"]), doSau: z.number(), tuoi: z.number().int(), tam: z.boolean() }).nullable(),
  suKien: z.object({ nhan: z.string(), ngay: z.string(), cachPhien: z.number().int(), goc: suitVi.nullable(), cuoi: suitVi.nullable() }).nullable(),
  suKienMuaGanDay: z.boolean(), suKienMuaPhuHop: z.boolean(),
  co: z.object({ nz: z.array(z.string()), mauHinh: z.array(z.string()), thanhKhoanThap: z.boolean(), ketGia: z.boolean() }),
  khung: z.object({ m: trend, w: trend, d: trend, dongThuan: z.string() }),
  /** Gateway gắn thêm khi quét (không do lõi tính): bộ lọc phần 2 đang bắt mã (phía mua) và nhãn Chờ mô hình; null = thiếu bản quét bộ lọc. */
  ketNoi: z.object({ boLoc: z.array(z.string()), choMoHinh: z.boolean().nullable() }).optional(),
});
export type Cong0SummaryRow = z.infer<typeof Cong0SummaryRowSchema>;

export function cong0JsonSchema(): Record<string, unknown> {
  return { $id: "https://global-quanta/quant-core/cong0-output.schema.json", title: "Cổng 0 v0.4 · bản ghi mỗi mã mỗi phiên", ...(z.toJSONSchema(Cong0RecordSchema) as Record<string, unknown>) };
}
