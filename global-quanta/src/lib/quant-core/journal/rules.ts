// @gq/quant-core · Nhật ký (J6): kiểm kỷ luật theo quy tắc người dùng tự đặt. Chỉ đối chiếu lệnh đã khớp với quy tắc — không chấm điểm người.
import type { Episode, Fill, JournalSettings } from "./types";
import { sortFills } from "./fifo";

export type RuleCode = "NO_STOP" | "RISK_TOO_BIG" | "AVERAGING_DOWN" | "TOO_MANY_POSITIONS" | "SOLD_BELOW_STOP";
export interface RuleViolation { code: RuleCode; textVi: string }
export interface RuleReport { byEpisode: Map<string, RuleViolation[]>; checked: number; clean: number; adherence: number | null; counts: Record<RuleCode, number> }

const fmt = (v: number) => Math.round(v).toLocaleString("vi-VN");
const pctVi = (v: number) => `${(v * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`;

export function checkRules(episodes: readonly Episode[], fills: readonly Fill[], settings: JournalSettings): RuleReport {
  const byId = new Map(fills.map((f) => [f.id, f]));
  const { rules, capital } = settings;
  const byEpisode = new Map<string, RuleViolation[]>();
  const counts: Record<RuleCode, number> = { NO_STOP: 0, RISK_TOO_BIG: 0, AVERAGING_DOWN: 0, TOO_MANY_POSITIONS: 0, SOLD_BELOW_STOP: 0 };
  const real = episodes.filter((e) => e.buyQty > 0);
  for (const e of real) {
    const v: RuleViolation[] = [];
    if (rules.requireStop && e.stop == null) v.push({ code: "NO_STOP", textVi: "Không ghi giá cắt lỗ khi vào lệnh." });
    if (capital && e.initialRisk != null && e.initialRisk / capital > rules.maxRiskPct)
      v.push({ code: "RISK_TOO_BIG", textVi: `Rủi ro ${fmt(e.initialRisk)} đ = ${pctVi(e.initialRisk / capital)} vốn, vượt mức ${pctVi(rules.maxRiskPct)}.` });
    const own = sortFills(e.fillIds.map((id) => byId.get(id)).filter((f): f is Fill => Boolean(f)));
    if (rules.noAveragingDown) {
      let qty = 0, cost = 0;
      for (const f of own) {
        if (f.side === "B") {
          if (qty > 0 && f.price < cost / qty) { v.push({ code: "AVERAGING_DOWN", textVi: `Mua thêm ${fmt(f.price)} ngày ${f.date} thấp hơn giá vốn bình quân ${fmt(cost / qty)}.` }); break; }
          qty += f.qty; cost += f.qty * f.price;
        } else if (qty > 0) { const take = Math.min(qty, f.qty); cost -= (cost / qty) * take; qty -= take; }
      }
    }
    if (e.stop != null) {
      const worst = own.filter((f) => f.side === "S").reduce((m, f) => Math.min(m, f.price), Infinity);
      if (Number.isFinite(worst) && worst < e.stop * 0.98) v.push({ code: "SOLD_BELOW_STOP", textVi: `Bán ${fmt(worst)}, thấp hơn giá cắt lỗ ${fmt(e.stop)} quá 2% (cắt lỗ muộn).` });
    }
    const openAtEntry = real.filter((o) => o !== e && o.entryDate <= e.entryDate && (o.exitDate == null || o.exitDate > e.entryDate)
      && !(o.entryDate === e.entryDate && o.key > e.key)).length;
    if (openAtEntry >= rules.maxOpenPositions) v.push({ code: "TOO_MANY_POSITIONS", textVi: `Mở vị thế thứ ${openAtEntry + 1}, vượt mức ${rules.maxOpenPositions} vị thế.` });
    for (const x of v) counts[x.code]++;
    byEpisode.set(e.key, v);
  }
  const closed = real.filter((e) => e.status === "closed");
  const clean = closed.filter((e) => !(byEpisode.get(e.key) ?? []).length).length;
  return { byEpisode, checked: closed.length, clean, adherence: closed.length ? clean / closed.length : null, counts };
}
