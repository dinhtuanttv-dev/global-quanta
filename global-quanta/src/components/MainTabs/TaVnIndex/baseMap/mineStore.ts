// "Tiền của tôi" của lớp Nền giá (T-258): mức chịu mất và các lệnh đã mua, CHỈ lưu trên máy này (không gửi đi đâu). Phần thuần, có test.
import type { HeldLot, LotPlan } from "../../../../lib/quant-core/base-map/birth";

export const MINE_KEY = "gq.ta.baseMapMine.1";
export const MAX_LOTS = 10;
export interface Mine {
  /** Chịu mất nếu hỏng rồi kẹt sàn, cho MỘT mã (đồng); null = chưa nhập. */ risk: number | null;
  lots: Record<string, HeldLot[]>;
  /** Số mất khi kẹt của từng mã, tính lần cuối khi mở mã đó. */ seen: Record<string, { stuck: number; asOf: string }>;
}
const pos = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x) && x > 0;
const day = (x: unknown): x is string => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x);
const PLANS: readonly LotPlan[] = ["step", "stop", "own"];

export function cleanMine(raw: unknown): Mine {
  const p = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>, obj = (x: unknown) => Object.entries((x && typeof x === "object" ? x : {}) as Record<string, unknown>);
  const lots: Mine["lots"] = {}, seen: Mine["seen"] = {};
  for (const [t, list] of obj(p.lots)) {
    const ok = (Array.isArray(list) ? list : []).flatMap((x): HeldLot[] => {
      const l = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
      return typeof l.id === "string" && pos(l.qty) && pos(l.price) && pos(l.stop0) && day(l.bought) && day(l.basis) && PLANS.includes(l.plan as LotPlan)
        ? [{ id: l.id, qty: Math.floor(l.qty), price: l.price, stop0: l.stop0, bought: l.bought, basis: l.basis, plan: l.plan as LotPlan }] : [];
    }).slice(0, MAX_LOTS);
    if (ok.length) lots[t] = ok;
  }
  for (const [t, x] of obj(p.seen)) { const s = (x && typeof x === "object" ? x : {}) as Record<string, unknown>; if (lots[t] && typeof s.stuck === "number" && Number.isFinite(s.stuck) && day(s.asOf)) seen[t] = { stuck: s.stuck, asOf: s.asOf }; }
  return { risk: pos(p.risk) ? p.risk : null, lots, seen };
}
export const readMine = (): Mine => { try { return cleanMine(JSON.parse(window.localStorage.getItem(MINE_KEY) ?? "null")); } catch { return cleanMine(null); } };

/** Đặt danh sách lệnh của một mã; danh sách rỗng thì bỏ cả mã (kèm số đã tính). */
export function withLots(m: Mine, ticker: string, list: HeldLot[]): Mine {
  const lots = { ...m.lots }, seen = { ...m.seen };
  if (list.length) lots[ticker] = list.slice(0, MAX_LOTS); else delete lots[ticker];
  delete seen[ticker]; // số cũ không còn đúng với danh sách mới
  return { ...m, lots, seen };
}
/** Mọi mã cùng kẹt: chỉ cộng phần MẤT (mã đang lời không bù cho mã khác). null khi chưa có từ hai mã. */
export function allStuck(m: Mine): { lost: number; tickers: number; missing: number; oldest: string | null } | null {
  const ts = Object.keys(m.lots), known = ts.flatMap((t) => (m.seen[t] ? [m.seen[t]] : []));
  return ts.length < 2 ? null : { lost: known.reduce((s, x) => s + Math.max(0, -x.stuck), 0), tickers: ts.length, missing: ts.length - known.length, oldest: known.map((x) => x.asOf).sort()[0] ?? null };
}

/** Đọc số kiểu Việt Nam: "1.000" = một nghìn, "2,5" = hai rưỡi, "5.5" = năm rưỡi. Không đọc được -> null. */
export function parseVi(text: string): number | null {
  const s = text.replace(/\s/g, "");
  const n = /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s) ? Number(s.replace(/\./g, "").replace(",", ".")) : /^\d+([.,]\d+)?$/.test(s) ? Number(s.replace(",", ".")) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}
