// Bộ não AI Thần đèn — Hội đồng phương pháp, M3: bảng Hội đồng, công cụ bậc D và luật hộp thư (FEATURE_BRAIN_COUNCIL, mặc định TẮT).
// Với một mã: mỗi phương pháp loại A / B cho một nhận định (M1, mã tính), kèm một câu trích nguyên văn từ sách của đúng phương pháp đó (M2)
// và kết quả kiểm định đã chạy. Kết luận KHÔNG phải điểm tổng (R5): chỉ đếm theo khung, chỉ ra mâu thuẫn trong cùng khung, ghi điều kiện
// đổi ý (mức vô hiệu) của từng phương pháp, và một hai câu hỏi kỷ luật (loại C) khi tìm được đoạn sách đỡ cho câu hỏi.
// Theo lịch (16:20 ngày giao dịch): với mã ★ và danh mục Elite HL của chủ dự án, chỉ báo vào hộp thư khi ≥ 2 phương pháp đổi trạng thái
// hoặc xuất hiện mâu thuẫn mới. Lần đầu với một mã chỉ ghi nhớ. Công tắc tắt (mặc định): không chạy, không ghi, không công cụ.
import { METHODS, COUNCIL_VERSION, EVIDENCE_STATUS, FRAME_VI, STATE_VI, dirOf, fromCycle3d, fromPriceAction, methodById, voting } from "./methods.js";
import { tickersOf } from "../watch.js";
import { renderDialectic } from "./dialectic.js";

export const COUNCIL_STATE = "_state/council.json";
export const COUNCIL_RULES = Object.freeze({ maxTickers: 20, maxEvents: 10, minChanges: 2, at: "16:20", windowMin: 120, perMethod: 1 });
export const COUNCIL_RULE_ID = "hoi-dong-doi";
export const COUNCIL_RULE_VI = "Hội đồng đổi nhận định";
export const LABEL_NONE = "Mô tả. Chưa phương pháp nào đạt kiểm định. Không phải khuyến nghị mua bán.";
const FRAMES = ["W", "D"];

const VN = 7 * 3_600_000;
const vnDay = (t) => new Date(t + VN).toISOString().slice(0, 10);
const vnMin = (t) => { const d = new Date(t + VN); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
const dd = (iso) => (typeof iso === "string" && /^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "—");
const vnPrice = (x) => Math.round(x).toLocaleString("de-DE");
const TICKER = /^[A-Z][A-Z0-9]{2}$/;

/**
 * Bảng Hội đồng (hàm thuần). readings: nhận định M1; citations: { [methodId]: [đoạn M2] }; discipline: [{ id, textVi, citation }].
 * → { version, ticker, asOf, rows, counts, conflicts, passed, discipline, summaryVi, label }. Không có trường điểm / độ tin cậy / xác suất.
 */
export function buildCouncil({ ticker, asOf = null, readings = [], citations = {}, discipline = [], methods = METHODS }) {
  const rows = methods.filter(voting).map((m) => {
    const r = readings.find((x) => x?.method === m.id) ?? null;
    return {
      method: m.id, labelVi: m.labelVi, kind: m.kind, frame: r?.frame ?? m.frame, state: r?.state ?? null, stateVi: r ? STATE_VI[r.state] : null,
      nativeVi: r?.labelVi ?? "Không có dữ liệu", date: r?.date ?? null, invalidation: r?.invalidation ?? null, basisVi: r?.basisVi ?? null,
      citation: citations[m.id]?.[0] ?? null, bookVerified: m.bookVerified,
      evidence: { status: m.evidence.status, statusVi: EVIDENCE_STATUS[m.evidence.status], test: m.evidence.test, date: m.evidence.date, noteVi: m.evidence.noteVi },
    };
  });
  const present = rows.filter((r) => r.state);
  const counts = {}, conflicts = [];
  for (const f of FRAMES) {
    const xs = present.filter((r) => r.frame === f);
    if (!xs.length) continue;
    const up = xs.filter((r) => dirOf(r.state) > 0), down = xs.filter((r) => dirOf(r.state) < 0);
    counts[f] = { methods: xs.length, up: up.length, down: down.length, unclear: xs.length - up.length - down.length };
    if (up.length && down.length) conflicts.push({ frame: f, up: up.map((r) => r.method), down: down.map((r) => r.method) });
  }
  const passed = present.filter((r) => r.evidence.status === "pass").map((r) => r.method);
  const summaryVi = FRAMES.filter((f) => counts[f]).map((f) => {
    const c = counts[f];
    return `${FRAME_VI[f][0].toUpperCase()}${FRAME_VI[f].slice(1)}: ${c.up} phương pháp mô tả tăng hoặc tích luỹ, ${c.down} mô tả giảm hoặc phân phối, ${c.unclear} không rõ.`;
  });
  if (!present.length) summaryVi.push("Chưa có phương pháp nào có dữ liệu cho mã này.");
  return {
    version: COUNCIL_VERSION, ticker, asOf, rows, counts, conflicts, passed,
    discipline: (discipline ?? []).filter((q) => q?.citation),
    summaryVi,
    label: passed.length ? `Mô tả. Phương pháp đạt kiểm định: ${passed.map((id) => methodById(id).labelVi).join(", ")}. Không phải khuyến nghị mua bán.` : LABEL_NONE,
  };
}

const cite = (c) => (c ? `${c.book}, tr. ${c.page}: “${c.quote}”${c.ocr ? " (chữ đọc từ ảnh, có thể sai)" : ""}` : null);

/** Bảng → chữ Markdown cho hộp thư / bậc D. Mọi chữ do mã viết; câu trích in nguyên văn kèm sách và trang. */
export function renderCouncilText(c) {
  const lines = [`**${c.ticker} · Hội đồng phương pháp**${c.asOf ? ` (phiên ${dd(c.asOf)})` : ""}`, "", ...c.summaryVi, ""];
  for (const r of c.rows) {
    if (!r.state) { lines.push(`- ${r.labelVi}: không có dữ liệu.`); continue; }
    const parts = [`${r.stateVi} (${FRAME_VI[r.frame]})`, r.nativeVi, r.invalidation != null ? `sai nếu ${dirOf(r.state) < 0 ? "trên" : "dưới"} ${vnPrice(r.invalidation)}` : null,
      r.citation ? `Sách: ${cite(r.citation)}` : r.bookVerified ? "chưa có trang sách khớp" : "chưa đối chiếu trang sách",
      `${r.evidence.test ?? "Kiểm định"}: ${r.evidence.statusVi.toLowerCase()}`];
    lines.push(`- ${r.labelVi}: ${parts.filter(Boolean).join(" · ")}`);
  }
  for (const k of c.conflicts) {
    const name = (ids) => ids.map((id) => methodById(id).labelVi).join(", ");
    lines.push("", `Mâu thuẫn ${FRAME_VI[k.frame]}: ${name(k.up)} mô tả lên, ${name(k.down)} mô tả xuống. Mức "sai nếu" của từng phương pháp cho biết bên nào bị bác trước.`);
  }
  if (c.discipline.length) { lines.push("", "Câu hỏi kỷ luật:"); for (const q of c.discipline) lines.push(`- ${q.textVi} (${cite(q.citation)})`); }
  if (c.dialectic) lines.push("", renderDialectic(c.dialectic)); // M4: chỉ các ý đã qua bước kiểm
  lines.push("", c.label);
  return lines.join("\n");
}

/** Trạng thái gọn để so lần sau: { methodId: state } + các khung đang mâu thuẫn. */
export const memoOf = (c) => ({ states: Object.fromEntries(c.rows.filter((r) => r.state).map((r) => [r.method, r.state])), conflicts: c.conflicts.map((k) => k.frame) });

/** So bảng mới với bản nhớ: phương pháp đổi trạng thái (bỏ phương pháp mới có / mất dữ liệu) và khung mâu thuẫn mới. */
export function diffCouncil(prev, c) {
  if (!prev) return { changes: [], newConflicts: [], first: true };
  const changes = c.rows.filter((r) => r.state && prev.states?.[r.method] && prev.states[r.method] !== r.state)
    .map((r) => ({ method: r.method, labelVi: r.labelVi, from: prev.states[r.method], to: r.state }));
  const newConflicts = c.conflicts.map((k) => k.frame).filter((f) => !(prev.conflicts ?? []).includes(f));
  return { changes, newConflicts, first: false };
}

/** Câu sự kiện hộp thư cho một lần đổi. */
export function eventText(c, d) {
  const ch = d.changes.map((x) => `${x.labelVi} ${STATE_VI[x.from]} → ${STATE_VI[x.to]}`).join(", ");
  const cf = d.newConflicts.map((f) => `mâu thuẫn mới ở ${FRAME_VI[f]}`).join(", ");
  const why = [ch, cf].filter(Boolean).join("; ");
  return `${c.ticker}: Hội đồng phương pháp đổi nhận định${why ? ` (${why})` : ""}. ${c.summaryVi.join(" ")} ${c.label}`.replace(/\s{2,}/g, " ").trim();
}

/**
 * deps: enabled(); getVault(); now; isTradingDay(date); owners(); passages: createPassageIndex(...) (tuỳ chọn);
 * sources: { watchlists(uid), decision(), cycle3d(t), priceAction(t) → PriceActionResult|null }; readers: [async (t) → nhận định|null] (phương pháp thêm, M6);
 * deliver(uid, events) (hộp thư, tuỳ chọn); ledger: createCouncilLedger(...) (sổ chấm M5, tuỳ chọn: ghi mỗi bảng theo lịch, chấm sau lượt);
 * onCouncil(t, council) (tuỳ chọn); dialectic: createDialectic(...) (M4, tuỳ chọn).
 */
export function createCouncilService({ enabled = () => false, getVault, now = Date.now, isTradingDay = () => true, owners = () => [], passages = null,
  sources = {}, readers = [], deliver = null, onCouncil = null, ledger = null, dialectic = null, log = console, rules = COUNCIL_RULES } = {}) {
  const on = () => { try { return enabled() === true; } catch { return false; } };
  const safe = async (f, ...a) => { try { return f ? await f(...a) : null; } catch (e) { log.warn?.(`[brain] hội đồng: ${e?.message}`); return null; } };
  let running = null, disciplineMemo = null;

  async function readingsFor(t) {
    const out = [...fromCycle3d(await safe(sources.cycle3d, t))];
    const pa = fromPriceAction(await safe(sources.priceAction, t));
    if (pa) out.push(pa);
    for (const r of readers) { const x = await safe(r, t); if (x && !out.some((y) => y.method === x.method)) out.push(x); }
    return out;
  }
  async function citationsFor(rs) {
    const out = {};
    if (!passages) return out;
    for (const r of rs) out[r.method] = (await safe(passages.search, r.method, r.terms, rules.perMethod)) ?? [];
    return out;
  }
  async function disciplineFor() {
    const today = vnDay(now());
    if (disciplineMemo?.day === today) return disciplineMemo.list;
    const m = methodById("discipline"), list = [];
    for (const q of passages ? m.questions : []) {
      const [c] = (await safe(passages.search, m.id, q.terms, 1)) ?? [];
      if (c) list.push({ id: q.id, textVi: q.textVi, citation: c });
    }
    disciplineMemo = { day: today, list };
    return list;
  }
  const aiOn = () => { try { return dialectic?.enabled?.() === true; } catch { return false; } };
  /** ai: thêm phần biện chứng M4 (một lượt AI, trong trần ngày) khi công tắc AI bật. */
  async function lookup(ticker, { ai = false } = {}) {
    const t = String(ticker ?? "").toUpperCase();
    if (!on() || !TICKER.test(t)) return null;
    const rs = await readingsFor(t);
    const asOf = rs.map((r) => r.date).filter(Boolean).sort().at(-1) ?? null;
    const c = buildCouncil({ ticker: t, asOf, readings: rs, citations: await citationsFor(rs), discipline: await disciplineFor() });
    if (ai && aiOn()) { const d = await safe(dialectic.run, c); if (d) c.dialectic = d; }
    return c;
  }

  async function runFor(uid) {
    const vault = getVault(), t = now(), today = vnDay(t);
    const st = (await vault.readJson(COUNCIL_STATE, null)) ?? { users: {}, ran: {} };
    const u = st.users[uid] ?? (st.users[uid] = { last: {} });
    const decision = await safe(sources.decision);
    const tickers = tickersOf((await safe(sources.watchlists, uid))?.state ?? null, decision, rules.maxTickers);
    const events = [];
    for (const tk of tickers) {
      const c = await lookup(tk);
      if (!c) continue;
      if (ledger) await safe(ledger.record, tk, c);
      if (onCouncil) await safe(onCouncil, tk, c);
      const d = diffCouncil(u.last[tk] ?? null, c);
      u.last[tk] = memoOf(c);
      if (!d.first && (d.changes.length >= rules.minChanges || d.newConflicts.length) && events.length < rules.maxEvents) {
        events.push({ id: `${today}:${COUNCIL_RULE_ID}:${tk}`, at: new Date(t).toISOString(), rule: COUNCIL_RULE_ID, ruleVi: COUNCIL_RULE_VI, ticker: tk,
          asOf: c.asOf ?? today, data: { changes: d.changes, newConflicts: d.newConflicts }, textVi: eventText(c, d) });
        if (aiOn()) { const x = await safe(dialectic.run, c); if (x) events.at(-1).explainVi = renderDialectic(x); }
      }
      await new Promise((r) => setImmediate(r)); // nhường vòng lặp sự kiện giữa các mã
    }
    await vault.writeJson(COUNCIL_STATE, st);
    if (events.length && deliver) await safe(deliver, uid, events);
    return { tickers: tickers.length, events };
  }

  return {
    enabled: on, lookup, runFor,
    /** Gọi mỗi phút: một lần mỗi ngày giao dịch trong cửa sổ từ 16:20, cho mỗi chủ dự án. */
    async tick() {
      if (!on() || running) return running ?? null;
      const t = now(), m = vnMin(t), today = vnDay(t), [h, mm] = rules.at.split(":").map(Number);
      if (!isTradingDay(new Date(t)) || m < h * 60 + mm || m >= h * 60 + mm + rules.windowMin) return null;
      running = (async () => {
        const vault = getVault(), st = (await vault.readJson(COUNCIL_STATE, null)) ?? { users: {}, ran: {} };
        if (st.ran?.[today]) return null;
        await vault.writeJson(COUNCIL_STATE, { ...st, ran: { [today]: true } });
        const out = [];
        for (const uid of owners()) out.push({ uid, ...(await runFor(uid)) });
        if (ledger) await safe(ledger.score);
        return out;
      })().finally(() => { running = null; });
      return running;
    },
    status: () => ({ enabled: on(), ai: aiOn(), version: COUNCIL_VERSION, methods: METHODS.map((m) => ({ id: m.id, labelVi: m.labelVi, kind: m.kind, evidence: m.evidence.status })), at: rules.at }),
  };
}

export const COUNCIL_TOOL = Object.freeze({
  name: "method_council",
  description: "Hội đồng phương pháp: với một mã, mỗi phương pháp trong sách đã tải (Price Action, Wyckoff, Elliott, Weinstein, chu kỳ thời gian…) cho một nhận định tính bằng mã theo luật của chính nó, "
    + "kèm mức giá làm nhận định sai, một câu trích NGUYÊN VĂN từ sách (tên sách, trang) và kết quả kiểm định đã chạy. Có phần đếm theo khung, mâu thuẫn và câu hỏi kỷ luật. Không có điểm tổng.",
  input_schema: { type: "object", properties: { ticker: { type: "string", description: "Mã 3 ký tự, ví dụ HPG." } }, required: ["ticker"] },
});
export const COUNCIL_GUIDELINE = "method_council là MÔ TẢ: chưa phương pháp nào đạt kiểm định. Khi dùng, giữ nguyên nhãn của bảng, chép câu trích đúng nguyên văn kèm tên sách và trang "
  + "như công cụ trả (không tự viết câu trích, không đổi trang), nêu mâu thuẫn nếu có, và không biến phần đếm thành lời khuyên mua bán.";

export function councilToolProvider(service, { enabled = () => false } = {}) {
  return {
    enabled: () => { try { return enabled() === true; } catch { return false; } },
    tools: () => [COUNCIL_TOOL],
    has: (n) => n === COUNCIL_TOOL.name,
    guideline: COUNCIL_GUIDELINE,
    async exec(name, input = {}) {
      const t = String(input.ticker ?? "").toUpperCase();
      if (!TICKER.test(t)) return { ok: false, error: "Cần mã 3 ký tự." };
      const c = await service.lookup(t);
      if (!c) return { ok: false, error: "Hội đồng phương pháp đang tắt." };
      return { ok: true, notice: c.rows.some((r) => r.state) ? null : "Chưa có phương pháp nào có dữ liệu cho mã này.", data: { ...c, text: renderCouncilText(c) } };
    },
  };
}
