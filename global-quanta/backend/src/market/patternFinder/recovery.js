import { marketCalendar } from "./sessions.js";
import { listing } from "./listing.js";
// Read-only fallback. Query only public universe members, never personal scopes.
export async function fetchDaily(symbol, from, to, signal) {
  if (!/^[A-Z][A-Z0-9]{2}$/.test(symbol)) throw Error("Mã sai");
  const url = new URL("https://api-finfo.vndirect.com.vn/v4/stock_prices");
  url.searchParams.set("q", "code:" + symbol + "~date:gte:" + from + "~date:lte:" + to);
  url.searchParams.set("size", "500");
  const r = await fetch(url, { signal, redirect: "error" });
  if (!r.ok) throw Error("Nguồn giá chưa sẵn sàng");
  const json = await r.json();
  if (!Array.isArray(json.data) || json.data.length !== json.totalElements || json.data.length > 500)
    throw Error("Thiếu trang dữ liệu");
  return json.data;
}
// Mã-phiên đã hỏi và biết chắc là không có giao dịch: lần nạp sau không hỏi lại. Chỉ giữ trong tiến trình.
const settled = new Map();
/** Mở lại từ tệp đã lưu: nhớ các mã-phiên không có giao dịch để khỏi hỏi lại nguồn ngoài. */
export function rememberSettled(keys, day) {
  for (const key of keys ?? []) if (key.split("@")[1] < day) settled.set(key, "zero");
}
/** Lô chẵn là 100 cổ phiếu; khớp dưới mức đó là lô lẻ, không tạo nến của sàn. */
const LOT = 100;
export async function recoverMarket(raw, day, read = fetchDaily) {
  const found = marketCalendar(raw, day);
  day = found.day;
  const calendar = found.dates.slice(-265),
    pos = new Map(calendar.map((d, i) => [d, i]));
  const seriesOf = new Map(raw.seriesOf),
    queue = [],
    audit = { added: [], zero: [], unconfirmed: [], unavailable: [] };
  for (const u of raw.universe) {
    const symbol = u.ticker,
      bars = seriesOf.get(symbol);
    if (!bars?.length || !/^[A-Z][A-Z0-9]{2}$/.test(symbol)) continue;
    const info = listing(symbol, u.exchange, calendar, pos, day, raw.moved);
    const existing = new Map(bars.map((b) => [b.date, b]));
    const missing = calendar
      .slice(-252)
      .filter((d) => d >= bars[0].date && info.pos.has(d) && !existing.has(d) && !settled.has(symbol + "@" + d));
    if (missing.length) queue.push({ symbol, bars, info, existing, missing });
  }
  queue.sort((a, b) => b.missing.at(-1).localeCompare(a.missing.at(-1)));
  const signal = AbortSignal.timeout(8000);
  const work = queue.slice(0, 24);
  audit.unavailable.push(...queue.slice(24).map((x) => x.symbol));
  for (const u of raw.universe) for (const d of calendar.slice(-252)) if (settled.has(u.ticker + "@" + d)) audit.zero.push(u.ticker + "@" + d);
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      while (work.length) {
        const { symbol, bars, info, existing, missing } = work.shift();
        try {
          if (signal.aborted) throw Error();
          const rows = await read(symbol, calendar[0], day, signal);
          const evidence = new Map();
          for (const x of rows) {
            if (x.code !== symbol || !info.pos.has(x.date)) continue;
            if (evidence.has(x.date)) throw Error("Trùng phiên");
            evidence.set(x.date, x);
          }
          const extra = [];
          for (const d of missing) {
            const x = evidence.get(d),
              key = symbol + "@" + d;
            if (x && x.nmVolume >= 0 && x.nmVolume < LOT) {
              audit.zero.push(key);
              if (d < day && read === fetchDaily) settled.set(key, "zero");
              continue;
            }
            const prices = x ? [x.adOpen, x.adHigh, x.adLow, x.adClose] : [];
            // Same exchange and unambiguous adjusted VND units confirmed by three prior
            // common sessions. Never extrapolate prices or replace any original row.
            const anchors = calendar.filter((t) => t < d && info.pos.has(t) && existing.has(t)).slice(-3);
            if (
              !x ||
              x.floor !== info.at(d) ||
              !Number.isSafeInteger(x.nmVolume) ||
              x.nmVolume <= 0 ||
              !prices.every((v) => Number.isFinite(v) && v > 0) ||
              x.adLow > Math.min(x.adOpen, x.adClose) ||
              x.adHigh < Math.max(x.adOpen, x.adClose) ||
              anchors.length !== 3 ||
              pos.get(d) - pos.get(anchors[0]) > 10 ||
              !anchors.every((t) => {
                const reference = evidence.get(t),
                  original = existing.get(t);
                return (
                  reference?.floor === info.at(t) &&
                  !original.partial &&
                  reference.adClose > 0 &&
                  Math.abs(original.close / (1000 * reference.adClose) - 1) <= 0.001
                );
              })
            ) {
              audit.unconfirmed.push(key);
              continue;
            }
            const [open, high, low, close] = prices.map((v) => Math.round(v * 100000) / 100);
            extra.push({
              date: d,
              open,
              high,
              low,
              close,
              volume: x.nmVolume,
              value: Number.isFinite(x.nmValue) ? x.nmValue : null,
              fallback: true,
            });
            audit.added.push(key);
          }
          if (extra.length)
            seriesOf.set(
              symbol,
              [...bars, ...extra].sort((a, b) => a.date.localeCompare(b.date)),
            );
        } catch {
          audit.unavailable.push(symbol);
        }
      }
    }),
  );
  return { ...raw, seriesOf, audit };
}
