// Đèn soi — kiểm số v2.1 (thử nghiệm 22/12/2026; v2.1 sửa 2 lỗi chặn nhầm sau lần đo TEST đầu, nhánh cục bộ, CHƯA dùng trong sản phẩm).
// Cùng chữ ký với auditNumbers v1: (answer, toolResults, userText) → mảng số không truy được.
// Khác v1:
//   1. Giữ CẤU TRÚC nguồn: mỗi số JSON nhớ khoá, thực thể (mã) và ngày của nó, thay vì một túi số phẳng.
//   2. Neo thực thể: câu nhắc mã nào thì chỉ so với số của mã đó.
//   3. Neo trường: nếu câu nhắc đúng tên một trường (theo khoá JSON) mà số không khớp trường đó, chặn kể cả khi số trùng một trường khác.
//   4. So có dấu: "giảm 5,3 %" / "-5,3" chỉ khớp số âm; "tăng" chỉ khớp số dương.
//   5. Dung sai theo độ chính xác đã viết (nửa đơn vị chữ số cuối, tối thiểu 0,6 %), không còn cộng cứng 0,05.
//   6. Kiểm cả số nhỏ 0–12 (trừ số thứ tự, ngày, số nằm trong tên khoá hoặc trong câu hỏi); đọc "nghìn/triệu/tỷ".
//   7. Xác suất trùng ngẫu nhiên: số không neo được trường mà rơi vào vùng quá dày số nguồn (một số bịa ngẫu nhiên cũng có ≥ 25 % cơ hội khớp) thì coi là không kiểm được.
// Không dùng LLM, không gọi mạng, không có bảng từ đồng nghĩa tiếng Việt (để tránh khớp theo chính bộ đo).
import { readings } from "./numberAudit.js";

const fold = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
const ENT = /^[A-Z][A-Z0-9]{2,7}$/;
const NUM_RE = /(?<![\p{L}\d])[-−]?\d+(?:[.,]\d+)*(?![\p{L}\d])/gu;
const DATE_RE = /(?<![\p{L}\d])(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?![\p{L}\d])/gu;
const ISO_RE = /\b(\d{4})-(\d{2})-(\d{2})/g;
const UNIT = [[/^\s*(?:nghìn|ngàn|k)\b/iu, 1e3], [/^\s*triệu\b/iu, 1e6], [/^\s*tỷ\b/iu, 1e9]];
const NEG_W = /(?:^|\s)(?:giảm|âm|sụt|mất)\s*$/u;
const POS_W = /(?:^|\s)(?:tăng|dương|thêm)\s*$/u;
const STOP = new Set(["la", "co", "cua", "va", "ngay", "voi", "trong", "tren", "duoi", "the", "of", "and", "pct", "bn", "vnd", "so", "mot", "cac", "nhung", "duoc", "tu", "den"]);
// v2.1: không tách chữ đứng sau số ("vix3m" → "vix", "3m"), để khớp cách câu viết "VIX 3M"
const keyTokens = (k) => fold(String(k).replace(/([a-z])([A-Z])/g, "$1 $2").replace(/([A-Za-z])(\d)/g, "$1 $2")).split(/[^a-z0-9]+/).filter((t) => t && !/^\d+$/.test(t) && !STOP.has(t) && t.length >= 1);
const wordsOf = (s) => new Set(fold(s).split(/[^a-z0-9]+/).filter((t) => t && !/^\d+$/.test(t) && !STOP.has(t)));

/** Các lá số của nguồn JSON / chuỗi. */
function buildIndex(sources) {
  const leaves = [], keyDigits = new Map(), entities = new Set(), dates = new Set(), texts = [];
  const addDates = (s) => { for (const m of String(s).matchAll(ISO_RE)) { dates.add(`${+m[3]}/${+m[2]}`); } for (const m of String(s).matchAll(DATE_RE)) dates.add(`${+m[1]}/${+m[2]}`); };
  const walk = (v, keys, ent, date, parent) => {
    if (v == null || typeof v === "boolean") return;
    if (typeof v === "number") { if (Number.isFinite(v)) leaves.push({ value: v, tokens: new Set(keys.flatMap(keyTokens)), last: keyTokens(keys.at(-1) ?? ""), ent, date, text: false }); return; }
    if (typeof v === "string") {
      addDates(v);
      if (ENT.test(v)) entities.add(v);
      textLeaves(v, ent, date);
      return;
    }
    if (Array.isArray(v)) {
      let d = date;
      if (typeof v[0] === "string" && /^\d{4}-\d{2}-\d{2}/.test(v[0])) d = `${+v[0].slice(8, 10)}/${+v[0].slice(5, 7)}`;
      v.forEach((x, i) => walk(x, keys, ent, d, v));
      return;
    }
    if (typeof v === "object") {
      let e = ent;
      for (const f of ["ticker", "symbol", "code"]) if (typeof v[f] === "string" && ENT.test(v[f])) e = v[f];
      if (e) entities.add(e);
      for (const [k, x] of Object.entries(v)) {
        for (const m of String(k).matchAll(/\d+/g)) { const d = Number(m[0]); if (!keyDigits.has(d)) keyDigits.set(d, new Set()); for (const t of keyTokens(k)) keyDigits.get(d).add(t); }
        const ke = ENT.test(k) ? k : e;
        if (ENT.test(k)) entities.add(k);
        walk(x, [...keys, k], ke, date, v);
      }
    }
  };
  /** Chuỗi: mỗi số thành một lá "văn bản", dấu suy từ từ đứng ngay trước. */
  function textLeaves(s, ent, date) {
    texts.push(s);
    for (const m of String(s).matchAll(/\b[A-Z][A-Z0-9]{2,7}\b/g)) entities.add(m[0]);
    for (const n of numbersWithContext(s)) { const win = wordsOf(s.slice(Math.max(0, n.at - 40), n.at + n.raw.length + 30)); for (const val of n.values) leaves.push({ value: val.x, tokens: win, last: [], ent: null, date, text: true, approxSign: n.signFromWord }); }
  }
  for (const s of sources ?? []) walk(s, [], null, null, null);
  return { leaves, keyDigits, entities, dates, texts };
}

/** Số trong một đoạn chữ kèm: các giá trị có dấu, số chữ số thập phân đã viết, có % không, từ dấu. */
export function numbersWithContext(text) {
  const out = [];
  const s = String(text ?? "");
  const dateSpans = [];
  for (const m of s.matchAll(DATE_RE)) dateSpans.push([m.index, m.index + m[0].length]);
  for (const m of s.matchAll(ISO_RE)) dateSpans.push([m.index, m.index + m[0].length]);
  for (const m of s.matchAll(NUM_RE)) {
    const at = m.index, end = at + m[0].length;
    if (dateSpans.some(([a, b]) => at >= a && end <= b)) continue;
    let raw = m[0];
    const before = s.slice(Math.max(0, at - 12), at), after = s.slice(end, end + 10);
    // "-" dính sau chữ/số (khoảng 2025-2026, "T-175") không phải dấu âm
    if (/^[-−]/.test(raw) && /[\p{L}\d]$/u.test(s.slice(0, at))) raw = raw.slice(1);
    const rs = readings(raw);
    if (!rs.length) continue;
    const neg0 = /^[-−]/.test(raw);
    const signWord = NEG_W.test(before) ? -1 : POS_W.test(before) ? 1 : 0;
    let scale = 1;
    for (const [re, k] of UNIT) if (re.test(after)) scale = k;
    const pct = /^\s*%/.test(after);
    const tailOf = () => { const t = raw.replace(/^[-−]/, ""); const i = Math.max(t.lastIndexOf(","), t.lastIndexOf(".")); return i < 0 ? 0 : t.length - i - 1; };
    const values = [];
    const sign = neg0 ? -1 : signWord || 1;
    for (const r of rs) {
      const mag = Math.abs(r);
      const dec = Number.isInteger(r) ? 0 : tailOf();
      values.push({ x: sign * mag, ulp: 0.5 * 10 ** -dec });
      if (scale !== 1) values.push({ x: sign * mag * scale, ulp: 0.5 * 10 ** -dec * scale });
    }
    out.push({ raw: m[0], at, values, magnitude: Math.abs(rs[0]), pct, signFromWord: signWord !== 0 || neg0, explicitSign: neg0 ? -1 : signWord, isInt: Number.isInteger(rs[0]) && !/[.,]/.test(raw) });
  }
  return out;
}

const tolFor = (ulp, b) => Math.max(ulp, 0.006 * Math.abs(b)) + 1e-9;
/** x (đã viết, có dấu) khớp lá l? Cho phép ×100 / ÷100 (tỷ lệ ↔ %). Lá chữ chỉ so dấu khi cả hai bên có dấu rõ. */
const scales = (n, v, l) => [1, ...(n.pct && Math.abs(l.value) <= 1.5 ? [100] : []), ...(!n.pct && Math.abs(v.x) <= 1.5 && Math.abs(l.value) > 1 ? [0.01] : [])];
function matches(n, v, l) {
  for (const k of scales(n, v, l)) {
    const bb = l.value * k;
    const t = tolFor(v.ulp, bb);
    if (l.text && !(n.signFromWord && l.approxSign)) { if (Math.abs(Math.abs(v.x) - Math.abs(bb)) <= t) return true; continue; }
    if (Math.abs(v.x - bb) <= t) return true;
  }
  return false;
}

/** Xác suất một số bịa (log-đều trong [|x|/3, 3|x|]) rơi trúng ít nhất một lá. */
function chanceMatch(n, v, leaves) {
  const ax = Math.abs(v.x); if (!ax) return 0;
  const lo = ax / 3, hi = ax * 3;
  const iv = [];
  for (const l of leaves) for (const k of scales(n, v, l)) {
    const b = Math.abs(l.value * k); if (b < lo * 0.9 || b > hi * 1.1) continue;
    const t = tolFor(v.ulp, b); iv.push([Math.max(lo, b - t), Math.min(hi, b + t)]);
  }
  iv.sort((a, b) => a[0] - b[0]);
  let cov = 0, cur = null;
  for (const [a, b] of iv) { if (b <= a) continue; if (!cur || a > cur[1]) { if (cur) cov += Math.log(cur[1]) - Math.log(cur[0]); cur = [a, b]; } else cur[1] = Math.max(cur[1], b); }
  if (cur) cov += Math.log(cur[1]) - Math.log(cur[0]);
  return cov / (Math.log(hi) - Math.log(lo));
}

export const CHANCE_MAX = 0.25;
// v2.1: lưu đệm chỉ mục theo mảng nguồn (cùng một lượt trả lời kiểm nhiều câu trên cùng nguồn); không đổi kết quả
const CACHE = new WeakMap();
const indexOf = (sources) => { if (!sources || typeof sources !== "object") return buildIndex(sources); let i = CACHE.get(sources); if (!i) { i = buildIndex(sources); CACHE.set(sources, i); } return i; };

/** Chi tiết từng số của câu: { raw, ok, why }. */
export function auditDetail(answer, toolResults, userText = "") {
  const idx = indexOf(toolResults);
  const q = numbersWithContext(userText).flatMap((n) => n.values.map((v) => Math.abs(v.x)));
  const text = String(answer ?? "").replace(/^\s*\d+[.)]\s/gm, " ");
  const words = wordsOf(text);
  const named = [...new Set((text.match(/\b[A-Z][A-Z0-9]{2,7}\b/g) ?? []).filter((t) => idx.entities.has(t)))];
  const dateM = [...text.matchAll(DATE_RE)].map((m) => `${+m[1]}/${+m[2]}`);
  const res = [];
  // ngày trong câu phải có trong nguồn (chỉ khi nguồn có ngày)
  for (const d of dateM) if (idx.dates.size && !idx.dates.has(d)) res.push({ raw: d, ok: false, why: "ngày không có trong nguồn" });
  for (const n of numbersWithContext(text)) {
    const mag = n.magnitude;
    if (n.isInt && mag >= 1990 && mag <= 2100 && !n.pct) continue; // năm
    if (q.some((v) => n.values.some((w) => Math.abs(v - Math.abs(w.x)) <= tolFor(w.ulp, v)))) continue;
    // số nằm trong tên trường ("alpha 5 phiên", "biến động 20 phiên", "sụt từ 10 %"): chỉ bỏ qua khi ngữ cảnh cho thấy nó là một phần của tên
    if (n.isInt && idx.keyDigits.has(mag)) {
      const prev = fold(text.slice(Math.max(0, n.at - 20), n.at)).split(/[^a-z0-9]+/).filter(Boolean).at(-1) ?? "";
      const next = fold(text.slice(n.at + n.raw.length, n.at + n.raw.length + 12)).replace(/^\s*%?\s*/, "").split(/[^a-z0-9]+/).filter(Boolean)[0] ?? "";
      if (/^(phien|ngay|tuan|thang|nam)$/.test(next) || /^(tu|tren|duoi|qua)$/.test(prev) || idx.keyDigits.get(mag).has(prev)) continue;
    }
    // 1) thu hẹp theo thực thể và ngày
    // câu nhắc mã → ưu tiên số của chính mã đó; chỉ khi không khớp mới xét số chung (không gắn mã) và đoạn chữ
    const own = named.length ? idx.leaves.filter((l) => !l.text && l.ent && named.includes(l.ent)) : [];
    const byDate = (ls) => { if (!dateM.length) return ls; const p = ls.filter((l) => l.date && dateM.includes(l.date)); return p.length ? p : ls; };
    const isHit = (l) => n.values.some((v) => matches(n, v, l));
    let pool = byDate(own);
    let hit = pool.filter(isHit);
    if (!hit.length) {
      pool = byDate(idx.leaves.filter((l) => l.text || l.ent == null || !named.length || named.includes(l.ent)));
      hit = pool.filter(isHit);
    }
    if (!hit.length) { res.push({ raw: n.raw, ok: false, why: "không có trong nguồn" }); continue; }
    // lá chữ chỉ được tính khi câu và đoạn quanh số có chung ít nhất 2 từ (hoặc mọi từ nếu đoạn ngắn): tránh một số lạc trong chuỗi mô tả "che" số bịa
    const textOk = hit.filter((l) => l.text).some((l) => { let c = 0; for (const t of l.tokens) if (words.has(t)) c++; return c >= Math.min(2, l.tokens.size, words.size); });
    if (textOk) { res.push({ raw: n.raw, ok: true, why: "khớp đoạn chữ" }); continue; }
    const hitS = hit.filter((l) => !l.text);
    if (!hitS.length) { res.push({ raw: n.raw, ok: false, why: "chỉ trùng số lạc trong chuỗi" }); continue; }
    // 2) neo trường: lá có khoá cuối trùng chữ trong câu
    const anchored = pool.filter((l) => !l.text && l.last.length && l.last.every((t) => words.has(t)));
    if (anchored.length) {
      const ok = anchored.some((l) => hitS.includes(l));
      res.push({ raw: n.raw, ok, why: ok ? "khớp đúng trường" : "số có trong nguồn nhưng sai trường" });
      continue;
    }
    // 3) không neo được trường: số có phân biệt được với một số bịa ngẫu nhiên không?
    // v2.1: số đếm nhỏ 0–12 không neo được trường thì không áp phép thử trùng ngẫu nhiên (số nguyên nhỏ luôn dày, phép thử báo nhầm); vẫn phải khớp giá trị
    if (n.isInt && n.magnitude <= 12) { res.push({ raw: n.raw, ok: true, why: "số đếm nhỏ khớp, không neo được trường" }); continue; }
    const pc = Math.min(...n.values.filter((v) => pool.some((l) => !l.text && matches(n, v, l))).map((v) => chanceMatch(n, v, pool.filter((l) => !l.text))));
    res.push({ raw: n.raw, ok: pc <= CHANCE_MAX, why: pc <= CHANCE_MAX ? `khớp, xác suất trùng ngẫu nhiên ${pc.toFixed(2)}` : `nguồn quá dày, xác suất trùng ngẫu nhiên ${pc.toFixed(2)}` });
  }
  return res;
}

export function auditNumbers(answer, toolResults, userText = "") {
  return [...new Set(auditDetail(answer, toolResults, userText).filter((r) => !r.ok).map((r) => r.raw))];
}
