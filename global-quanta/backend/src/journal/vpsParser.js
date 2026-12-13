// J9 (13/12/2026): đọc thư "báo cáo cuối ngày" của công ty chứng khoán (VPS) thành số liệu. CHƯA KIỂM VỚI THƯ THẬT — chưa có thư mẫu.
// Bộ đọc cố tình khoan dung: tìm cặp "nhãn: số" theo từ khoá tiếng Việt và các dòng bắt đầu bằng mã chứng khoán. Mọi kết quả mang
// verified: false; giao diện ghi rõ "chưa đối chiếu". Khi có thư mẫu thật: thêm test với thư đó (đã che số tài khoản) rồi chỉnh bảng NHÃN.
// Không bao giờ tự nhập lệnh từ thư — chỉ gợi ý (fills) để người dùng xác nhận trong tab Nhật ký.

/** "1.234.567" / "1,234,567" / "1.234,5" / "-12,5%" -> số; không đọc được -> null. */
export function parseNumberVN(raw) {
  if (raw == null) return null;
  let s = String(raw).trim().replace(/\s/g, "").replace(/[%đ₫]|VND|vnd/g, "");
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  if (s.startsWith("-") || s.startsWith("−")) { neg = true; s = s.slice(1); }
  if (s.startsWith("+")) s = s.slice(1);
  if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null;
  const lastDot = s.lastIndexOf("."), lastComma = s.lastIndexOf(",");
  if (lastDot >= 0 && lastComma >= 0) {
    const dec = lastDot > lastComma ? "." : ",";
    const thou = dec === "." ? "," : ".";
    s = s.split(thou).join("").replace(dec, ".");
  } else if (lastDot >= 0 || lastComma >= 0) {
    const sep = lastDot >= 0 ? "." : ",";
    const parts = s.split(sep);
    const grouped = parts.length > 1 && parts.slice(1).every((p) => p.length === 3) && parts[0].length >= 1 && parts[0].length <= 3;
    s = grouped ? parts.join("") : parts.length === 2 ? `${parts[0]}.${parts[1]}` : null;
    if (s == null) return null;
  }
  const n = Number(s);
  return Number.isFinite(n) ? (neg ? -n : n) : null;
}

/** HTML -> chữ thường (bỏ thẻ, script, style; giữ xuống dòng ở thẻ khối / ô bảng). */
export function htmlToText(html) {
  return String(html)
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|tr|li|h\d|table)>/gi, "\n").replace(/<\/(td|th)>/gi, "\t")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/[  ]+/g, " ");
}

const NUM = String.raw`[-−+(]?\d[\d.,]*\)?`;
// Nhãn tổng hợp (khoan dung, không phân biệt hoa thường). Thứ tự quan trọng: nhãn cụ thể trước nhãn chung.
export const SUMMARY_LABELS = Object.freeze([
  ["nav", /(tài sản ròng|nav)/i],
  ["totalAssets", /(tổng tài sản)/i],
  ["buyingPower", /(sức mua)/i],
  ["cash", /(số dư tiền|tiền mặt|tiền có thể rút)/i],
  ["stockValue", /(giá trị chứng khoán|giá trị thị trường|giá trị ck)/i],
  ["debt", /(dư nợ|nợ ký quỹ|nợ vay)/i],
  ["pnlDay", /(lãi\s*\/?\s*lỗ trong ngày|lãi lỗ ngày)/i],
  ["pnlTotal", /(lãi\s*\/?\s*lỗ (dự kiến|chưa thực hiện|tạm tính)|tổng lãi\s*\/?\s*lỗ)/i],
]);

const toIso = (d, m, y) => {
  const yy = y.length === 2 ? `20${y}` : y;
  const iso = `${yy}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  return Number.isNaN(Date.parse(`${iso}T00:00:00Z`)) || new Date(`${iso}T00:00:00Z`).toISOString().slice(0, 10) !== iso ? null : iso;
};

export function parseVpsEod(input, { subject = null } = {}) {
  const text = /<\w+[^>]*>/.test(String(input)) ? htmlToText(input) : String(input);
  const lines = text.split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const dm = `${subject ?? ""}\n${text}`.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  const date = dm ? toIso(dm[1], dm[2], dm[3]) : null;

  const summary = {};
  for (const line of lines) {
    for (const [key, re] of SUMMARY_LABELS) {
      if (summary[key] != null) continue;
      const m = line.match(new RegExp(`${re.source}[^\\d\\-−+(]{0,40}(${NUM})`, "i"));
      if (m) { const v = parseNumberVN(m[m.length - 1]); if (v != null) { summary[key] = v; break; } }
    }
  }

  // Dòng danh mục: bắt đầu bằng mã 3 ký tự (chữ / số), sau đó ≥ 2 số. Cột không rõ nên giữ số thô theo thứ tự.
  const holdings = [], fills = [];
  for (const line of lines) {
    const side = /\b(mua|bán|ban)\b/i.exec(line);
    const tk = line.match(/\b([A-Z][A-Z0-9]{2})\b/);
    if (!tk) continue;
    const nums = [...line.slice(tk.index + 3).matchAll(new RegExp(NUM, "g"))].map((x) => parseNumberVN(x[0])).filter((x) => x != null);
    if (side && nums.length >= 2) {
      // Gợi ý lệnh khớp: KL = số nguyên đầu tiên, giá = số kế tiếp. Người dùng xác nhận trước khi nhập.
      const qty = nums.find((x) => Number.isInteger(x) && x > 0);
      const price = nums[nums.indexOf(qty) + 1];
      if (qty && price > 0) fills.push({ ticker: tk[1], side: /mua/i.test(side[1]) ? "B" : "S", qty, price, date });
      continue;
    }
    if (line.indexOf(tk[1]) <= 2 && nums.length >= 2) holdings.push({ ticker: tk[1], values: nums.slice(0, 8) });
  }
  return { date, summary, holdings: holdings.slice(0, 200), fills: fills.slice(0, 500), verified: false, parser: "vps-eod-v0" };
}
