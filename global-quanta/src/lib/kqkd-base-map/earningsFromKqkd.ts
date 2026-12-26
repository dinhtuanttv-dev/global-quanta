// Bảng kết quả kinh doanh của lớp "Nền giá": KqkdDetail (Gateway, BCTC quý VNDirect) -> hàng cho buildEarnings, và chữ hiển thị. Hàm thuần.
// Nguồn Việt Nam KHÔNG có dự báo của giới phân tích nên không có hàng ước tính; `seasonality.nowcast` là phép ngoại suy mùa vụ đang THĂM DÒ, không dùng thay.
import { buildEarnings, type Acceleration, type EarningsRow } from "../quant-core/base-map/earnings";
import type { BaseMapDoc } from "../quant-core/base-map/types";
import type { KqkdDetail, MatrixRow } from "../kqkd/types";

export interface EarningsLabels { epsLabel: string; salesLabel: string; /** Chia trước khi hiển thị. */ epsDivisor?: number; salesDivisor?: number }
export interface KqkdEarnings extends EarningsLabels {
  rows: EarningsRow[];
  measure: "eps" | "npat";
  latest: string | null;
  hasEstimate: boolean;
  notes: string[];
}
const fin = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const QUARTER_END = ["03-31", "06-30", "09-30", "12-31"] as const;
/** Ngày biết số liệu khi PHÁT LẠI: ngày công bố; không rõ (Gateway bỏ ngày công bố trễ > 120 ngày) thì cuối quý + UNKNOWN_DAYS — thà chậm còn hơn biết trước. */
const UNKNOWN_DAYS = 180;
const knownOn = (r: MatrixRow, q: number) => r.created[q] ?? new Date(Date.parse(`${r.year}-${QUARTER_END[q]}T00:00:00Z`) + UNKNOWN_DAYS * 864e5).toISOString().slice(0, 10);
const ORDER = [0, 1, 2, 3] as const;

/** `asOf` (phát lại): chỉ dùng quý đã công bố tới ngày đó. */
export function earningsFromKqkd(d: KqkdDetail | null | undefined, opts: { years?: number; quarters?: number; asOf?: string | null } = {}): KqkdEarnings | null {
  if (!d?.available) return null;
  const { asOf } = opts, table = (key: string) => {
    const m = new Map((d.matrix[key] ?? []).map((r) => [r.year, r]));
    const q = (year: number, k: number) => { const r = m.get(year), v = r?.q[k]; return r && fin(v) && (!asOf || knownOn(r, k) <= asOf) ? v : null; };
    const fy = (year: number) => { const v = ORDER.map((k) => q(year, k)); return v.every(fin) ? v.reduce((a, b) => a + b, 0) : null; };
    return { years: [...m.keys()].sort((a, b) => a - b), q, fy };
  };
  const eps = table("eps"), npat = table("npatParent"), top = table("top"), years = [...new Set([...npat.years, ...top.years, ...eps.years])].sort((a, b) => a - b);
  const slots = years.flatMap((y) => ORDER.map((k) => ({ y, k })));
  let last = slots.length - 1;
  while (last >= 0 && npat.q(slots[last].y, slots[last].k) == null && top.q(slots[last].y, slots[last].k) == null) last--;
  if (last < 0) return null;
  // EPS dùng khi quý gần nhất HOẶC quý ngay trước có số cùng kỳ (quý mới ra doanh thu trước, EPS sau); không thì lấy lợi nhuận sau thuế.
  const epsAt = (i: number) => i >= 0 && eps.q(slots[i].y, slots[i].k) != null && eps.q(slots[i].y - 1, slots[i].k) != null, epsLast = epsAt(last) ? last : epsAt(last - 1) ? last - 1 : -1, hasEps = epsLast >= 0, a = hasEps ? eps : npat;
  const quarterRows = slots.slice(0, last + 1).slice(-(opts.quarters ?? 4)).map(({ y, k }): EarningsRow => ({ period: `Q${k + 1}/${y}`, kind: "quarter", eps: a.q(y, k), epsPrev: a.q(y - 1, k), sales: top.q(y, k), salesPrev: top.q(y - 1, k) }));
  const yearRows = years.filter((y) => a.fy(y) != null || top.fy(y) != null).slice(-(opts.years ?? 3)).map((y): EarningsRow => ({ period: String(y), kind: "year", eps: a.fy(y), epsPrev: a.fy(y - 1), sales: top.fy(y), salesPrev: top.fy(y - 1) }));
  const notes: string[] = [];
  if (hasEps) {
    // Số cổ phiếu suy ra (LNST / EPS) đổi nhiều giữa hai kỳ: EPS từng quý theo BCTC chưa điều chỉnh cho cổ phiếu thưởng / phát hành.
    const { y, k } = slots[epsLast], sh = (yy: number) => { const n = npat.q(yy, k), e = eps.q(yy, k); return n != null && e ? n / e : null; }, now = sh(y), prev = sh(y - 1);
    if (now && prev && now > 0 && prev > 0 && Math.abs(now / prev - 1) > 0.05) notes.push(`EPS theo BCTC từng quý, chưa điều chỉnh số cổ phiếu (đổi khoảng ${Math.round((now / prev - 1) * 100)}% sau một năm), nên tăng trưởng EPS lệch với tăng trưởng lợi nhuận.`);
  } else notes.push("Không có EPS theo quý: dùng lợi nhuận sau thuế của cổ đông công ty mẹ.");
  const topLabel = d.metrics.find((m) => m.key === "top")?.label ?? "Doanh thu";
  return { rows: [...yearRows, ...quarterRows], measure: hasEps ? "eps" : "npat", latest: `Q${slots[last].k + 1}/${slots[last].y}`, hasEstimate: false, notes,
    epsLabel: hasEps ? "EPS (đ)" : "LNST (tỷ)", epsDivisor: hasEps ? 1 : 1e9, salesLabel: `${topLabel.startsWith("Doanh thu") ? "Doanh thu" : "Thu nhập HĐ"} (tỷ)`, salesDivisor: 1e9 };
}

export interface EarningsViewRow { period: string; estimate: boolean; eps: string; epsGrowth: string; sales: string; salesGrowth: string }
export interface EarningsTrendView { text: string; periods: string; state: Acceleration; stateText: string }
export interface EarningsView {
  epsLabel: string; salesLabel: string; years: EarningsViewRow[]; hasEstimate: boolean;
  epsTrend: EarningsTrendView; salesTrend: EarningsTrendView;
  atrPct: string; midPct: string; atrMultiple: string;
}
const vi = (v: number, digits: number) => Math.abs(v).toLocaleString("vi-VN", { maximumFractionDigits: digits });
const minus = (v: number) => (v < 0 ? "−" : "");
const amount = (v: number | null, div = 1) => { if (!fin(v)) return "—"; const x = v / div, a = Math.abs(x); return minus(x) + vi(x, a >= 100 ? 0 : a >= 10 || div > 1 ? 1 : 2); };
const LIMIT = 999;
const growthText = (v: number | null) => (!fin(v) ? "—" : v > LIMIT ? `> +${LIMIT}%` : v < -LIMIT ? `< −${LIMIT}%` : Math.round(v) === 0 ? "0%" : `${v < 0 ? "−" : "+"}${vi(Math.round(v), 0)}%`);
export const ACCEL_TEXT: Record<"up" | "mixed" | "down" | "none", string> = { up: "tăng tốc hai quý liền", mixed: "không đều", down: "giảm tốc hai quý liền", none: "chưa đủ ba quý" };

/** Chữ cho bảng: số kiểu Việt, dấu "−", chuỗi "−35 → 8 → 175%". */
export function earningsView(rows: readonly EarningsRow[], doc: Pick<BaseMapDoc, "metrics"> | null | undefined, l: EarningsLabels): EarningsView {
  const t = buildEarnings(rows, doc), seq = (x: typeof t.epsTrend): EarningsTrendView => ({
    text: x.values.length ? `${x.values.map((v) => (!fin(v) ? "—" : Math.abs(v) > LIMIT ? `${v < 0 ? "<−" : ">"}${LIMIT}` : minus(Math.round(v)) + vi(Math.round(v), 0))).join(" → ")}${fin(x.values[x.values.length - 1]) ? "%" : ""}` : "—",
    periods: x.periods.join(" → "), state: x.state, stateText: x.state == null && x.values.length >= 3 && x.values.every(fin) ? "kỳ trước gần 0, không so được" : ACCEL_TEXT[x.state ?? "none"],
  });
  return {
    epsLabel: l.epsLabel, salesLabel: l.salesLabel, hasEstimate: t.years.some((y) => y.estimate),
    years: t.years.map((y) => ({ period: y.estimate ? `${y.period} (DB)` : y.period, estimate: y.estimate, eps: amount(y.eps, l.epsDivisor), epsGrowth: growthText(y.epsGrowthPct), sales: amount(y.sales, l.salesDivisor), salesGrowth: growthText(y.salesGrowthPct) })),
    epsTrend: seq(t.epsTrend), salesTrend: seq(t.salesTrend),
    atrPct: fin(t.atr.atrPct) ? `${vi(t.atr.atrPct, 1)}%` : "—", midPct: fin(t.atr.midPct) ? `${t.atr.midPct < 0 ? "−" : "+"}${vi(t.atr.midPct, 0)}%` : "—", atrMultiple: fin(t.atr.atrMultiple) ? `${t.atr.atrMultiple < 0 ? "−" : "+"}${vi(t.atr.atrMultiple, 1)}×` : "—",
  };
}
