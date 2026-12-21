// Bộ não AI Thần đèn — tìm theo nghĩa (T-113, FEATURE_BRAIN_SEMANTIC, kế hoạch "AI chuyên biệt trong Obsidian" PR10).
// Chỉ mục vector cho các mục (## …) của tài liệu tải lên, thẻ kiến thức đã duyệt và Thu hoạch; brain_search của bậc D gộp kết quả
// với BM25 của Thủ thư (xếp hạng hợp nhất RRF). Ghi chú thị trường (10-Ma, 00-Phien…) đổi mỗi phiên nên KHÔNG vào chỉ mục vector.
// Nhà cung cấp chọn bằng BRAIN_EMBED_PROVIDER:
//   local  — vector băm từ chữ (không gửi đi đâu, miễn phí; bắt được sai dấu / viết tắt / gần chữ, không hiểu nghĩa thật)
//   gemini — gemini-embedding-001 qua GEMINI_API_KEY; CHỈ chạy khi BRAIN_GEMINI_PAID=1 (nội dung sách là nguồn riêng)
//   (trống) — tắt, brain_search y như trước.
// Vector lưu ở _state/semantic/<mảnh>.json trên Railway Volume (không đồng bộ lên repo bộ não), lượng tử int8, chỉ nhúng lại mục đổi chữ.
import { createHash } from "node:crypto";
import { BRAIN_ROOT, EVIDENCE } from "./md.js";
import { fold, passagesOf } from "./librarian.js";

export const SEMANTIC = Object.freeze({
  dirs: ["60-Tai-lieu/", "85-Kien-thuc/", "80-Thu-hoach/"], exclude: ["85-Kien-thuc/_cho-duyet/"],
  // T-115 (rà soát #696): 512 mảnh (≈ 100 nghìn mục ở 768 chiều dưới trần 256 KB mỗi tệp trạng thái); waitMs: lượt tìm chờ đồng bộ tối đa
  // chừng này rồi dùng chỉ mục đang có (đồng bộ chạy nền) — trước đây lượt tìm đầu sau deploy chờ nhúng cả 400 mục.
  shards: 512, maxPassageChars: 1600, batch: 50, maxPerSync: 400, syncEveryMs: 10 * 60_000, k: 8, minScore: 0.25, rrfK: 60, daily: 3000, waitMs: 1500,
});
export const SEMANTIC_USAGE_FILE = "_state/semantic/usage.json";
export const SEMANTIC_STATE_DIR = "_state/semantic";
export const EMBED_PROVIDERS = Object.freeze(["local", "gemini"]);

/** BRAIN_EMBED_PROVIDER / BRAIN_EMBED_MODEL / BRAIN_EMBED_DIMS / BRAIN_EMBED_DAILY. Gemini chưa trả phí → tắt (không gửi sách ra ngoài). */
export function semanticFromEnv(env = process.env) {
  const p = String(env.BRAIN_EMBED_PROVIDER ?? "").trim().toLowerCase();
  const paid = env.BRAIN_GEMINI_PAID === "1" || String(env.BRAIN_GEMINI_PAID ?? "").toLowerCase() === "true";
  const provider = EMBED_PROVIDERS.includes(p) ? p : null;
  const dims = Number(env.BRAIN_EMBED_DIMS);
  const daily = Number(env.BRAIN_EMBED_DAILY);
  return {
    provider: provider === "gemini" && !paid ? null : provider,
    blockedReason: provider === "gemini" && !paid ? "gemini cần BRAIN_GEMINI_PAID=1" : null,
    model: String(env.BRAIN_EMBED_MODEL ?? "gemini-embedding-001").trim() || "gemini-embedding-001",
    // gemini-embedding-001 nhận 128–3072 chiều (T-115: trước đây nhận cả 64 → mọi lượt nhúng lỗi 400).
    dims: Number.isInteger(dims) && dims >= (provider === "gemini" ? 128 : 64) && dims <= 3072 ? dims : provider === "local" ? 512 : 768,
    daily: Number.isInteger(daily) && daily > 0 ? daily : SEMANTIC.daily,
  };
}

const sha = (s) => createHash("sha1").update(s).digest("hex");
export const passageKey = (p) => `${p.path}#${p.heading}`;
export const passageText = (p, rules = SEMANTIC) => `${p.title} — ${p.heading}\n${p.lines.join("\n")}`.slice(0, rules.maxPassageChars);
const shardOf = (key, rules) => parseInt(sha(key).slice(0, 4), 16) % rules.shards;

export function normalize(v) {
  let n = 0;
  for (const x of v) n += x * x;
  n = Math.sqrt(n) || 1;
  return Float32Array.from(v, (x) => x / n);
}
/** Lượng tử int8 (vector đã chuẩn hoá, mỗi thành phần trong [-1, 1]) → base64; độ lệch cosine < 0,01. */
export const pack = (v) => Buffer.from(Int8Array.from(v, (x) => Math.max(-127, Math.min(127, Math.round(x * 127)))).buffer).toString("base64");
export const unpack = (s) => { const b = Buffer.from(s, "base64"); return normalize(Array.from(new Int8Array(b.buffer, b.byteOffset, b.byteLength), (x) => x / 127)); };
export const cosine = (a, b) => { let s = 0; for (let i = 0; i < a.length && i < b.length; i++) s += a[i] * b[i]; return s; };

/** Vector băm cục bộ: 3-gram ký tự (sau khi bỏ dấu) + từ đơn, băm vào dims chiều, dấu ±. Không gọi mạng. */
export function createLocalEmbedder({ dims = 512 } = {}) {
  const vec = (text) => {
    const v = new Float32Array(dims);
    const t = ` ${fold(text).replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim()} `;
    const add = (g, w) => { const h = parseInt(sha(g).slice(0, 8), 16); v[h % dims] += (h & 0x80000000 ? -1 : 1) * w; };
    for (let i = 0; i + 3 <= t.length; i++) add(`c:${t.slice(i, i + 3)}`, 1);
    for (const w of t.trim().split(" ")) if (w.length > 1) add(`w:${w}`, 2);
    return normalize(v);
  };
  return { id: `local-${dims}`, dims, async embed(texts) { return texts.map(vec); } };
}

/** gemini-embedding-001 qua REST (SDK 0.24 chưa có outputDimensionality). task: RETRIEVAL_DOCUMENT / RETRIEVAL_QUERY. */
export function createGeminiEmbedder({ apiKey, model = "gemini-embedding-001", dims = 768, fetchImpl = globalThis.fetch, timeoutMs = 30_000 }) {
  return {
    id: `gemini:${model}:${dims}`, dims,
    async embed(texts, { task = "RETRIEVAL_DOCUMENT" } = {}) {
      if (!apiKey) throw new Error("chưa có GEMINI_API_KEY");
      const res = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:batchEmbedContents`, {
        method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": apiKey }, signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify({ requests: texts.map((text) => ({ model: `models/${model}`, content: { parts: [{ text }] }, taskType: task, outputDimensionality: dims })) }),
      });
      if (!res.ok) throw new Error(`Gemini embedding HTTP ${res.status}`);
      const body = await res.json();
      const out = (body.embeddings ?? []).map((e) => normalize(e.values ?? []));
      if (out.length !== texts.length) throw new Error("Gemini embedding trả thiếu vector");
      return out;
    },
  };
}

/**
 * deps: getVault(); embedder (local / gemini) hoặc null; enabled() công tắc; now.
 * sync() nhúng mục mới / đổi chữ (tối đa maxPerSync mỗi lượt, daily mỗi ngày), bỏ mục đã xoá.
 * search(query, { k, excludeDirs, types }) → [{ ...passage, score }] theo cosine.
 */
export function createSemanticIndex({ getVault, embedder = null, enabled = () => false, now = Date.now, log = console, rules = SEMANTIC, dailyLimit = rules.daily }) {
  let mem = null;          // Map key -> { h, v (Float32Array), shard }
  let passages = new Map(); // key -> passage (đọc lại từ kho mỗi lượt sync)
  let lastSync = 0, syncing = null;
  const used = { day: null, n: 0 };
  const qCache = new Map();
  const on = () => { try { return enabled() === true && Boolean(embedder); } catch { return false; } };
  const day = () => new Date(now() + 7 * 3600_000).toISOString().slice(0, 10);

  async function load() {
    if (mem) return mem;
    mem = new Map();
    const vault = getVault();
    // T-115: số lượt nhúng trong ngày lưu ra tệp — khởi động lại (kể cả vòng lỗi) không đặt lại hạn mức.
    try { const u = await vault.readJson(SEMANTIC_USAGE_FILE, null); if (u && typeof u.day === "string" && Number.isSafeInteger(u.n) && u.n >= 0) { used.day = u.day; used.n = u.n; } } catch { /* tệp hỏng → bắt đầu từ 0 */ }
    for (let s = 0; s < rules.shards; s++) {
      const doc = await vault.readJson(`${SEMANTIC_STATE_DIR}/${s}.json`, null);
      if (!doc || doc.model !== embedder.id) continue; // đổi nhà cung cấp / số chiều → nhúng lại
      for (const [k, e] of Object.entries(doc.items ?? {})) mem.set(k, { h: e.h, v: unpack(e.v), packed: e.v, shard: s });
    }
    return mem;
  }
  async function save(shards) {
    const vault = getVault();
    let failed = 0;
    for (const s of shards) {
      const items = {};
      for (const [k, e] of mem) if (e.shard === s) items[k] = { h: e.h, v: e.packed };
      // T-115: một mảnh ghi lỗi (vd. vượt trần) không chặn các mảnh còn lại và mốc lastSync.
      try { await vault.writeJson(`${SEMANTIC_STATE_DIR}/${s}.json`, { model: embedder.id, items }); } catch (e) { failed++; log.warn?.(`[brain] tìm theo nghĩa: không ghi được mảnh ${s} (${String(e?.message ?? e).slice(0, 80)})`); }
    }
    return failed;
  }
  const saveUsage = async () => { try { await getVault().writeJson(SEMANTIC_USAGE_FILE, { day: used.day, n: used.n }); } catch { /* không chặn tìm */ } };
  const wanted = (rel) => rules.dirs.some((d) => rel.startsWith(d)) && !rules.exclude.some((d) => rel.startsWith(d));

  async function sync() {
    if (!on()) return { ok: false, skipped: "off" };
    const vault = getVault();
    await load();
    const next = new Map();
    for (const full of await vault.list("")) {
      const rel = full.slice(BRAIN_ROOT.length + 1);
      if (!wanted(rel)) continue;
      const md = await vault.read(full);
      if (!md) continue;
      for (const p of passagesOf(rel, md)) if (p.evidence !== EVIDENCE.QA) next.set(passageKey(p), p);
    }
    passages = next;
    const dirty = new Set();
    for (const [k, e] of mem) if (!next.has(k)) { mem.delete(k); dirty.add(e.shard); }
    if (used.day !== day()) { used.day = day(); used.n = 0; }
    const todo = [];
    for (const [k, p] of next) { const h = sha(passageText(p, rules)); if (mem.get(k)?.h !== h) todo.push({ k, h, text: passageText(p, rules) }); }
    const room = Math.max(0, Math.min(rules.maxPerSync, dailyLimit - used.n));
    const batch = todo.slice(0, room);
    let embedded = 0, error = null;
    for (let i = 0; i < batch.length; i += rules.batch) {
      const part = batch.slice(i, i + rules.batch);
      try {
        const vs = await embedder.embed(part.map((x) => x.text), { task: "RETRIEVAL_DOCUMENT" });
        part.forEach((x, j) => {
          const packed = pack(vs[j]); const shard = shardOf(x.k, rules);
          const prev = mem.get(x.k); if (prev && prev.shard !== shard) dirty.add(prev.shard); // mục đổi mảnh → xoá bản cũ ở mảnh cũ
          mem.set(x.k, { h: x.h, v: unpack(packed), packed, shard }); dirty.add(shard);
        });
        embedded += part.length; used.n += part.length;
      } catch (e) { error = String(e?.message ?? e).slice(0, 120); log.warn?.(`[brain] tìm theo nghĩa: nhúng lỗi (${error})`); break; }
    }
    const failed = dirty.size ? await save(dirty) : 0;
    await saveUsage();
    lastSync = now();
    return { ok: !error && !failed, embedded, pending: todo.length - embedded, total: mem.size, error: error ?? (failed ? `${failed} mảnh không ghi được` : null) };
  }
  /** T-115: đồng bộ chạy nền; lượt tìm chờ tối đa rules.waitMs rồi dùng chỉ mục đang có (lượt đầu: đọc mảnh đã lưu). */
  const ensure = async () => {
    if (mem && now() - lastSync <= rules.syncEveryMs) return;
    if (!syncing) {
      syncing = sync().catch((e) => { log.warn?.(`[brain] tìm theo nghĩa: đồng bộ lỗi (${String(e?.message ?? e).slice(0, 80)})`); lastSync = now(); }).finally(() => { syncing = null; });
    }
    let timer;
    await Promise.race([syncing, new Promise((r) => { timer = setTimeout(r, rules.waitMs ?? 0); })]).finally(() => clearTimeout(timer));
    if (!mem) await load();
  };

  return {
    sync,
    status: () => ({ enabled: on(), provider: embedder?.id ?? null, vectors: mem?.size ?? 0, lastSync: lastSync ? new Date(lastSync).toISOString() : null, today: used.day === day() ? used.n : 0, daily: dailyLimit }),
    async search(query, { k = rules.k, excludeDirs = [], types = null } = {}) {
      if (!on() || typeof query !== "string" || query.trim().length < 2) return [];
      await ensure();
      if (!mem.size) return [];
      const q = query.trim().slice(0, 300);
      let qv = qCache.get(q);
      if (!qv) {
        // T-115: nhúng câu hỏi cũng tính vào hạn mức ngày (trước đây chỉ nhúng mục mới tính).
        if (used.day !== day()) { used.day = day(); used.n = 0; }
        if (used.n >= dailyLimit) return [];
        used.n++;
        saveUsage();
        [qv] = await embedder.embed([q], { task: "RETRIEVAL_QUERY" }); qCache.set(q, qv); while (qCache.size > 200) qCache.delete(qCache.keys().next().value);
      }
      const hits = [];
      for (const [key, e] of mem) {
        const p = passages.get(key);
        if (!p || excludeDirs.some((d) => p.path.startsWith(d)) || (types && !types.includes(p.type))) continue;
        const score = cosine(qv, e.v);
        if (score >= rules.minScore) hits.push({ ...p, score });
      }
      return hits.sort((a, b) => b.score - a.score).slice(0, k);
    },
  };
}

/** Hợp nhất hai danh sách xếp hạng (BM25 của Thủ thư, vector) theo RRF; trùng mục thì giữ một. */
export function fuseRanks(lists, { k = SEMANTIC.rrfK, limit = 5 } = {}) {
  const by = new Map();
  for (const list of lists) list.forEach((h, i) => {
    const key = passageKey(h);
    const cur = by.get(key) ?? { h, s: 0, via: [] };
    cur.s += 1 / (k + i + 1); cur.via.push(h.semantic ? "nghia" : "chu");
    by.set(key, cur);
  });
  return [...by.values()].sort((a, b) => b.s - a.s).slice(0, limit).map((x) => ({ ...x.h, match: x.via.includes("chu") && x.via.includes("nghia") ? "cả hai" : x.via.includes("nghia") ? "theo nghĩa" : "theo chữ" }));
}
