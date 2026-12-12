// @gq/quant-core · cycle3d v1.3 — trường phái Cổng 0 (đặc tả mục 4.2). Đọc bản ghi của analyzeCong0 tại phiên cuối, không tính lại.
// Khung W: pha W1 (P0–P6) của tuần đã đóng. Khung M và D: xu hướng khung tháng / ngày của Cổng 0 (TANG, GIAM, NGANG).
// X = số nến ở pha / trung vị (cong0MedianAgeW chọn trên dev; chưa chọn thì dùng trung vị Weinstein khung W). Y = độ lệch W1 / 3 ATR. Z = +1 khi tín hiệu Granville gần nhất là mua.
import type { Cong0Analysis } from "../../cong0/analyze";
import { CONG0_RULE_VERSION } from "../../cong0/config";
import { fromCong0Phase, fromTrend3 } from "../../phaseCore/canonical";
import type { Cycle3DView, Frame } from "../core/contract";
import type { Cycle3DConfig } from "../core/config";
import { clip, nz, unclear } from "./common";

/**
 * `at` = chỉ số phiên D1 cần đọc (mặc định phiên cuối). Bản phân tích Cổng 0 nhân quả (test tiền tố AC-02 / AC-14), nên record(at) của chuỗi
 * đầy đủ trùng với bản tính trên chuỗi cắt ở `at`: kiểm định dev dùng một bản Cổng 0 cho mọi tuần thay vì tính lại mỗi tuần.
 */
export function cong0Views(a: Cong0Analysis | null, cfg: Cycle3DConfig, at?: number): Cycle3DView[] {
  if (!a || !a.bars.length) return (["M", "W", "D"] as Frame[]).map((f) => unclear("cong0", CONG0_RULE_VERSION, f, "KHONG_CO_DU_LIEU"));
  const t = at ?? a.bars.length - 1;
  if (t < 0 || t >= a.bars.length) throw new Error(`cong0Views: chỉ số ${t} ngoài chuỗi (${a.bars.length} phiên)`);
  const r = a.record(t);
  const lab = r.tin_hieu.nhan;
  const z = lab ? (lab[0] === "M" ? 1 : lab[0] === "B" ? -1 : 0) : null;
  const base = { school: "cong0" as const, ruleVersion: CONG0_RULE_VERSION, window: null, status: "MO_TA" as const, votes: true };
  const w = a.frames.wIdx[t], m = a.frames.mIdx[t];
  const c = fromCong0Phase(r.pha.ma);
  const warnW: string[] = [];
  // Đặc tả 4.2: chỉ pha.tam = true mới là "pha tạm" (không bỏ phiếu). pha_tam là pha dự kiến của tuần ĐANG chạy: chỉ hiển thị.
  if (r.pha.tam) warnW.push("PHA_TAM");
  if (r.pha.pha_tam && r.pha.pha_tam !== r.pha.ma) warnW.push(`TUAN_DANG_CHAY:${r.pha.pha_tam}`);
  if (r.pha.bat_thuong) warnW.push("CHUYEN_PHA_BAT_THUONG");
  if (r.co.pha_lech_s4) warnW.push("PHA_LECH_S4");
  if (c.sub) warnW.push(`NHAN_PHU:${c.sub}`);
  const W: Cycle3DView = { ...base, frame: "W", barIndex: w, barDate: w >= 0 ? a.frames.w1.bars[w].date : null,
    x: r.pha.ma === "P0" ? null : nz(clip(r.pha.so_nen_o_pha / (cfg.cong0MedianAgeW ?? cfg.weinsteinMedianAge.W), 0, 1)),
    y: r.chi_bao.w1.do_lech == null ? null : nz(clip(r.chi_bao.w1.do_lech / 3, -1, 1)), z,
    state: c.state, nativeLabel: r.pha.ma, invalidation: nz(r.chi_bao.w1.ma ?? NaN), confidence: r.pha.ma === "P0" ? 0 : 1, warnings: warnW };
  const trendView = (frame: "M" | "D", huong: string | null, bi: number, date: string | null): Cycle3DView => ({ ...base, frame, barIndex: bi, barDate: date,
    x: null, y: null, z, state: fromTrend3(huong as never), nativeLabel: huong ?? "—", invalidation: null, confidence: huong ? 1 : 0, warnings: huong ? [] : ["CHUA_DU_DU_LIEU"] });
  return [
    trendView("M", r.khung.thang.huong, m, m >= 0 ? a.frames.mn.bars[m].date : null),
    W,
    trendView("D", r.khung.ngay.huong, t, a.bars[t].date.slice(0, 10)),
  ];
}
