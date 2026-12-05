// SM4b (05/12/2026, docs/smc-ob-probability/00 §3.4): ô "OB gần nhất" trong Bộ lọc Hợp lưu — MÔ TẢ, không tính điểm
// (OBP-r1 KHÔNG ĐẠT: OB giữ vùng ≈ 50%). Không có xác suất; chỉ chiều OB, vị trí so với giá, khoảng cách theo ATR(14).
import type { ObNear } from "../../../lib/quant-core/obNear";

const atr = (v: number) => v.toLocaleString("vi-VN", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const px = (v: number) => Math.round(v).toLocaleString("vi-VN");

export function obNearText(s: ObNear): string {
  const where = s.position === "inside" ? "giá trong vùng" : `${s.position === "below" ? "dưới" : "trên"} giá ${atr(s.distAtr)} ATR`;
  return `${s.dir === "bullish" ? "OB tăng" : "OB giảm"} · ${where}`;
}

/** undefined = bản quét cũ chưa có trường này; null = không có OB còn hiệu lực. */
export function ObNearCell({ s }: { s: ObNear | null | undefined }) {
  if (s === undefined) return <span className="text-slate-600" title="Có sau lần quét Hợp lưu kế tiếp">—</span>;
  if (s === null) return <span className="text-slate-500">Không có OB</span>;
  const title = `Vùng ${px(s.bottom)}–${px(s.top)} · nến gốc ${s.date} · xác nhận ${s.confirmedDate} · ${s.status === "MITIGATED" ? "đã chạm" : "chưa chạm"} · ${s.activeCount} OB còn hiệu lực\nMô tả, không tính điểm: OBP-r1 KHÔNG ĐẠT (OB giữ vùng ≈ 50%).`;
  return (
    <span title={title} data-testid="ob-near-cell">
      <span className={s.dir === "bullish" ? "text-emerald-300" : "text-rose-300"}>{obNearText(s)}</span>
      <span className="block text-[10px] text-slate-500 font-mono">{px(s.bottom)}–{px(s.top)}{s.status === "MITIGATED" ? " · đã chạm" : ""}</span>
    </span>
  );
}
