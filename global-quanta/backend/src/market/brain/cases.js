// Bộ não AI Thần đèn — sổ tình huống (T-132, phương án C PR C3, FEATURE_BRAIN_CASES).
// Mỗi ngày giao dịch sau 16:45: với tối đa 50 mã (★ của chủ dự án, danh mục Elite HL, rồi universe máy quét), đọc "máy đo" Cycle3D khung tuần
// của các trường phái Wyckoff, Elliott, chu kỳ thời gian và Weinstein. Khi nhãn đổi (Wyckoff "acc-C", Elliott "Minor 3"; chu kỳ: đổi trạng thái)
// thì ghi một TÌNH HUỐNG: mã, trường phái, nhãn, trạng thái máy đo (TĂNG / TÍCH LUỸ / GIẢM / PHÂN PHỐI), giá đóng cửa và VN-Index ngày đó,
// cùng định nghĩa sách khớp nhãn (bản đồ khái niệm C2, nếu có). Sau 5 và 20 phiên chấm: lợi suất, lợi suất vượt VN-Index, và "đúng hướng"
// hay "sai hướng" so với hướng máy đo. Ghi CẢ ca sai (để không chọn lọc ví dụ đẹp). Tóm tắt theo nhãn là MÔ TẢ, không phải tín hiệu,
// không kiểm định, không chỉnh tham số máy đo theo sổ. Không gọi mô hình. Công tắc tắt (mặc định): không chạy, không ghi.
import { BRAIN_ROOT, EVIDENCE, frontmatter, vnPct } from "./md.js";
import { forward } from "./briefLedger.js";

export const CASES_STATE = "_state/cases.json";
export const CASES_DIR = "87-So-tinh-huong";
export const CASE_RULES = Object.freeze({ maxTickers: 50, horizons: [5, 20], keep: 4000, at: "16:45", windowMin: 180, examples: 6, latestPerNote: 12 });
export const SCHOOLS = Object.freeze({ wyckoff: "Wyckoff", elliott: "Elliott", timeCycle: "Chu kỳ thời gian", weinstein: "Weinstein" });
export const STATE_VI = Object.freeze({ TANG: "tăng", TICH_LUY: "tích luỹ", GIAM: "giảm", PHAN_PHOI: "phân phối", KHONG_RO: "không rõ" });
/** Hướng máy đo kỳ vọng: +1 lên, −1 xuống, 0 không rõ. */
export const expectOf = (state) => (state === "TANG" || state === "TICH_LUY" ? 1 : state === "GIAM" || state === "PHAN_PHOI" ? -1 : 0);

/** Nhóm nhãn để tóm tắt: Wyckoff giữ "acc-C"; Elliott bỏ bậc sóng ("Minor 3" → "3"); chu kỳ / Weinstein theo trạng thái / nhãn. */
export function groupOf(school, label, state) {
  const l = String(label ?? "").trim();
  if (school === "elliott") return l.split(/\s+/).pop() || l;
  if (school === "timeCycle") return STATE_VI[state] ?? state;
  return l;
}
/** Từ để tra bản đồ khái niệm cho một nhãn máy đo. */
export function conceptTerms(school, label) {
  const l = String(label ?? "");
  if (school === "wyckoff") {
    const [k, ph] = l.split("-");
    const kind = { acc: "accumulation", reacc: "re-accumulation", dist: "distribution", redist: "re-distribution" }[k];
    return [kind && ph ? `${kind} phase ${ph}` : null, kind, ph === "C" ? (k?.includes("dist") ? "upthrust" : "spring") : null].filter(Boolean);
  }
  if (school === "elliott") { const t = l.split(/\s+/).pop(); return t ? [`sóng ${t}`, `wave ${t}`] : []; }
  if (school === "weinstein") return [`stage ${l.replace(/\D/g, "")}`, "giai đoạn Weinstein"].filter((x) => !/stage $/.test(x));
  return ["chu kỳ thời gian"];
}

/** Đọc các trường phái khung tuần của Cycle3D: [{ school, label, state, date }]. */
export function metersOf(c3d) {
  return (c3d?.views?.W ?? []).filter((v) => SCHOOLS[v?.school] && v.nativeLabel && v.nativeLabel !== "—" && v.state)
    .map((v) => ({ school: v.school, label: String(v.nativeLabel), state: v.state, date: String(v.barDate ?? c3d?.asOf ?? "").slice(0, 10) || null }));
}
const memoKey = (m) => (m.school === "timeCycle" ? m.state : m.label);
const r4 = (x) => Math.round(x * 1e4) / 1e4;

/**
 * deps: enabled(); getVault(); now; isTradingDay(date); tickers() → [mã] theo thứ tự ưu tiên; cycle3d(t) → detail; series(t) → { bars } (có VNINDEX);
 *   concepts(term) → [{ name, path, books: [{ title, cards: [{ pages, statement }] }] }] (C2, tuỳ chọn); log. → { tick(), run(), score(), summary(q), examples(q) }.
 */
export function createCaseLedger({ enabled = () => false, getVault, now = Date.now, isTradingDay = () => true, tickers = async () => [], cycle3d = async () => null, series = async () => ({ bars: [] }),
  concepts = null, log = console, rules = CASE_RULES } = {}) {
  const on = () => { try { return enabled() === true; } catch { return false; } };
  const safe = async (f, ...a) => { try { return f ? await f(...a) : null; } catch (e) { log.warn?.(`[brain] sổ tình huống: ${e?.message}`); return null; } };
  const read = async () => (await getVault().readJson(CASES_STATE, null)) ?? { last: {}, cases: [], ranOn: null };
  let running = null;

  async function bookRef(school, label) {
    if (!concepts) return null;
    for (const t of conceptTerms(school, label)) {
      const hit = (await safe(concepts, t))?.[0];
      const b = hit?.books?.[0], k = b?.cards?.[0];
      if (k) return { concept: hit.name, path: hit.path ?? null, book: b.title, pages: k.pages ?? [], statement: String(k.statement ?? "").slice(0, 300) };
    }
    return null;
  }

  /** Ghi tình huống mới (nhãn đổi so với lần trước). Lần đầu với một mã chỉ ghi nhớ nhãn. */
  async function run() {
    if (!on()) return null;
    const st = await read(), list = ((await safe(tickers)) ?? []).slice(0, rules.maxTickers), out = [];
    const ids = new Set(st.cases.map((c) => c.id));
    const vni = await safe(series, "VNINDEX");
    for (const t of list) {
      const ms = metersOf(await safe(cycle3d, t));
      const prev = st.last[t] ?? null, next = {};
      for (const m of ms) {
        next[m.school] = memoKey(m);
        if (!prev || prev[m.school] == null || prev[m.school] === memoKey(m) || !m.date) continue;
        const id = `${m.date}:${t}:${m.school}:${memoKey(m)}`;
        if (ids.has(id)) continue;
        const px = (await safe(series, t))?.bars ?? [];
        const c0 = forward(px, m.date, 0), v0 = forward(vni?.bars ?? [], m.date, 0);
        if (!c0) continue;
        const c = { id, ticker: t, school: m.school, label: m.label, from: prev[m.school], state: m.state, expect: expectOf(m.state), group: groupOf(m.school, m.label, m.state),
          date: m.date, close0: c0.c0, vn0: v0?.c0 ?? null, book: await bookRef(m.school, m.label), scores: {}, at: new Date(now()).toISOString() };
        st.cases.push(c); ids.add(id); out.push(c);
      }
      st.last[t] = { ...(prev ?? {}), ...next };
      await new Promise((r) => setImmediate(r));
    }
    st.cases = st.cases.slice(-rules.keep);
    await getVault().writeJson(CASES_STATE, st);
    return { tickers: list.length, cases: out.length };
  }

  /** Chấm các tình huống đã đủ 5 / 20 phiên. Mỗi kỳ hạn chấm một lần. */
  async function score() {
    if (!on()) return null;
    const st = await read(), cache = new Map();
    const bars = async (t) => { if (!cache.has(t)) cache.set(t, (await safe(series, t))?.bars ?? []); return cache.get(t); };
    let n = 0;
    for (const c of st.cases) for (const h of rules.horizons) {
      if (c.scores[h]) continue;
      const f = forward(await bars(c.ticker), c.date, h); if (!f) continue;
      const v = forward(await bars("VNINDEX"), c.date, h);
      const ret = f.ch / f.c0 - 1, vret = v ? v.ch / v.c0 - 1 : null, excess = vret == null ? null : ret - vret;
      c.scores[h] = { dateH: f.dateH, ret: r4(ret), excess: excess == null ? null : r4(excess), outcome: c.expect === 0 ? "khong-ro" : Math.sign(ret) === c.expect ? "dung-huong" : "sai-huong" };
      n++;
    }
    if (n) await getVault().writeJson(CASES_STATE, st);
    if (n) await writeNotes(st);
    return { scored: n };
  }

  function summarize(cases) {
    const g = new Map();
    for (const c of cases) {
      const k = `${c.school}|${c.group}`, e = g.get(k) ?? g.set(k, { school: c.school, group: c.group, n: 0, h: {} }).get(k);
      e.n++;
      for (const h of rules.horizons) { const s = c.scores?.[h]; if (!s) continue; const x = e.h[h] ?? (e.h[h] = { n: 0, hit: 0, miss: 0, ex: [] }); x.n++; if (s.outcome === "dung-huong") x.hit++; if (s.outcome === "sai-huong") x.miss++; if (s.excess != null) x.ex.push(s.excess); }
    }
    return [...g.values()].map((e) => ({ school: e.school, schoolVi: SCHOOLS[e.school], group: e.group, cases: e.n,
      horizons: Object.fromEntries(Object.entries(e.h).map(([h, x]) => [h, { scored: x.n, rightWay: x.hit, wrongWay: x.miss, rightShare: x.hit + x.miss ? r4(x.hit / (x.hit + x.miss)) : null, meanExcess: x.ex.length ? r4(x.ex.reduce((a, b) => a + b, 0) / x.ex.length) : null }])) }))
      .sort((a, b) => b.cases - a.cases);
  }
  const match = (c, q = {}) => (!q.school || c.school === q.school) && (!q.group || String(c.group).toLowerCase() === String(q.group).toLowerCase()) && (!q.ticker || c.ticker === q.ticker) && (!q.since || c.date >= q.since);

  /** Ví dụ thật: mới nhất trước, trộn cả ca đúng và ca sai hướng (không chọn lọc). */
  function pickExamples(cases, max = rules.examples) {
    const done = cases.filter((c) => c.scores?.[rules.horizons.at(-1)] || c.scores?.[rules.horizons[0]]).slice().reverse();
    const right = done.filter((c) => Object.values(c.scores).some((s) => s.outcome === "dung-huong")), wrong = done.filter((c) => !right.includes(c));
    const out = [];
    for (let i = 0; out.length < max && (i < right.length || i < wrong.length); i++) { if (right[i]) out.push(right[i]); if (wrong[i] && out.length < max) out.push(wrong[i]); }
    const open = cases.filter((c) => !Object.keys(c.scores ?? {}).length).slice(-Math.max(0, max - out.length)).reverse();
    return [...out, ...open].slice(0, max);
  }

  async function writeNotes(st) {
    const vault = getVault(), builtAt = new Date(now()).toISOString();
    for (const school of Object.keys(SCHOOLS)) {
      const cs = st.cases.filter((c) => c.school === school);
      if (!cs.length) continue;
      const sum = summarize(cs);
      const row = (s) => { const a = s.horizons[5], b = s.horizons[20]; const f = (x) => (x?.scored ? `${x.rightWay}/${x.rightWay + x.wrongWay} đúng hướng, vượt VN-Index TB ${x.meanExcess == null ? "—" : vnPct(x.meanExcess, 1, true)}` : "chưa chấm");
        return `- ${s.group}: ${s.cases} tình huống · 5 phiên: ${f(a)} · 20 phiên: ${f(b)}`; };
      const ex = (c) => { const s5 = c.scores?.[5], s20 = c.scores?.[20]; const o = (s) => (s ? `${vnPct(s.ret, 1, true)} (${s.outcome === "dung-huong" ? "đúng hướng" : s.outcome === "sai-huong" ? "sai hướng" : "không rõ hướng"})` : "chưa đủ phiên");
        return `- ${c.date} ${c.ticker}: ${c.from} → ${c.label} (máy đo ${STATE_VI[c.state] ?? c.state}). Sau 5 phiên ${o(s5)}, sau 20 phiên ${o(s20)}.${c.book ? ` Sách: ${c.book.book}, tr. ${c.book.pages.join(", ")}.` : ""}`; };
      const md = `${frontmatter({ type: "so-tinh-huong", title: `Sổ tình huống ${SCHOOLS[school]}`, school, cases: cs.length, evidence: EVIDENCE.DESCRIPTIVE, builtAt, tags: ["so-tinh-huong"] })}\n\n${[
        `# Sổ tình huống ${SCHOOLS[school]}`,
        `Mỗi dòng là một lần máy đo Cycle3D (khung tuần) đổi nhãn trên một mã, chấm sau 5 và 20 phiên. Gồm cả ca sai hướng. Số liệu ${EVIDENCE.DESCRIPTIVE}, không phải tín hiệu mua bán, không kiểm định.`,
        "## Theo nhãn", ...sum.map(row),
        "## Ví dụ gần nhất (cả đúng và sai)", ...pickExamples(cs, rules.latestPerNote).map(ex),
      ].join("\n\n")}\n`;
      await vault.write(`${BRAIN_ROOT}/${CASES_DIR}/${SCHOOLS[school]}.md`, md);
    }
  }

  return {
    enabled: on, run, score,
    /** Gọi mỗi phút: một lần mỗi ngày giao dịch từ 16:45: ghi tình huống mới rồi chấm. */
    async tick() {
      if (!on() || running) return running ?? null;
      const t = now(), d = new Date(t + 7 * 3_600_000), mm = d.getUTCHours() * 60 + d.getUTCMinutes(), [h, m] = rules.at.split(":").map(Number), day = d.toISOString().slice(0, 10);
      if (!isTradingDay(new Date(t)) || mm < h * 60 + m || mm >= h * 60 + m + rules.windowMin) return null;
      running = (async () => {
        const st = await read(); if (st.ranOn === day) return null;
        st.ranOn = day; await getVault().writeJson(CASES_STATE, st);
        return { run: await run(), score: await score() };
      })().finally(() => { running = null; });
      return running;
    },
    async summary(q = {}) { const st = await read(); return { label: EVIDENCE.DESCRIPTIVE, cases: st.cases.length, groups: summarize(st.cases.filter((c) => match(c, q))) }; },
    async examples(q = {}) { const st = await read(); return pickExamples(st.cases.filter((c) => match(c, q)), Math.min(12, Number(q.max) || rules.examples)); },
  };
}

export const CASE_TOOL = Object.freeze({
  name: "case_examples",
  description: "Sổ tình huống: ví dụ THẬT trên sàn Việt Nam khi máy đo Cycle3D khung tuần (Wyckoff, Elliott, chu kỳ thời gian, Weinstein) đổi nhãn, kèm giá sau 5 và 20 phiên, gồm cả ca sai hướng, và tóm tắt theo nhãn (MÔ TẢ). Lọc theo trường phái, nhãn (vd. \"acc-C\", \"3\"), mã, từ ngày.",
  input_schema: { type: "object", properties: {
    school: { type: "string", enum: Object.keys(SCHOOLS), description: "wyckoff | elliott | timeCycle | weinstein" },
    group: { type: "string", description: "Nhãn: Wyckoff \"acc-C\", Elliott \"3\" / \"A\", chu kỳ \"tăng\" (tuỳ chọn)." },
    ticker: { type: "string", description: "Mã 3 ký tự (tuỳ chọn)." },
    since: { type: "string", description: "Từ ngày YYYY-MM-DD (tuỳ chọn)." },
  } },
});
export const CASE_GUIDELINE = "case_examples là số MÔ TẢ cách giá đi sau khi máy đo đổi nhãn. Luôn nêu cỡ mẫu, kể cả ca sai hướng; không gọi đó là tín hiệu hay xác suất thắng.";

export function caseToolProvider(ledger, { enabled = () => false } = {}) {
  return {
    enabled: () => { try { return enabled() === true; } catch { return false; } },
    tools: () => [CASE_TOOL],
    has: (n) => n === CASE_TOOL.name,
    guideline: CASE_GUIDELINE,
    async exec(name, input = {}) {
      const q = { school: SCHOOLS[input.school] ? input.school : null, group: typeof input.group === "string" ? input.group.slice(0, 20) : null,
        ticker: /^[A-Z][A-Z0-9]{2}$/.test(String(input.ticker ?? "").toUpperCase()) ? String(input.ticker).toUpperCase() : null, since: /^\d{4}-\d{2}-\d{2}$/.test(String(input.since ?? "")) ? input.since : null };
      const [summary, examples] = await Promise.all([ledger.summary(q), ledger.examples(q)]);
      return { ok: true, notice: examples.length ? null : "Chưa có tình huống khớp.", data: { summary, examples: examples.map((c) => ({ date: c.date, ticker: c.ticker, school: c.school, from: c.from, label: c.label, state: STATE_VI[c.state] ?? c.state, scores: c.scores, book: c.book })) }, guidance: [CASE_GUIDELINE] };
    },
  };
}
