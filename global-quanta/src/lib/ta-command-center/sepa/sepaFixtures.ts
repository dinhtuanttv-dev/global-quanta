// SN5-B (16/12/2026): mẫu SEPA tổng hợp cho kiểm thử "bảng bộ lọc = chart" — nến + dòng SEPA theo đúng dạng KV Gateway.
import type { OhlcvBar } from "../types";
import type { SepaRow } from "../../../hooks/useSepa";

const day = (i: number) => new Date(Date.UTC(2026, 0, 5) + i * 86_400_000).toISOString().slice(0, 10);
/** 260 phiên: tăng tới phiên 150, nền đi ngang 150–259; khối lượng cạn ở 10 phiên cuối khi `dry`. */
export function sepaBars({ dry = false } = {}): OhlcvBar[] {
  return Array.from({ length: 260 }, (_, i) => {
    const base = i < 150 ? 60 + i * 0.3 : 105 - 8 * Math.sin((i - 150) / 12);
    const close = Math.round(base * 100) / 100, open = Math.round((close - (i % 3 === 0 ? 0.6 : -0.4)) * 100) / 100;
    return { date: day(i), open, high: Math.max(open, close) + 0.8, low: Math.min(open, close) - 0.8, close, volume: dry && i >= 250 ? 200_000 : 1_000_000 + (i % 7) * 50_000 };
  });
}
const plan = { entry: 106, stop: 98, stopPct: 0.075, target2r: 122, target3r: 130 };
const row = (pattern: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
  ({ ticker: "ABC", list: "CẢNH BÁO MUA", date: day(259), plan, pattern: { detected: true, status: "FORMING", pivot: 106, stopRef: 97, score: 80, details: {}, ...pattern }, ...extra }) as unknown as SepaRow;

export const SEPA_CASES: Record<string, { bars: OhlcvBar[]; row: SepaRow }> = {
  vcp: { bars: sepaBars(), row: row({ name: "VCP", baseStart: day(160), baseEnd: day(258), breakout: { ngay_pha_vo: day(255) },
    details: { cac_lan_thu_hep_pct: [14.2, 6.1], thu_hep_chi_tiet: [{ ngay_dinh: day(160), dinh: 112, ngay_day: day(190), day: 96 }, { ngay_dinh: day(220), dinh: 109, ngay_day: day(240), day: 102 }] } }) },
  cup: { bars: sepaBars(), row: row({ name: "Cốc–tay cầm", baseStart: day(160), baseEnd: day(258),
    details: { dinh_trai: 112, day_coc: 96, vanh_phai: 108, so_phien_giam: 30, so_phien_hoi: 55 } }) },
  cheat: { bars: sepaBars(), row: row({ name: "3-C", baseStart: day(160), baseEnd: day(258), details: { so_phien_tam_ngung: 9 } }) },
  flat: { bars: sepaBars({ dry: true }), row: row({ name: "Nền phẳng", baseStart: day(200), baseEnd: day(258) }) },
};
