// T-187 — Giải pháp 2 của rà soát T-185: ràng buộc từng CON SỐ với trường, dấu, đơn vị, mã và ngày của nguồn (FEATURE_BRAIN_ASSIST_EVIDENCE_V2, mặc định TẮT).
// Bộ kiểm cũ (catalystChat/numberAudit.js, dùng chung với bậc C) chỉ hỏi "có số nào trong nguồn khớp không", nên lọt: đổi dấu, nhân / chia 100,
// nhầm trường, số ≤ 12, số do chính câu hỏi cài vào. Bộ này: tất định, 0 lượt gọi mô hình, chỉ áp cho NGUỒN DẠNG TAB (kết quả công cụ có cấu trúc);
// câu trích nguồn ghi chú / sách vẫn dùng bộ cũ. KHÔNG sửa numberAudit.js (bậc C không đổi).
import { fold } from "./librarian.js";

export const EV2 = Object.freeze({ maxFacts: 2000, maxStringLen: 300 });

/** Các cách đọc một số viết kiểu Việt / Anh, kèm số chữ số thập phân của cách đọc đó (để làm tròn đúng độ chính xác người viết thể hiện). */
export function readingsV2(raw) {
  const s = String(raw).replace("−", "-").replace(/^[-+]/, "");
  const out = [];
  const push = (x, d) => { if (Number.isFinite(x)) out.push({ x, d }); };
  const hasDot = s.includes("."), hasComma = s.includes(",");
  if (!hasDot && !hasComma) push(Number(s), 0);
  else if (hasDot && hasComma) {
    const dec = s.lastIndexOf(".") > s.lastIndexOf(",") ? "." : ",", thou = dec === "." ? "," : ".";
    const parts = s.split(dec);
    push(Number(`${parts.slice(0, -1).join("").split(thou).join("")}.${parts.at(-1)}`), parts.at(-1).length);
  } else {
    const sep = hasDot ? "." : ",", parts = s.split(sep);
    if (parts.length > 2) push(Number(parts.join("")), 0); // 1.234.567 -> hàng nghìn
    else {
      push(Number(`${parts[0]}.${parts[1]}`), parts[1].length); // "3,14" / "31.4" -> thập phân
      if (parts[1].length === 3 && parts[0].length <= 3) push(Number(parts.join("")), 0); // "3.140" cũng có thể là 3140
    }
  }
  return out;
}

const NUM = /(?<![\p{L}\d])([-−+]?)(\d+(?:[.,]\d+)*)(?![\p{L}\d])/gu;
const DATE_RE = /(?<!\d)(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?(?!\d)/g;

const PCT_KEY = /(pct|percent)$/i, RATIO_KEY = /(ratio|frac|prob|share)$/i;
const SIGNED_KEY = /(ret|chg|change|delta|diff|net|mom|spread|alpha|excess|pnl|roi|growth|yoy|qoq|gap)/i;
export const unitOfKey = (key) => (PCT_KEY.test(key) ? "pct" : RATIO_KEY.test(key) ? "ratio" : "num");

/** Tên trường -> các cụm (đã bỏ dấu) cho thấy câu đang nói về trường đó. Trường không có trong bảng thì không bị ràng buộc theo tên. */
export const FIELD_ALIASES = Object.freeze({
  volforecastpct: ["bien dong", "do bien dong", "volatility"],
  volharpct: ["har"], volewmapct: ["ewma"], volrv22pct: ["rv22"],
  drawdown10pct: ["xac suat sut", "sut manh", "giam 10", "drawdown"],
  s2: ["s2", "diem xac nhan"], rank: ["hang", "xep hang"],
});

/** Làm phẳng kết quả công cụ thành các "sự kiện" có trường, đơn vị, mã. Giới hạn số lượng để chặn kết quả khổng lồ. */
export function flattenFacts(data, { maxFacts = EV2.maxFacts } = {}) {
  const facts = [];
  const walk = (v, key, ticker, path) => {
    if (facts.length >= maxFacts || v == null) return;
    if (typeof v === "number") { if (Number.isFinite(v)) facts.push({ path, key, value: v, unit: unitOfKey(key), signed: v < 0 || SIGNED_KEY.test(key), ticker }); return; }
    if (typeof v === "string") {
      const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
      if (iso) { facts.push({ path, key, kind: "date", year: Number(iso[1]), month: Number(iso[2]), day: Number(iso[3]), ticker }); return; }
      if (v.length > EV2.maxStringLen) return;
      for (const m of v.matchAll(NUM)) for (const r of readingsV2(m[2])) facts.push({ path, key, value: m[1] === "-" || m[1] === "−" ? -r.x : r.x, d: r.d, unit: "text", signed: false, ticker, text: true });
      return;
    }
    if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) walk(v[i], key, ticker, `${path}[${i}]`); return; }
    if (typeof v === "object") {
      const t = typeof v.ticker === "string" && /^[A-Z][A-Z0-9]{2,9}$/.test(v.ticker) ? v.ticker : typeof v.symbol === "string" && /^[A-Z][A-Z0-9]{2,9}$/.test(v.symbol) ? v.symbol : ticker;
      for (const [k, x] of Object.entries(v)) {
        // số nằm trong TÊN trường (volRange80Pct → "khoảng 80%", drawdown10Pct → "giảm 10%") là một phần ngữ nghĩa của trường: câu được nhắc lại.
        for (const m of k.matchAll(/\d+/g)) if (facts.length < maxFacts) facts.push({ path: `${path}.${k}`, key: k, value: Number(m[0]), unit: "num", signed: false, ticker: t, fromKey: true });
        walk(x, k, t, path ? `${path}.${k}` : k);
      }
    }
  };
  walk(data, "", null, "");
  return facts;
}

const NEG_DIR = /(giam|sut|am|lo|thap hon|ha|roi|mat)\b[^0-9]{0,25}$/, POS_DIR = /(tang|duong|lai|cao hon|len|phuc hoi)\b[^0-9]{0,25}$/;
const lastIndex = (re, s) => { const m = re.exec(s); return m ? m.index : -1; };
const RANK_BEFORE = /(hang|top|thu|vi tri|muc|diem)\s*$/, ENTITY_AFTER = /^\s*(ma|co phieu|diem|lan|nhom|nganh|tin hieu)\b/, WINDOW_AFTER = /^\s*(phien|ngay|tuan|thang|nam|quy|ky)\b/;

/** Dấu mà câu gán cho con số: "+", "-", hoặc từ chỉ hướng ngay trước số (gần nhất thắng). null = không rõ. */
function claimSign(signChar, before) {
  if (signChar === "-" || signChar === "−") return -1;
  if (signChar === "+") return 1;
  const f = fold(before), n = lastIndex(NEG_DIR, f), p = lastIndex(POS_DIR, f);
  return n < 0 && p < 0 ? null : n >= p ? -1 : 1;
}

const matches = (claim, d, fact, pct) => {
  const tol = 0.5 * 10 ** -d + 1e-9;
  const v = Math.abs(fact.value);
  if (Math.abs(claim - v) <= tol) return true;
  // Chỉ cho phép đổi thang ×100 khi trường là TỶ LỆ (0–1) và câu viết bằng %: không cho 31,4 ↔ 3.140 hay 0,314.
  if (pct && fact.unit === "ratio" && Math.abs(claim - v * 100) <= tol * 100) return true;
  return false;
};

/**
 * Kiểm một câu. facts = các sự kiện của MỌI nguồn tab mà câu trích. Trả về mảng { raw, why } các số KHÔNG được chứng minh.
 * Quy tắc: (1) giá trị khớp trong sai số làm tròn đúng số chữ số người viết ghi; (2) thang ×100 chỉ cho trường tỷ lệ; (3) dấu phải khớp trường có dấu;
 * (4) trường được nhắc tên trong câu phải là trường chứa số đó; (5) mã được nhắc phải là mã của sự kiện; (6) ngày dd/mm phải có trong nguồn;
 * (7) số ≤ 12 chỉ được miễn khi không có %, thập phân, hay từ chỉ hạng / thứ tự; (8) số chỉ có trong câu hỏi KHÔNG phải bằng chứng, trừ cửa sổ thời gian
 * ("20 phiên") được nhắc lại đúng như câu hỏi.
 */
export function auditV2(body, facts, { question = "" } = {}) {
  const bad = [];
  const numeric = facts.filter((f) => f.kind !== "date" && Number.isFinite(f.value));
  const dates = facts.filter((f) => f.kind === "date");
  const factTickers = new Set(facts.map((f) => f.ticker).filter(Boolean));
  const tickersIn = new Set((String(body).match(/\b[A-Z][A-Z0-9]{2}\b/g) ?? []).filter((t) => factTickers.has(t)));
  const folded = fold(body), q = fold(question);
  const mentioned = new Set(Object.entries(FIELD_ALIASES).filter(([, ps]) => ps.some((p) => folded.includes(p))).map(([k]) => k));
  let text = String(body).replace(/^\s*\d+[.)]\s/gm, " ");
  // ngày dd/mm(/yyyy): phải khớp một sự kiện ngày
  text = text.replace(DATE_RE, (all, dd, mm, yy) => {
    const ok = dates.some((f) => f.day === Number(dd) && f.month === Number(mm) && (!yy || f.year === Number(yy)));
    if (!ok) bad.push({ raw: all, why: "ngày không có trong nguồn" });
    return " ";
  });
  for (const m of text.matchAll(NUM)) {
    const [raw, signChar, digits] = m, start = m.index, end = start + raw.length;
    const after = text.slice(end, end + 28), before = text.slice(Math.max(0, start - 32), start), fa = fold(after), fb = fold(before);
    const pct = /^\s*(%|phan tram)/.test(fa);
    const rs = readingsV2(digits);
    if (!rs.length) continue;
    const plainInt = rs.length === 1 && rs[0].d === 0 && Number.isInteger(rs[0].x);
    const x0 = rs[0].x;
    if (plainInt && x0 >= 1990 && x0 <= 2100 && !pct) continue; // năm
    const rankish = RANK_BEFORE.test(fb) || ENTITY_AFTER.test(fa);
    if (plainInt && x0 <= 12 && !pct && !rankish) continue; // số đếm nhỏ (thứ tự, "3 yếu tố")
    const windowNoun = WINDOW_AFTER.exec(fa)?.[1];
    if (plainInt && windowNoun && (q.includes(`${x0} ${windowNoun}`) || q.includes(`${x0}${windowNoun}`))) continue; // nhắc lại cửa sổ thời gian của câu hỏi
    const sign = claimSign(signChar, before);
    const ok = numeric.some((f) => {
      if (!rs.some((r) => matches(r.x, r.d, f, pct))) return false;
      const neg = f.value < 0;
      if (neg && sign === 1) return false; // nguồn âm, câu nói dương
      if (!neg && f.signed && sign === -1) return false; // trường có dấu, nguồn dương, câu nói âm
      if (!f.signed && (signChar === "-" || signChar === "−")) return false; // trường không âm (xác suất, biến động) bị viết âm
      if (mentioned.size && FIELD_ALIASES[String(f.key).toLowerCase()] && !mentioned.has(String(f.key).toLowerCase())) return false; // nhầm trường
      if (f.ticker && tickersIn.size && !tickersIn.has(f.ticker)) return false; // số của mã khác
      return true;
    });
    if (!ok) bad.push({ raw, why: "số không khớp trường / dấu / thang / mã của nguồn" });
  }
  return bad;
}
