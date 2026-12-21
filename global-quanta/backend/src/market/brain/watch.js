// Bộ não AI Thần đèn — luật theo dõi theo tài khoản (T-125, phương án B PR B2, FEATURE_BRAIN_WATCH).
// Với mỗi chủ dự án (BRAIN_DOCS_OWNERS): lấy các mã trong danh sách theo dõi (★) của chính họ + danh mục Elite HL, rồi chạy luật:
//   cham-muc-dung / gan-muc-dung  giá đóng cửa ≤ mức dừng Elite / cách mức dừng ≤ 2%
//   doi-pha-wyckoff / doi-song-elliott  nhãn gốc của trường phái Wyckoff / Elliott trong Cycle3D (khung tuần) đổi so với lần trước
//   kqkd-sap-ra   kỳ công bố KQKD dự kiến trong 3 ngày tới
//   chot-quyen    ngày GDKHQ cổ tức / quyền trong 5 ngày tới
//   canh-bao      cảnh báo kỹ thuật / Elliott có sẵn của chính người dùng vừa kích hoạt (sổ sự kiện cảnh báo)
// Mỗi sự kiện: mã, luật, câu mô tả có số và ngày dữ liệu, KHÔNG có lời khuyên. Mỗi (ngày, luật, mã) báo một lần; trần 12 sự kiện / người / ngày.
// Luật bị tắt (B6) thì bỏ. Kết quả ghi vào hộp sự kiện _state/watch-events.json (200 gần nhất / người); gửi đi ở B3, lời giải thích ở B4.
// Chỉ đọc dữ liệu sẵn có; lỗi một nguồn chỉ làm mất luật đó. Công tắc tắt (mặc định): không chạy, không ghi.

export const WATCH_STATE = "_state/watch.json";
export const WATCH_EVENTS = "_state/watch-events.json";
export const WATCH_RULES = Object.freeze({ maxTickers: 20, maxPerDay: 12, keepEvents: 200, nearStopPct: 2, earningsDays: 3, exDays: 5,
  // Chạy 11:40 và 15:40 ngày giao dịch (sau bản tin), cửa sổ 60 phút.
  slots: [{ id: "trua", at: "11:40" }, { id: "chieu", at: "15:40" }], windowMin: 60 });
export const RULE_IDS = Object.freeze(["cham-muc-dung", "gan-muc-dung", "doi-pha-wyckoff", "doi-song-elliott", "kqkd-sap-ra", "chot-quyen", "canh-bao"]);
export const RULE_VI = Object.freeze({ "cham-muc-dung": "Chạm mức dừng", "gan-muc-dung": "Gần mức dừng", "doi-pha-wyckoff": "Đổi pha Wyckoff", "doi-song-elliott": "Đổi sóng Elliott",
  "kqkd-sap-ra": "KQKD sắp ra", "chot-quyen": "Sắp chốt quyền", "canh-bao": "Cảnh báo của bạn" });

const VN = 7 * 3_600_000;
const pad = (n) => String(n).padStart(2, "0");
const vnDay = (t) => { const d = new Date(t + VN); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
const vnMin = (t) => { const d = new Date(t + VN); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
const dd = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const days = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 864e5);
const vnPrice = (x) => Math.round(x).toLocaleString("de-DE");
const fin = Number.isFinite;

/** Mã cần theo dõi: ★ danh sách của người dùng ∪ danh mục Elite HL (tối đa maxTickers, ★ trước). */
export function tickersOf(watchState, decision, max = WATCH_RULES.maxTickers) {
  const out = [];
  const add = (t) => { const s = String(t ?? "").toUpperCase(); if (/^[A-Z][A-Z0-9]{2}$/.test(s) && !out.includes(s) && out.length < max) out.push(s); };
  for (const l of watchState?.lists ?? []) for (const t of l?.tickers ?? []) add(t);
  for (const p of decision?.portfolio ?? []) add(p?.ticker);
  return out;
}

/** Nhãn gốc của một trường phái trong Cycle3D (ưu tiên khung tuần). */
export function nativeOf(c3d, school) {
  for (const f of ["W", "D", "M"]) { const v = (c3d?.views?.[f] ?? []).find((x) => x?.school === school); if (v?.nativeLabel) return { label: String(v.nativeLabel), frame: f, date: v.barDate ?? c3d?.asOf ?? null }; }
  return null;
}

/**
 * Luật của MỘT mã. ctx: { ticker, today, price: { close, date }|null, stop: { stop, close }|null, c3d, prev: { wyckoff, elliott }, corp, season, rules }.
 * → { events: [{ rule, ticker, textVi, data, asOf }], memo: { wyckoff, elliott } } (memo = nhãn mới để lưu cho lần sau).
 */
export function evaluateTicker(ctx) {
  const { ticker: t, today, price, stop, c3d, prev = {}, corp, season, rules = WATCH_RULES } = ctx;
  const ev = [];
  if (stop && fin(stop.stop) && price && fin(price.close)) {
    if (price.close <= stop.stop) ev.push({ rule: "cham-muc-dung", ticker: t, asOf: price.date, data: { close: price.close, stop: Math.round(stop.stop) },
      textVi: `${t} đóng cửa ${vnPrice(price.close)}, chạm mức dừng Elite ${vnPrice(stop.stop)} (phiên ${dd(price.date)}).` });
    else if ((price.close / stop.stop - 1) * 100 <= rules.nearStopPct) ev.push({ rule: "gan-muc-dung", ticker: t, asOf: price.date, data: { close: price.close, stop: Math.round(stop.stop) },
      textVi: `${t} đóng cửa ${vnPrice(price.close)}, cách mức dừng Elite ${vnPrice(stop.stop)} ${((price.close / stop.stop - 1) * 100).toFixed(1).replace(".", ",")}% (phiên ${dd(price.date)}).` });
  }
  const wy = nativeOf(c3d, "wyckoff"), el = nativeOf(c3d, "elliott");
  if (wy && prev.wyckoff && wy.label !== prev.wyckoff) ev.push({ rule: "doi-pha-wyckoff", ticker: t, asOf: wy.date, data: { from: prev.wyckoff, to: wy.label }, textVi: `${t} đổi pha Wyckoff (Cycle3D, khung ${wy.frame}) từ ${prev.wyckoff} sang ${wy.label}.` });
  if (el && prev.elliott && el.label !== prev.elliott) ev.push({ rule: "doi-song-elliott", ticker: t, asOf: el.date, data: { from: prev.elliott, to: el.label }, textVi: `${t} đổi nhãn Elliott (Cycle3D, khung ${el.frame}) từ ${prev.elliott} sang ${el.label}.` });
  const next = season?.context?.next ?? null;
  const nd = typeof next?.date === "string" ? next.date.slice(0, 10) : typeof next?.expected === "string" ? next.expected.slice(0, 10) : null;
  if (nd && /^\d{4}-\d{2}-\d{2}$/.test(nd)) { const k = days(today, nd); if (k >= 0 && k <= rules.earningsDays) ev.push({ rule: "kqkd-sap-ra", ticker: t, asOf: today, data: { quarter: next.quarter ?? null, date: nd }, textVi: `${t} dự kiến công bố KQKD ${next.quarter ?? ""} ngày ${dd(nd)}.`.replace("  ", " ") }); }
  for (const e of (corp?.events ?? []).filter((x) => typeof x?.ex === "string")) {
    const k = days(today, e.ex.slice(0, 10));
    if (k >= 0 && k <= rules.exDays) { ev.push({ rule: "chot-quyen", ticker: t, asOf: today, data: { ex: e.ex.slice(0, 10), cat: e.cat ?? null, cash: e.cash ?? null },
      textVi: `${t} có ngày GDKHQ ${e.cat === "CASH" ? "cổ tức tiền" : "quyền"} ${dd(e.ex)}${fin(e.cash) ? ` (${vnPrice(e.cash)} đồng / cổ phiếu)` : ""}.` }); break; }
  }
  return { events: ev, memo: { ...(wy ? { wyckoff: wy.label } : {}), ...(el ? { elliott: el.label } : {}) } };
}

/** Sự kiện cảnh báo có sẵn của người dùng kích hoạt sau mốc đã xem. */
export function alertEvents(list, sinceIso) {
  return (list?.events ?? []).filter((e) => typeof e?.firedAt === "string" && (!sinceIso || e.firedAt > sinceIso)).slice(0, 10)
    .map((e) => ({ rule: "canh-bao", ticker: String(e.symbol ?? e.ticker ?? "").toUpperCase() || null, asOf: e.firedAt.slice(0, 10), data: { id: e.id ?? null },
      textVi: `Cảnh báo của bạn${e.symbol ? ` cho ${String(e.symbol).toUpperCase()}` : ""} vừa kích hoạt: ${String(e.message ?? e.label ?? e.kind ?? "điều kiện đã đặt").slice(0, 160)}.` }));
}

/**
 * deps: enabled(); getVault(); owners(); now; isTradingDay(date);
 * sources: { watchlists(uid), decision(), price(t), cycle3d(t), corp(t), season(t), alerts(uid) } — mỗi hàm trả null khi chưa có;
 * disabled(uid) → Set luật tắt (B6); deliver(uid, events) (B3, tuỳ chọn); explain(uid, event) (B4, tuỳ chọn).
 */
export function createWatchService({ enabled = () => false, getVault, owners = () => [], now = Date.now, isTradingDay = () => true, sources = {}, disabled = async () => new Set(),
  deliver = null, explain = null, log = console, rules = WATCH_RULES } = {}) {
  const on = () => { try { return enabled() === true; } catch { return false; } };
  const safe = async (f, ...a) => { try { return f ? await f(...a) : null; } catch (e) { log.warn?.(`[brain] theo dõi: ${e?.message}`); return null; } };
  let running = null;

  async function runFor(uid) {
    const vault = getVault(), t = now(), today = vnDay(t);
    const st = (await vault.readJson(WATCH_STATE, null)) ?? { users: {} };
    const u = st.users[uid] ?? (st.users[uid] = { last: {}, sent: {}, alertsSeen: null });
    for (const k of Object.keys(u.sent)) if (!k.startsWith(today)) delete u.sent[k];
    const off = (await safe(disabled, uid)) ?? new Set();
    const decision = await safe(sources.decision);
    const tickers = tickersOf((await safe(sources.watchlists, uid))?.state ?? null, decision, rules.maxTickers);
    const stops = new Map((decision?.portfolio ?? []).filter((p) => fin(p?.stop)).map((p) => [p.ticker, { stop: p.stop, close: p.close }]));
    let found = [];
    for (const tk of tickers) {
      const [price, c3d, corp, season] = await Promise.all([safe(sources.price, tk), safe(sources.cycle3d, tk), safe(sources.corp, tk), safe(sources.season, tk)]);
      const r = evaluateTicker({ ticker: tk, today, price, stop: stops.get(tk) ?? null, c3d, prev: u.last[tk] ?? {}, corp, season, rules });
      u.last[tk] = { ...(u.last[tk] ?? {}), ...r.memo };
      found.push(...r.events);
      await new Promise((res) => setImmediate(res)); // nhường vòng lặp sự kiện giữa các mã
    }
    const al = await safe(sources.alerts, uid);
    if (al) { found.push(...alertEvents(al, u.alertsSeen)); const newest = (al.events ?? []).map((e) => e?.firedAt).filter((x) => typeof x === "string").sort().at(-1); if (newest) u.alertsSeen = newest; }
    const fresh = [];
    for (const e of found) {
      if (off.has(e.rule)) continue;
      const key = `${today}:${e.rule}:${e.ticker ?? "-"}:${e.data?.id ?? e.data?.to ?? ""}`;
      if (u.sent[key]) continue;
      if (Object.keys(u.sent).length >= rules.maxPerDay) break;
      u.sent[key] = true;
      fresh.push({ id: `${key}`, at: new Date(t).toISOString(), ...e, ruleVi: RULE_VI[e.rule] });
    }
    for (const e of fresh) if (explain) { const x = await safe(explain, uid, e); if (x?.text) Object.assign(e, { explainVi: x.text, sources: x.sources ?? [] }); }
    const box = (await vault.readJson(WATCH_EVENTS, null)) ?? { users: {} };
    box.users[uid] = [...fresh.slice().reverse(), ...(box.users[uid] ?? [])].slice(0, rules.keepEvents);
    await vault.writeJson(WATCH_EVENTS, box);
    await vault.writeJson(WATCH_STATE, st);
    if (fresh.length && deliver) await safe(deliver, uid, fresh);
    return { tickers: tickers.length, events: fresh };
  }

  return {
    enabled: on,
    runFor,
    /** Gọi mỗi phút: trong cửa sổ của khung 11:40 / 15:40 ngày giao dịch, mỗi khung một lần / ngày cho mỗi chủ dự án. */
    async tick() {
      if (!on() || running) return running ?? null;
      const t = now(), m = vnMin(t), today = vnDay(t);
      if (!isTradingDay(new Date(t))) return null;
      const slot = rules.slots.find((s) => { const [h, mm] = s.at.split(":").map(Number); return m >= h * 60 + mm && m < h * 60 + mm + rules.windowMin; });
      if (!slot) return null;
      running = (async () => {
        const vault = getVault();
        const st = (await vault.readJson(WATCH_STATE, null)) ?? { users: {} };
        const done = st.ran ?? {};
        if (done[`${today}:${slot.id}`]) return [];
        done[`${today}:${slot.id}`] = true;
        for (const k of Object.keys(done)) if (!k.startsWith(today)) delete done[k];
        await vault.writeJson(WATCH_STATE, { ...st, ran: done });
        const out = [];
        for (const uid of owners()) out.push({ uid, ...(await runFor(uid)) });
        return out;
      })().finally(() => { running = null; });
      return running;
    },
    async events(uid, { limit = 50 } = {}) { const box = (await getVault().readJson(WATCH_EVENTS, null)) ?? { users: {} }; return (box.users[uid] ?? []).slice(0, Math.min(200, Math.max(1, Number(limit) || 50))); },
    status: () => ({ enabled: on(), rules: RULE_IDS.map((id) => ({ id, labelVi: RULE_VI[id] })), slots: rules.slots }),
  };
}
