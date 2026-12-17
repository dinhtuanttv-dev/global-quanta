// A2 (17/12/2026, docs/vi-mo-tac-dong/02 §3.3) — trạng thái chọn của Vĩ mô › Tác động trên URL, chỉ khi FEATURE_IMPACT_V2 bật.
// Tham số riêng (không đụng tab / view / sub của tab khác): macroView, impactTicker, impactIcb, impactQ.
// Ghi bằng replaceState (không thêm mục lịch sử; Back/Forward giữa các tab chính vẫn do MainTabs quản lý). Mở URL không tự hỏi AI.
// T-039 PR-05: thêm "model" (Mô hình và giả thuyết); 4 giá trị cũ giữ nguyên nghĩa nên URL cũ vẫn mở đúng tab.
export const MACRO_VIEWS = ["macro", "radar", "model", "impact", "chat"] as const;
export type MacroView = (typeof MACRO_VIEWS)[number];
export interface ImpactSelection { ticker: string | null; icb: string | null; query: string }
export const EMPTY_SELECTION: ImpactSelection = Object.freeze({ ticker: null, icb: null, query: "" });

const TICKER = /^[A-Z0-9]{3,5}$/;
const ICB = /^\d{4}$/;
const KEYS = ["macroView", "impactTicker", "impactIcb", "impactQ"] as const;

export const isTicker = (s: string) => TICKER.test(s.trim().toUpperCase());

/** Đọc + kiểm hợp lệ; giá trị lạ bị bỏ (về mặc định an toàn). */
export function readImpactUrl(search: string): { view: MacroView | null; sel: ImpactSelection } {
  const p = new URLSearchParams(search);
  const v = p.get("macroView");
  const t = (p.get("impactTicker") ?? "").trim().toUpperCase();
  const i = (p.get("impactIcb") ?? "").trim();
  const q = (p.get("impactQ") ?? "").slice(0, 60);
  return {
    view: (MACRO_VIEWS as readonly string[]).includes(v ?? "") ? (v as MacroView) : null,
    sel: { ticker: TICKER.test(t) ? t : null, icb: ICB.test(i) ? i : null, query: q },
  };
}

/** Chuỗi search mới: giữ mọi tham số khác (tab, …), chỉ thay 4 tham số của tab Vĩ mô; giá trị rỗng thì bỏ hẳn. */
export function writeImpactUrl(search: string, view: MacroView, sel: ImpactSelection): string {
  const p = new URLSearchParams(search);
  for (const k of KEYS) p.delete(k);
  if (view !== "macro") p.set("macroView", view);
  if (view === "impact") {
    if (sel.ticker) p.set("impactTicker", sel.ticker);
    if (sel.icb) p.set("impactIcb", sel.icb);
    if (sel.query.trim()) p.set("impactQ", sel.query.trim().slice(0, 60));
  }
  const s = p.toString();
  return s ? `?${s}` : "";
}
