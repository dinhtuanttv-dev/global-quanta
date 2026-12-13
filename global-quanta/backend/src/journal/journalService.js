// Nhật ký giao dịch — dịch vụ (JK + J3 + J9, 13/12/2026). Xem docs/journal/README.md.
//   Khoá riêng: mật khẩu Nhật ký (scrypt, khác mật khẩu đăng nhập), phiên mở khoá 10 phút trượt / tối đa 2 giờ, sai 5 lần khoá 15 phút
//   (mỗi lần khoá sau gấp đôi, tối đa 24 giờ; bộ đếm lưu trên đĩa nên khởi động lại không xoá), 10 mã khôi phục dùng một lần,
//   mã 6 số TOTP tuỳ chọn, nhật ký sự kiện bảo mật.
//   Bản ghi (lệnh khớp, cài đặt, báo cáo cuối ngày): mã hoá AES-256-GCM bằng khoá dữ liệu của người dùng (bọc bằng JOURNAL_KEK).
//   Nhận báo cáo cuối ngày qua khoá nhận chỉ-ghi: ghi được khi Nhật ký đang khoá, không đọc được gì bằng khoá đó.
// Mọi bảng journal_* chỉ ở Railway Volume (localFirstStore.isLocalOnlyTable).
import { randomUUID } from "node:crypto";
import {
  base32Encode, dedupKey, decryptJson, encryptJson, hashRecoveryCode, kekFingerprint, newDataKey, newRecoveryCodes, newToken,
  newTotpSecret, otpauthUri, sha256, unwrapDataKey, verifyTotp, wrapDataKey, base32Decode,
} from "./journalCrypto.js";
import { parseVpsEod } from "./vpsParser.js";

export const JOURNAL_TABLES = Object.freeze({
  lock: "journal_lock", keys: "journal_keys", sessions: "journal_sessions", records: "journal_records", events: "journal_events", intake: "journal_intake",
});
export const SESSION_IDLE_MS = 10 * 60_000;
export const SESSION_MAX_MS = 2 * 3600_000;
export const MAX_FAILS = 5;
export const BASE_LOCK_MS = 15 * 60_000;
export const MAX_LOCK_MS = 24 * 3600_000;
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 256;
export const MAX_IMPORT = 5000;
export const MAX_EVENTS = 500;
export const MAX_EOD_TEXT = 200_000;
export const KINDS = Object.freeze(["fill", "settings", "eod"]);

const T = JOURNAL_TABLES;
const err = (message, statusCode, extra = {}) => Object.assign(new Error(message), { statusCode, ...extra });
const isoDay = /^\d{4}-\d{2}-\d{2}$/;
export const validDate = (d) => typeof d === "string" && isoDay.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
const str = (v, max) => (v == null || v === "" ? null : String(v).slice(0, max));
const finite = (v) => (v == null || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : NaN);

export const DEFAULT_SETTINGS = Object.freeze({
  feeRate: null,          // phí môi giới / giá trị khớp — null = chưa nhập (không tự giả định)
  taxRate: 0.001,         // thuế bán chứng khoán 0,1% giá trị bán (Luật Thuế TNCN)
  capital: null,          // vốn để tính % rủi ro mỗi lệnh — null = chưa nhập
  rules: { requireStop: true, maxRiskPct: 0.02, maxOpenPositions: 10, noAveragingDown: true },
});

/** Chuẩn hoá một lệnh khớp; trả { fill } hoặc { reason }. Giá tính bằng đồng / cổ phiếu. */
export function normalizeFill(raw, { now = Date.now() } = {}) {
  if (!raw || typeof raw !== "object") return { reason: "Dòng trống." };
  const ticker = String(raw.ticker ?? "").trim().toUpperCase();
  if (!/^[A-Z0-9]{3,10}$/.test(ticker)) return { reason: "Mã chứng khoán không hợp lệ." };
  const side = String(raw.side ?? "").trim().toUpperCase();
  if (side !== "B" && side !== "S") return { reason: "Chiều lệnh phải là mua (B) hoặc bán (S)." };
  if (!validDate(raw.date)) return { reason: "Ngày giao dịch không hợp lệ (YYYY-MM-DD)." };
  if (Date.parse(`${raw.date}T00:00:00Z`) > now + 86_400_000) return { reason: "Ngày giao dịch ở tương lai." };
  const qty = Number(raw.qty);
  if (!Number.isInteger(qty) || qty <= 0 || qty > 1e9) return { reason: "Khối lượng phải là số nguyên dương." };
  const price = Number(raw.price);
  if (!Number.isFinite(price) || price <= 0 || price > 1e7) return { reason: "Giá không hợp lệ (đồng / cổ phiếu)." };
  const fee = finite(raw.fee), tax = finite(raw.tax), stop = finite(raw.stop);
  if (Number.isNaN(fee) || (fee != null && fee < 0)) return { reason: "Phí không hợp lệ." };
  if (Number.isNaN(tax) || (tax != null && tax < 0)) return { reason: "Thuế không hợp lệ." };
  if (Number.isNaN(stop) || (stop != null && (stop <= 0 || stop > 1e7))) return { reason: "Giá cắt lỗ không hợp lệ." };
  const time = raw.time == null || raw.time === "" ? null : String(raw.time).trim();
  if (time != null && !/^\d{2}:\d{2}(:\d{2})?$/.test(time)) return { reason: "Giờ khớp không hợp lệ (HH:MM)." };
  const source = ["csv", "manual", "vps"].includes(raw.source) ? raw.source : "manual";
  const tags = Array.isArray(raw.tags) ? raw.tags.map((t) => String(t).trim().slice(0, 30)).filter(Boolean).slice(0, 10) : [];
  return { fill: {
    ticker, side, date: raw.date, time, qty, price, fee, tax, stop: stop ?? null,
    orderNo: str(raw.orderNo, 40), setup: str(raw.setup, 60), note: str(raw.note, 500), tags, source,
  } };
}

/** Chuỗi chuẩn để chống nhập trùng (cùng số hiệu lệnh, hoặc cùng ngày-mã-chiều-KL-giá-giờ). */
export const fillCanonical = (f) => (f.orderNo
  ? `o|${f.date}|${f.ticker}|${f.side}|${f.orderNo}|${f.qty}|${f.price}`
  : `x|${f.date}|${f.ticker}|${f.side}|${f.qty}|${f.price}|${f.time ?? ""}`);

export function normalizeSettings(raw) {
  const s = raw && typeof raw === "object" ? raw : {};
  const rate = (v, max) => { const x = finite(v); return x == null ? null : Number.isFinite(x) && x >= 0 && x <= max ? x : undefined; };
  const out = { ...DEFAULT_SETTINGS, rules: { ...DEFAULT_SETTINGS.rules } };
  const feeRate = rate(s.feeRate, 0.05); if (feeRate === undefined) throw err("Tỷ lệ phí phải từ 0 đến 5%.", 400); out.feeRate = feeRate;
  const taxRate = rate(s.taxRate, 0.05); if (taxRate === undefined) throw err("Thuế bán phải từ 0 đến 5%.", 400); out.taxRate = taxRate ?? DEFAULT_SETTINGS.taxRate;
  const capital = finite(s.capital); if (Number.isNaN(capital) || (capital != null && (capital <= 0 || capital > 1e15))) throw err("Vốn không hợp lệ.", 400); out.capital = capital;
  const r = s.rules && typeof s.rules === "object" ? s.rules : {};
  if (r.requireStop != null) out.rules.requireStop = r.requireStop === true;
  if (r.noAveragingDown != null) out.rules.noAveragingDown = r.noAveragingDown === true;
  if (r.maxRiskPct != null) { const x = Number(r.maxRiskPct); if (!Number.isFinite(x) || x <= 0 || x > 0.2) throw err("Rủi ro tối đa mỗi lệnh phải từ 0 đến 20% vốn.", 400); out.rules.maxRiskPct = x; }
  if (r.maxOpenPositions != null) { const x = Number(r.maxOpenPositions); if (!Number.isInteger(x) || x < 1 || x > 100) throw err("Số vị thế tối đa phải từ 1 đến 100.", 400); out.rules.maxOpenPositions = x; }
  return out;
}

export function createJournalService({ store, kek, hashPassword, verifyPassword, burnPasswordCheck = async () => false, now = () => Date.now(), signalLedger = null, positionRisk = null, log = console }) {
  const kekFp = kek ? kekFingerprint(kek) : null;
  const dkCache = new Map();
  const queues = new Map();
  /** Tuần tự hoá thao tác đọc-sửa-ghi của một người dùng (đếm sai mật khẩu, mã khôi phục) — tránh hai yêu cầu song song cùng qua. */
  const serial = (userId, fn) => {
    const prev = queues.get(userId) ?? Promise.resolve();
    const next = prev.catch(() => {}).then(fn);
    queues.set(userId, next.finally(() => { if (queues.get(userId) === next) queues.delete(userId); }).catch(() => {}));
    return next;
  };
  const requireKek = () => { if (!kek) throw err("Nhật ký chưa cấu hình khoá chủ JOURNAL_KEK trên Gateway.", 503); };
  const one = async (table, eq) => (await store.selectRows(table, { eq, limit: 1 }))[0] ?? null;
  const lockRow = (userId) => one(T.lock, { user_id: userId });

  async function event(userId, type, meta = {}) {
    try {
      const at = new Date(now()).toISOString();
      await store.upsertRows(T.events, [{ user_id: userId, id: randomUUID(), at, type, ip: str(meta.ip, 64), ua: str(meta.ua, 160) }], "user_id,id");
      const all = await store.selectRows(T.events, { eq: { user_id: userId }, order: "at.desc" });
      for (const old of all.slice(MAX_EVENTS)) await store.deleteRows(T.events, { eq: { user_id: userId, id: old.id } });
    } catch (e) { log.warn?.(`[journal] ghi sự kiện lỗi: ${e.message}`); }
  }

  async function dataKey(userId, { create = false } = {}) {
    requireKek();
    if (dkCache.has(userId)) return dkCache.get(userId);
    let row = await one(T.keys, { user_id: userId });
    if (!row) {
      if (!create) throw err("Nhật ký chưa có dữ liệu.", 404);
      const dk = newDataKey();
      row = { user_id: userId, box: wrapDataKey(kek, userId, dk), kek_fp: kekFp, created_at: new Date(now()).toISOString() };
      await store.upsertRows(T.keys, [row], "user_id");
    }
    if (row.kek_fp !== kekFp) throw err("Khoá chủ JOURNAL_KEK khác khoá đã dùng để mã hoá Nhật ký. Đặt lại đúng khoá cũ.", 500);
    const dk = unwrapDataKey(kek, userId, row.box);
    dkCache.set(userId, dk);
    return dk;
  }

  const checkPassword = (p) => {
    const s = String(p ?? "");
    if ([...s].length < PASSWORD_MIN) throw err(`Mật khẩu Nhật ký cần ít nhất ${PASSWORD_MIN} ký tự.`, 400);
    if (s.length > PASSWORD_MAX) throw err("Mật khẩu Nhật ký quá dài.", 400);
    return s;
  };
  const lockedError = (until) => err(`Nhật ký tạm khoá do nhập sai nhiều lần. Thử lại sau ${new Date(until).toISOString()}.`, 423, { lockedUntil: new Date(until).toISOString(), retryAfterSec: Math.max(1, Math.ceil((until - now()) / 1000)) });

  /** Một lần nhập sai: tăng bộ đếm; đủ MAX_FAILS thì khoá (BASE × 2^cấp, tối đa 24 giờ). Trả lỗi để ném. */
  async function recordFailure(row, meta, type) {
    const fails = (row.fails ?? 0) + 1;
    let patch = { fails };
    if (fails >= MAX_FAILS) {
      const level = row.level ?? 0;
      const ms = Math.min(BASE_LOCK_MS * 2 ** level, MAX_LOCK_MS);
      patch = { fails: 0, level: level + 1, locked_until: now() + ms };
    }
    await store.upsertRows(T.lock, [{ ...row, ...patch, updated_at: new Date(now()).toISOString() }], "user_id");
    await event(row.user_id, type, meta);
    if (patch.locked_until) { await event(row.user_id, "locked", meta); return lockedError(patch.locked_until); }
    return err("Mật khẩu hoặc mã không đúng.", 401, { attemptsLeft: MAX_FAILS - fails });
  }

  async function newSession(userId) {
    const token = newToken();
    const t = now();
    await store.upsertRows(T.sessions, [{ token_hash: sha256(token), user_id: userId, created_at: t, touched_at: t, expires_at: t + SESSION_IDLE_MS, max_at: t + SESSION_MAX_MS }], "token_hash");
    // Dọn phiên đã hết hạn của người dùng này (không để bảng phiên phình ra).
    for (const old of await store.selectRows(T.sessions, { eq: { user_id: userId } })) if (old.expires_at <= t || old.max_at <= t) await store.deleteRows(T.sessions, { eq: { token_hash: old.token_hash } });
    return { token, expiresAt: new Date(t + SESSION_IDLE_MS).toISOString(), maxAt: new Date(t + SESSION_MAX_MS).toISOString(), idleMs: SESSION_IDLE_MS };
  }
  const revokeAll = (userId) => store.deleteRows(T.sessions, { eq: { user_id: userId } });

  const svc = {
    configured: () => Boolean(kek),

    async status(userId) {
      const row = await lockRow(userId);
      const keys = kek ? await one(T.keys, { user_id: userId }) : null;
      const lockedUntil = row?.locked_until && row.locked_until > now() ? new Date(row.locked_until).toISOString() : null;
      return {
        available: Boolean(kek), passwordSet: Boolean(row), lockedUntil, totp: Boolean(row?.totp_on),
        recoveryLeft: row ? (row.recovery ?? []).filter((r) => !r.used_at).length : 0,
        kekMismatch: Boolean(keys && keys.kek_fp !== kekFp),
        session: { idleMs: SESSION_IDLE_MS, maxMs: SESSION_MAX_MS },
      };
    },

    /** Đặt mật khẩu Nhật ký lần đầu (hoặc sau khi quản trị đặt lại). Trả 10 mã khôi phục — chỉ hiện MỘT lần. */
    setup(userId, { password, ip, ua } = {}) {
      return serial(userId, async () => {
        requireKek();
        if (await lockRow(userId)) throw err("Nhật ký đã có mật khẩu.", 409);
        const pw = checkPassword(password);
        const codes = newRecoveryCodes(10);
        const t = new Date(now()).toISOString();
        await dataKey(userId, { create: true });
        await store.upsertRows(T.lock, [{ user_id: userId, pw_hash: await hashPassword(pw), fails: 0, level: 0, locked_until: null, totp_on: false, totp_box: null, totp_pending: null, totp_last_step: -1,
          recovery: codes.map((c) => ({ h: hashRecoveryCode(c), used_at: null })), created_at: t, updated_at: t }], "user_id");
        await event(userId, "setup", { ip, ua });
        return { recoveryCodes: codes, ...(await newSession(userId)) };
      });
    },

    unlock(userId, { password, code, ip, ua } = {}) {
      return serial(userId, async () => {
        requireKek();
        const row = await lockRow(userId);
        if (!row) { await burnPasswordCheck(String(password ?? "")); throw err("Nhật ký chưa đặt mật khẩu.", 404); }
        if (row.locked_until && row.locked_until > now()) throw lockedError(row.locked_until);
        const okPw = await verifyPassword(String(password ?? "").slice(0, PASSWORD_MAX), row.pw_hash);
        let step = null;
        if (okPw && row.totp_on) {
          const dk = await dataKey(userId);
          const secret = base32Decode(decryptJson(dk, userId, "totp", "main", row.totp_box));
          step = verifyTotp(secret, code, { nowMs: now(), lastStep: row.totp_last_step ?? -1 });
        }
        if (!okPw || (row.totp_on && step == null)) throw await recordFailure(row, { ip, ua }, "unlock_failed");
        await store.upsertRows(T.lock, [{ ...row, fails: 0, level: 0, locked_until: null, totp_last_step: step ?? row.totp_last_step ?? -1, updated_at: new Date(now()).toISOString() }], "user_id");
        await event(userId, "unlock", { ip, ua });
        return newSession(userId);
      });
    },

    /** Kiểm phiên mở khoá + gia hạn trượt (tối đa 2 giờ từ lúc mở). Ném 401 khi hết hạn / sai / của người khác. */
    async verifySession(userId, token) {
      requireKek();
      if (!token || typeof token !== "string" || token.length > 100) throw err("Nhật ký đang khoá.", 401, { journalLocked: true });
      const row = await one(T.sessions, { token_hash: sha256(token) });
      const t = now();
      if (!row || row.user_id !== userId || t >= row.expires_at || t >= row.max_at) {
        if (row && row.user_id === userId) await store.deleteRows(T.sessions, { eq: { token_hash: row.token_hash } });
        throw err("Nhật ký đang khoá.", 401, { journalLocked: true });
      }
      const expires = Math.min(t + SESSION_IDLE_MS, row.max_at);
      if (t - row.touched_at > 30_000) await store.upsertRows(T.sessions, [{ ...row, touched_at: t, expires_at: expires }], "token_hash");
      return { expiresAt: new Date(t - row.touched_at > 30_000 ? expires : row.expires_at).toISOString() };
    },

    async lock(userId, token) {
      if (token) await store.deleteRows(T.sessions, { eq: { token_hash: sha256(token), user_id: userId } });
      await event(userId, "lock");
      return { ok: true };
    },

    changePassword(userId, token, { currentPassword, newPassword, ip, ua } = {}) {
      return serial(userId, async () => {
        const row = await lockRow(userId);
        if (!row) throw err("Nhật ký chưa đặt mật khẩu.", 404);
        if (row.locked_until && row.locked_until > now()) throw lockedError(row.locked_until);
        const next = checkPassword(newPassword);
        if (!(await verifyPassword(String(currentPassword ?? "").slice(0, PASSWORD_MAX), row.pw_hash))) throw await recordFailure(row, { ip, ua }, "password_change_failed");
        await store.upsertRows(T.lock, [{ ...row, pw_hash: await hashPassword(next), fails: 0, level: 0, updated_at: new Date(now()).toISOString() }], "user_id");
        // Thu hồi các phiên Nhật ký khác, giữ phiên đang dùng.
        const keep = token ? sha256(token) : null;
        for (const s of await store.selectRows(T.sessions, { eq: { user_id: userId } })) if (s.token_hash !== keep) await store.deleteRows(T.sessions, { eq: { token_hash: s.token_hash } });
        await event(userId, "password_changed", { ip, ua });
        return { ok: true };
      });
    },

    regenerateRecovery(userId, { password, ip, ua } = {}) {
      return serial(userId, async () => {
        const row = await lockRow(userId);
        if (!row) throw err("Nhật ký chưa đặt mật khẩu.", 404);
        if (row.locked_until && row.locked_until > now()) throw lockedError(row.locked_until);
        if (!(await verifyPassword(String(password ?? "").slice(0, PASSWORD_MAX), row.pw_hash))) throw await recordFailure(row, { ip, ua }, "recovery_regen_failed");
        const codes = newRecoveryCodes(10);
        await store.upsertRows(T.lock, [{ ...row, fails: 0, recovery: codes.map((c) => ({ h: hashRecoveryCode(c), used_at: null })), updated_at: new Date(now()).toISOString() }], "user_id");
        await event(userId, "recovery_regenerated", { ip, ua });
        return { recoveryCodes: codes };
      });
    },

    /** Quên mật khẩu: một mã khôi phục chưa dùng + mật khẩu mới. Tắt mã 6 số (có thể bật lại), thu hồi mọi phiên. Dữ liệu giữ nguyên. */
    recover(userId, { code, newPassword, ip, ua } = {}) {
      return serial(userId, async () => {
        requireKek();
        const row = await lockRow(userId);
        if (!row) throw err("Nhật ký chưa đặt mật khẩu.", 404);
        if (row.locked_until && row.locked_until > now()) throw lockedError(row.locked_until);
        const next = checkPassword(newPassword);
        const h = hashRecoveryCode(code);
        const list = row.recovery ?? [];
        const idx = list.findIndex((r) => !r.used_at && r.h === h);
        if (idx < 0) throw await recordFailure(row, { ip, ua }, "recover_failed");
        const t = new Date(now()).toISOString();
        const recovery = list.map((r, i) => (i === idx ? { ...r, used_at: t } : r));
        await store.upsertRows(T.lock, [{ ...row, pw_hash: await hashPassword(next), recovery, fails: 0, level: 0, locked_until: null, totp_on: false, totp_box: null, totp_pending: null, updated_at: t }], "user_id");
        await revokeAll(userId);
        await event(userId, "recovered", { ip, ua });
        return { recoveryLeft: recovery.filter((r) => !r.used_at).length, ...(await newSession(userId)) };
      });
    },

    /** Quản trị (MARKET_ADMIN_TOKEN): xoá mật khẩu Nhật ký + phiên của một người dùng. KHÔNG xoá dữ liệu, không xoá khoá dữ liệu. */
    adminReset(userId) {
      return serial(userId, async () => {
        await store.deleteRows(T.lock, { eq: { user_id: userId } });
        await revokeAll(userId);
        await event(userId, "admin_reset");
        return { ok: true };
      });
    },

    // ---------- Mã 6 số (TOTP) ----------
    totpBegin(userId) {
      return serial(userId, async () => {
        const row = await lockRow(userId);
        if (!row) throw err("Nhật ký chưa đặt mật khẩu.", 404);
        if (row.totp_on) throw err("Mã 6 số đã bật.", 409);
        const dk = await dataKey(userId);
        const secret = base32Encode(newTotpSecret());
        await store.upsertRows(T.lock, [{ ...row, totp_pending: encryptJson(dk, userId, "totp", "pending", secret), updated_at: new Date(now()).toISOString() }], "user_id");
        return { secret, uri: otpauthUri(secret) };
      });
    },
    totpConfirm(userId, { code, ip, ua } = {}) {
      return serial(userId, async () => {
        const row = await lockRow(userId);
        if (!row?.totp_pending) throw err("Chưa bắt đầu bật mã 6 số.", 400);
        const dk = await dataKey(userId);
        const secret = decryptJson(dk, userId, "totp", "pending", row.totp_pending);
        const step = verifyTotp(base32Decode(secret), code, { nowMs: now() });
        if (step == null) throw err("Mã 6 số không đúng — kiểm đồng hồ điện thoại rồi thử lại.", 400);
        await store.upsertRows(T.lock, [{ ...row, totp_on: true, totp_box: encryptJson(dk, userId, "totp", "main", secret), totp_pending: null, totp_last_step: step, updated_at: new Date(now()).toISOString() }], "user_id");
        await event(userId, "totp_on", { ip, ua });
        return { ok: true };
      });
    },
    totpDisable(userId, { password, code, ip, ua } = {}) {
      return serial(userId, async () => {
        const row = await lockRow(userId);
        if (!row?.totp_on) throw err("Mã 6 số chưa bật.", 400);
        if (row.locked_until && row.locked_until > now()) throw lockedError(row.locked_until);
        const okPw = await verifyPassword(String(password ?? "").slice(0, PASSWORD_MAX), row.pw_hash);
        const dk = await dataKey(userId);
        const step = okPw ? verifyTotp(base32Decode(decryptJson(dk, userId, "totp", "main", row.totp_box)), code, { nowMs: now(), lastStep: row.totp_last_step ?? -1 }) : null;
        if (step == null) throw await recordFailure(row, { ip, ua }, "totp_off_failed");
        await store.upsertRows(T.lock, [{ ...row, totp_on: false, totp_box: null, totp_last_step: step, fails: 0, updated_at: new Date(now()).toISOString() }], "user_id");
        await event(userId, "totp_off", { ip, ua });
        return { ok: true };
      });
    },

    async events(userId, limit = 100) {
      return (await store.selectRows(T.events, { eq: { user_id: userId }, order: "at.desc", limit: Math.min(Math.max(1, limit), MAX_EVENTS) }))
        .map((e) => ({ at: e.at, type: e.type, ip: e.ip ?? null, ua: e.ua ?? null }));
    },

    // ---------- Bản ghi mã hoá ----------
    async list(userId, kind) {
      if (!KINDS.includes(kind)) throw err("Loại bản ghi không hợp lệ.", 400);
      const row = await one(T.keys, { user_id: userId });
      if (!row) return [];
      const dk = await dataKey(userId);
      const rows = await store.selectRows(T.records, { eq: { user_id: userId, kind } });
      return rows.map((r) => ({ id: r.id, createdAt: r.created_at, updatedAt: r.updated_at, ...decryptJson(dk, userId, kind, r.id, r.box) }));
    },

    /** Nhập lệnh khớp: chuẩn hoá, chống trùng (khoá HMAC), lưu mã hoá. Trả số dòng thêm / trùng / bị loại kèm lý do. */
    importFills(userId, fills) {
      return serial(userId, async () => {
        if (!Array.isArray(fills)) throw err("Danh sách lệnh không hợp lệ.", 400);
        if (fills.length > MAX_IMPORT) throw err(`Tối đa ${MAX_IMPORT} dòng mỗi lần nhập.`, 413);
        const dk = await dataKey(userId, { create: true });
        const existing = new Set((await store.selectRows(T.records, { eq: { user_id: userId, kind: "fill" }, select: "dedup" })).map((r) => r.dedup));
        const seen = new Map();
        const rejected = [], rows = [];
        let duplicates = 0;
        const t = new Date(now()).toISOString();
        fills.forEach((raw, index) => {
          const { fill, reason } = normalizeFill(raw, { now: now() });
          if (!fill) { rejected.push({ index, reason }); return; }
          const base = fillCanonical(fill);
          const k = (seen.get(base) ?? 0) + 1; // lệnh giống hệt nhau trong cùng tệp (không số hiệu lệnh) là lệnh khác nhau
          seen.set(base, k);
          const dedup = dedupKey(dk, `${base}#${k}`);
          if (existing.has(dedup)) { duplicates++; return; }
          existing.add(dedup);
          const id = randomUUID();
          rows.push({ user_id: userId, id, kind: "fill", dedup, created_at: t, updated_at: t, box: encryptJson(dk, userId, "fill", id, fill) });
        });
        if (rows.length) await store.upsertRows(T.records, rows, "user_id,id");
        return { added: rows.length, duplicates, rejected: rejected.slice(0, 200), rejectedCount: rejected.length };
      });
    },

    /** Sửa phần ghi chú của một lệnh: cắt lỗ, thiết lập, ghi chú, nhãn, phí, thuế. Không sửa mã / ngày / KL / giá (xoá rồi nhập lại). */
    updateFill(userId, id, patch) {
      return serial(userId, async () => {
        const row = await one(T.records, { user_id: userId, kind: "fill", id: String(id) });
        if (!row) throw err("Không có lệnh này.", 404);
        const dk = await dataKey(userId);
        const cur = decryptJson(dk, userId, "fill", row.id, row.box);
        const p = patch && typeof patch === "object" ? patch : {};
        const merged = { ...cur };
        for (const k of ["stop", "setup", "note", "tags", "fee", "tax"]) if (k in p) merged[k] = p[k];
        const { fill, reason } = normalizeFill(merged, { now: now() });
        if (!fill) throw err(reason, 400);
        await store.upsertRows(T.records, [{ ...row, updated_at: new Date(now()).toISOString(), box: encryptJson(dk, userId, "fill", row.id, fill) }], "user_id,id");
        return { id: row.id, ...fill };
      });
    },

    async deleteFill(userId, id) {
      const n = await store.deleteRows(T.records, { eq: { user_id: userId, kind: "fill", id: String(id) } });
      if (!n) throw err("Không có lệnh này.", 404);
      return { ok: true };
    },

    async getSettings(userId) {
      const [s] = await svc.list(userId, "settings");
      if (!s) return { ...DEFAULT_SETTINGS, rules: { ...DEFAULT_SETTINGS.rules } };
      const { id: _i, createdAt: _c, updatedAt: _u, ...rest } = s;
      return normalizeSettings(rest);
    },
    async putSettings(userId, raw) {
      const value = normalizeSettings(raw);
      const dk = await dataKey(userId, { create: true });
      const t = new Date(now()).toISOString();
      await store.upsertRows(T.records, [{ user_id: userId, id: "main", kind: "settings", dedup: null, created_at: t, updated_at: t, box: encryptJson(dk, userId, "settings", "main", value) }], "user_id,id");
      return value;
    },

    // ---------- Nhận báo cáo cuối ngày (J9) ----------
    async createIntakeKey(userId) {
      requireKek();
      await dataKey(userId, { create: true });
      await store.deleteRows(T.intake, { eq: { user_id: userId } });
      const key = `jk_${newToken()}`;
      await store.upsertRows(T.intake, [{ key_hash: sha256(key), user_id: userId, created_at: new Date(now()).toISOString(), last_used_at: null, count: 0 }], "key_hash");
      await event(userId, "intake_key_created");
      return { key };
    },
    async revokeIntakeKey(userId) {
      await store.deleteRows(T.intake, { eq: { user_id: userId } });
      await event(userId, "intake_key_revoked");
      return { ok: true };
    },
    async intakeStatus(userId) {
      const row = await one(T.intake, { user_id: userId });
      return row ? { active: true, createdAt: row.created_at, lastUsedAt: row.last_used_at, count: row.count ?? 0 } : { active: false };
    },
    /** Apps Script gửi thư báo cáo cuối ngày. Khoá nhận chỉ GHI được; trả số liệu tối thiểu, không trả dữ liệu cũ. */
    async intakeEod(key, payload) {
      requireKek();
      if (typeof key !== "string" || !key.startsWith("jk_") || key.length > 80) throw err("Khoá nhận không hợp lệ.", 401);
      const reg = await one(T.intake, { key_hash: sha256(key) });
      if (!reg) throw err("Khoá nhận không hợp lệ.", 401);
      const p = payload && typeof payload === "object" ? payload : {};
      const text = String(p.text ?? "");
      if (!text.trim()) throw err("Thư trống.", 400);
      if (text.length > MAX_EOD_TEXT) throw err("Thư quá dài.", 413);
      const messageId = str(p.messageId, 200);
      const receivedAt = validDate(String(p.date ?? "").slice(0, 10)) ? String(p.date).slice(0, 10) : new Date(now() + 7 * 3600_000).toISOString().slice(0, 10);
      const userId = reg.user_id;
      // Tuần tự theo người dùng: Apps Script có thể gửi lại cùng thư song song (hết giờ chờ rồi thử lại) -> kiểm trùng rồi ghi phải là một bước.
      return serial(userId, async () => {
      const dk = await dataKey(userId, { create: true });
      const dedup = dedupKey(dk, `eod|${messageId ?? sha256(text)}`);
      const dup = await store.selectRows(T.records, { eq: { user_id: userId, kind: "eod", dedup }, limit: 1 });
      await store.upsertRows(T.intake, [{ ...reg, last_used_at: new Date(now()).toISOString(), count: (reg.count ?? 0) + (dup.length ? 0 : 1) }], "key_hash");
      if (dup.length) return { ok: true, duplicate: true };
      const parsed = parseVpsEod(text, { subject: str(p.subject, 300) });
      const id = randomUUID();
      const t = new Date(now()).toISOString();
      const value = { date: parsed.date ?? receivedAt, subject: str(p.subject, 300), parsed, text: text.slice(0, MAX_EOD_TEXT) };
      await store.upsertRows(T.records, [{ user_id: userId, id, kind: "eod", dedup, created_at: t, updated_at: t, box: encryptJson(dk, userId, "eod", id, value) }], "user_id,id");
      await event(userId, "eod_received");
      return { ok: true, duplicate: false, fields: Object.keys(parsed.summary ?? {}).length, holdings: parsed.holdings?.length ?? 0 };
      });
    },
    async deleteEod(userId, id) {
      const n = await store.deleteRows(T.records, { eq: { user_id: userId, kind: "eod", id: String(id) } });
      if (!n) throw err("Không có báo cáo này.", 404);
      return { ok: true };
    },

    // ---------- Nhãn tín hiệu (J7) & rủi ro vị thế (J8) ----------
    /** Tín hiệu Siêu quét của mỗi (mã, ngày mua) trong `lookbackDays` ngày lịch TRƯỚC ngày mua (tín hiệu cùng ngày mua không tính). */
    async signalTags(items, { lookbackDays = 30 } = {}) {
      if (!Array.isArray(items) || items.length > 500) throw err("Tối đa 500 lệnh mỗi lần.", 400);
      const valid = items.filter((x) => x && /^[A-Z0-9]{3,10}$/.test(String(x.ticker)) && validDate(x.buyDate));
      const coverage = signalLedger ? await signalLedger.coverage() : null;
      const out = [];
      for (const it of valid) {
        const from = new Date(Date.parse(`${it.buyDate}T00:00:00Z`) - lookbackDays * 86_400_000).toISOString().slice(0, 10);
        const covered = Boolean(coverage?.firstDate && coverage.firstDate <= from);
        const rows = signalLedger ? await signalLedger.between(it.ticker, from, it.buyDate) : [];
        const signals = rows.filter((r) => r.signal_date < it.buyDate)
          .map((r) => ({ signal: r.signal, date: r.signal_date, direction: r.direction ?? null }))
          .sort((a, b) => b.date.localeCompare(a.date));
        out.push({ ticker: it.ticker, buyDate: it.buyDate, covered, signals });
      }
      return { lookbackDays, ledgerFrom: coverage?.firstDate ?? null, items: out };
    },
    async positionRisk(positions) {
      if (!positionRisk) throw err("Chưa nối dịch vụ rủi ro.", 503);
      if (!Array.isArray(positions) || !positions.length || positions.length > 40) throw err("Cần 1–40 vị thế.", 400);
      const clean = positions.map((p) => ({ ticker: String(p?.ticker ?? "").toUpperCase(), weight: Number(p?.weight) }));
      if (clean.some((p) => !/^[A-Z0-9]{3,10}$/.test(p.ticker) || !Number.isFinite(p.weight) || p.weight <= 0 || p.weight > 1)) throw err("Vị thế không hợp lệ (mã, tỷ trọng 0–1).", 400);
      if (new Set(clean.map((p) => p.ticker)).size !== clean.length) throw err("Mỗi mã chỉ một dòng.", 400);
      const sum = clean.reduce((a, p) => a + p.weight, 0);
      if (sum > 1.0001) throw err("Tổng tỷ trọng vượt 100%.", 400);
      return positionRisk(clean);
    },
  };
  return svc;
}
