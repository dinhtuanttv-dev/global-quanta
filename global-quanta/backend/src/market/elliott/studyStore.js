// EW-51 · Elliott v5.1 — KHO SNAPSHOT có phiên bản + SỔ GIẢ THUYẾT phía máy chủ (docs/elliott-pro-v5-wave-school/07 §2–3). Sau cờ FEATURE_ELLIOTT_STUDY.
//   Snapshot: mỗi mã một tệp nén, CHỈ GHI THÊM. Lần đầu lưu cả chuỗi; các lần sau chỉ lưu nến mới / nến bị nguồn sửa kèm giờ máy chủ NHẬN được.
//   `at(symbol, giờ)` dựng lại đúng những gì hệ thống đã có lúc đó. Nến có trước lần chụp đầu tiên: knownAt = null (không giả lập giờ nhận).
//   Sổ: bản đã khoá không sửa, không xoá; sửa giả thuyết = bản mới nối bản trước. Máy chủ đặt giờ khoá, phiên khoá, mã snapshot, giá đối chiếu.
//   Kết quả đã chốt ghi thành sự kiện riêng một lần duy nhất. MÔ TẢ · chưa kiểm định; không ghi vào sổ v5.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { study51 } from "../vendor/quantCore.mjs";
import { conflictError } from "../watchlists/revision.js";
import { normalizeMapSymbol } from "../watchlists/userElliottMap.js";

export const STUDY_SNAPSHOT_VERSION = "ew51-snap-1";
export const STUDY_TABLE = "market_user_elliott_study";
export const STUDY_EVENTS_TABLE = "market_user_elliott_study_events";
export const STUDY_KV_LAST = "elliott:v51:lastRun";
export const STUDY_LIMITS = Object.freeze({ perUser: 300, perSymbol: 60, jobSymbols: 100, minFreeMb: 25, basisBars: 5 });

const bad = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TERMINAL = new Set(["CROSSED", "INVALID", "EXPIRED"]);
const sha = (x) => crypto.createHash("sha256").update(typeof x === "string" ? x : JSON.stringify(x)).digest("hex").slice(0, 32);
const same = (a, b) => a && b && a[1] === b[1] && a[2] === b[2] && a[3] === b[3] && a[4] === b[4] && a[5] === b[5];
const toBar = ([date, open, high, low, close, volume]) => ({ date, open, high, low, close, volume });

export function studyDirFromEnv(env = process.env, cwd = process.cwd()) {
  if (env.RAILWAY_VOLUME_MOUNT_PATH) return `${env.RAILWAY_VOLUME_MOUNT_PATH.replace(/\/+$/, "")}/elliott/study`;
  return path.resolve(cwd, "data", "elliott", "study");
}

/** MB còn trống trên ổ chứa thư mục; null = không đo được. */
export function freeMbOf(dir) {
  let d = dir;
  while (!fs.existsSync(d) && path.dirname(d) !== d) d = path.dirname(d);
  try { const s = fs.statfsSync(d); return Math.round((Number(s.bavail) * Number(s.bsize)) / 1048576); } catch { return null; }
}

/** Bỏ nến hôm nay khi chưa tới 16:00 giờ VN. */
export function closedRows(rows, nowMs) {
  const { today, closed } = study51.vnClock(nowMs);
  return rows.filter((r) => r[0] < today || (r[0] === today && closed));
}

/** Dựng chuỗi nến từ nhật ký snapshot tới lượt `seq`. known: ngày -> giờ máy chủ nhận GIÁ TRỊ hiện có (null = có trước lần chụp đầu). */
export function reconstruct(doc, seq) {
  const map = new Map(), known = new Map();
  for (const e of doc.log) {
    if (e.seq > seq) break;
    if (e.full) { const keep = new Map(known); map.clear(); known.clear(); for (const r of e.rows) { map.set(r[0], r); known.set(r[0], e.reason === "first" ? null : keep.has(r[0]) ? keep.get(r[0]) : e.receivedAt); } continue; }
    for (const r of e.rows) { map.set(r[0], r); known.set(r[0], e.receivedAt); }
    for (const d of e.gone ?? []) { map.delete(d); known.delete(d); }
  }
  return { rows: [...map.values()].sort((a, b) => (a[0] < b[0] ? -1 : 1)), known };
}

/** Bản ghi kế tiếp, hoặc null nếu dữ liệu không đổi. */
export function nextEntry(doc, rows, receivedAt) {
  const last = doc?.log.at(-1);
  if (!last) return { seq: 1, reason: "first", receivedAt, asOf: rows.at(-1)[0], hash: sha(rows), full: true, rows };
  const hash = sha(rows);
  if (hash === last.hash) return null;
  const prev = new Map(reconstruct(doc, last.seq).rows.map((r) => [r[0], r]));
  const now = new Set(rows.map((r) => r[0]));
  const changed = rows.filter((r) => !same(prev.get(r[0]), r)), gone = [...prev.keys()].filter((d) => !now.has(d));
  const revised = changed.filter((r) => prev.has(r[0])).length + gone.length;
  const base = { seq: last.seq + 1, receivedAt, asOf: rows.at(-1)[0], hash };
  // Đổi gốc giá (quyền, chia tách) sửa gần hết chuỗi: lưu lại cả chuỗi. Còn lại chỉ lưu phần đổi.
  if (revised > 60) return { ...base, reason: "rebase", full: true, rows };
  return { ...base, reason: revised ? "revision" : "new-bars", rows: changed, ...(gone.length ? { gone } : {}) };
}

const text = (v, max, name) => { const s = String(v ?? "").trim(); if (!s || s.length > max) throw bad(`${name} thiếu hoặc quá dài.`); return s; };
const price = (v, name) => { if (typeof v !== "number" || !Number.isFinite(v) || v <= 0 || v > 1e9) throw bad(`${name} phải là số dương.`); return v; };

/** Kiểm bản gửi lên: sai thì báo lỗi, không tự sửa. */
export function validateDraft(b) {
  if (!b || typeof b !== "object" || Array.isArray(b)) throw bad("Thiếu dữ liệu.");
  if (!UUID.test(String(b.id))) throw bad("id không hợp lệ.");
  if (b.parentId != null && !UUID.test(String(b.parentId))) throw bad("parentId không hợp lệ.");
  if (!["D", "W", "M"].includes(b.frame)) throw bad("Khung không hợp lệ.");
  if (b.side !== 1 && b.side !== -1) throw bad("Hướng không hợp lệ.");
  if (!Number.isInteger(b.expires) || b.expires < 1 || b.expires > 600) throw bad("Hạn phải từ 1 đến 600 kỳ.");
  if (!study51.CHANGE_REASONS.includes(b.changeReason)) throw bad("Loại thay đổi không hợp lệ.");
  if ((b.parentId == null) !== (b.changeReason === "first")) throw bad("Bản đầu không có bản trước; bản sửa phải nêu loại thay đổi.");
  const level = price(b.level, "Ngưỡng"), invalid = b.invalid == null ? null : price(b.invalid, "Mức vô hiệu");
  if (invalid != null && b.side * (level - invalid) <= 0) throw bad("Mức vô hiệu phải nằm phía sau ngưỡng.");
  return { id: b.id, parentId: b.parentId ?? null, symbol: normalizeMapSymbol(b.symbol), frame: b.frame, side: b.side, level, invalid, expires: b.expires,
    branch: text(b.branch, 200, "Nhánh"), reason: text(b.reason, 160, "Lý do"), changeReason: b.changeReason, policy: text(b.policy, 4000, "Thông số") };
}

export function createElliottStudy({ store, history, dir = studyDirFromEnv(), now = () => Date.now(), log = console, freeMb = () => freeMbOf(dir) }) {
  const queues = new Map();
  /** Mọi lượt đọc-kiểm-ghi cùng khoá chạy nối đuôi: hai yêu cầu song song không ghi đè nhau. */
  const serial = (key, fn) => {
    const run = (queues.get(key) ?? Promise.resolve()).catch(() => {}).then(fn);
    queues.set(key, run);
    void run.catch(() => {}).finally(() => { if (queues.get(key) === run) queues.delete(key); });
    return run;
  };
  const fileOf = (symbol) => path.join(dir, `${symbol}.json.gz`);
  function read(symbol) {
    const file = fileOf(symbol);
    if (!fs.existsSync(file)) return null;
    // Tệp hỏng thì báo lỗi và giữ nguyên tệp, không coi là "chưa có" rồi ghi đè.
    try { const d = JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString("utf8")); if (d.version !== STUDY_SNAPSHOT_VERSION || !d.log?.length) throw new Error("sai phiên bản"); return d; }
    catch (e) { throw bad(`Không đọc được kho snapshot ${symbol}: ${e.message}`, 503); }
  }
  function write(doc) {
    fs.mkdirSync(dir, { recursive: true });
    const file = fileOf(doc.symbol), tmp = `${file}.tmp-${process.pid}`;
    try { fs.writeFileSync(tmp, zlib.gzipSync(JSON.stringify(doc))); fs.renameSync(tmp, file); }
    catch (e) { try { fs.unlinkSync(tmp); } catch { /* chưa tạo */ } throw bad(`Không ghi được kho snapshot: ${e.code ?? e.message}`, 503); }
  }

  /** Chụp bản dữ liệu hiện tại nếu có thay đổi. Nguồn cũ -> không chụp. */
  const capture = (symbol) => serial(`s:${symbol}`, async () => {
    const h = await history.get({ symbol, tf: "D" });
    if (h.stale) return { symbol, awaitingData: true };
    const rows = closedRows(h.rows, now());
    if (rows.length < 2) return { symbol, skipped: "thiếu nến" };
    const doc = read(symbol), entry = nextEntry(doc, rows, new Date(now()).toISOString());
    if (!entry) return { symbol, seq: doc.log.at(-1).seq, unchanged: true };
    const free = freeMb();
    if (free != null && free < STUDY_LIMITS.minFreeMb) throw bad(`Ổ dữ liệu chỉ còn ${free} MB, tạm dừng chụp snapshot.`, 503);
    write({ version: STUDY_SNAPSHOT_VERSION, symbol, log: [...(doc?.log ?? []), entry] });
    return { symbol, seq: entry.seq, reason: entry.reason };
  });

  const brief = (symbol, e) => ({ id: `${symbol}@${e.seq}`, seq: e.seq, reason: e.reason, receivedAt: e.receivedAt, asOf: e.asOf, hash: e.hash, changed: e.full ? null : e.rows.length });
  async function exchangeOf(symbol) {
    const u = (await store.getKv("scanner:universe").catch(() => null))?.value?.tickers ?? [];
    return u.find((t) => t.ticker === symbol)?.exchange ?? null;
  }
  async function versions(symbol) {
    const doc = read(symbol);
    return { symbol, exchange: await exchangeOf(symbol), versions: (doc?.log ?? []).map((e) => brief(symbol, e)).reverse().slice(0, 400) };
  }
  /** Dữ liệu hệ thống ĐÃ CÓ tại thời điểm `at` (ISO). */
  function snapshotAt(symbol, at) {
    const t = Date.parse(at);
    if (!Number.isFinite(t)) throw bad("Thời điểm không hợp lệ.");
    const doc = read(symbol), e = doc?.log.filter((x) => Date.parse(x.receivedAt) <= t).at(-1);
    if (!e) throw bad("Chưa có bản dữ liệu nào tại thời điểm này.", 404);
    const { rows, known } = reconstruct(doc, e.seq);
    return { symbol, ...brief(symbol, e), rows, knownAt: Object.fromEntries([...known].filter(([, v]) => v)) };
  }

  async function calendar(symbol, rows) {
    if (symbol === "VNINDEX") return rows.map((r) => r[0]);
    const h = await history.get({ symbol: "VNINDEX", tf: "D" }).catch(() => null);
    return h && !h.stale ? h.rows.map((r) => r[0]) : [];
  }
  const eventsOf = async (userId, eq = {}) => (await store.selectRows(STUDY_EVENTS_TABLE, { eq: { user_id: userId, ...eq } })).map((r) => r.doc);

  /** Chấm các bản của một mã; kết quả chốt được ghi một lần và không bao giờ tính lại. */
  async function evaluate(userId, symbol, revisions) {
    const settled = new Map((await eventsOf(userId, { symbol })).map((e) => [e.revisionId, e]));
    const open = revisions.filter((r) => !settled.has(r.id));
    let bars = null, cal = [], stale = false;
    if (open.length) {
      const h = await history.get({ symbol, tf: "D" });
      stale = !!h.stale; const rows = closedRows(h.rows, now()); bars = rows.map(toBar); cal = await calendar(symbol, rows);
      const fresh = [];
      for (const r of open) {
        const res = study51.evaluateLive(r, study51.aggregate(bars, r.frame, h.closeOnlyUntil ?? null, cal, study51.vnClock(now())), bars);
        if (stale || !TERMINAL.has(res.state)) { settled.set(r.id, { ...res, revisionId: r.id, live: true, stale }); continue; }
        const key = study51.eventKey({ study: study51.STUDY_51, hypothesis: r.hypothesisId, revision: r.revision, symbol, frame: r.frame, mode: "LIVE", snapshot: r.snapshotId, exclude: [], condition: "cross", type: res.state, period: res.period });
        const ev = { ...res, revisionId: r.id, key, recordedAt: new Date(now()).toISOString() };
        settled.set(r.id, ev); fresh.push({ user_id: userId, id: r.id, symbol, doc: ev });
      }
      if (fresh.length) await store.upsertRows(STUDY_EVENTS_TABLE, fresh, "user_id,id");
    }
    return revisions.map((r) => ({ ...r, result: settled.get(r.id) }));
  }

  const rowsOf = async (userId, eq = {}) => (await store.selectRows(STUDY_TABLE, { eq: { user_id: userId, ...eq } })).map((r) => r.doc);
  const list = (userId, symbol) => serial(`u:${userId}`, async () => {
    const revisions = (await rowsOf(userId, { symbol })).sort((a, b) => (a.frozenAt < b.frozenAt ? 1 : -1));
    return { symbol, revisions: await evaluate(userId, symbol, revisions) };
  });

  const add = (userId, body) => serial(`u:${userId}`, async () => {
    const d = validateDraft(body), all = await rowsOf(userId), mine = all.filter((r) => r.symbol === d.symbol);
    const again = all.find((r) => r.id === d.id);
    if (again) {
      // Gửi lại do mạng chập chờn: cùng nội dung thì trả bản cũ, khác nội dung thì từ chối.
      if (Object.keys(d).every((k) => again[k] === d[k])) return { revision: again, repeated: true };
      throw conflictError(again);
    }
    if (all.length >= STUDY_LIMITS.perUser || mine.length >= STUDY_LIMITS.perSymbol) throw bad(`Sổ đã đầy (${STUDY_LIMITS.perSymbol} bản mỗi mã, ${STUDY_LIMITS.perUser} bản mỗi tài khoản).`, 409);
    const parent = d.parentId ? mine.find((r) => r.id === d.parentId) : null;
    if (d.parentId && !parent) throw bad("Không có bản trước.", 404);
    const chain = parent ? mine.filter((r) => r.hypothesisId === parent.hypothesisId).sort((a, b) => b.revision - a.revision) : [];
    if (parent && chain[0].id !== parent.id) throw conflictError(chain[0]);
    if (parent && parent.frame !== d.frame) throw bad("Bản sửa phải giữ khung của giả thuyết; đổi khung thì lập giả thuyết mới.");
    const cap = await capture(d.symbol);
    if (cap.awaitingData || cap.skipped) throw bad("Dữ liệu của mã chưa sẵn sàng, chưa khoá được.", 503);
    const { rows } = reconstruct(read(d.symbol), cap.seq), cal = await calendar(d.symbol, rows);
    const periods = study51.aggregate(rows.map(toBar), d.frame, null, cal, study51.vnClock(now())).filter((p) => !p.provisional);
    if (!periods.length) throw bad("Chưa có kỳ đã đóng ở khung này.");
    const revision = { ...d, hypothesisId: parent?.hypothesisId ?? d.id, revision: parent ? parent.revision + 1 : 1, frozenAt: new Date(now()).toISOString(), lock: periods.at(-1).date,
      snapshotId: `${d.symbol}@${cap.seq}`, basis: rows.slice(-STUDY_LIMITS.basisBars).map((r) => ({ date: r[0], close: r[4] })), ruleVersion: study51.RULES_51, runMode: "LIVE" };
    await store.upsertRows(STUDY_TABLE, [{ user_id: userId, id: d.id, symbol: d.symbol, doc: revision, received_at: revision.frozenAt }], "user_id,id");
    return { revision, repeated: false };
  });

  async function run() {
    const u = (await store.getKv("scanner:universe").catch(() => null))?.value?.tickers ?? [];
    const booked = (await store.selectRows(STUDY_TABLE, {})).map((r) => ({ userId: r.user_id, symbol: r.symbol }));
    const have = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".json.gz")).map((f) => f.slice(0, -8)) : [];
    // Mã đang có sổ luôn được chụp trước, rồi tới mã đã có kho, rồi mã thanh khoản cao của danh mục quét.
    const symbols = [...new Set(["VNINDEX", ...booked.map((x) => x.symbol), ...have, ...u.slice(0, 59).map((t) => t.ticker)])].slice(0, STUDY_LIMITS.jobSymbols);
    const out = { at: new Date(now()).toISOString(), symbols: symbols.length, added: 0, unchanged: 0, waiting: 0, failed: 0, scored: 0 };
    for (const s of symbols) {
      try { const r = await capture(s); if (r.awaitingData || r.skipped) out.waiting++; else if (r.unchanged) out.unchanged++; else out.added++; }
      catch (e) { out.failed++; log.warn?.(`[elliott-v51] ${s}: ${e.message}`); if (e.statusCode === 503 && /Ổ dữ liệu/.test(e.message)) break; }
      await new Promise((r) => setImmediate(r)); // nhường vòng lặp: nén và so 3.500 nến là việc đồng bộ
    }
    for (const k of new Set(booked.map((x) => `${x.userId}|${x.symbol}`))) {
      const i = k.lastIndexOf("|");
      try { await list(k.slice(0, i), k.slice(i + 1)); out.scored++; } catch (e) { out.failed++; log.warn?.(`[elliott-v51] chấm sổ: ${e.message}`); }
    }
    await store.setKv(STUDY_KV_LAST, out).catch(() => {});
    return out;
  }
  return { capture, versions, snapshotAt, list, add, run };
}
