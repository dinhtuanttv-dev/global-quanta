// T-233 R4 (FEATURE_SN_V3): AI diễn giải các mô hình đứng đầu Smart Note — bấm mới chạy.
// - Trình duyệt chỉ gửi id mô hình (≤ 3). Gateway tra đúng mô hình trong dữ liệu của mình, tự dựng dữ kiện; không nhận văn bản tự do.
// - Câu có con số không truy được về dữ kiện (auditNumbers) hoặc chứa cụm cấm (xác suất thắng, mua / bán…) bị bỏ, báo số câu bỏ.
// - Bộ đệm LRU theo mã : ngày dữ liệu : băm (id + trạng thái); trần lượt gọi mới / ngày (toàn Gateway và mỗi tài khoản).
// Mô tả, chưa kiểm định: AI chỉ thuật lại số đã tính, không chấm lợi thế.
import { createHash } from "node:crypto";
import { auditNumbers, collectNumbers } from "../catalystChat/numberAudit.js";
import { readFeatureFlags } from "../featureFlags.js";

export const EXPLAIN_TOP_K = 3;
export const EXPLAIN_CACHE_MAX = 200;
export const EXPLAIN_TTL_MS = 6 * 3600_000;
export const EXPLAIN_DAILY_CAP = 150;
export const EXPLAIN_USER_DAILY_CAP = 20;
export const EXPLAIN_USER_GAP_MS = 20_000;
export const EXPLAIN_LABEL = "AI diễn giải từ số đã tính · Mô tả, chưa kiểm định";

/** Cụm không được xuất hiện trong câu trả lời: xác suất / độ tin như lợi thế, khuyến nghị giao dịch. */
export const BANNED_RE = /xác suất|tỷ lệ thắng|tỉ lệ thắng|đáng tin nhất|chắc chắn|đảm bảo|nên mua|nên bán|mua vào|bán ra|khuyến nghị|điểm mua|điểm bán|cơ hội mua|chốt lời|cắt lỗ ngay/i;

/**
 * T-236 PR C (FEATURE_TA_BRIEF_LEVELS): cụm cấm bổ sung — "tin cậy", "% thắng" (Bản tin đã cấm, Gateway chưa) và "dừng lỗ" (giọng lệnh
 * giao dịch). Cờ tắt: như cũ. Lưu ý: /explain dùng chung với Smart Note → bật cờ thì Smart Note cũng lọc chặt hơn.
 */
export const BANNED_EXTRA_RE = /tin cậy|%\s*thắng|dừng lỗ/i;
const levelsOn = () => readFeatureFlags().taBriefLevels === true;
/** Cờ bật: nhãn "Dừng lỗ" (mức dừng của kế hoạch Pring) đưa vào lời nhắc là "Vô hiệu theo kế hoạch" — không gợi ý lệnh giao dịch. */
const factLabel = (l) => (levelsOn() && l.kind === "stop" ? "Vô hiệu theo kế hoạch" : l.label);

// id chỉ dùng để tra mô hình của Gateway, không bao giờ vào lời nhắc (SEPA có tên mẫu hình, dấu cách, chữ có dấu trong id).
const ID_RE = /^[^\u0000-\u001f]{1,160}$/;

/** id từ trình duyệt: mảng chuỗi hợp lệ, bỏ trùng, ≤ TOP_K. Sai dạng -> null. */
export function sanitizeIds(raw) {
  if (!Array.isArray(raw)) return null;
  const out = [];
  for (const x of raw) {
    if (typeof x !== "string" || !ID_RE.test(x)) return null;
    if (!out.includes(x)) out.push(x);
  }
  return out.length && out.length <= EXPLAIN_TOP_K ? out : null;
}

const fmt = (v) => (Number.isFinite(v) ? Math.round(v).toLocaleString("vi-VN") : "—");

/** Dữ kiện một mô hình — chỉ trường của Gateway. */
export function modelFacts(m, i) {
  const lv = (m.levels ?? []).map((l) => `${factLabel(l)} ${fmt(l.price)}`).join(", ");
  const rt = (m.ratios ?? []).map((x) => `${x.label} ${x.value}${x.unit === "%" ? "%" : x.unit ? ` ${x.unit}` : ""}`).join(", ");
  const checks = (m.checks ?? []).filter((c) => c && typeof c.ok === "boolean");
  const pass = checks.filter((c) => c.ok).map((c) => c.label), fail = checks.filter((c) => !c.ok).map((c) => c.label);
  return [
    `${i + 1}. ${m.title} — ${m.sourceLabel ?? m.source}, khung ${m.timeframe === "W" ? "tuần" : "ngày"}, ${m.statusLabel ?? m.status}, ${m.window?.from ?? "?"} → ${m.window?.to ?? "?"}${m.stale ? " (dữ liệu cũ hơn chart)" : ""}.`,
    lv ? `   Mức giá: ${lv}.` : "",
    rt ? `   Tỷ lệ: ${rt}.` : "",
    checks.length ? `   Tiêu chí sách đạt ${pass.length}/${checks.length}${pass.length ? `: ${pass.join("; ")}` : ""}.` : "",
    fail.length ? `   Chưa đạt: ${fail.join("; ")}.` : "",
  ].filter(Boolean);
}

export function explainPrompt(symbol, models) {
  return [
    `Mã ${symbol}. ${models.length} mô hình đứng đầu theo "Độ chuẩn hình" (khớp tiêu chí sách và hình học, KHÔNG phải xác suất thắng). Dữ kiện ĐÃ TÍNH:`,
    ...models.flatMap(modelFacts),
    "",
    'Trả JSON {"cau":["…"]}: 3 hoặc 4 câu tiếng Việt, mỗi câu ≤ 60 từ.',
    "Câu 1: mô hình số 1 khớp sách ở điểm nào (nêu tiêu chí đạt). Câu 2: tiêu chí chưa đạt hoặc điểm yếu về hình học / độ mới dữ liệu. Câu 3: mức giá xác nhận và mức vô hiệu theo đúng số đã cho. Câu 4 (nếu có ≥ 2 mô hình): mô hình còn lại bổ sung hay mâu thuẫn với mô hình số 1.",
    "Chỉ dùng đúng các số đã cho. KHÔNG nói xác suất, tỷ lệ thắng, độ tin cậy, KHÔNG khuyến nghị mua / bán, KHÔNG tự thêm giá mục tiêu.",
  ].join("\n");
}

/** Nguồn kiểm số: chỉ số liệu của mô hình (mức giá, tỷ lệ, kế hoạch, số tiêu chí đạt / tổng, nhãn tiêu chí) — không gồm ngày, số thứ tự hay lời dặn. */
export function auditSource(models) {
  return models.map((m) => {
    const checks = (m.checks ?? []).filter((c) => c && typeof c.ok === "boolean");
    return {
      levels: (m.levels ?? []).map((l) => l.price), ratios: (m.ratios ?? []).map((x) => [x.value, x.label]),
      plan: m.plan ? [m.plan.entry, m.plan.stop, m.plan.target, m.plan.rr] : [], checks: [checks.filter((c) => c.ok).length, checks.length, ...checks.map((c) => c.label)],
      title: m.title,
      // Mức "vô hiệu": theo loại dừng hoặc theo tên (một số bộ lọc có mức "Vô hiệu" riêng, khác "Dừng lỗ").
      stops: [...(m.levels ?? []).filter((l) => l.kind === "stop" || /vô hiệu|dừng lỗ/i.test(l.label ?? "")).map((l) => l.price), m.plan?.stop].filter(Number.isFinite),
    };
  });
}

const DATE_RE = /\b\d{4}-\d{1,2}-\d{1,2}\b|\b\d{1,2}\/\d{1,2}\/\d{4}\b/g; // chỉ ngày có năm — phân số kiểu 9/13 vẫn bị kiểm

/** Lọc câu AI: bỏ câu có cụm cấm hoặc số không truy được về `source` (ngày tháng trong câu không tính là số). */
const FRAC_RE = /(\d+)\s*\/\s*(\d+)/g;
/** Cặp phân số hợp lệ: (đạt, tổng) của từng mô hình + phân số có sẵn trong nhãn tiêu chí / tỷ lệ. */
function fractionPairs(source) {
  const out = new Set();
  for (const x of Array.isArray(source) ? source : []) {
    if (Array.isArray(x?.checks) && Number.isFinite(x.checks[0]) && Number.isFinite(x.checks[1])) out.add(`${x.checks[0]}/${x.checks[1]}`);
    for (const m of JSON.stringify(x ?? {}).matchAll(FRAC_RE)) out.add(`${Number(m[1])}/${Number(m[2])}`);
  }
  return out;
}
/** Phân số trong câu (sau khi bỏ ngày có năm) không khớp cặp nào -> sai. auditNumbers bỏ qua số nguyên 0–12 nên phải kiểm riêng. */
const badFraction = (text, pairs) => [...text.matchAll(FRAC_RE)].some((m) => !pairs.has(`${Number(m[1])}/${Number(m[2])}`));

export function vetSentences(raw, source, symbol) {
  const pairs = fractionPairs(source);
  const list = (Array.isArray(raw) ? raw : []).filter((x) => typeof x === "string").map((x) => x.trim().slice(0, 500)).filter(Boolean).slice(0, 4);
  const kept = [];
  let banned = 0, numbers = 0;
  for (const s of list) {
    if (BANNED_RE.test(s) || (levelsOn() && BANNED_EXTRA_RE.test(s)) || (strictOn() && BANNED_STRICT_RE.test(s))) { banned++; continue; }
    const plain = s.replace(DATE_RE, " ");
    if (badFraction(plain, pairs) || auditNumbers(plain, source, symbol).length || (strictOn() && badPrice(plain, source))) { numbers++; continue; }
    kept.push(s);
  }
  return { kept, dropped: { banned, numbers } };
}

/**
 * T-237 F7 (T16, cờ FEATURE_SN_FIX): siết riêng cho Smart Note — numberAudit dùng chung với Thần Đèn / chất xúc tác giữ nguyên.
 *  • Giá (số có phân nhóm nghìn hoặc ≥ 2101) phải khớp một số nguồn đúng tới làm tròn (0,1%), không nhận sai số 1% hay ×100.
 *  • Số đứng sau "vô hiệu" / "dừng lỗ" phải là mức dừng của kế hoạch, không phải mức khác có thật.
 *  • Cụm hứa hẹn / đặt lệnh mà BANNED_RE chưa có.
 */
export const BANNED_STRICT_RE = /khả năng cao|giá sẽ (?:đi lên|đi xuống|tăng|giảm)|(?:cân nhắc|có thể|nên|hãy)\s+(?:vào|đặt) lệnh|đặt lệnh (?:mua|bán)|cơ hội (?:tốt|hấp dẫn)/i;
const strictOn = () => readFeatureFlags().snFix === true;
const PRICE_RE = /(?<![\d.,])(?:\d{1,3}(?:\.\d{3})+|\d{4,})(?![\d]|[.,]\d)/g;
const priceOf = (raw) => Number(raw.replace(/\./g, ""));
const isYear = (raw) => /^\d{4}$/.test(raw) && Number(raw) >= 1990 && Number(raw) <= 2100;
const near = (a, b) => Math.abs(a - b) <= Math.max(1, 0.001 * Math.abs(b));
// Chỉ bắt khi số được GÁN thẳng cho nhãn ("vô hiệu là 51.489"), không bắt mệnh đề giải thích ("vô hiệu nếu quay lại dưới giá phá vỡ …").
const STOP_RE = /(?:vô hiệu|dừng lỗ)(?:\s+theo kế hoạch)?\s*(?:là|ở|tại|quanh|:|=)?\s*(?:mức\s+|giá\s+)?((?:\d{1,3}(?:\.\d{3})+|\d{4,}))/gi;

function badPrice(text, source) {
  const known = collectNumbers(source);
  if ([...text.matchAll(PRICE_RE)].some(([raw]) => !isYear(raw) && !known.some((s) => near(priceOf(raw), s)))) return true;
  const stops = (Array.isArray(source) ? source : []).flatMap((x) => [
    ...(x?.stops ?? []),
    ...(x?.facts ?? []).filter((f) => /vô hiệu|dừng lỗ/i.test(f)).flatMap((f) => collectNumbers(f)),
  ]);
  return [...text.matchAll(STOP_RE)].some(([, raw]) => !stops.some((s) => near(priceOf(raw), s)));
}

/** LRU nhỏ trên Map (thứ tự chèn): get đẩy lên cuối, đầy thì bỏ phần tử cũ nhất. */
export function createLru(max = EXPLAIN_CACHE_MAX) {
  const m = new Map();
  return {
    get(k) { if (!m.has(k)) return undefined; const v = m.get(k); m.delete(k); m.set(k, v); return v; },
    set(k, v) { m.delete(k); m.set(k, v); while (m.size > max) m.delete(m.keys().next().value); },
    get size() { return m.size; },
  };
}

// Cờ T-236 PR C đổi lời nhắc + bộ lọc → khoá riêng, không trả câu đã đệm theo luật cũ.
export const explainKey = (symbol, dataAsOf, models) =>
  `${symbol}:${dataAsOf ?? "-"}${levelsOn() ? ":l2" : ""}${strictOn() ? ":s1" : ""}:${createHash("sha1").update(models.map((m) => `${m.id}|${m.status}|${m.asOf ?? ""}`).join(";")).digest("hex").slice(0, 16)}`;

const dayOf = (now) => new Date(now + 7 * 3600_000).toISOString().slice(0, 10); // ngày giờ VN

/** Trạng thái dùng chung của route (bộ đệm + bộ đếm). Tách ra để test. */
export function createExplainState({ cacheMax = EXPLAIN_CACHE_MAX, dailyCap = EXPLAIN_DAILY_CAP, userDailyCap = EXPLAIN_USER_DAILY_CAP, userGapMs = EXPLAIN_USER_GAP_MS } = {}) {
  return { cache: createLru(cacheMax), day: null, total: 0, perUser: new Map(), last: new Map(), dailyCap, userDailyCap, userGapMs };
}

/**
 * Xử lý một yêu cầu diễn giải. `call(prompt)` -> { json, modelUsed } (Gemini trên Gateway, tiêm vào để test).
 * Trả { status, body }.
 */
export async function explainModels({ state, symbol, notes, ids, userId, call, now = Date.now() }) {
  const clean = sanitizeIds(ids);
  if (!clean) return { status: 400, body: { error: `Cần 1–${EXPLAIN_TOP_K} id mô hình hợp lệ.` } };
  const byId = new Map((notes?.models ?? []).map((m) => [m.id, m]));
  const models = clean.map((id) => byId.get(id)).filter(Boolean);
  if (models.length !== clean.length) return { status: 409, body: { error: "Dữ liệu mô hình vừa đổi — tải lại Smart Note rồi thử lại." } };
  const key = explainKey(symbol, notes.dataAsOf, models);
  const hit = state.cache.get(key);
  if (hit && now - hit.at < EXPLAIN_TTL_MS) return { status: 200, body: { ...hit.data, cached: true } };
  const day = dayOf(now);
  if (state.day !== day) { state.day = day; state.total = 0; state.perUser.clear(); }
  if (now - (state.last.get(userId) ?? -Infinity) < state.userGapMs) return { status: 429, body: { error: "Vừa diễn giải — thử lại sau 20 giây." } };
  if (state.total >= state.dailyCap) return { status: 429, body: { error: "Đã hết lượt AI diễn giải hôm nay trên Gateway." } };
  if ((state.perUser.get(userId) ?? 0) >= state.userDailyCap) return { status: 429, body: { error: `Mỗi tài khoản tối đa ${state.userDailyCap} lượt diễn giải mới / ngày.` } };
  state.last.set(userId, now); state.total++; state.perUser.set(userId, (state.perUser.get(userId) ?? 0) + 1);
  const prompt = explainPrompt(symbol, models);
  let out;
  try { out = await call(prompt); } catch (e) { return { status: 502, body: { error: `AI chưa trả lời được (${String(e?.message ?? e).slice(0, 120)}).` } }; }
  const { kept, dropped } = vetSentences(out?.json?.cau, auditSource(models), symbol);
  if (!kept.length) return { status: 502, body: { error: "AI trả lời không qua kiểm tra (số không khớp dữ kiện hoặc có cụm cấm).", dropped } };
  const data = { symbol, ids: clean, sentences: kept, dropped, model: out?.modelUsed ?? null, dataAsOf: notes.dataAsOf ?? null, at: new Date(now).toISOString(), label: EXPLAIN_LABEL };
  state.cache.set(key, { at: now, data });
  return { status: 200, body: data };
}

// T-235 PR 4 — /pattern-notes/:symbol/narrate (tóm tắt 3 câu, Smart Note cổ điển) trước đây trả nguyên câu AI: không kiểm số,
// không lọc cụm cấm. Nay dùng chung vetSentences với /explain. Nguồn kiểm số = 6 mô hình đưa vào lời nhắc (noteFacts)
// + dữ kiện giao diện đã làm sạch (sanitizeClientFacts). Hành vi khác giữ như cũ: bộ đệm 6 giờ, 1 lượt mới / 20 giây / tài khoản.
export const NARRATE_TTL_MS = 6 * 3600_000;
export const NARRATE_USER_GAP_MS = 20_000;
export const NARRATE_LABEL = "AI tóm tắt từ số đã tính · Mô tả, chưa kiểm định";
export const NARRATE_MODELS = 6;

export const narrateSource = (models, clientFacts) => [...auditSource((models ?? []).slice(0, NARRATE_MODELS)), { facts: clientFacts ?? [] }];

export function createNarrateState() { return { cache: new Map(), last: new Map() }; }

/** `call()` -> { json, modelUsed }. Trả { status, body }. */
export async function narrateNotes({ state, symbol, notes, clientFacts, userId, call, now = Date.now() }) {
  const key = `${symbol}:${notes.dataAsOf}${levelsOn() ? ":l2" : ""}${strictOn() ? ":s1" : ""}:${JSON.stringify(clientFacts)}`; // T-237 F1: lời nhắc đổi theo cờ
  const hit = state.cache.get(key);
  if (hit && now - hit.at < NARRATE_TTL_MS) return { status: 200, body: { ...hit.data, cached: true } };
  if (now - (state.last.get(userId) ?? -Infinity) < NARRATE_USER_GAP_MS) return { status: 429, body: { error: "Vừa tóm tắt — thử lại sau 20 giây." } };
  state.last.set(userId, now);
  let out;
  try { out = await call(); } catch (e) { return { status: 502, body: { error: `AI chưa trả lời được (${String(e?.message ?? e).slice(0, 120)}).` } }; }
  const raw = Array.isArray(out?.json?.cau) ? out.json.cau : [];
  if (!raw.some((x) => typeof x === "string" && x.trim())) return { status: 502, body: { error: "AI trả lời không đúng dạng." } };
  const { kept, dropped } = vetSentences(raw.slice(0, 3), narrateSource(notes.models, clientFacts), symbol);
  if (!kept.length) return { status: 502, body: { error: "AI trả lời không qua kiểm tra (số không khớp dữ kiện hoặc có cụm cấm).", dropped } };
  const data = { symbol, sentences: kept.map((x) => x.slice(0, 400)), dropped, model: out?.modelUsed ?? null, dataAsOf: notes.dataAsOf, at: new Date(now).toISOString(), label: NARRATE_LABEL };
  if (state.cache.size > 300) state.cache.clear();
  state.cache.set(key, { at: now, data });
  return { status: 200, body: data };
}
