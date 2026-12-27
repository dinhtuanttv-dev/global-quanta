// LSK0/LSK1 (07/11/2026) — Lịch sự kiện doanh nghiệp: kiểu dữ liệu + hàm thuần cho giao diện (nhóm theo ngày, lợi suất, lọc, nhãn tin cậy).
export type CeGroup = "DIVIDEND" | "MEETING" | "CAPITAL" | "STATUS";
export type CeCheck = { level: "CONFIRMED_2" | "ANNOUNCED_2" | "CONFLICT" | "SINGLE"; source?: { date: string; title: string; dates?: string[] } };
export interface CorpEvent {
  id: string; t: string; type: string; cat: string; group: CeGroup; label: string; title: string; disclosed: string | null; date: string;
  ex: string | null; record: string | null; pay: string | null; meeting: string | null; end: string | null;
  cash: number | null; ratio: number | null; period: number | null; year: number | null; changed: string | null; check?: CeCheck;
}
export interface CeChange { at: string; kind: "NEW" | "CHANGED" | "REMOVED"; id: string; t: string; cat: string; label: string; field?: string; from?: string | number | null; to?: string | number | null; date: string; title: string }
export interface CorpEventsDoc { version: string; fetchedAt: string; asOf: string; from: string; to: string; events: CorpEvent[]; changes: CeChange[]; cafefOnly?: CafefOnly[] }
/** T-278: đợt cổ tức sắp tới CafeF đã đưa tin mà VNDirect chưa có — chỉ để báo, không tính vào lợi suất. */
export interface CafefOnly { t: string; ex: string; cash: number | null; reported: string; title: string }

export const TAX_CASH_DIVIDEND = 0.05; // thuế TNCN cổ tức tiền mặt 5%
export const keyDate = (e: CorpEvent) => e.ex ?? e.meeting ?? e.date;

/** Lợi suất cổ tức tiền sau thuế theo giá hiện tại (null nếu không phải tiền mặt / thiếu giá). */
export function netYield(e: CorpEvent, price: number | null | undefined): number | null {
  if (e.cat !== "CASH" || !e.cash || !price || price <= 0) return null;
  return (e.cash * (1 - TAX_CASH_DIVIDEND)) / price;
}

export const TRUST: Record<CeCheck["level"], { t: string; cls: string; title: string }> = {
  CONFIRMED_2: { t: "2 nguồn khớp ngày", cls: "text-emerald-300 border-emerald-400/40", title: "Ngày trên VNDirect trùng ngày ghi trong tin doanh nghiệp (CafeF)" },
  ANNOUNCED_2: { t: "có tin doanh nghiệp", cls: "text-sky-300 border-sky-400/40", title: "Có tin công bố của doanh nghiệp cùng loại quanh ngày công bố (CafeF), tin không ghi ngày" },
  CONFLICT: { t: "lệch nguồn", cls: "text-amber-300 border-amber-400/50", title: "Tin doanh nghiệp (CafeF) ghi ngày khác VNDirect — kiểm tra lại trước khi dùng" },
  SINGLE: { t: "1 nguồn", cls: "text-slate-400 border-white/10", title: "Chỉ có trên VNDirect (chưa thấy tin doanh nghiệp tương ứng)" },
};
export const GROUP_UI: Record<CeGroup, { t: string; cls: string }> = {
  DIVIDEND: { t: "Cổ tức", cls: "text-[#F5CE72] border-[#E8B84B]/50 bg-[#E8B84B]/10" },
  MEETING: { t: "Đại hội", cls: "text-violet-200 border-violet-400/40 bg-violet-400/10" },
  CAPITAL: { t: "Vốn", cls: "text-cyan-200 border-cyan-400/40 bg-cyan-400/10" },
  STATUS: { t: "Trạng thái", cls: "text-rose-200 border-rose-400/40 bg-rose-400/10" },
};

export interface CeFilter { groups: Set<CeGroup>; from: string; to: string; query: string; minYield: number | null; onlyTickers: Set<string> | null }
export function filterEvents(events: CorpEvent[], f: CeFilter, prices: Record<string, number>): CorpEvent[] {
  const q = f.query.trim().toUpperCase();
  return events.filter((e) => {
    const k = keyDate(e);
    if (k < f.from || k > f.to || !f.groups.has(e.group)) return false;
    if (q && !e.t.includes(q)) return false;
    if (f.onlyTickers && !f.onlyTickers.has(e.t)) return false;
    if (f.minYield != null) { const y = netYield(e, prices[e.t]); if (y == null || y < f.minYield) return false; }
    return true;
  });
}

/** Nhóm theo ngày trọng tâm (tăng dần), trong ngày: cổ tức → đại hội → vốn → trạng thái, rồi mã. */
export function groupByDay(events: CorpEvent[]): { date: string; events: CorpEvent[] }[] {
  const order: Record<CeGroup, number> = { DIVIDEND: 0, MEETING: 1, CAPITAL: 2, STATUS: 3 };
  const m = new Map<string, CorpEvent[]>();
  for (const e of events) { const k = keyDate(e); (m.get(k) ?? m.set(k, []).get(k)!).push(e); }
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, es]) => ({ date, events: es.sort((a, b) => order[a.group] - order[b.group] || a.t.localeCompare(b.t)) }));
}

const WD = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
export const weekday = (iso: string) => WD[new Date(`${iso}T00:00:00Z`).getUTCDay()];
export const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

export function calendarIcs(events: CorpEvent[], now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const esc = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, " ");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Global Quanta//Lich su kien//VI", "CALSCALE:GREGORIAN"];
  for (const e of events) {
    const d = keyDate(e).replace(/-/g, ""), d2 = addDays(keyDate(e), 1).replace(/-/g, "");
    const extra = [e.cash ? `${e.cash.toLocaleString("vi-VN")} đ/cp` : null, e.record ? `ĐKCC ${e.record}` : null, e.pay ? `thanh toán ${e.pay}` : null].filter(Boolean).join(" · ");
    lines.push("BEGIN:VEVENT", `UID:${e.id}@globalquanta`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${d2}`, `SUMMARY:${esc(`${e.t} · ${e.label}`)}`, `DESCRIPTION:${esc(`${e.title}${extra ? ` — ${extra}` : ""}`)}`, "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

// ---- LSK6: lịch tháng, Gantt, lịch sử cổ tức ----
/** 6 tuần × 7 ngày (thứ 2 đầu tuần) phủ tháng `ym` ("YYYY-MM"). */
export function monthCells(ym: string): { date: string; inMonth: boolean }[] {
  const first = `${ym}-01`;
  const dow = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7; // 0 = thứ 2
  const start = addDays(first, -dow);
  return Array.from({ length: 42 }, (_, i) => { const d = addDays(start, i); return { date: d, inMonth: d.slice(0, 7) === ym }; });
}
export const shiftMonth = (ym: string, n: number) => { const [y, m] = ym.split("-").map(Number); const t = y * 12 + (m - 1) + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`; };

/** Gantt: mỗi mã một dòng, các mốc (công bố → GDKHQ → ĐKCC → thanh toán / họp) của sự kiện cổ tức & đại hội trong khoảng. */
export interface GanttRow { t: string; items: { id: string; label: string; cat: string; date: string; disclosed: string | null; ex: string | null; record: string | null; pay: string | null; meeting: string | null; cash: number | null; ratio: number | null }[] }
export function ganttRows(events: CorpEvent[]): GanttRow[] {
  const m = new Map<string, GanttRow>();
  for (const e of events) {
    if (e.group !== "DIVIDEND" && e.group !== "MEETING") continue;
    const r = m.get(e.t) ?? m.set(e.t, { t: e.t, items: [] }).get(e.t)!;
    r.items.push({ id: e.id, label: e.label, cat: e.cat, date: e.date, disclosed: e.disclosed, ex: e.ex, record: e.record, pay: e.pay, meeting: e.meeting, cash: e.cash, ratio: e.ratio });
  }
  return [...m.values()].sort((a, b) => (a.items[0].ex ?? a.items[0].meeting ?? "").localeCompare(b.items[0].ex ?? b.items[0].meeting ?? "") || a.t.localeCompare(b.t));
}

/** Lịch sử cổ tức theo năm tài chính (divYear; thiếu thì năm GDKHQ): tổng tiền đ/cp, % cổ phiếu, % thưởng, số đợt. */
export interface DivYear { year: number; cash: number; stockPct: number; bonusPct: number; payments: number }
export function dividendHistory(events: CorpEvent[]): DivYear[] {
  const m = new Map<number, DivYear>();
  for (const e of events) {
    if (!["CASH", "STOCK", "BONUS"].includes(e.cat)) continue;
    const y = e.year ?? Number((e.ex ?? e.date).slice(0, 4));
    const r = m.get(y) ?? m.set(y, { year: y, cash: 0, stockPct: 0, bonusPct: 0, payments: 0 }).get(y)!;
    if (e.cat === "CASH") r.cash += e.cash ?? 0; else if (e.cat === "STOCK") r.stockPct += e.ratio ?? 0; else r.bonusPct += e.ratio ?? 0;
    r.payments += 1;
  }
  return [...m.values()].sort((a, b) => a.year - b.year);
}

/** Nguồn VNDirect chỉ có đợt GDKHQ từ 01/2022: chuỗi năm chạm niên độ này là "ít nhất". */
export const DIV_DATA_FROM = 2022;
/** Độ đều đặn: số năm liên tiếp gần nhất có cổ tức tiền; trung vị số ngày từ công bố tới GDKHQ của mã. */
export function dividendHabits(events: CorpEvent[], thisYear: number): { streak: number; atLeast: boolean; leadDays: number | null; usualMonths: number[] } {
  const years = new Set(events.filter((e) => e.cat === "CASH" && e.cash).map((e) => e.year ?? Number((e.ex ?? e.date).slice(0, 4))));
  // Cổ tức năm tài chính N thường trả trong năm N+1: bắt đầu đếm từ năm gần nhất đã trả nếu đó là năm N−1 hoặc N−2.
  const start = years.has(thisYear - 1) ? thisYear - 1 : years.has(thisYear - 2) ? thisYear - 2 : null;
  let streak = 0; if (start != null) for (let y = start; years.has(y); y--) streak += 1;
  const leads = events.filter((e) => e.cat === "CASH" && e.disclosed && e.ex).map((e) => (Date.parse(e.ex!) - Date.parse(e.disclosed!)) / 864e5).sort((a, b) => a - b);
  const months = new Map<number, number>(); for (const e of events) if (e.cat === "CASH" && e.ex) { const mo = Number(e.ex.slice(5, 7)); months.set(mo, (months.get(mo) ?? 0) + 1); }
  return { streak, atLeast: start != null && start - streak < DIV_DATA_FROM, leadDays: leads.length ? leads[leads.length >> 1] : null, usualMonths: [...months.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([mo]) => mo) };
}
