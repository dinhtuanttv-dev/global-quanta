// Đồng bộ giao diện PR-2 (08/12, docs/ui-sync/02 Q3): BẢN TIN NGẮN THỊ TRƯỜNG TRONG NƯỚC thay khối "Bối cảnh thế giới hôm nay" ở tab Vĩ mô
// (khối thế giới chỉ còn ở tab Thế giới). Dựng bằng QUY TẮC từ số liệu thật đã có: snapshot thanh trên cùng (/api/market/topbar: VN-Index,
// độ rộng HOSE, thanh khoản lũy kế cùng khung giờ) + chuỗi tháng /api/macro/series (CPI, USD/VND). Nhãn MÔ TẢ: không dự báo, không khuyến nghị.
// Thiếu số liệu nào thì bỏ câu đó — không bao giờ ước lượng thay.
import type { TopbarSnapshot } from "../../../../hooks/useTopbar";
import type { PulseTile } from "./macroHubData";

export interface BriefLine { id: "index" | "breadth" | "liquidity" | "cpi" | "fx"; text: string; tone: "up" | "down" | "neutral" }

const VI = (v: number, d = 2) => v.toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d });
const signed = (v: number, d = 2) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${VI(Math.abs(v), d)}`;
const PHASE: Record<string, string> = { open: "đang giao dịch", break: "nghỉ trưa", auction: "phiên khớp lệnh định kỳ", closing: "đóng cửa", closed: "đã đóng cửa", pre_open: "trước giờ mở cửa", holiday: "nghỉ lễ" };
const period = (p: string) => `${p.slice(5, 7)}/${p.slice(0, 4)}`;

/** Độ rộng nghiêng: chênh tỷ trọng mã tăng − giảm ≥ 10 điểm % mới gọi là nghiêng; dưới mức đó là cân bằng (ngưỡng mô tả, không kiểm định). */
export const BREADTH_TILT = 0.1;
/** Thanh khoản: lệch ≥ 20% so với trung bình cùng khung giờ mới gọi là cao / thấp hơn rõ (ngưỡng mô tả). */
export const LIQ_NOTABLE_PCT = 20;

export function buildDomesticBrief(tb: TopbarSnapshot | null | undefined, tiles: readonly PulseTile[]): BriefLine[] {
  const out: BriefLine[] = [];
  const ix = tb?.index?.data;
  if (ix && Number.isFinite(ix.value)) {
    const phase = tb?.sessions?.data?.VN?.phase;
    const ph = phase && PHASE[phase] ? ` (${PHASE[phase]})` : "";
    const chg = ix.change != null && ix.changePct != null ? ` ${signed(ix.change)} điểm (${signed(ix.changePct)}%)` : "";
    const gt = ix.valueVnd != null && ix.valueVnd > 0 ? `, giá trị khớp ${Math.round(ix.valueVnd / 1e9).toLocaleString("vi-VN")} tỷ đồng` : "";
    out.push({ id: "index", text: `VN-Index ${VI(ix.value)}${chg}${gt}${ph}.`, tone: ix.change == null || ix.change === 0 ? "neutral" : ix.change > 0 ? "up" : "down" });
  }
  const br = tb?.breadth?.data;
  if (br && br.total > 0) {
    const tilt = br.advanceShare - br.declineShare;
    const word = tilt >= BREADTH_TILT ? "nghiêng về bên tăng" : tilt <= -BREADTH_TILT ? "nghiêng về bên giảm" : "cân bằng";
    out.push({ id: "breadth", text: `Độ rộng ${br.universe} ${word}: ${br.advances} mã tăng, ${br.declines} mã giảm, ${br.unchanged} mã đứng giá trên ${br.total} mã.`, tone: tilt >= BREADTH_TILT ? "up" : tilt <= -BREADTH_TILT ? "down" : "neutral" });
  }
  const lq = tb?.liquidity?.data;
  if (lq && lq.current != null && lq.deviationPct != null && lq.n > 0) {
    const d = lq.deviationPct;
    const word = d >= LIQ_NOTABLE_PCT ? "cao hơn rõ" : d <= -LIQ_NOTABLE_PCT ? "thấp hơn rõ" : d >= 0 ? "nhỉnh hơn" : "thấp hơn";
    out.push({ id: "liquidity", text: `Thanh khoản lũy kế tới ${lq.cutoff} ${word} trung bình ${lq.n} phiên cùng khung giờ (${d >= 0 ? "+" : "−"}${Math.abs(d).toFixed(0)}%).`, tone: "neutral" });
  }
  const cpi = tiles.find((t) => t.id === "CPI");
  if (cpi && !cpi.stale) {
    const dl = cpi.delta == null ? "" : `, ${cpi.delta > 0 ? "tăng" : cpi.delta < 0 ? "giảm" : "không đổi"}${cpi.delta !== 0 ? ` ${VI(Math.abs(cpi.delta))} điểm %` : ""} so với tháng trước`;
    out.push({ id: "cpi", text: `Lạm phát CPI tháng ${period(cpi.period)}: ${VI(cpi.value)}% so cùng kỳ${dl}.`, tone: "neutral" });
  }
  const fx = tiles.find((t) => t.id === "EX");
  if (fx && !fx.stale) {
    const dl = fx.delta == null ? "" : ` (${signed(fx.delta, 1)}% so với tháng trước)`;
    out.push({ id: "fx", text: `Tỷ giá USD/VND cuối tháng ${period(fx.period)}: ${Math.round(fx.value).toLocaleString("vi-VN")}${dl}.`, tone: "neutral" });
  }
  return out;
}
