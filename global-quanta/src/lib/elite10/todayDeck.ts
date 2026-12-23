// T-194 (22/12/2026) — mô hình thuần của khối "Việc hôm nay" (gộp TodayRibbon / "Thay đổi hôm nay" / dòng chuyển trạng thái của thanh
// trạng thái): một chỗ trả lời "hôm nay mua gì, bán gì, mã nào cần chú ý, mã nào mua kế tiếp". Chỉ đọc tài liệu quyết định đã có,
// không logic quyết định, không gọi API. MÔ TẢ.
import type { EliteDecision } from "./decisionTypes";

export type TodayTone = "in" | "out" | "watch" | "warn" | "next";
export interface TodayItem { ticker: string; tone: TodayTone; text: string; rank: number }
export interface TodayModel {
  date: string; prevDate: string | null; rebalance: boolean; frozen: boolean;
  added: TodayItem[]; exits: TodayItem[]; attention: TodayItem[]; next: TodayItem[]; moved: TodayItem[];
  kept: number; cash: number | null; invested: number | null;
}
const ATTN_CAP = 6, NEXT_CAP = 3;
const n0 = (v: number) => String(Math.round(v)).replace("-", "−");

/** today = chuyển trạng thái đúng phiên đang xem (todayTransitions) — tuỳ chọn; dùng cho cột "Chuyển trạng thái". */
export function todayModel(d: EliteDecision, today: { ticker: string; t: { label: string } }[] = []): TodayModel {
  const hl = d.hl!, r = hl.rule, ch = hl.changes;
  const warnGap = (r.warnLsPct ?? 70) - (r.exitLsPct ?? 60);
  const added = ch.added.map((t, i) => ({ ticker: t, tone: "in" as const, text: "Vào mới", rank: i }));
  const exits = ch.exits.map((x, i) => ({ ticker: x.ticker, tone: "out" as const, text: x.reasonVi, rank: i }));
  const att: TodayItem[] = [];
  for (const p of d.portfolio) {
    const h = p.hl; if (!h) continue;
    const legal = (h as { legal?: { level: string; labelVi: string } }).legal;
    if (legal?.level === "red") { att.push({ ticker: p.ticker, tone: "warn", text: `Pháp lý: ${legal.labelVi}`, rank: 0 }); continue; }
    if (h.exitBufferLs != null && h.exitBufferLs < warnGap) { att.push({ ticker: p.ticker, tone: "warn", text: `Cách ngưỡng bán LS ${n0(h.exitBufferLs)} điểm`, rank: 1 + h.exitBufferLs / 100 }); continue; }
    const w = h.warnings?.[0];
    if (w) att.push({ ticker: p.ticker, tone: "warn", text: w, rank: 3 });
  }
  att.sort((a, b) => a.rank - b.rank || a.ticker.localeCompare(b.ticker));
  const next = hl.queue.slice(0, NEXT_CAP).map((q, i) => ({ ticker: q.ticker, tone: "next" as const, text: q.reasonVi, rank: i }));
  const moved: TodayItem[] = [
    ...(ch.toWatch ?? []).map((t, i) => ({ ticker: t, tone: "watch" as const, text: "Sang bảng chờ nền", rank: i })),
    ...(ch.backToZone ?? []).map((t, i) => ({ ticker: t, tone: "watch" as const, text: "Về vùng mua", rank: 100 + i })),
  ];
  for (const x of today) if (!moved.some((m) => m.ticker === x.ticker) && !added.some((a) => a.ticker === x.ticker) && !exits.some((e) => e.ticker === x.ticker))
    moved.push({ ticker: x.ticker, tone: "watch", text: x.t.label, rank: 200 + moved.length });
  return {
    date: d.date, prevDate: hl.prevDate ?? null, rebalance: Boolean(hl.rebalance), frozen: Boolean(hl.dataGuard?.frozen),
    added, exits, attention: att.slice(0, ATTN_CAP), next, moved, kept: ch.kept, cash: hl.cash ?? null, invested: hl.invested ?? null,
  };
}
export const TODAY_ATTN_CAP = ATTN_CAP;
