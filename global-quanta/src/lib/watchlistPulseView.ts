// C7 (FEATURE_WATCHLIST_PULSE): đổi trạng thái sao (C5) thành phần hiển thị trên nút ★ của bảng Tổng quan.
// Hàm thuần, không đọc DOM. Không có trạng thái (cờ tắt) → null → nút sao y như main.
//
// Quy ước hiển thị (mô tả, chưa kiểm định — xem prereg docs/watchlist-pulse/prereg-wp-1.0.0.json):
// - Màu theo hướng kéo: lên = var(--q-up), xuống = var(--q-down); chạm trần / sàn dùng màu trần / sàn của bảng giá.
// - Lực 1–3: quầng sáng mạnh dần. Lực 0: không sáng, sao giữ màu cũ.
// - Độ bền: 2 = sáng đứng yên; 1 = nhịp chậm; 0 = nhịp nhanh (kéo chưa giữ được). Tắt chuyển động khi người dùng chọn giảm chuyển động.
import type { PulseState } from './watchlistPulse';

export interface PulseView {
  /** Lớp CSS thêm vào .scan-star. */
  className: string;
  /** Câu đọc cho trình đọc màn hình, nối sau nhãn sao. */
  aria: string;
  /** Dòng thêm vào tooltip. */
  title: string;
}

const DIR: Record<PulseState['direction'], string> = { up: 'kéo lên', down: 'kéo xuống', neutral: 'chưa rõ hướng' };
const DUR = ['chưa giữ', 'giữ một phần', 'giữ bền'] as const;

export function pulseView(p: PulseState | null | undefined): PulseView | null {
  if (!p) return null;
  const limit = p.limit === 'ceiling' ? 'chạm trần' : p.limit === 'floor' ? 'chạm sàn' : null;
  if (p.force === 0 && !limit) {
    return { className: '', aria: 'giao dịch hôm nay chưa lệch thói quen', title: 'Giao dịch hôm nay chưa lệch khỏi thói quen của mã' };
  }
  const tone = p.limit ? `pulse-${p.limit}` : p.direction === 'neutral' ? 'pulse-neutral' : `pulse-${p.direction}`;
  const cls = ['is-pulse', tone, `pulse-f${p.force}`, `pulse-d${p.durability}`].join(' ');
  const parts = [limit ?? DIR[p.direction], `lực ${p.force}/3`, `độ bền ${p.durability}/2 (${DUR[p.durability]})`];
  const approx = p.source === 'BVC' ? ' · mua/bán ước lượng (BVC)' : '';
  return {
    className: cls,
    aria: parts.join(', '),
    title: `${parts.join(' · ')}${approx}\nMô tả giao dịch hôm nay so với thói quen của chính mã, chưa kiểm định — không phải khuyến nghị.`,
  };
}
