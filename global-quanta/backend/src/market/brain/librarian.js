// Bộ não AI Thần đèn (B3, docs/than-den/04) — tác nhân THỦ THƯ: chỉ mục BM25 trên TỪNG MỤC (## …) của ghi chú trong kho; không LLM, không mạng.
// R32: ghi chú hỏi đáp (70-Hoi-dap, evidence HỎI ĐÁP) không bao giờ vào chỉ mục nguồn. Chỉ mục tự làm mới khi kho đổi (số ghi chú / lần ghi cuối).
import { BRAIN_ROOT, EVIDENCE } from "./md.js";

export const LIBRARIAN = Object.freeze({ k1: 1.2, b: 0.75, minScore: 2.2, maxPassageChars: 1600, oldSessionPenalty: 0.5, tickerBoost: 3, minCoverage: 2 / 3, staleDays: 7 });
/** Gợi ý loại ghi chú — để câu "vĩ mô", "sự kiện", "danh mục" tìm đúng thư mục (gắn vào văn bản chỉ mục, không hiển thị). */
const TYPE_HINT = { "xuc-tac": "vi mo xuc tac tin tuc su kien", nganh: "nganh", ma: "ma co phieu", so: "so ket qua hieu qua", phien: "phien danh muc" };
// 50-Phong-hop (T-077): lời văn AI của vòng nền không làm nguồn cho câu trả lời AI Thần đèn (chỉ brain_search của agent Phòng họp đọc).
// 60-Tai-lieu (T-099): tài liệu tải lên là tài liệu riêng của dự án, không làm nguồn cho AI Thần đèn (chỉ brain_search đọc).
// 80-Thu-hoach, 85-Kien-thuc (T-103): ghi chú chủ lưu và thẻ kiến thức từ sách chỉ cho bậc D của chủ dự án, không vào AI Thần đèn công khai.
const EXCLUDED_DIRS = ["70-Hoi-dap/", "50-Phong-hop/", "60-Tai-lieu/", "80-Thu-hoach/", "85-Kien-thuc/", "86-Ban-do-khai-niem/", "87-So-tinh-huong/", "90-Ban-tin/"]; // T-124: bản tin AI · T-131: bản đồ khái niệm · T-132: sổ tình huống (riêng)

/** Bỏ dấu tiếng Việt, chữ thường (khớp askRouter.fold). */
export const fold = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
// Từ hư (đã bỏ dấu) — không mang nghĩa tìm kiếm.
const STOP = new Set("la gi nao the co khong cua va cho toi ban hom nay ma nhu sao bao nhieu duoc mot nhung cac voi trong tai thi se da dang den di ra vao len xuong ve hay hoac neu khi nhe a oi u ma minh chung dang co the nao ai o day do kia this that is the a an of to in".split(" "));
/** Token: ngày ISO giữ nguyên, còn lại chữ-số đã bỏ dấu; bỏ từ hư và token 1 ký tự. */
export function tokenize(s) {
  return (fold(s).match(/\d{4}-\d{2}-\d{2}|[a-z0-9]+/g) ?? []).filter((t) => t.length > 1 && !STOP.has(t));
}
/** Cụm hai từ liền nhau (đã bỏ từ hư) — "lai suat" khác "lai" + "suat" rời rạc. */
export const bigrams = (toks) => toks.slice(1).map((t, i) => `${toks[i]}_${t}`);

/** dd/mm(/yyyy) trong câu hỏi → yyyy-mm-dd (năm mặc định: năm của `today`, lùi một năm nếu tháng ở tương lai). */
export function datesIn(question, today = new Date().toISOString().slice(0, 10)) {
  const out = [], y0 = Number(today.slice(0, 4)), m0 = Number(today.slice(5, 7));
  for (const m of String(question ?? "").matchAll(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/g)) {
    const d = Number(m[1]), mo = Number(m[2]);
    if (!(d >= 1 && d <= 31 && mo >= 1 && mo <= 12)) continue;
    const y = m[3] ? Number(m[3]) : mo > m0 ? y0 - 1 : y0;
    out.push(`${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  }
  return out;
}

/** Tách frontmatter đơn giản (đúng định dạng md.frontmatter): khoá → chuỗi / số / mảng. */
export function parseFrontmatter(raw) {
  // T-116: tệp sửa trên Windows (CRLF, git autocrlf; có thể kèm BOM) trước đây mất cả frontmatter → mất type / asOf / evidence,
  // brain_search onlyDocs không tìm ra tài liệu. Chuẩn hoá xuống dòng về \n trước khi tách (thân trả về cũng đã chuẩn hoá).
  const md = String(raw ?? "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(md);
  if (!m) return { fm: {}, body: md };
  const fm = {}; let key = null;
  for (const line of m[1].split("\n")) {
    const kv = /^([A-Za-z0-9_]+):\s?(.*)$/.exec(line);
    if (kv) { key = kv[1]; const v = kv[2]; fm[key] = v === "" ? [] : v === "[]" ? [] : v === "null" ? null : /^".*"$/.test(v) ? v.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, "\\") : Number.isFinite(Number(v)) ? Number(v) : v; continue; }
    const it = /^\s+-\s(.*)$/.exec(line);
    if (it && key) (Array.isArray(fm[key]) ? fm[key] : (fm[key] = [])).push(it[1].replace(/^"|"$/g, ""));
  }
  return { fm, body: md.slice(m[0].length) };
}

/** Markdown → dòng văn bản đọc được: bỏ [[ ]], **, >, gạch đầu dòng; mỗi hàng bảng thành "Cột A x · Cột B y". */
export function plainLines(body) {
  const out = []; let head = null;
  for (const raw of body.split("\n")) {
    const line = raw.trim();
    if (!line) { head = null; continue; }
    if (/^\|/.test(line)) {
      const cells = line.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      if (cells.every((c) => /^-+$/.test(c))) continue;
      if (!head) { head = cells; continue; }
      out.push(clean(cells.map((c, i) => (head[i] && !fold(clean(c)).startsWith(fold(head[i])) ? `${head[i]} ${c}` : c)).join(" · ")));
      continue;
    }
    head = null;
    out.push(clean(line.replace(/^[-*]\s+/, "").replace(/^>\s?/, "")));
  }
  return out.filter(Boolean);
}
const clean = (s) => s.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2").replace(/\[\[([^\]]+)\]\]/g, "$1").replace(/\*\*/g, "").replace(/\s{2,}/g, " ").trim();

const evidenceOfHeading = (h) => {
  const m = /\((ĐẠT|KHÔNG ĐẠT|THĂM DÒ|MÔ TẢ|HỒI CỨU)\b/.exec(h ?? "") ?? /(bậc C|MÔ TẢ|THĂM DÒ|HỒI CỨU|KHÔNG ĐẠT)/.exec(h ?? "");
  return m ? (m[1] === "bậc C" ? EVIDENCE.DESCRIPTIVE : m[1]) : null;
};

/** Ghi chú → các đoạn (mục). Mục đầu (trước ## đầu tiên) là "Tổng quan". */
export function passagesOf(rel, md) {
  const { fm, body } = parseFrontmatter(md);
  const title = (/^#\s+(.+)$/m.exec(body)?.[1] ?? rel.split("/").pop().replace(/\.md$/, "")).trim();
  const parts = body.split(/^##\s+/m);
  const out = [];
  parts.forEach((part, i) => {
    const heading = i === 0 ? "Tổng quan" : part.split("\n")[0].trim();
    const text = i === 0 ? part.replace(/^#\s+.+$/m, "") : part.split("\n").slice(1).join("\n");
    const lines = plainLines(text);
    if (!lines.length) return;
    out.push({ path: rel, title, heading, lines, type: fm.type ?? null, asOf: typeof fm.asOf === "string" ? fm.asOf.slice(0, 10) : fm.date ?? null,
      date: fm.date ?? null, evidence: evidenceOfHeading(heading) ?? fm.evidence ?? null, ticker: fm.ticker ?? null });
  });
  return out;
}

/** Một ghi chú → các mục đã token hoá cho BM25 (dùng chung cho dựng toàn bộ và dựng tăng dần). */
function docsOfNote(rel, md, rules) {
  const out = [];
  const ps = passagesOf(rel, md);
  for (const p of ps) {
    if (p.evidence === EVIDENCE.QA) continue; // R32
    // Đoạn mở đầu một dòng ("Tóm tắt phiên … dựng từ …") không chứa thông tin, chỉ lấn mục thật — bỏ khi ghi chú còn mục khác.
    if (p.heading === "Tổng quan" && p.lines.length <= 1 && ps.length > 1) continue;
    const uni = tokenize(`${TYPE_HINT[p.type] ?? ""} ${p.title} ${p.title} ${p.heading} ${p.date ?? ""} ${p.lines.join(" ")}`.slice(0, rules.maxPassageChars * 2));
    const toks = [...uni, ...bigrams(uni)];
    const tf = new Map();
    for (const t of toks) tf.set(t, (tf.get(t) ?? 0) + 1);
    out.push({ p, tf, len: toks.length, ht: new Set(tokenize(p.heading === "Tổng quan" ? "" : p.heading)) });
  }
  return out;
}

/** Ngày phiên mới nhất + tập ngày phiên từ các mục. */
function sessionsOf(docs) {
  let latestSession = null;
  const sessionDates = new Set();
  for (const d of docs) if (d.p.type === "phien" && d.p.date) { sessionDates.add(d.p.date); if (!latestSession || d.p.date > latestSession) latestSession = d.p.date; }
  return { latestSession, sessionDates };
}

/**
 * incremental() (T-078, FEATURE_BRAIN_INDEX): chỉ đọc lại ghi chú có phiên bản đổi (vault.noteVersion), cập nhật df / tổng độ dài
 * theo phần chênh — kết quả tìm y như dựng toàn bộ. Tắt = dựng lại toàn bộ sau mỗi lần ghi như main.
 * excludeDirs: thư mục không vào chỉ mục (mặc định Hỏi đáp + Phòng họp; brain_search của agent truyền danh sách riêng).
 */
export function createLibrarian({ getVault, now = Date.now, rules = LIBRARIAN, incremental = () => false, excludeDirs = EXCLUDED_DIRS }) {
  let idx = null; // { key, docs: [{p, tf, len}], df, avgdl, latestSession }
  let inc = null; // { notes: Map rel -> { ver, docs }, df, totalLen, reads }
  const usage = { searches: 0, empty: 0, belowK: 0 };
  async function ensureFull() {
    const vault = getVault();
    const st = await vault.status();
    const key = `${st.notes}|${st.lastWriteAt ?? ""}`;
    if (idx?.key === key) return idx;
    const docs = [], df = new Map();
    for (const full of await vault.list("")) {
      const rel = full.slice(BRAIN_ROOT.length + 1);
      if (excludeDirs.some((d) => rel.startsWith(d))) continue;
      const md = await vault.read(full);
      if (!md) continue;
      for (const d of docsOfNote(rel, md, rules)) { docs.push(d); for (const t of d.tf.keys()) df.set(t, (df.get(t) ?? 0) + 1); }
    }
    const avgdl = docs.reduce((s, d) => s + d.len, 0) / (docs.length || 1);
    idx = { key, docs, df, avgdl, ...sessionsOf(docs), builtAt: now(), mode: "full" };
    return idx;
  }
  async function ensureIncremental() {
    const vault = getVault();
    const st = await vault.status();
    const key = `${st.notes}|${st.lastWriteAt ?? ""}`;
    if (idx?.key === key && idx.mode === "incremental") return idx;
    inc ??= { notes: new Map(), df: new Map(), totalLen: 0, reads: 0 };
    const drop = (entry) => { for (const d of entry.docs) { inc.totalLen -= d.len; for (const t of d.tf.keys()) { const n = (inc.df.get(t) ?? 0) - 1; if (n > 0) inc.df.set(t, n); else inc.df.delete(t); } } };
    const seen = new Set();
    for (const full of await vault.list("")) {
      const rel = full.slice(BRAIN_ROOT.length + 1);
      if (excludeDirs.some((d) => rel.startsWith(d))) continue;
      seen.add(rel);
      const ver = vault.noteVersion?.(full) ?? 0, cur = inc.notes.get(rel);
      if (cur && cur.ver === ver) continue;
      if (cur) { drop(cur); inc.notes.delete(rel); }
      const md = await vault.read(full);
      inc.reads++;
      if (!md) continue;
      const docs = docsOfNote(rel, md, rules);
      for (const d of docs) { inc.totalLen += d.len; for (const t of d.tf.keys()) inc.df.set(t, (inc.df.get(t) ?? 0) + 1); }
      inc.notes.set(rel, { ver, docs });
    }
    for (const [rel, entry] of inc.notes) if (!seen.has(rel)) { drop(entry); inc.notes.delete(rel); }
    // Giữ đúng thứ tự của vault.list (đã sắp) để kết quả bằng điểm xếp y như dựng toàn bộ.
    const docs = [...seen].flatMap((rel) => inc.notes.get(rel)?.docs ?? []);
    idx = { key, docs, df: inc.df, avgdl: inc.totalLen / (docs.length || 1), ...sessionsOf(docs), builtAt: now(), mode: "incremental" };
    return idx;
  }
  // Dựng tăng dần sửa df dùng chung → các câu tìm chạy song song phải chờ chung một lượt dựng.
  let building = null;
  const ensure = () => {
    if (!incremental()) return ensureFull();
    building ??= ensureIncremental().finally(() => { building = null; });
    return building;
  };

  /** Tìm k đoạn liên quan nhất. tickers: mã nêu trong câu (tăng trọng số ghi chú mã đó). */
  async function search(question, { k = 5, tickers = [], today, types = null, minCoverage = rules.minCoverage } = {}) {
    const I = await ensure();
    const dates = datesIn(question, today);
    const uni = [...new Set([...tokenize(question).filter((t) => !/^\d{1,2}$/.test(t)), ...tickers.map((t) => t.toLowerCase())])];
    const qt = [...new Set([...uni, ...bigrams(tokenize(question)), ...dates])];
    const missingDates = dates.filter((d) => !I.sessionDates.has(d));
    if (!qt.length || !I.docs.length) return { hits: [], terms: qt, latestSession: I.latestSession, dates, missingDates };
    const staleBefore = I.latestSession ? new Date(Date.parse(I.latestSession) - rules.staleDays * 86_400_000).toISOString().slice(0, 10) : null;
    const N = I.docs.length, { k1, b } = rules;
    const hits = [];
    for (const d of I.docs) {
      if (types && !types.includes(d.p.type)) continue;
      let s = 0, matched = 0, matchedUni = 0;
      for (const t of qt) {
        const f = d.tf.get(t);
        if (!f) continue;
        matched++;
        if (uni.includes(t)) matchedUni++;
        const n = I.df.get(t) ?? 0, idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
        s += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.len) / I.avgdl)));
      }
      if (!matched) continue;
      const own = tickers.length && d.p.type === "ma" && tickers.includes(d.p.ticker);
      // R37: đoạn phải phủ đủ từ khoá câu hỏi (≥ 2/3 từ đơn), trừ ghi chú của chính mã được hỏi.
      const coverage = uni.length ? matchedUni / uni.length : 0;
      if (!own && coverage < minCoverage) continue;
      if (own) s *= rules.tickerBoost;
      // Mục có tiêu đề khớp câu hỏi là chính câu trả lời (vd. "Sự kiện sắp tới", "Hồi cứu WISH-r1h").
      const headHits = uni.filter((t) => d.ht.has(t)).length;
      if (headHits) s *= 1 + 0.5 * headHits;
      if (dates.length) {
        // R38: câu hỏi nêu ngày → chỉ trích ghi chú đúng ngày đó.
        if (!dates.includes(d.p.date) && !dates.includes(d.p.asOf)) continue;
        // Hỏi về một phiên mà không nêu mã → ghi chú phiên là câu trả lời, không phải ghi chú từng mã.
        if (!tickers.length && d.p.type === "ma") continue;
        s *= 2;
      } else {
        // R39: câu hỏi về hiện tại → bỏ ghi chú mã / ngành / phiên đã cũ quá staleDays (trừ ghi chú của mã được hỏi); phiên cũ bị giảm.
        if (!own && staleBefore && ["ma", "nganh", "phien"].includes(d.p.type) && (d.p.asOf ?? "") < staleBefore) continue;
        if (d.p.type === "phien" && d.p.date !== I.latestSession) s *= rules.oldSessionPenalty;
      }
      hits.push({ ...d.p, score: s, matched, coverage, own: Boolean(own), headHits });
    }
    hits.sort((a, b2) => b2.score - a.score);
    if (incremental()) { usage.searches++; if (!hits.length) usage.empty++; else if (hits.length < k) usage.belowK++; }
    return { hits: hits.slice(0, k), terms: qt, latestSession: I.latestSession, dates, missingDates };
  }

  return {
    search,
    async stats() {
      const I = await ensure();
      const base = { passages: I.docs.length, terms: I.df.size, latestSession: I.latestSession, builtAt: I.builtAt };
      // T-078: số câu tìm trả 0 / ít hơn k đoạn — căn cứ để quyết có cần tìm theo nghĩa (vector) hay không.
      return incremental() ? { ...base, mode: I.mode, notes: inc?.notes.size ?? 0, reads: inc?.reads ?? 0, usage: { ...usage } } : base;
    },
  };
}
