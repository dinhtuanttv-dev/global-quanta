// Bộ não AI Thần đèn — bậc D (T-103, FEATURE_BRAIN_ASSIST, kế hoạch "AI chuyên biệt trong Obsidian" giai đoạn 1).
// Chỉ cho tài khoản trong BRAIN_DOCS_OWNERS. Vòng công cụ có sẵn: Gemini (runChatGemini) trước, Claude (runChat) khi Gemini lỗi,
// quá tải, quá giờ, hoặc mọi câu bị bước kiểm bỏ hết. Thứ tự đổi được bằng BRAIN_ASSIST_PROVIDERS. Cả hai hỏng → null (Điều phối lùi về C / B).
// Chống bịa (R25/R26/R17): mỗi kết quả công cụ / đoạn ghi chú có số nguồn src; câu không trỏ [n] tới nguồn có thật, câu có số không truy được
// về chính các nguồn nó trỏ tới, câu chứa từ cấm → bỏ. Câu còn lại đánh số lại [1..k] theo danh sách sources trả về.
// BRAIN_GEMINI_PAID tắt (mặc định): Gemini không thấy nguồn riêng (60-Tai-lieu, 80-Thu-hoach, 85-Kien-thuc); câu hỏi cần sách / tài liệu /
// nhật ký đi thẳng Claude. Không lưu câu hỏi; sổ QA-r1 chỉ đếm (kèm model đã trả lời).
import { auditNumbers } from "../catalystChat/numberAudit.js";
import { auditV2, flattenFacts } from "./evidenceV2.js";
import { runChat } from "../catalystChat/chatEngine.js";
import { runChatGemini } from "../catalystChat/geminiEngine.js";
import { hasBanned } from "../genie/askRouter.js";
import { createBudget } from "./budget.js";
import { fold } from "./librarian.js";
import { ASSISTANT_NO_DATA, buildAssistantSystem } from "./assistantPrompt.js";
import { routeTabOf } from "./assistantRouteTools.js";
import { selectTools } from "./assistantSelect.js";
import { MEMORY_GUIDELINE } from "./assistantMemory.js";

// T-114: hạn Gemini 15 → 25 giây (đo eval 21/12: 14/20 câu hết đúng 15 giây khi mô hình Gemini 3 suy nghĩ mức mặc định qua 3–5 lượt gọi công cụ);
// mỗi lượt gửi Gemini tối đa geminiRequestMs (một lượt treo thì chuyển mô hình kế tiếp còn kịp giờ); suy nghĩ mức "low" (Gemini 3).
export const ASSIST = Object.freeze({ geminiDeadlineMs: 25_000, geminiRequestMs: 12_000, geminiThinking: "low", claudeDeadlineMs: 30_000, maxRounds: 4, maxChars: 1200, maxSources: 12, daily: 60 });
// T-121 FEATURE_BRAIN_ASSIST_FIRST: AI trả lời trước (bộ lọc từ khoá chỉ còn dự phòng) — nhiều vòng công cụ hơn, câu trả lời dài hơn, hạn giờ dài hơn.
export const ASSIST_FIRST = Object.freeze({ maxRounds: 8, maxChars: 3000, geminiDeadlineMs: 45_000, claudeDeadlineMs: 50_000 });
const THINKING = new Set(["minimal", "low", "medium", "high"]);
export const ASSIST_PROVIDERS = Object.freeze(["gemini", "claude"]);
export { ASSISTANT_NO_DATA };

/** Câu hỏi cần nguồn riêng (sách, tài liệu tải lên, thẻ kiến thức, nhật ký lệnh) — đã bỏ dấu. */
export const PRIVATE_Q = /\b(sach|tai lieu|bao cao tai len|the kien thuc|kien thuc tu|nhat ky|lenh cua toi|lenh toi|trang \d+)\b/;

const ON = /^(1|true|on|yes)$/i;
/** Cấu hình bậc D từ biến môi trường (không đọc khoá). */
export function assistFromEnv(env = process.env) {
  const names = String(env.BRAIN_ASSIST_PROVIDERS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter((s) => ASSIST_PROVIDERS.includes(s));
  const n = Number(env.BRAIN_ASSIST_DAILY);
  const ms = Number(env.BRAIN_ASSIST_GEMINI_MS);
  const th = String(env.BRAIN_ASSIST_GEMINI_THINKING ?? "").trim().toLowerCase();
  return {
    providers: names.length ? [...new Set(names)] : [...ASSIST_PROVIDERS],
    paid: ON.test(String(env.BRAIN_GEMINI_PAID ?? "").trim()),
    daily: Number.isSafeInteger(n) && n >= 0 ? n : ASSIST.daily,
    // BRAIN_ASSIST_GEMINI_MS: hạn cả vòng Gemini (5–60 giây). BRAIN_ASSIST_GEMINI_THINKING: minimal|low|medium|high, "model" = không gửi (mức mặc định của mô hình).
    geminiMs: Number.isSafeInteger(ms) && ms >= 5_000 && ms <= 60_000 ? ms : null,
    thinking: th === "model" ? null : THINKING.has(th) ? th : ASSIST.geminiThinking,
  };
}

/** Tab mở được của một công cụ (nguồn loại "dữ liệu tab"). */
export function tabOfTool(name) {
  const rt = routeTabOf(name); // T-118: công cụ của sổ đường dữ liệu mang sẵn tab
  if (rt) return rt;
  if (/^elite_/.test(name)) return { tab: "quyet-dinh", labelVi: "Quyết định" };
  if (/^journal_/.test(name)) return { tab: "quyet-dinh", labelVi: "Nhật ký" };
  if (/^ws_commodit/.test(name) || /^world_/.test(name)) return { tab: "ket-noi-the-gioi", labelVi: "Thế giới" };
  if (/^ws_/.test(name)) return { tab: "phan-tich-nganh", labelVi: "Ngành" };
  if (/^(macro_|catalyst_)/.test(name)) return { tab: "phan-tich-vi-mo", labelVi: "Vĩ mô" };
  if (name === "market_overview") return { tab: "tong-quan", labelVi: "Tổng quan" };
  if (/^ta_/.test(name)) return { tab: "phan-tich-ky-thuat", labelVi: "Kỹ thuật" };
  if (/^fund_/.test(name)) return { tab: "phan-tich-co-ban", labelVi: "Cơ bản" };
  return { tab: null, labelVi: "Dữ liệu" };
}

const ddmm = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(String(iso ?? "")) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : null);
/** Trang của một mục: "Trang 41" (thẻ 60-Tai-lieu) hoặc "… (trang 41)" / "… (trang 41–43)" (thẻ kiến thức 85-Kien-thuc) → 41. */
export const pageOf = (heading) => { const m = /(?:^|\()\s*[Tt]rang (\d+)/.exec(String(heading ?? "")); return m ? Number(m[1]) : null; };
const stable = (v) => JSON.stringify(v ?? {}, Object.keys(v ?? {}).sort());

/** Sổ nguồn của một lượt trả lời: mỗi đoạn ghi chú / kết quả công cụ một số src (trùng thì dùng lại). */
export function createSourceBook({ evidence = false } = {}) {
  const list = [], byKey = new Map();
  const add = (key, entry) => {
    if (byKey.has(key)) return byKey.get(key);
    const n = list.length + 1;
    list.push({ n, ...entry });
    byKey.set(key, n);
    return n;
  };
  return {
    note(h) {
      return add(`note:${h.path}#${h.heading}`, {
        kind: "note", id: `brain:${h.path}`, path: h.path, heading: h.heading ?? null, page: pageOf(h.heading), evidence: h.evidence ?? null, asOf: h.asOf ?? null,
        labelVi: `${h.type === "tai-lieu" || h.type === "kien-thuc" ? "" : "Ghi chú "}${h.title}${pageOf(h.heading) ? `, trang ${pageOf(h.heading)}` : h.heading && h.heading !== "Tổng quan" ? ` › ${h.heading}` : ""}`,
        numbers: [h.title, h.heading, h.asOf, h.text].filter(Boolean),
      });
    },
    tab(name, input, r) {
      const t = tabOfTool(name);
      const asOf = r?.data?.asOf ?? r?.data?.date ?? r?.data?.latestSession ?? null;
      return add(`tool:${name}:${stable(input)}`, { kind: "tab", id: `tool:${name}`, tool: name, tab: t.tab, asOf: typeof asOf === "string" ? asOf : null, labelVi: `Tab ${t.labelVi} · ${name}`, numbers: [r?.data ?? null, r?.notice ?? null], ...(evidence ? { facts: flattenFacts(r?.data) } : {}) });
    },
    get: (n) => list[n - 1] ?? null,
    size: () => list.length,
    /** Lượt này có gọi công cụ Nhật ký không (kể cả khi câu trả lời không trích nó). */
    usedJournal: () => list.some((e) => /^journal_/.test(String(e.tool ?? ""))),
  };
}

/** Bọc execTool: gắn src vào từng kết quả (brain_search / note_read: từng đoạn). */
export function sourcedExec(exec, book) {
  return async (name, input) => {
    const r = await exec(name, input);
    if (!r?.ok) return r;
    if (Array.isArray(r.data?.hits)) return { ...r, data: { ...r.data, hits: r.data.hits.map((h) => ({ ...h, src: book.note(h) })) } };
    return { ...r, src: book.tab(name, input, r) };
  };
}

const MARK = /\[(\d{1,2})\]/g;
/**
 * T-114: chuẩn hoá cách mô hình ghi số nguồn về dạng [n][m]: "[1, 3]", "[1;3]", "[src 3]", "[nguồn: 2]", "[Nguồn 2, 4]".
 * Trước đây các dạng này không khớp [n] nên cả câu bị bỏ "không nguồn" (Gemini hay gộp nhiều nguồn trong một ngoặc).
 */
export function normalizeMarks(text) {
  return String(text ?? "").replace(/\[\s*(?:(?:src|nguồn|nguon|source)\s*:?\s*)?(\d{1,2}(?:\s*[,;]\s*(?:(?:src|nguồn|nguon)\s*:?\s*)?\d{1,2})*)\s*\]/giu,
    (_, list) => list.split(/[,;]/).map((x) => `[${x.replace(/\D/g, "")}]`).join(""));
}
/** Tách câu: theo dòng, rồi theo dấu kết câu; bỏ gạch đầu dòng / số thứ tự. */
export function sentencesOf(text) {
  return String(text ?? "").split(/\n+/).flatMap((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").split(/(?<=[.!?…](?:\s*\[\d{1,2}\])*)\s+(?=[A-ZÀ-Ỵ0-9"“(])/u))
    .map((s) => s.trim()).filter((s) => s && !/^#+\s*$/.test(s));
}

/**
 * Kiểm câu trả lời theo sổ nguồn. → { sentences:[{text, refs}], dropped:[{text, why}], mismatch, noData, sourcesUsed }.
 * noData: mô hình nói đúng câu "chưa có dữ liệu" (hoặc không có câu nào khác).
 */
export function verifyAnswer(text, book, question = "", { evidenceV2 = false } = {}) {
  const kept = [], dropped = [];
  let mismatch = 0, noData = false;
  for (const s of sentencesOf(normalizeMarks(text))) {
    const body = s.replace(MARK, "").replace(/\s+([.,;:!?…])/g, "$1").replace(/\s{2,}/g, " ").trim();
    if (!body) continue;
    if (fold(body).includes(fold(ASSISTANT_NO_DATA).replace(/\.$/, ""))) { noData = true; continue; }
    const refs = [...new Set([...s.matchAll(MARK)].map((m) => Number(m[1])))].filter((n) => book.get(n));
    if (!refs.length) { dropped.push({ text: body, why: "không nguồn" }); continue; }
    if (hasBanned(body)) { dropped.push({ text: body, why: "từ cấm" }); continue; }
    // T-187: nguồn toàn dạng tab (có facts) → kiểm từng số theo trường / dấu / thang / mã / ngày; có nguồn ghi chú → bộ cũ.
    const entries = refs.map((n) => book.get(n));
    const bad = evidenceV2 && entries.every((e) => Array.isArray(e.facts))
      ? auditV2(body, entries.flatMap((e) => e.facts), { question }).map((b) => b.raw)
      : auditNumbers(body, entries.map((e) => e.numbers), question);
    if (bad.length) { mismatch++; dropped.push({ text: body, why: `số lệch: ${bad.join(", ")}` }); continue; }
    kept.push({ text: body, refs });
  }
  return { sentences: kept, dropped, mismatch, noData: noData && !kept.length };
}

/** Ghép câu đã kiểm, đánh số lại nguồn [1..k], cắt ≤ maxChars ở ranh giới câu. */
export function composeD(v, book, { maxChars = ASSIST.maxChars, maxSources = ASSIST.maxSources } = {}, { evidenceV2 = false } = {}) {
  if (evidenceV2) return composeDV2(v, book, { maxChars, maxSources });
  const renum = new Map(), sources = [];
  const parts = [];
  let used = 0;
  for (const s of v.sentences) {
    const refs = s.refs.filter((n) => renum.has(n) || renum.size < maxSources);
    if (!refs.length) continue;
    for (const n of refs) if (!renum.has(n)) { renum.set(n, renum.size + 1); const { numbers, facts, n: _old, ...src } = book.get(n); sources.push({ ...src, n: renum.get(n) }); }
    const marks = refs.map((n) => `[${renum.get(n)}]`).join("");
    const end = /[.!?…]$/.exec(s.text)?.[0] ?? ".";
    const line = `${s.text.replace(/[.!?…]+$/, "")} ${marks}${end}`;
    if (parts.length && used + line.length + 1 > maxChars) break;
    parts.push(line); used += line.length + 1;
  }
  if (!parts.length) return null;
  // T-122: câu trả lời dài (chế độ AI trước) giữ mỗi câu một dòng để giao diện hiện kết luận + danh sách; mặc định nối bằng dấu cách như cũ.
  const sep = maxChars > ASSIST.maxChars ? "\n" : " ";
  const note = v.dropped.length ? `${sep === "\n" ? "\n" : " "}(Đã bỏ ${v.dropped.length} câu không kiểm được.)` : "";
  const text = `${parts.join(sep)}${note}`;
  return hasBanned(text) ? null : { text, sources };
}

/**
 * T-187: như composeD nhưng (1) KHÔNG cắt bớt nguồn của câu đã kiểm: câu cần thêm nguồn vượt trần thì bỏ cả câu (tính vào "đã bỏ"),
 * (2) quyết định độ dài TRƯỚC khi ghi nguồn nên không còn nguồn mồ côi không câu nào dùng.
 */
function composeDV2(v, book, { maxChars, maxSources }) {
  const renum = new Map(), sources = [], parts = [];
  let used = 0, skipped = 0, full = false;
  for (const s of v.sentences) {
    if (full) { skipped++; continue; }
    const fresh = s.refs.filter((n) => !renum.has(n));
    if (renum.size + fresh.length > maxSources) { skipped++; continue; }
    const next = new Map(renum);
    for (const n of fresh) next.set(n, next.size + 1);
    const marks = s.refs.map((n) => `[${next.get(n)}]`).join("");
    const end = /[.!?…]$/.exec(s.text)?.[0] ?? ".";
    const line = `${s.text.replace(/[.!?…]+$/, "")} ${marks}${end}`;
    if (parts.length && used + line.length + 1 > maxChars) { full = true; skipped++; continue; }
    for (const n of fresh) { renum.set(n, renum.size + 1); const { numbers, facts, n: _old, ...src } = book.get(n); sources.push({ ...src, n: renum.get(n) }); }
    parts.push(line); used += line.length + 1;
  }
  if (!parts.length) return null;
  const sep = maxChars > ASSIST.maxChars ? "\n" : " ";
  const dropped = v.dropped.length + skipped;
  const note = dropped ? `${sep === "\n" ? "\n" : " "}(Đã bỏ ${dropped} câu không kiểm được.)` : "";
  const text = `${parts.join(sep)}${note}`;
  return hasBanned(text) ? null : { text, sources };
}

/** Lý do lỗi gọn (không chứa khoá) để quyết định chuyển nhà cung cấp và ghi sổ. */
export function failReasonD(e) {
  const m = String(e?.message ?? e ?? "");
  if (e?.reason) return e.reason;
  // Hết tín dụng / khoá sai: tách khỏi "error" để /api/genie/health cho thấy ngay vì sao Claude không trả lời (400 "credit balance is too low").
  if (e?.status === 402 || /credit balance is too low|insufficient[_ ](?:credits|quota)|billing hard limit|purchase credits/i.test(m)) return "billing";
  if (e?.status === 401 || e?.status === 403 || /invalid x-api-key|authentication_error|permission_error/i.test(m)) return "auth";
  if (/\b429\b|quota|resource.?exhausted|rate/i.test(m) || e?.status === 429) return "quota";
  if (/\b503\b|overloaded|high demand|unavailable/i.test(m) || e?.status === 503 || e?.status === 529) return "overloaded";
  if (/timeout|timed out|aborted/i.test(m)) return "timeout";
  return "error";
}

/** Đếm lý do bỏ câu ("không nguồn", "số lệch", "từ cấm") — không giữ chữ của câu. */
const whyCounts = (dropped) => dropped.reduce((m, d) => { const k = String(d.why).split(":")[0]; m[k] = (m[k] ?? 0) + 1; return m; }, {});

const withDeadline = (p, ms, ac) => {
  let timer;
  return Promise.race([p, new Promise((_, rej) => { timer = setTimeout(() => { ac.abort(); rej(Object.assign(new Error("quá giờ"), { reason: "timeout" })); }, ms); })]).finally(() => clearTimeout(timer));
};

/**
 * deps:
 *   enabled(): công tắc FEATURE_BRAIN_ASSIST; owners(): danh sách userId (BRAIN_DOCS_OWNERS);
 *   tools: createAssistantTools(...) — build({ privateOk }); geminiModel(): phiên Gemini có dự phòng (null nếu chưa có khoá);
 *   claudeApi(): client messages của Anthropic (null nếu chưa có khoá); budget, auditor; config = assistFromEnv().
 */
export function createAssistantTier({ enabled = () => false, owners = () => [], tools, geminiModel = async () => null, claudeApi = async () => null,
  hasGemini = () => false, hasClaude = () => false, config = assistFromEnv(), budget = null, auditor = null, now = Date.now, log = console, rules = ASSIST,
  todayVn = () => new Date(now() + 7 * 3_600_000).toISOString().slice(0, 10), harvest = null, select = () => false, memory = null, first = () => false, evidence = () => false }) {
  const gate = budget ?? createBudget({ limits: { perUser: config.daily, global: config.daily }, now });
  const has = { gemini: hasGemini, claude: hasClaude };
  const isOwner = (u) => Boolean(u) && owners().includes(u);
  const on = () => { try { return enabled() === true; } catch { return false; } };

  /** Thứ tự nhà cung cấp cho câu này (bỏ nhà chưa có khoá; Gemini chưa trả phí + câu cần nguồn riêng → bỏ Gemini). */
  function order(question) {
    const priv = PRIVATE_Q.test(fold(question));
    return config.providers.filter((p) => has[p]?.() && !(p === "gemini" && !config.paid && priv));
  }

  const evOn = () => { try { return evidence() === true; } catch { return false; } };
  const firstOn = () => { try { return first() === true; } catch { return false; } };
  /** Luật của lượt này: chế độ AI trước (T-121) nâng số vòng, độ dài và hạn giờ. */
  const rulesNow = () => (firstOn() ? { ...rules, ...ASSIST_FIRST } : rules);
  async function attempt(provider, question, journal = null, trace = {}, authorization = null, tickers = [], history = [], R = rules, userId = null) {
    const privateOk = provider === "claude" || config.paid;
    const kit = await tools.build({ privateOk, ...(journal ? { journal } : {}), ...(authorization ? { authorization } : {}), ...(userId ? { userId } : {}) }); // T-133: sổ tay cần biết người hỏi
    const book = createSourceBook({ evidence: evOn() });
    let model = null;
    const t0 = now();
    trace.tools = []; trace.rounds = 0;
    // T-119 FEATURE_BRAIN_ASSIST_SELECT: chỉ gửi 10–15 công cụ liên quan (tắt = gửi đủ như trước). exec giữ nguyên bộ đầy đủ.
    let selOn = false;
    try { selOn = select() === true; } catch { selOn = false; }
    const sel = selOn ? selectTools(question, kit.tools, { tickers }) : null;
    if (sel?.trimmed) trace.offered = sel.picked.length;
    const emit = (e) => {
      if (e?.type === "done") { model = e.model ?? model; trace.rounds = e.rounds ?? trace.rounds; }
      if (e?.type === "tool_call") trace.tools.push(`${e.name}@${Math.round((now() - t0) / 100) / 10}s`);
    };
    const ac = new AbortController();
    // T-120: lịch sử hội thoại (đã kiểm, bỏ số nguồn) đứng trước câu hỏi; lời dặn nói rõ số liệu phải lấy lại trong lượt này.
    const options = { messages: [...history, { role: "user", content: String(question).slice(0, 600) }],
      system: buildAssistantSystem({ todayVn: todayVn(), privateOk, long: R.maxChars > ASSIST.maxChars, groupGuidelines: [...kit.guidelines, ...(history.length ? [MEMORY_GUIDELINE] : [])] }),
      tools: sel ? sel.tools : kit.tools, execTool: sourcedExec(kit.exec, book), emit, signal: ac.signal, maxRounds: R.maxRounds };
    const run = provider === "gemini"
      ? (async () => { const m = await geminiModel(); if (!m) throw Object.assign(new Error("chưa có khoá"), { reason: "no-key" }); return runChatGemini({ ...options, model: m }); })()
      : (async () => { const api = await claudeApi(); if (!api) throw Object.assign(new Error("chưa có khoá"), { reason: "no-key" }); return runChat({ ...options, api }); })();
    const out = await withDeadline(run, provider === "gemini" ? config.geminiMs ?? R.geminiDeadlineMs : R.claudeDeadlineMs, ac);
    const v = verifyAnswer(out.text, book, question, { evidenceV2: evOn() });
    return { v, book, evidenceV2: evOn(), model: model ?? provider };
  }

  /** Bậc D chạy được cho người hỏi này không (công tắc + chủ dự án + có ít nhất một nhà cung cấp). */
  const available = (userId) => on() && isOwner(userId) && config.providers.some((p) => has[p]?.());
  return {
    available,
    /** T-121: chế độ AI trả lời trước đang bật (điều phối thử bậc D trước bậc A). */
    first: firstOn,
    /** T-120: cuộc hỏi này đã có lượt trước (câu tiếp nối → điều phối thử bậc D trước). */
    hasHistory(userId, conversationId) { try { return available(userId) && (memory?.history?.(userId, conversationId)?.length ?? 0) > 0; } catch { return false; } },
    /** → { text, sources, model, provider, dropped, noData } hoặc null (lùi bậc). */
    async run({ question, userId, journalToken = null, authorization = null, tickers = [], conversationId = null, long = false }) {
      if (!available(userId)) return null;
      let history = [];
      try { history = memory?.history?.(userId, conversationId) ?? []; } catch { history = []; }
      const R = long ? { ...rules, ...ASSIST_FIRST } : rulesNow(); // T-124: bản tin theo lịch luôn dùng luật dài
      const keep = (text) => { try { memory?.remember?.(userId, conversationId, question, text); } catch { /* nhớ hội thoại không được làm hỏng câu trả lời */ } };
      const providers = order(question);
      if (!providers.length) return null;
      const t0 = now();
      const g = gate.take(userId);
      if (!g.ok) { auditor?.d?.({ ok: false, reason: g.reason }); return null; }
      for (let i = 0; i < providers.length; i++) {
        const provider = providers[i];
        let r;
        // trace (T-114): tên công cụ + giây gọi, số lượt — chỉ để bộ đánh giá in lý do; sổ QA-r1 bỏ qua trường này. Không chứa câu hỏi.
        const trace = {};
        try { r = await attempt(provider, question, journalToken && userId ? { userId, token: journalToken } : null, trace, authorization, Array.isArray(tickers) ? tickers : [], history, R, userId); }
        catch (e) {
          const reason = failReasonD(e);
          auditor?.d?.({ ok: false, reason: `${provider}-${reason}`, provider, ms: now() - t0, trace });
          log.warn?.(`[brain] bậc D ${provider} lỗi (${reason})${i < providers.length - 1 ? ` -> ${providers[i + 1]}` : ""}`);
          continue;
        }
        if (r.v.noData && !r.v.dropped.length) {
          auditor?.d?.({ ok: true, provider, model: r.model, sources: 0, noData: true, ms: now() - t0, trace });
          keep(ASSISTANT_NO_DATA);
          return { text: ASSISTANT_NO_DATA, sources: [], model: r.model, provider, dropped: 0, noData: true };
        }
        const out = composeD(r.v, r.book, R, { evidenceV2: r.evidenceV2 === true });
        if (!out) {
          auditor?.d?.({ ok: false, reason: `${provider}-all-dropped`, provider, dropped: r.v.dropped.length, mismatch: r.v.mismatch, ms: now() - t0, trace: { ...trace, why: whyCounts(r.v.dropped) } });
          continue;
        }
        auditor?.d?.({ ok: true, provider, model: r.model, sources: out.sources.length, dropped: r.v.dropped.length, mismatch: r.v.mismatch, ms: now() - t0, trace: { ...trace, why: whyCounts(r.v.dropped) } });
        const res = { ...out, model: r.model, provider, dropped: r.v.dropped.length, noData: false, ...(r.book.usedJournal() ? { usedJournal: true } : {}), ...(history.length ? { turns: history.length / 2 + 1 } : {}) };
        keep(res.text);
        // T-109: Thu hoạch bật → Gateway giữ bản đã kiểm để chủ dự án bấm lưu (không tin chữ gửi lên từ trình duyệt).
        let answerId = null;
        try { answerId = harvest?.remember?.({ userId, question, answer: res }) ?? null; } catch { answerId = null; }
        return answerId ? { ...res, answerId } : res;
      }
      return null;
    },
    status() {
      return { enabled: on(), ...(firstOn() ? { first: true } : {}), providers: config.providers.filter((p) => has[p]?.()), order: config.providers, geminiPaid: config.paid, owners: owners().length, budget: gate.status() };
    },
  };
}

/** Nguồn bậc D → nhãn ngắn kèm ngày (dùng cho giao diện cũ chỉ đọc labelVi). */
export const sourceLabel = (s) => `${s.labelVi}${ddmm(s.asOf) ? ` (${ddmm(s.asOf)})` : ""}`;
