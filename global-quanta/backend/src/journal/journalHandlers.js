// Nhật ký giao dịch — xử lý yêu cầu HTTP, tách khỏi express để test không cần cài gói (routes/journal.js chỉ nối vào Router).
// Mỗi handler nhận req kiểu express ({ headers, body, params, query }) và trả { status, body }.
//   Cổng 1: công tắc FEATURE_JOURNAL tắt -> 404 { disabled: true } cho MỌI đường (giống featureGate của Cổng 0 / Cycle3D).
//   Cổng 2: phiên đăng nhập chung (Bearer) -> userId. Riêng /intake/eod dùng khoá nhận chỉ-ghi, /admin/reset dùng MARKET_ADMIN_TOKEN.
//   Cổng 3 (requireJournal): mã mở khoá Nhật ký ở header X-Journal-Token, của đúng người dùng, chưa hết hạn.
import { featureGate } from "../market/featureFlags.js";

export const JOURNAL_TOKEN_HEADER = "x-journal-token";
export const INTAKE_HEADER = "x-journal-intake";

/** Giới hạn số lần theo khoá trong cửa sổ trượt (bộ nhớ). Dùng cho mở khoá / đặt / khôi phục theo IP và nhận thư theo khoá. */
export function createRateLimiter({ max, windowMs, now = () => Date.now() }) {
  const hits = new Map();
  return {
    take(key) {
      const t = now();
      const list = (hits.get(key) ?? []).filter((x) => t - x < windowMs);
      if (list.length >= max) { hits.set(key, list); return { ok: false, retryAfterSec: Math.ceil((windowMs - (t - list[0])) / 1000) }; }
      list.push(t);
      hits.set(key, list);
      if (hits.size > 10_000) for (const [k, v] of hits) if (!v.some((x) => t - x < windowMs)) hits.delete(k);
      return { ok: true };
    },
  };
}

const ok = (body, status = 200) => ({ status, body });
const fail = (e) => {
  const status = e?.statusCode ?? 500;
  const body = { error: status >= 500 && !e?.statusCode ? "Lỗi máy chủ Nhật ký." : e?.message ?? "Lỗi." };
  for (const k of ["lockedUntil", "retryAfterSec", "attemptsLeft", "journalLocked"]) if (e?.[k] != null) body[k] = e[k];
  return { status, body };
};

export function createJournalHandlers({ getService, getFeatures, verifyUser, isAdminReq, ipOf, findUserIdByEmail, now = () => Date.now() }) {
  const authLimiter = createRateLimiter({ max: 30, windowMs: 15 * 60_000, now });
  const intakeLimiter = createRateLimiter({ max: 60, windowMs: 3600_000, now });
  const meta = (req) => ({ ip: ipOf(req), ua: String(req.headers?.["user-agent"] ?? "").slice(0, 160) });

  const wrap = (fn) => async (req) => {
    try {
      const gate = featureGate(getFeatures(), "journal");
      if (gate) return { status: gate.status, body: gate.body };
      return await fn(req);
    } catch (e) {
      if ((e?.statusCode ?? 500) >= 500) console.error("[journal]", e?.message);
      return fail(e);
    }
  };
  const user = async (req) => {
    try { return await verifyUser(req.headers?.authorization); } catch (e) { throw Object.assign(new Error("Cần đăng nhập."), { statusCode: e?.statusCode === 403 ? 403 : 401 }); }
  };
  const limited = (req) => {
    const r = authLimiter.take(`ip:${ipOf(req)}`);
    if (!r.ok) throw Object.assign(new Error("Thử quá nhiều lần — đợi một lúc rồi thử lại."), { statusCode: 429, retryAfterSec: r.retryAfterSec });
  };
  /** Cổng 3: phiên đăng nhập chung + mã mở khoá Nhật ký. Trả { userId, token, expiresAt }. */
  const requireJournal = async (req) => {
    const userId = await user(req);
    const token = req.headers?.[JOURNAL_TOKEN_HEADER];
    const { expiresAt } = await getService().verifySession(userId, typeof token === "string" ? token : null);
    return { userId, token, expiresAt };
  };
  const guarded = (fn) => wrap(async (req) => {
    const ctx = await requireJournal(req);
    const r = await fn(req, ctx);
    const body = r.body && typeof r.body === "object" && !Array.isArray(r.body) ? { ...r.body, sessionExpiresAt: ctx.expiresAt } : r.body;
    return { status: r.status, body };
  });
  const s = () => getService();
  const b = (req) => (req.body && typeof req.body === "object" ? req.body : {});

  return {
    requireJournal,
    status: wrap(async (req) => ok(await s().status(await user(req)))),
    setup: wrap(async (req) => { limited(req); const u = await user(req); return ok(await s().setup(u, { password: b(req).password, ...meta(req) }), 201); }),
    unlock: wrap(async (req) => { limited(req); const u = await user(req); return ok(await s().unlock(u, { password: b(req).password, code: b(req).code, ...meta(req) })); }),
    recover: wrap(async (req) => { limited(req); const u = await user(req); return ok(await s().recover(u, { code: b(req).code, newPassword: b(req).newPassword, ...meta(req) })); }),
    lock: wrap(async (req) => { const u = await user(req); const t = req.headers?.[JOURNAL_TOKEN_HEADER]; return ok(await s().lock(u, typeof t === "string" ? t : null)); }),

    adminReset: wrap(async (req) => {
      if (!isAdminReq(req)) return { status: 403, body: { error: "Cần MARKET_ADMIN_TOKEN." } };
      const email = String(b(req).email ?? "").trim().toLowerCase();
      const userId = email ? await findUserIdByEmail(email) : null;
      if (!userId) return { status: 404, body: { error: "Không có tài khoản này." } };
      return ok(await s().adminReset(userId));
    }),

    intakeEod: wrap(async (req) => {
      const key = req.headers?.[INTAKE_HEADER];
      // Giới hạn theo KHOÁ, không theo IP: Apps Script của Google gửi từ nhiều IP khác nhau nên khoá + IP gần như không bao giờ chạm trần.
      const r = intakeLimiter.take(`k:${String(key ?? "").slice(0, 24)}`);
      if (!r.ok) return { status: 429, body: { error: "Gửi quá nhiều thư trong một giờ.", retryAfterSec: r.retryAfterSec } };
      return ok(await s().intakeEod(typeof key === "string" ? key : null, b(req)));
    }),

    fills: guarded(async (req, { userId }) => ok({ fills: await s().list(userId, "fill") })),
    importFills: guarded(async (req, { userId }) => ok(await s().importFills(userId, b(req).fills))),
    updateFill: guarded(async (req, { userId }) => ok({ fill: await s().updateFill(userId, req.params?.id, b(req)) })),
    deleteFill: guarded(async (req, { userId }) => ok(await s().deleteFill(userId, req.params?.id))),
    getSettings: guarded(async (req, { userId }) => ok({ settings: await s().getSettings(userId) })),
    putSettings: guarded(async (req, { userId }) => ok({ settings: await s().putSettings(userId, b(req).settings) })),
    eod: guarded(async (req, { userId }) => ok({ reports: (await s().list(userId, "eod")).sort((x, y) => String(y.date).localeCompare(String(x.date))) })),
    deleteEod: guarded(async (req, { userId }) => ok(await s().deleteEod(userId, req.params?.id))),
    events: guarded(async (req, { userId }) => ok({ events: await s().events(userId, 100) })),
    changePassword: guarded(async (req, { userId, token }) => ok(await s().changePassword(userId, token, { currentPassword: b(req).currentPassword, newPassword: b(req).newPassword, ...meta(req) }))),
    regenerateRecovery: guarded(async (req, { userId }) => ok(await s().regenerateRecovery(userId, { password: b(req).password, ...meta(req) }))),
    totpBegin: guarded(async (req, { userId }) => ok(await s().totpBegin(userId))),
    totpConfirm: guarded(async (req, { userId }) => ok(await s().totpConfirm(userId, { code: b(req).code, ...meta(req) }))),
    totpDisable: guarded(async (req, { userId }) => ok(await s().totpDisable(userId, { password: b(req).password, code: b(req).code, ...meta(req) }))),
    intakeStatus: guarded(async (req, { userId }) => ok(await s().intakeStatus(userId))),
    createIntakeKey: guarded(async (req, { userId }) => ok(await s().createIntakeKey(userId), 201)),
    revokeIntakeKey: guarded(async (req, { userId }) => ok(await s().revokeIntakeKey(userId))),
    signals: guarded(async (req) => ok(await s().signalTags(b(req).items))),
    risk: guarded(async (req) => ok({ risk: await s().positionRisk(b(req).positions) })),
  };
}
