// T-122 (phương án A PR A5): câu trả lời bậc D nhiều ý → đoạn kết luận + danh sách; mã cổ phiếu trong câu thành nút bấm (mở đúng mã).
// Thuần, có test. Chỉ dùng khi bật brainAssistUi; tắt → câu trả lời hiện như cũ.

export interface AnswerBlocks { lead: string; items: string[] }
/** Tách câu trả lời theo dòng: dòng đầu là kết luận, các dòng sau là danh sách (bỏ "- " / "• " đầu dòng). */
export function answerBlocks(text: string): AnswerBlocks {
  const lines = String(text ?? "").split(/\n+/).map((l) => l.trim()).filter(Boolean);
  return { lead: lines[0] ?? "", items: lines.slice(1).map((l) => l.replace(/^(?:[-*•]|\d+[.)])\s+/, "")) };
}

/** Chữ hoa 3 ký tự không phải mã cổ phiếu (thuật ngữ, đơn vị, tên chỉ báo). */
export const NOT_TICKERS: ReadonlySet<string> = new Set(["VSA", "ROE", "ROA", "EPS", "RSI", "SMA", "EMA", "USD", "VND", "GDP", "CPI", "FED", "PMI", "ATO", "ATC", "ETF", "IPO", "OTC", "NAV", "RRG", "TTM", "BOS", "SEP", "MTF", "OBV", "ADX", "CEO", "CFO", "HNX", "UPC"]);
export type TickerPart = { text: string } | { ticker: string };
const TICKER = /\b([A-Z][A-Z0-9]{2})\b/g;
/** Chia một dòng thành phần chữ và phần mã. */
export function tickerParts(line: string): TickerPart[] {
  const out: TickerPart[] = [];
  let last = 0;
  for (const m of String(line ?? "").matchAll(TICKER)) {
    const t = m[1];
    if (NOT_TICKERS.has(t) || /^\d/.test(t)) continue;
    const i = m.index ?? 0;
    if (i > last) out.push({ text: line.slice(last, i) });
    out.push({ ticker: t });
    last = i + t.length;
  }
  if (last < line.length) out.push({ text: line.slice(last) });
  return out;
}
