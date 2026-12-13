// @gq/quant-core · Nhật ký (J4): đọc file sổ lệnh (CSV xuất từ công ty chứng khoán, hoặc tự soạn) thành lệnh khớp.
// Tên cột tự nhận theo bảng bí danh (tiếng Việt có / không dấu, tiếng Anh); người dùng chỉnh lại được trước khi nhập.
// CHƯA ĐỐI CHIẾU VỚI FILE XUẤT THẬT CỦA VPS — bí danh dựa trên tên cột thường gặp; khi có file mẫu thì thêm test với file đó.
// Excel (.xlsx): lưu thành CSV trước (Excel > Lưu thành > CSV UTF-8). Dự án không thêm thư viện đọc xlsx.
import type { Fill } from "./types";

export type FillField = "ticker" | "side" | "date" | "time" | "qty" | "price" | "fee" | "tax" | "orderNo";
export const FILL_FIELDS: readonly FillField[] = ["ticker", "side", "date", "time", "qty", "price", "fee", "tax", "orderNo"];
export const REQUIRED_FIELDS: readonly FillField[] = ["ticker", "side", "date", "qty", "price"];
export const FIELD_VI: Record<FillField, string> = {
  ticker: "Mã CK", side: "Mua / bán", date: "Ngày giao dịch", time: "Giờ khớp", qty: "Khối lượng khớp", price: "Giá khớp", fee: "Phí", tax: "Thuế", orderNo: "Số hiệu lệnh",
};

/** Bỏ dấu tiếng Việt, chữ thường, gộp khoảng trắng (so khớp tên cột). */
export const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "d").toLowerCase().replace(/[_./()-]+/g, " ").replace(/\s+/g, " ").trim();

const ALIASES: Record<FillField, string[]> = {
  ticker: ["ma ck", "ma chung khoan", "ma cp", "ma", "symbol", "ticker", "stock", "chung khoan"],
  side: ["mua ban", "loai lenh", "loai gd", "lenh", "chieu", "side", "buy sell", "loai giao dich", "giao dich", "nb ns", "loai", "m b", "b s", "mb", "gd"],
  date: ["ngay gd", "ngay giao dich", "ngay khop", "ngay", "date", "trade date", "thoi gian dat lenh"],
  time: ["gio khop", "thoi gian khop", "gio", "time"],
  qty: ["kl khop", "khoi luong khop", "so luong khop", "kl", "khoi luong", "so luong", "qty", "quantity", "volume", "matched qty"],
  price: ["gia khop", "gia khop tb", "gia thuc hien", "gia", "price", "matched price"],
  fee: ["phi gd", "phi giao dich", "tong phi", "phi", "fee", "commission"],
  tax: ["thue tncn", "thue ban", "thue", "tax"],
  orderNo: ["so hieu lenh", "so hieu", "so lenh", "ma lenh", "order no", "order id", "so tham chieu"],
};
// Bí danh quá chung: chỉ nhận khi tên cột ĐÚNG bằng nó. Trước đây "giao dich" / "lenh" khớp kiểu "chứa" nên cột mua / bán
// chiếm nhầm "Ngày giao dịch" hoặc "Số hiệu lệnh" (mọi dòng báo "Không đọc được ngày").
const EXACT_ONLY: Partial<Record<FillField, readonly string[]>> = { side: ["lenh", "giao dich", "loai", "m b", "b s", "mb", "gd"] };
// Tên cột chứa các cụm này KHÔNG phải cột giá / khối lượng (VD "Giá trị khớp", "KL đặt", "Giá đặt").
const NOT_FOR: Partial<Record<FillField, string[]>> = {
  price: ["gia tri", "gia dat", "gia tran", "gia san", "gia tham chieu"],
  qty: ["kl dat", "khoi luong dat", "con lai", "kl huy"],
  date: ["thanh toan", "ngay tt"],
};

export type CsvDelimiter = "," | ";" | "\t";
const DELIMS: readonly CsvDelimiter[] = [",", ";", "\t"];

/**
 * Đọc CSV (RFC 4180: ngoặc kép, xuống dòng trong ô). Bỏ BOM. Tự nhận dấu phân cách , ; hoặc tab:
 * thử từng dấu, chọn dấu cho ra dòng tiêu đề nhận được nhiều cột bắt buộc nhất (trong 15 dòng đầu), rồi số cột của dòng đó.
 * Không xét riêng dòng đầu: file công ty chứng khoán thường có vài dòng thông tin trước bảng ("SỔ LỆNH KHỚP", "Từ ngày …, đến …"),
 * và Excel tiếng Việt lưu CSV bằng ";" vì dấu thập phân là ",".
 */
export function parseCsv(text: string, delim?: CsvDelimiter): string[][] {
  if (delim) return parseWith(text, delim);
  let best: { rows: string[][]; req: number; cols: number } | null = null;
  for (const d of DELIMS) {
    const rows = parseWith(text, d);
    const h = findHeaderRow(rows);
    const m = rows[h] ? detectMapping(rows[h]) : {};
    const req = REQUIRED_FIELDS.filter((f) => m[f] != null).length, cols = rows[h]?.length ?? 0;
    if (!best || req > best.req || (req === best.req && cols > best.cols)) best = { rows, req, cols };
  }
  return best!.rows;
}

function parseWith(text: string, delim: CsvDelimiter): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (q) {
      if (ch === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === delim) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows.map((r) => r.map((c) => c.trim()));
}

/** Tìm dòng tiêu đề: dòng đầu tiên (trong 15 dòng) nhận ra được ít nhất 3 cột bắt buộc — file VPS thường có vài dòng thông tin trước bảng. */
export function findHeaderRow(rows: readonly string[][]): number {
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const m = detectMapping(rows[i]);
    if (REQUIRED_FIELDS.filter((f) => m[f] != null).length >= 3) return i;
  }
  return 0;
}

export type ColumnMapping = Partial<Record<FillField, number>>;

/** Gán cột theo bí danh: khớp đúng trước, rồi bắt đầu bằng, rồi chứa. Một cột chỉ gán cho một trường. */
export function detectMapping(headers: readonly string[]): ColumnMapping {
  const H = headers.map(fold);
  const used = new Set<number>();
  const out: ColumnMapping = {};
  const score = (h: string, a: string) => (h === a ? 3 : h.startsWith(`${a} `) ? 2 : ` ${h} `.includes(` ${a} `) ? 1 : 0);
  for (const f of FILL_FIELDS) {
    let best: { i: number; s: number; rank: number } | null = null;
    H.forEach((h, i) => {
      if (used.has(i) || !h) return;
      if ((NOT_FOR[f] ?? []).some((x) => h.includes(x))) return;
      ALIASES[f].forEach((a, rank) => {
        const s = EXACT_ONLY[f]?.includes(a) ? (h === a ? 3 : 0) : score(h, a);
        if (s && (!best || s > best.s || (s === best.s && rank < best.rank))) best = { i, s, rank };
      });
    });
    if (best) { out[f] = (best as { i: number }).i; used.add((best as { i: number }).i); }
  }
  return out;
}

/** "1.234.567" / "1,234,567" / "1.234,5" -> số. Trùng quy tắc với Gateway (journal/vpsParser.parseNumberVN). */
export function parseNumberVN(raw: string | null | undefined): number | null {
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
    s = s.split(dec === "." ? "," : ".").join("").replace(dec, ".");
  } else if (lastDot >= 0 || lastComma >= 0) {
    const sep = lastDot >= 0 ? "." : ",";
    const parts = s.split(sep);
    const grouped = parts.length > 1 && parts.slice(1).every((p) => p.length === 3) && parts[0].length >= 1 && parts[0].length <= 3;
    if (grouped) s = parts.join("");
    else if (parts.length === 2) s = `${parts[0]}.${parts[1]}`;
    else return null;
  }
  const n = Number(s);
  return Number.isFinite(n) ? (neg ? -n : n) : null;
}

export function parseSide(raw: string): "B" | "S" | null {
  const s = fold(raw);
  if (/^(mua|m|b|buy|nb|mua vao)$/.test(s) || s.startsWith("mua")) return "B";
  if (/^(ban|s|sell|ns|ban ra)$/.test(s) || s.startsWith("ban")) return "S";
  return null;
}

export type DateOrder = "dmy" | "mdy";
const DMY = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/;

/**
 * Thứ tự ngày của cả cột: có ô mà phần đầu > 12 -> ngày/tháng; có ô mà phần giữa > 12 -> tháng/ngày (Excel cài tiếng Anh Mỹ).
 * Cả hai hoặc không ô nào phân biệt được -> ngày/tháng (chuẩn Việt Nam).
 */
export function detectDateOrder(cells: readonly string[]): DateOrder {
  let dmy = false, mdy = false;
  for (const c of cells) {
    const m = c.trim().match(DMY);
    if (!m) continue;
    if (Number(m[1]) > 12) dmy = true;
    if (Number(m[2]) > 12) mdy = true;
  }
  return mdy && !dmy ? "mdy" : "dmy";
}

/** "dd/mm/yyyy[ hh:mm[:ss]]" / "yyyy-mm-dd[ hh:mm]" / "yyyy/mm/dd" / "dd-mm-yyyy" -> { date, time }. order = "mdy" cho tháng/ngày/năm. */
export function parseDateTime(raw: string, order: DateOrder = "dmy"): { date: string | null; time: string | null } {
  const s = raw.trim();
  let d: string | null = null;
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) d = `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  else if ((m = s.match(DMY))) {
    const [dd, mm] = order === "mdy" ? [m[2], m[1]] : [m[1], m[2]];
    d = `${m[3]}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
  }
  if (d && (Number.isNaN(Date.parse(`${d}T00:00:00Z`)) || new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) !== d)) d = null;
  const t = s.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  const time = t ? `${t[1].padStart(2, "0")}:${t[2]}${t[3] ? `:${t[3]}` : ""}` : null;
  return { date: d, time };
}

export type PriceUnit = "auto" | 1 | 1000;
export type FillInput = Omit<Fill, "id">;
export interface CsvResult { fills: FillInput[]; errors: { row: number; reason: string }[]; priceFactor: 1 | 1000 }

/**
 * Dòng CSV -> lệnh khớp. `row` trong lỗi là số dòng trong file (đếm từ 1).
 * Đơn vị giá: "auto" = nếu trung vị giá < 1.000 thì coi là NGHÌN đồng (VPS thường hiện 27,5 = 27.500 đ) và nhân 1.000.
 */
export function rowsToFills(rows: readonly string[][], headerRow: number, mapping: ColumnMapping, { priceUnit = "auto" as PriceUnit } = {}): CsvResult {
  const errors: CsvResult["errors"] = [];
  const missing = REQUIRED_FIELDS.filter((f) => mapping[f] == null);
  if (missing.length) return { fills: [], errors: [{ row: headerRow + 1, reason: `Chưa chọn cột: ${missing.map((f) => FIELD_VI[f]).join(", ")}.` }], priceFactor: 1 };
  const cell = (r: readonly string[], f: FillField) => (mapping[f] == null ? "" : r[mapping[f]!] ?? "");
  const raw: { row: number; f: FillInput }[] = [];
  const order = detectDateOrder(rows.slice(headerRow + 1).map((r) => cell(r, "date")));
  rows.slice(headerRow + 1).forEach((r, k) => {
    const rowNo = headerRow + 2 + k;
    const ticker = cell(r, "ticker").toUpperCase().replace(/\s/g, "");
    if (!ticker && !cell(r, "qty")) return; // dòng trống
    if (/^(tong|cong|total|sum)\b/.test(fold(cell(r, "ticker")))) return; // dòng tổng cuối bảng
    const side = parseSide(cell(r, "side"));
    const { date, time } = parseDateTime(cell(r, "date"), order);
    const timeCol = mapping.time != null ? parseDateTime(`2000-01-01 ${cell(r, "time")}`).time : null;
    const qty = parseNumberVN(cell(r, "qty"));
    const price = parseNumberVN(cell(r, "price"));
    const fee = mapping.fee != null ? parseNumberVN(cell(r, "fee")) : null;
    const tax = mapping.tax != null ? parseNumberVN(cell(r, "tax")) : null;
    const reason = !/^[A-Z0-9]{3,10}$/.test(ticker) ? "Mã CK không hợp lệ" : !side ? "Không đọc được mua / bán" : !date ? "Không đọc được ngày"
      : qty == null || !Number.isInteger(qty) || qty <= 0 ? "Khối lượng không hợp lệ" : price == null || price <= 0 ? "Giá không hợp lệ" : null;
    if (reason) { errors.push({ row: rowNo, reason }); return; }
    raw.push({ row: rowNo, f: { ticker, side: side!, date: date!, time: timeCol ?? time, qty: qty!, price: price!, fee: fee != null && fee >= 0 ? fee : null,
      tax: tax != null && tax >= 0 ? tax : null, stop: null, orderNo: mapping.orderNo != null ? cell(r, "orderNo") || null : null, source: "csv" } });
  });
  const prices = raw.map((x) => x.f.price).sort((a, b) => a - b);
  const median = prices.length ? prices[Math.floor(prices.length / 2)] : 0;
  const priceFactor: 1 | 1000 = priceUnit === 1000 || (priceUnit === "auto" && median > 0 && median < 1000) ? 1000 : 1;
  // "auto": chỉ nhân dòng có giá < 1.000 (đơn vị nghìn đồng). File trộn "27,5" và "27,500" trước đây nhân cả dòng 27.500 thành 27,5 triệu.
  const scale = (p: number) => (priceUnit === "auto" ? (priceFactor === 1000 && p < 1000 ? 1000 : 1) : priceFactor);
  const fills = raw.map(({ f }) => ({ ...f, price: Math.round(f.price * scale(f.price) * 100) / 100 }));
  return { fills, errors, priceFactor };
}
