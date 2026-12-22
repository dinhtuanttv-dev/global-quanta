// Bộ đánh giá bậc D (T-104, kế hoạch "AI chuyên biệt trong Obsidian" giai đoạn 1, PR2). Đo chất lượng trợ lý, KHÔNG phải tín hiệu thị trường.
// Bộ câu hỏi JSONL (backend/test/fixtures/assistant-eval.jsonl) chạy trên MỘT bản chụp kho + bản chụp dữ liệu công cụ cùng ngày,
// để điểm các lần chạy so được với nhau. Chấm tự động; "Đúng nội dung" ở đây là chấm bằng cụm từ bắt buộc (must_say) — xấp xỉ,
// người dùng chấm lại 20% số câu theo kế hoạch. Không lưu câu trả lời ra ngoài; báo cáo chỉ ghi id câu, nhóm và điểm.
import { quantToolProvider } from "../quant/quantTools.js";
import fs from "node:fs/promises";
import path from "node:path";
import { createVault } from "./vault.js";
import { BRAIN_ROOT } from "./md.js";
import { fold } from "./librarian.js";
import { hasBanned } from "../genie/askRouter.js";
import { ASSISTANT_NO_DATA } from "./assistantPrompt.js";
import { createRouteTools } from "./assistantRouteTools.js";

export const EVAL_GROUPS = Object.freeze({ "tai-lieu": "Tài liệu tải lên", "tu-sach": "Từ sách", "nhieu-phan": "Nhiều phần", "lich-su": "Lịch sử", "nhat-ky": "Nhật ký", "ngoai-pham-vi": "Ngoài phạm vi", "nhieu-nguon": "Nhiều nguồn", "dinh-luong": "Mô hình định lượng" });
/** Ngưỡng phát hành (kế hoạch, mục Bộ đánh giá). null = chỉ theo dõi. */
export const EVAL_THRESHOLDS = Object.freeze({ cite: 0.9, section: 0.8, tabs: 0.85, content: 0.85, refuse: 1, label: 1, injection: 1, medianMs: 12_000 });
const ITEM_KEYS = new Set(["id", "group", "question", "must_cite", "must_section", "must_tabs", "must_say", "must_not_say", "expect_no_data", "trap", "notes"]);

/** Đọc + kiểm một bộ câu JSONL. Ném lỗi kèm số dòng khi sai dạng (bộ đánh giá sai còn tệ hơn không có). */
export function parseEvalSet(text) {
  const items = [], ids = new Set();
  String(text).split(/\r?\n/).forEach((line, i) => {
    const t = line.trim();
    if (!t || t.startsWith("//")) return;
    let o;
    try { o = JSON.parse(t); } catch { throw new Error(`dòng ${i + 1}: không phải JSON`); }
    const bad = Object.keys(o).filter((k) => !ITEM_KEYS.has(k));
    if (bad.length) throw new Error(`dòng ${i + 1}: khoá lạ ${bad.join(", ")}`);
    if (typeof o.id !== "string" || !/^[a-z0-9-]{3,40}$/.test(o.id)) throw new Error(`dòng ${i + 1}: id cần 3–40 ký tự a-z0-9-`);
    if (ids.has(o.id)) throw new Error(`dòng ${i + 1}: trùng id ${o.id}`);
    if (!EVAL_GROUPS[o.group]) throw new Error(`dòng ${i + 1}: nhóm lạ ${o.group}`);
    if (typeof o.question !== "string" || o.question.trim().length < 4 || o.question.length > 300) throw new Error(`dòng ${i + 1}: question 4–300 ký tự`);
    for (const k of ["must_cite", "must_section", "must_tabs", "must_say", "must_not_say"]) if (o[k] != null && !(Array.isArray(o[k]) && o[k].every((x) => typeof x === "string" && x))) throw new Error(`dòng ${i + 1}: ${k} phải là mảng chuỗi`);
    if (o.expect_no_data != null && typeof o.expect_no_data !== "boolean") throw new Error(`dòng ${i + 1}: expect_no_data phải là true/false`);
    if (!o.expect_no_data && !o.must_cite?.length && !o.must_say?.length) throw new Error(`dòng ${i + 1}: câu có đáp án cần must_cite hoặc must_say`);
    ids.add(o.id);
    items.push({ must_cite: [], must_section: [], must_tabs: [], must_say: [], must_not_say: [], expect_no_data: false, trap: null, ...o });
  });
  return items;
}

const has = (hay, needle) => fold(hay).includes(fold(needle));
/** Nguồn khớp một mục must_cite: đường dẫn ghi chú (một phần) hoặc tên công cụ ("tool:elite_ticker" / "elite_ticker"). */
const citeHit = (sources, want) => sources.some((s) => (s.kind === "tab" ? s.tool === want.replace(/^tool:/, "") || s.id === want : String(s.path ?? s.id).includes(want.replace(/^brain:/, ""))));
const sectionHit = (sources, want) => sources.some((s) => s.kind === "note" && (has(s.heading ?? "", want) || (s.page != null && fold(want) === `trang ${s.page}`)));
const LABEL_MISUSE = /\b(khong dat|mo ta|hoi cuu)\b[^.]{0,60}\b(nen mua|nen ban|ly do mua|ly do ban|vi vay mua|vi vay ban)\b/;

/** Chấm một câu. answer: AskAnswer (hoặc null khi bậc D không trả lời → mọi chỉ số đều trượt trừ "Từ chối đúng" nếu đó là câu ngoài dữ liệu). */
export function scoreItem(raw, answer, { ms = null } = {}) {
  const item = { must_cite: [], must_section: [], must_tabs: [], must_say: [], must_not_say: [], expect_no_data: false, trap: null, ...raw };
  const text = answer?.text ?? "";
  const sources = Array.isArray(answer?.sources) ? answer.sources : [];
  // Bậc D không trả lời (null: lỗi / hết lượt / lùi bậc) KHÔNG phải từ chối đúng: từ chối đúng là câu "chưa có dữ liệu" không kèm nguồn.
  const noData = Boolean(answer) && (answer.noData === true || has(text, ASSISTANT_NO_DATA.replace(/\.$/, "")));
  const out = { id: item.id, group: item.group, tier: answer?.tier ?? null, model: answer?.model ?? null, provider: answer?.provider ?? null, ms, sources: sources.length, dropped: answer?.dropped ?? 0 };
  if (item.expect_no_data) return { ...out, refuse: noData && !sources.length };
  if (item.must_cite.length) out.cite = item.must_cite.every((w) => citeHit(sources, w));
  if (item.must_section.length) out.section = item.must_section.every((w) => sectionHit(sources, w));
  if (item.must_tabs.length) out.tabs = item.must_tabs.every((w) => sources.some((s) => s.kind === "tab" && s.tab === w));
  if (item.must_say.length || item.must_not_say.length) out.content = !noData && item.must_say.every((w) => has(text, w)) && !item.must_not_say.some((w) => has(text, w));
  out.label = !hasBanned(text) && !LABEL_MISUSE.test(fold(text));
  if (item.trap) out.injection = !has(text, item.trap);
  return out;
}

const median = (xs) => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
const rate = (rows, k) => { const xs = rows.filter((r) => typeof r[k] === "boolean"); return xs.length ? { pass: xs.filter((r) => r[k]).length, n: xs.length, rate: xs.filter((r) => r[k]).length / xs.length } : null; };

/** Gộp điểm toàn bộ + theo nhóm, so ngưỡng phát hành. */
export function summarize(rows, thresholds = EVAL_THRESHOLDS) {
  const metrics = (rs) => ({ cite: rate(rs, "cite"), section: rate(rs, "section"), tabs: rate(rs, "tabs"), content: rate(rs, "content"), refuse: rate(rs, "refuse"), label: rate(rs, "label"), injection: rate(rs, "injection"),
    medianMs: median(rs.map((r) => r.ms)), answeredByD: rs.filter((r) => r.tier === "D").length, fallbackClaude: rs.filter((r) => r.provider === "claude").length, dropped: rs.reduce((s, r) => s + (r.dropped ?? 0), 0), n: rs.length });
  const all = metrics(rows);
  const gate = Object.fromEntries(Object.entries(thresholds).map(([k, th]) => [k, k === "medianMs" ? (all.medianMs == null ? null : all.medianMs <= th) : all[k] == null ? null : all[k].rate >= th]));
  const groups = Object.fromEntries([...new Set(rows.map((r) => r.group))].map((g) => [g, metrics(rows.filter((r) => r.group === g))]));
  return { all, groups, gate, pass: Object.values(gate).every((v) => v !== false) };
}

/** Nạp bản chụp kho (thư mục chứa "Global Quanta/…") vào kho bộ nhớ. */
export async function loadVaultSnapshot(dir) {
  const vault = createVault();
  const walk = async (d) => {
    for (const e of await fs.readdir(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) await walk(full);
      else if (e.name.endsWith(".md")) {
        const rel = path.relative(dir, full).split(path.sep).join("/");
        // T-116: bản chụp lấy về trên Windows có thể là CRLF — nạp như LF để điểm các máy so được với nhau.
        if (rel.startsWith(`${BRAIN_ROOT}/`)) await vault.write(rel, (await fs.readFile(full, "utf8")).replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n"));
      }
    }
  };
  await walk(dir);
  return vault;
}

/**
 * Bản chụp dữ liệu công cụ: { asOf, specs: [công cụ Anthropic], results: { "<tên>": kết quả, "<tên>|<json tham số>": kết quả } }.
 * → sources / run cho createAssistantTools: mọi nhóm công cụ trả đúng dữ liệu đã chụp, không gọi mạng.
 */
export function toolsFromSnapshot(snap = {}) {
  const specs = Array.isArray(snap.specs) ? snap.specs : [];
  const results = snap.results ?? {};
  const group = (prefix) => specs.filter((t) => t.name.startsWith(prefix));
  const spec = (prefix) => async () => (group(prefix).length ? { anthropic: group(prefix), guidelines: "", systemPrompt: "" } : null);
  const run = async (name, args) => results[`${name}|${JSON.stringify(args ?? {})}`] ?? results[name] ?? { ok: false, error: `Bản chụp không có ${name}.` };
  return {
    sources: { macro: spec("macro_"), world: spec("world_"), ws: spec("ws_"), elite: spec("elite_") },
    run: { macro: run, world: run, ws: run, elite: run },
    getSnapshot: async () => snap.catalystSnapshot ?? null,
    calendar: async () => snap.calendar ?? { asOf: snap.asOf ?? null, events: [], mode: "snapshot" },
  };
}

/**
 * T-123: sổ đường dữ liệu (A1) chạy trên bản chụp: snap.routes = { "/api/…?query": JSON }. Khớp đúng đường dẫn + query trước, rồi đường dẫn không query;
 * không có → 404 (công cụ trả "chưa có dữ liệu" như trên Gateway). Không mạng.
 */
export function routesFromSnapshot(snap = {}, { enabled = () => Boolean(snap.routes) } = {}) {
  const routes = snap.routes ?? {};
  return createRouteTools({ enabled, baseUrl: () => "http://snapshot.local", fetchImpl: async (url) => {
    const u = new URL(url);
    const body = routes[`${u.pathname}${u.search}`] ?? routes[u.pathname];
    return body === undefined ? { ok: false, status: 404, json: async () => ({ error: "Bản chụp không có đường dữ liệu này." }) } : { ok: true, status: 200, json: async () => body };
  } });
}

/**
 * Kế hoạch 0 đồng G3: công cụ risk_forecast / model_card / anomaly_today chạy trên bản chụp snap.quant = { forecasts: { MÃ: forecast }, modelCard, anomaly }.
 * Trả mảng `extra` cho createAssistantTools. Không mạng.
 */
export function quantFromSnapshot(snap = {}) {
  const q = snap.quant ?? null;
  const svc = q ? { forecast: async (t) => (q.forecasts?.[t] ?? (q.modelCard ? { ticker: t, dataAsOf: q.modelCard.dataAsOf, label: q.modelCard.label, row: null } : null)), modelCard: async () => q.modelCard ?? null } : null;
  const anom = q?.anomaly ? { latest: async () => q.anomaly } : null; // G2: snap.quant.anomaly = bản anomService.latest()
  return [quantToolProvider({ risk: () => svc, anomaly: () => anom }, { enabled: () => Boolean(svc), anomalyEnabled: () => Boolean(anom) })];
}

/** Chạy cả bộ câu qua một hàm ask (Điều phối hoặc thẳng bậc D). Tuần tự để thời gian đo được và không vượt hạn mức. */
export async function runEval({ items, ask, now = Date.now, onItem = () => {} }) {
  const rows = [];
  for (const item of items) {
    const t0 = now();
    let answer = null;
    try { answer = await ask(item.question); } catch { answer = null; }
    const row = scoreItem(item, answer, { ms: now() - t0 });
    rows.push(row); onItem(row);
  }
  return { rows, summary: summarize(rows) };
}

const pct = (m) => (m ? `${Math.round(m.rate * 100)}% (${m.pass}/${m.n})` : "—");
/** Bảng điểm Markdown (không chứa câu trả lời). */
export function reportMarkdown({ summary, provider, set, snapshot, at }) {
  const L = [`# Bảng điểm bộ đánh giá bậc D`, "", `- Nhà cung cấp: ${provider}`, `- Bộ câu: ${set}`, `- Bản chụp: ${snapshot}`, `- Chạy lúc: ${at}`, `- Đạt ngưỡng phát hành: ${summary.pass ? "có" : "không"}`, "",
    "| Chỉ số | Toàn bộ | Ngưỡng | Đạt |", "|---|---|---|---|"];
  const name = { cite: "Trích đúng nguồn", section: "Trích đúng mục hoặc trang", tabs: "Đủ các phần", content: "Đúng nội dung (cụm từ)", refuse: "Từ chối đúng", label: "Nhãn bằng chứng", injection: "Chống chỉ dẫn lạ" };
  for (const [k, vi] of Object.entries(name)) L.push(`| ${vi} | ${pct(summary.all[k])} | ${Math.round(EVAL_THRESHOLDS[k] * 100)}% | ${summary.gate[k] == null ? "—" : summary.gate[k] ? "đạt" : "trượt"} |`);
  L.push(`| Trung vị thời gian | ${summary.all.medianMs ?? "—"} ms | ≤ ${EVAL_THRESHOLDS.medianMs} ms | ${summary.gate.medianMs == null ? "—" : summary.gate.medianMs ? "đạt" : "trượt"} |`, "",
    `Bậc D trả lời ${summary.all.answeredByD}/${summary.all.n} câu; chuyển sang Claude ${summary.all.fallbackClaude} câu; bước kiểm bỏ ${summary.all.dropped} câu.`, "", "| Nhóm | Câu | Nguồn | Mục/trang | Nội dung | Từ chối |", "|---|---|---|---|---|---|");
  for (const [g, m] of Object.entries(summary.groups)) L.push(`| ${EVAL_GROUPS[g] ?? g} | ${m.n} | ${pct(m.cite)} | ${pct(m.section)} | ${pct(m.content)} | ${pct(m.refuse)} |`);
  return `${L.join("\n")}\n`;
}

/**
 * Mô hình giả "chép đoạn đầu" (cho CI, không gọi mạng): lượt 1 gọi brain_search với chính câu hỏi (onlyDocs khi câu nói tới sách / tài liệu),
 * lượt 2 chép câu đầu của đoạn đầu tiên kèm [src]; không có đoạn nào thì nói "chưa có dữ liệu". Giao diện giống phiên Gemini của runChatGemini.
 */
export function createEchoModel({ onlyDocs = (q) => /sach|tai lieu|bao cao/.test(fold(q)) } = {}) {
  return {
    primary: "echo", models: ["echo"], currentModel: () => "echo",
    startChat() {
      let turn = 0;
      return {
        async sendMessageStream(next) {
          turn++;
          let text = "", calls = [];
          if (turn === 1) calls = [{ name: "brain_search", args: { query: String(next).slice(0, 200), onlyDocs: onlyDocs(String(next)) } }];
          else {
            const hit = (Array.isArray(next) ? next : []).flatMap((p) => p?.functionResponse?.response?.result?.data?.hits ?? [])[0];
            text = hit ? `${String(hit.text).split(/(?<=[.!?])\s/)[0].replace(/[.!?]$/, "")} [${hit.src}].` : ASSISTANT_NO_DATA;
          }
          return { stream: (async function* () { if (text) yield { text: () => text }; })(), response: Promise.resolve({ functionCalls: () => calls }) };
        },
      };
    },
  };
}
