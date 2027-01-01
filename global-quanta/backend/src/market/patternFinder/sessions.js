import { marketConfig } from "../config.js";
import { ruleHolidaySet } from "../tradingCalendar/vnHolidays.js";
// Published HNX notices for exceptional closures. See docs/PF-01-market-acceptance.md.
export const exchangeClosures = Object.freeze([
  "2024-04-29",
  "2025-05-02",
  "2026-01-02",
  "2026-08-31",
  "2026-11-24",
]);
// Never infer an exchange holiday from the same VNINDEX feed we are auditing.
export function sessions(observed, day, open) {
  if (!open) {
    const year = Number(day.slice(0, 4)),
      rules = ruleHolidaySet(year - 5, year),
      official = marketConfig().holidays;
    open = (d) => {
      const weekday = new Date(d).getUTCDay();
      return weekday !== 0 && weekday !== 6 && !rules.has(d) && !official.has(d) && !exchangeClosures.includes(d);
    };
  }
  const first = observed[0];
  if (!first || observed.at(-1) !== day || !open(day)) throw Error("Kho chưa đóng phiên đích");
  const dates = [];
  for (let t = Date.parse(day), k = 0; k < 1600 && dates.length < 760; k++, t -= 86400000) {
    const d = new Date(t).toISOString().slice(0, 10);
    if (d < first) break;
    if (open(d)) dates.push(d);
  }
  return dates.reverse();
}
