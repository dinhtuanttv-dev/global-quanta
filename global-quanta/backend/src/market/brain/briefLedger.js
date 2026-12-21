// Bộ não AI Thần đèn — sổ chấm bản tin (T-128, phương án B PR B5, FEATURE_BRAIN_BRIEF_LEDGER). Giống sổ điều ước: chấm điều bản tin đã nói.
// Bản tin là chữ tự do nên sổ chỉ chấm phần đo được: các mã bản tin nhắc tới (đã qua bộ kiểm số, nên mỗi mã có nguồn) và VN-Index.
// Lúc ghi: giá đóng cửa của từng mã và VN-Index ở ngày dữ liệu của bản tin. Sau 5 và 20 phiên: lợi suất từng mã, lợi suất vượt VN-Index,
// tỷ lệ mã vượt VN-Index. Đây là MÔ TẢ cách các mã AI nhắc tới đi sau đó (không phải tín hiệu, không phải kiểm định): bản tin nhắc mã vì
// nhiều lý do (tin, mức dừng, dòng tiền), không phải vì khuyên mua. Không chỉnh tham số theo kết quả sổ.
// Công tắc tắt (mặc định): không ghi, không chấm.

export const LEDGER_STATE = "_state/brief-ledger.json";
export const LEDGER_RULES = Object.freeze({ horizons: [5, 20], maxTickers: 12, keep: 600 });
/** Chữ hoa 3 ký tự không phải mã (thuật ngữ / đơn vị) — như giao diện (richText.ts). */
const NOT_TICKERS = new Set(["VSA", "ROE", "ROA", "EPS", "RSI", "SMA", "EMA", "USD", "VND", "GDP", "CPI", "FED", "PMI", "ATO", "ATC", "ETF", "IPO", "OTC", "NAV", "RRG", "TTM", "BOS", "SEP", "MTF", "OBV", "ADX", "CEO", "CFO", "HNX", "UPC"]);

/** Mã được nhắc trong bản tin (theo thứ tự xuất hiện, bỏ trùng, tối đa maxTickers). known: tập mã hợp lệ (universe) nếu có. */
export function mentionedTickers(text, { known = null, max = LEDGER_RULES.maxTickers } = {}) {
  const out = [];
  for (const m of String(text ?? "").matchAll(/\b([A-Z][A-Z0-9]{2})\b/g)) {
    const t = m[1];
    if (NOT_TICKERS.has(t) || out.includes(t) || (known && !known.has(t))) continue;
    out.push(t);
    if (out.length >= max) break;
  }
  return out;
}

/** Giá đóng cửa ở phiên `date` và ở phiên thứ h sau đó (bỏ nến chưa đóng). → { c0, ch, dateH } | null. */
export function forward(bars, date, h) {
  const xs = (bars ?? []).filter((b) => !b?.partial && Number.isFinite(b?.close) && b.close > 0 && typeof b.date === "string").sort((a, b) => (a.date < b.date ? -1 : 1));
  const i = xs.findIndex((b) => b.date.slice(0, 10) === date);
  if (i < 0 || i + h >= xs.length) return null;
  return { c0: xs[i].close, ch: xs[i + h].close, dateH: xs[i + h].date.slice(0, 10) };
}

const r4 = (x) => Math.round(x * 1e4) / 1e4;

/**
 * deps: enabled(); getVault(); series(t) → { bars } (giá điều chỉnh, có VNINDEX); known() → Set mã hợp lệ (tuỳ chọn); now.
 * → { record(brief), score(), summary() }.
 */
export function createBriefLedger({ enabled = () => false, getVault, series = async () => ({ bars: [] }), known = async () => null, log = console, rules = LEDGER_RULES } = {}) {
  const on = () => { try { return enabled() === true; } catch { return false; } };
  const read = async () => (await getVault().readJson(LEDGER_STATE, null)) ?? { entries: [] };
  const write = async (st) => { st.entries = st.entries.slice(-rules.keep); await getVault().writeJson(LEDGER_STATE, st); };
  return {
    enabled: on,
    /** Ghi một bản tin (đã viết, không cũ). */
    async record(brief) {
      if (!on() || !brief?.dataDate || brief.stale) return null;
      let k = null;
      try { k = await known(); } catch { k = null; }
      const tickers = mentionedTickers(brief.text, { known: k, max: rules.maxTickers });
      const st = await read();
      if (st.entries.some((e) => e.key === brief.key)) return null;
      const e = { key: brief.key, slot: brief.slot, date: brief.date, dataDate: brief.dataDate.slice(0, 10), tickers, scores: {} };
      st.entries.push(e);
      await write(st);
      return e;
    },
    /** Chấm các mục đủ phiên (5, 20). Gọi mỗi ngày sau phiên. */
    async score() {
      if (!on()) return { scored: 0 };
      const st = await read();
      const cache = new Map();
      const bars = async (t) => { if (!cache.has(t)) { try { cache.set(t, (await series(t))?.bars ?? []); } catch (err) { log.warn?.(`[brain] sổ bản tin ${t}: ${err?.message}`); cache.set(t, []); } } return cache.get(t); };
      let scored = 0;
      for (const e of st.entries) {
        for (const h of rules.horizons) {
          if (e.scores[h]) continue;
          const vn = forward(await bars("VNINDEX"), e.dataDate, h);
          if (!vn) continue;
          const vnRet = vn.ch / vn.c0 - 1;
          const rows = [];
          for (const t of e.tickers) { const f = forward(await bars(t), e.dataDate, h); if (f) rows.push({ t, ret: r4(f.ch / f.c0 - 1), excess: r4(f.ch / f.c0 - 1 - vnRet) }); }
          e.scores[h] = { dateH: vn.dateH, vnRet: r4(vnRet), rows, beat: rows.filter((x) => x.excess > 0).length, n: rows.length };
          scored++;
        }
      }
      if (scored) await write(st);
      return { scored };
    },
    /** Tóm tắt theo kỳ hạn: số bản tin đã chấm, tỷ lệ mã vượt VN-Index, lợi suất vượt trung bình (MÔ TẢ). */
    async summary() {
      const st = await read();
      const out = { label: "MÔ TẢ", entries: st.entries.length, horizons: {} };
      for (const h of rules.horizons) {
        const s = st.entries.map((e) => e.scores[h]).filter(Boolean);
        const rows = s.flatMap((x) => x.rows);
        out.horizons[h] = { briefs: s.length, tickers: rows.length, beatShare: rows.length ? r4(rows.filter((x) => x.excess > 0).length / rows.length) : null,
          meanExcess: rows.length ? r4(rows.reduce((a, x) => a + x.excess, 0) / rows.length) : null };
      }
      out.latest = st.entries.slice(-10).reverse();
      return out;
    },
  };
}
