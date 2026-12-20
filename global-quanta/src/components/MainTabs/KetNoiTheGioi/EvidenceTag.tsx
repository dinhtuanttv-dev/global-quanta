/**
 * Nhãn mức bằng chứng dùng chung cho tab Kết nối thế giới (rà soát W1/W7, 2026-10-16).
 * - data: số liệu thị trường quan sát được (giá, chỉ số) — không phải tín hiệu dự báo.
 * - heuristic: luật/ánh xạ đặt tay; "failed" = đã kiểm định đặt trước và KHÔNG đạt.
 * - evidence: kết quả kiểm định ngoài mẫu của engine Truyền dẫn & bằng chứng.
 */
import { useWorldNav } from "./worldNav";
import { EvidenceBadge, type EvidenceKind as BadgeKind } from "../../shared/glass";

export type EvidenceKind = "data" | "heuristic" | "failed" | "evidence";

// Đồng bộ giao diện PR-1 (08/12): nhãn dùng EvidenceBadge chung — thống nhất màu (bằng chứng = bạc hà; số liệu / heuristic = trung tính;
// không đạt = đỏ), chữ giữ nguyên nhưng mặc định ẩn sau nút nhỏ; bấm để hiện. Trong tab Thế giới, nhãn mở có thêm nút "Xem bằng chứng →".
const STYLE: Record<EvidenceKind, { label: string; badge: BadgeKind; title: string }> = {
  data: { label: "SỐ LIỆU THẬT", badge: "descriptive", title: "Số liệu thị trường quan sát được — không phải tín hiệu dự báo" },
  heuristic: { label: "HEURISTIC · CHƯA KIỂM ĐỊNH", badge: "heuristic", title: "Luật / ánh xạ đặt tay, chưa qua kiểm định ngoài mẫu — chỉ tham khảo" },
  failed: { label: "HEURISTIC · KHÔNG ĐẠT KIỂM ĐỊNH", badge: "failed", title: "Đã kiểm định đặt trước và KHÔNG đạt — chỉ tham khảo, không dùng trong quyết định" },
  evidence: { label: "BẰNG CHỨNG NGOÀI MẪU", badge: "evidence", title: "Chỉ liên kết bậc A/B qua kiểm định ngoài mẫu mới được coi là bằng chứng" },
};

export default function EvidenceTag({ kind, title }: { kind: EvidenceKind; title?: string }) {
  const s = STYLE[kind];
  const nav = useWorldNav();
  return (
    <EvidenceBadge kind={s.badge} label={s.label} title={title ?? s.title} className="shrink-0"
      action={nav ? { label: "Xem bằng chứng →", onClick: nav.openEvidence } : undefined} />
  );
}

/** Quy tắc khi các phần heuristic và phần bằng chứng nói khác nhau (W7). */
export function EvidencePriorityNote() {
  return (
    <p className="text-[10px] leading-relaxed rounded-lg px-3 py-2"
      style={{ color: "var(--text-tertiary, #64748b)", background: "rgba(var(--kntg-slate, 148, 163, 184),0.05)", border: "1px solid rgba(var(--kntg-slate, 148, 163, 184),0.1)" }}>
      <b style={{ color: "var(--text-secondary, #94a3b8)" }}>Quy tắc ưu tiên:</b> nhãn BẰNG CHỨNG chỉ gắn cho phần đã qua kiểm định đặt trước —
      xếp hạng ngành thuận/ngược gió <b>ngắn hạn</b> (WS-v1: IC ≈ 0,02, nhỏ) và riêng ngành Dầu khí; xếp hạng trung hạn và các phần HEURISTIC
      (Risk-On, ánh xạ hàng hoá → mã) là tham khảo. Khi khác với ma trận ở tab <i>Truyền dẫn &amp; kịch bản</i>, chỉ liên kết <b>bậc A/B</b> mới được
      ưu tiên. Risk-On đã kiểm định đặt trước (10 năm) và <b>không đạt</b> nên không dùng trong quyết định Lọc ngành.
    </p>
  );
}
