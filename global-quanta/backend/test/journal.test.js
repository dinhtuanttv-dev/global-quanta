// Nhật ký giao dịch (JK + J3 + J9, 13/12/2026): khoá riêng, mã hoá khi lưu, chống trùng, khôi phục, nhận thư, cổng HTTP.
// Không cần gói ngoài: kho bộ nhớ + handlers tách khỏi express.
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createMemoryStore } from "../src/market/store/memoryStore.js";
import { isLocalOnlyTable } from "../src/market/store/localFirstStore.js";
import { burnPasswordCheck, hashPassword, verifyPassword } from "../src/auth/crypto.js";
import {
  base32Decode, base32Encode, decryptJson, encryptJson, hotp, newDataKey, parseKek, verifyTotp, hashRecoveryCode, normalizeRecoveryCode,
} from "../src/journal/journalCrypto.js";
import { BASE_LOCK_MS, JOURNAL_TABLES, MAX_FAILS, SESSION_IDLE_MS, SESSION_MAX_MS, createJournalService, normalizeFill, normalizeSettings } from "../src/journal/journalService.js";
import { createJournalHandlers } from "../src/journal/journalHandlers.js";
import { parseNumberVN, parseVpsEod, htmlToText } from "../src/journal/vpsParser.js";

const KEK = randomBytes(32);
const clock = (start = Date.parse("2026-12-13T03:00:00Z")) => { let t = start; return { now: () => t, add: (ms) => { t += ms; } }; };
const mk = ({ store = createMemoryStore(), kek = KEK, c = clock(), ...rest } = {}) => ({ store, c, svc: createJournalService({ store, kek, hashPassword, verifyPassword, burnPasswordCheck, now: c.now, log: { warn() {} }, ...rest }) });
const PW = "mat-khau-nhat-ky-1";
const fill = (o = {}) => ({ ticker: "FPT", side: "B", date: "2026-12-01", qty: 1000, price: 95500, fee: 143, source: "csv", ...o });

test("bảng journal_* chỉ ở Railway Volume", () => {
  for (const t of Object.values(JOURNAL_TABLES)) assert.equal(isLocalOnlyTable(t), true, t);
});

test("khoá chủ: chỉ nhận đúng 32 byte base64 / base64url", () => {
  assert.equal(parseKek(KEK.toString("base64")).equals(KEK), true);
  assert.equal(parseKek(KEK.toString("base64url")).equals(KEK), true);
  assert.equal(parseKek(""), null);
  assert.equal(parseKek(randomBytes(16).toString("base64")), null);
  assert.equal(parseKek("không phải base64!"), null);
});

test("mã hoá bản ghi: giải mã đúng; đổi người dùng / loại / mã bản ghi -> lỗi", () => {
  const dk = newDataKey();
  const box = encryptJson(dk, "u1", "fill", "r1", { ticker: "FPT" });
  assert.deepEqual(decryptJson(dk, "u1", "fill", "r1", box), { ticker: "FPT" });
  assert.throws(() => decryptJson(dk, "u2", "fill", "r1", box));
  assert.throws(() => decryptJson(dk, "u1", "eod", "r1", box));
  assert.throws(() => decryptJson(dk, "u1", "fill", "r2", box));
  assert.throws(() => decryptJson(newDataKey(), "u1", "fill", "r1", box));
  assert.equal(JSON.stringify(box).includes("FPT"), false);
});

test("TOTP: vectơ RFC 6238 (SHA1, T=59 -> 94287082), chặn phát lại, base32 hai chiều", () => {
  const secret = Buffer.from("12345678901234567890");
  assert.equal(hotp(secret, Math.floor(59 / 30), 8), "94287082");
  assert.equal(hotp(secret, Math.floor(1111111109 / 30), 8), "07081804");
  assert.deepEqual(base32Decode(base32Encode(secret)), secret);
  const code = hotp(secret, Math.floor(1_000_000_000 / 30));
  const step = verifyTotp(secret, code, { nowMs: 1_000_000_000_000 });
  assert.equal(step, Math.floor(1_000_000_000 / 30));
  assert.equal(verifyTotp(secret, code, { nowMs: 1_000_000_000_000, lastStep: step }), null);
  assert.equal(verifyTotp(secret, "12a456", { nowMs: 1_000_000_000_000 }), null);
  assert.equal(normalizeRecoveryCode(" abcd-efgh-2345 "), "ABCDEFGH2345");
  assert.equal(hashRecoveryCode("abcd efgh 2345"), hashRecoveryCode("ABCD-EFGH-2345"));
});

test("đặt mật khẩu: 10 mã khôi phục, mở khoá ngay; mật khẩu ngắn bị từ chối; không đặt lại lần hai", async () => {
  const { svc } = mk();
  await assert.rejects(svc.setup("u1", { password: "ngan" }), { statusCode: 400 });
  const r = await svc.setup("u1", { password: PW });
  assert.equal(r.recoveryCodes.length, 10);
  assert.equal(new Set(r.recoveryCodes).size, 10);
  assert.match(r.recoveryCodes[0], /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.ok(r.token);
  await svc.verifySession("u1", r.token);
  await assert.rejects(svc.setup("u1", { password: PW }), { statusCode: 409 });
  const st = await svc.status("u1");
  assert.equal(st.passwordSet, true);
  assert.equal(st.recoveryLeft, 10);
});

test("thiếu JOURNAL_KEK -> 503, status báo available: false", async () => {
  const { svc } = mk({ kek: null });
  assert.equal((await svc.status("u1")).available, false);
  await assert.rejects(svc.setup("u1", { password: PW }), { statusCode: 503 });
});

test("sai 5 lần -> khoá 15 phút; khởi động lại vẫn khoá; lần khoá sau gấp đôi; đúng mật khẩu thì xoá bộ đếm", async () => {
  const store = createMemoryStore();
  const c = clock();
  const { svc } = mk({ store, c });
  await svc.setup("u1", { password: PW });
  for (let i = 1; i < MAX_FAILS; i++) await assert.rejects(svc.unlock("u1", { password: "sai-mat-khau-xx" }), { statusCode: 401 });
  await assert.rejects(svc.unlock("u1", { password: "sai-mat-khau-xx" }), { statusCode: 423 });
  await assert.rejects(svc.unlock("u1", { password: PW }), { statusCode: 423 }, "đang khoá thì mật khẩu đúng cũng bị chặn");
  const { svc: again } = mk({ store, c });
  await assert.rejects(again.unlock("u1", { password: PW }), { statusCode: 423 }, "khởi động lại không xoá khoá");
  c.add(BASE_LOCK_MS + 1000);
  for (let i = 0; i < MAX_FAILS - 1; i++) await assert.rejects(again.unlock("u1", { password: "sai-mat-khau-xx" }), { statusCode: 401 });
  const e = await again.unlock("u1", { password: "sai-mat-khau-xx" }).catch((x) => x);
  assert.equal(e.statusCode, 423);
  assert.ok(Date.parse(e.lockedUntil) - c.now() > BASE_LOCK_MS * 1.9, "lần khoá thứ hai dài gấp đôi");
  c.add(2 * BASE_LOCK_MS + 1000);
  const ok = await again.unlock("u1", { password: PW });
  assert.ok(ok.token);
  const row = (await store.selectRows(JOURNAL_TABLES.lock, { eq: { user_id: "u1" } }))[0];
  assert.equal(row.fails, 0);
  assert.equal(row.level, 0);
  const evts = await again.events("u1");
  assert.ok(evts.some((x) => x.type === "locked") && evts.some((x) => x.type === "unlock"));
});

test("hai lần sai gửi song song vẫn được đếm đủ (tuần tự hoá theo người dùng)", async () => {
  const { svc, store } = mk();
  await svc.setup("u1", { password: PW });
  await Promise.allSettled([1, 2, 3].map(() => svc.unlock("u1", { password: "sai-mat-khau-xx" })));
  const row = (await store.selectRows(JOURNAL_TABLES.lock, { eq: { user_id: "u1" } }))[0];
  assert.equal(row.fails, 3);
});

test("phiên: trượt 10 phút khi còn dùng, tối đa 2 giờ, không dùng được cho người khác, khoá thì hết", async () => {
  const { svc, c } = mk();
  const { token } = await svc.setup("u1", { password: PW });
  await assert.rejects(svc.verifySession("u2", token), { statusCode: 401 });
  c.add(SESSION_IDLE_MS - 60_000);
  await svc.verifySession("u1", token); // gia hạn
  c.add(SESSION_IDLE_MS - 60_000);
  await svc.verifySession("u1", token);
  c.add(SESSION_IDLE_MS + 1000);
  await assert.rejects(svc.verifySession("u1", token), { statusCode: 401, journalLocked: true }, "để yên quá 10 phút thì khoá");
  const s2 = await svc.unlock("u1", { password: PW });
  for (let t = 0; t < SESSION_MAX_MS; t += 5 * 60_000) { c.add(5 * 60_000); if (t + 5 * 60_000 < SESSION_MAX_MS) await svc.verifySession("u1", s2.token); }
  await assert.rejects(svc.verifySession("u1", s2.token), { statusCode: 401 }, "quá 2 giờ thì khoá dù vẫn dùng");
  const s3 = await svc.unlock("u1", { password: PW });
  await svc.lock("u1", s3.token);
  await assert.rejects(svc.verifySession("u1", s3.token), { statusCode: 401 });
});

test("nhập lệnh: mã hoá khi lưu, chống trùng khi nhập lại, lệnh giống hệt trong cùng tệp vẫn là hai lệnh", async () => {
  const { svc, store } = mk();
  await svc.setup("u1", { password: PW });
  const batch = [fill(), fill(), fill({ side: "S", date: "2026-12-05", price: 99000, orderNo: "A1" }), { ticker: "fp", side: "B" }, fill({ qty: 10.5 })];
  const r1 = await svc.importFills("u1", batch);
  assert.equal(r1.added, 3);
  assert.equal(r1.rejectedCount, 2);
  assert.deepEqual(r1.rejected.map((x) => x.index), [3, 4]);
  const r2 = await svc.importFills("u1", batch);
  assert.equal(r2.added, 0);
  assert.equal(r2.duplicates, 3);
  const r3 = await svc.importFills("u1", [fill(), fill(), fill()]);
  assert.equal(r3.added, 1, "lần xuất thứ ba của cùng lệnh là lệnh mới");
  const list = await svc.list("u1", "fill");
  assert.equal(list.length, 4);
  const raw = JSON.stringify(await store.selectRows(JOURNAL_TABLES.records, {}));
  assert.equal(raw.includes("FPT") || raw.includes("95500"), false, "kho không chứa nội dung lệnh dạng rõ");
  const upd = await svc.updateFill("u1", list[0].id, { stop: 90000, setup: "Nền phẳng", ticker: "HPG" });
  assert.equal(upd.stop, 90000);
  assert.equal(upd.ticker, "FPT", "không sửa được mã qua cập nhật");
  await assert.rejects(svc.updateFill("u1", list[0].id, { stop: -1 }), { statusCode: 400 });
  await svc.deleteFill("u1", list[0].id);
  assert.equal((await svc.list("u1", "fill")).length, 3);
  assert.deepEqual(await svc.list("u2", "fill"), []);
});

test("chuẩn hoá lệnh và cài đặt", () => {
  assert.ok(normalizeFill(fill()).fill);
  assert.match(normalizeFill(fill({ date: "2026-02-30" })).reason, /Ngày/);
  assert.match(normalizeFill(fill({ side: "X" })).reason, /Chiều/);
  assert.match(normalizeFill(fill({ date: "2099-01-01" }), { now: Date.parse("2026-12-13") }).reason, /tương lai/);
  assert.match(normalizeFill(fill({ time: "9h" })).reason, /Giờ/);
  const s = normalizeSettings({ feeRate: 0.0015, capital: 500_000_000, rules: { maxRiskPct: 0.01 } });
  assert.equal(s.taxRate, 0.001);
  assert.equal(s.rules.maxRiskPct, 0.01);
  assert.equal(s.rules.requireStop, true);
  assert.throws(() => normalizeSettings({ feeRate: 0.5 }), { statusCode: 400 });
  assert.throws(() => normalizeSettings({ rules: { maxOpenPositions: 0 } }), { statusCode: 400 });
});

test("cài đặt lưu mã hoá; mặc định khi chưa lưu", async () => {
  const { svc } = mk();
  await svc.setup("u1", { password: PW });
  assert.equal((await svc.getSettings("u1")).feeRate, null);
  await svc.putSettings("u1", { feeRate: 0.0015, capital: 1e9 });
  const s = await svc.getSettings("u1");
  assert.equal(s.feeRate, 0.0015);
  assert.equal(s.capital, 1e9);
});

test("khôi phục: mỗi mã dùng một lần, đặt mật khẩu mới, thu hồi phiên, tắt mã 6 số; dữ liệu còn nguyên", async () => {
  const { svc, c } = mk();
  const { recoveryCodes, token } = await svc.setup("u1", { password: PW });
  await svc.importFills("u1", [fill()]);
  const { secret } = await svc.totpBegin("u1");
  await svc.totpConfirm("u1", { code: hotp(base32Decode(secret), Math.floor(c.now() / 30000)) });
  assert.equal((await svc.status("u1")).totp, true);
  const r = await svc.recover("u1", { code: recoveryCodes[3].toLowerCase(), newPassword: "mat-khau-moi-2026" });
  assert.equal(r.recoveryLeft, 9);
  await assert.rejects(svc.verifySession("u1", token), { statusCode: 401 }, "phiên cũ bị thu hồi");
  await assert.rejects(svc.recover("u1", { code: recoveryCodes[3], newPassword: "mat-khau-khac-2026" }), { statusCode: 401 }, "mã đã dùng");
  assert.equal((await svc.status("u1")).totp, false);
  await assert.rejects(svc.unlock("u1", { password: PW }), { statusCode: 401 });
  const s = await svc.unlock("u1", { password: "mat-khau-moi-2026" });
  assert.ok(s.token);
  assert.equal((await svc.list("u1", "fill")).length, 1);
});

test("mã 6 số: bật xong thì mở khoá cần mã đúng; mã cũ không dùng lại được; tắt cần cả mật khẩu và mã", async () => {
  const { svc, c } = mk();
  await svc.setup("u1", { password: PW });
  const { secret, uri } = await svc.totpBegin("u1");
  assert.match(uri, /^otpauth:\/\/totp\//);
  const key = base32Decode(secret);
  await assert.rejects(svc.totpConfirm("u1", { code: "000000" === hotp(key, Math.floor(c.now() / 30000)) ? "111111" : "000000" }), { statusCode: 400 });
  await svc.totpConfirm("u1", { code: hotp(key, Math.floor(c.now() / 30000)) });
  await assert.rejects(svc.unlock("u1", { password: PW }), { statusCode: 401 }, "thiếu mã");
  c.add(30_000);
  const code = hotp(key, Math.floor(c.now() / 30000));
  assert.ok((await svc.unlock("u1", { password: PW, code })).token);
  await assert.rejects(svc.unlock("u1", { password: PW, code }), { statusCode: 401 }, "không dùng lại mã");
  c.add(30_000);
  await assert.rejects(svc.totpDisable("u1", { password: "sai-mat-khau-xx", code: hotp(key, Math.floor(c.now() / 30000)) }), { statusCode: 401 });
  await svc.totpDisable("u1", { password: PW, code: hotp(key, Math.floor(c.now() / 30000)) });
  assert.equal((await svc.status("u1")).totp, false);
});

test("quản trị đặt lại: xoá mật khẩu và phiên, giữ dữ liệu; khoá chủ khác -> báo lỗi, không trả rác", async () => {
  const store = createMemoryStore();
  const { svc } = mk({ store });
  const { token } = await svc.setup("u1", { password: PW });
  await svc.importFills("u1", [fill()]);
  await svc.adminReset("u1");
  await assert.rejects(svc.verifySession("u1", token), { statusCode: 401 });
  assert.equal((await svc.status("u1")).passwordSet, false);
  await svc.setup("u1", { password: "mat-khau-sau-reset" });
  assert.equal((await svc.list("u1", "fill")).length, 1);
  const { svc: wrongKek } = mk({ store, kek: randomBytes(32) });
  assert.equal((await wrongKek.status("u1")).kekMismatch, true);
  await assert.rejects(wrongKek.list("u1", "fill"), { statusCode: 500 });
});

test("nhận thư cuối ngày: chỉ ghi, chạy khi Nhật ký đang khoá, chống trùng theo mã thư, khoá sai bị từ chối", async () => {
  const { svc } = mk();
  await svc.setup("u1", { password: PW });
  const { key } = await svc.createIntakeKey("u1");
  assert.match(key, /^jk_/);
  const mail = { messageId: "m-1", subject: "VPS báo cáo ngày 12/12/2026", text: "Tổng tài sản: 1.250.000.000\nSức mua: 300.000.000\nFPT 1.000 95.500 102.300" };
  const r = await svc.intakeEod(key, mail);
  assert.equal(r.ok, true);
  assert.equal(r.duplicate, false);
  assert.equal(r.holdings, 1);
  assert.equal(Object.keys(r).includes("text"), false, "không trả lại nội dung");
  assert.equal((await svc.intakeEod(key, mail)).duplicate, true);
  await assert.rejects(svc.intakeEod("jk_sai", mail), { statusCode: 401 });
  await assert.rejects(svc.intakeEod(key, { text: "" }), { statusCode: 400 });
  const [rep] = await svc.list("u1", "eod");
  assert.equal(rep.date, "2026-12-12");
  assert.equal(rep.parsed.summary.totalAssets, 1_250_000_000);
  assert.equal(rep.parsed.verified, false);
  const { key: k2 } = await svc.createIntakeKey("u1");
  await assert.rejects(svc.intakeEod(key, { ...mail, messageId: "m-2" }), { statusCode: 401 }, "tạo khoá mới thì khoá cũ hết hiệu lực");
  assert.equal((await svc.intakeEod(k2, { ...mail, messageId: "m-2" })).ok, true);
});

test("nhãn tín hiệu: chỉ tín hiệu TRƯỚC ngày mua; ngoài vùng có sổ thì covered = false", async () => {
  const rows = [
    { symbol: "FPT", signal_date: "2026-11-20", signal: "SCR_CS", direction: 1 },
    { symbol: "FPT", signal_date: "2026-12-01", signal: "SCR_BB", direction: 1 },
    { symbol: "FPT", signal_date: "2026-10-01", signal: "SCR_SEPA", direction: 1 },
  ];
  const signalLedger = {
    coverage: async () => ({ firstDate: "2026-11-01" }),
    between: async (t, from, to) => rows.filter((r) => r.symbol === t && r.signal_date >= from && r.signal_date <= to),
  };
  const { svc } = mk({ signalLedger });
  const r = await svc.signalTags([{ ticker: "FPT", buyDate: "2026-12-01" }, { ticker: "FPT", buyDate: "2026-11-10" }, { ticker: "bad", buyDate: "x" }]);
  assert.deepEqual(r.items[0].signals.map((s) => s.signal), ["SCR_CS"], "tín hiệu cùng ngày mua không tính");
  assert.equal(r.items[0].covered, true);
  assert.equal(r.items[1].covered, false);
  assert.equal(r.items.length, 2);
});

test("rủi ro vị thế: kiểm đầu vào trước khi tính", async () => {
  const { svc } = mk({ positionRisk: async (p) => ({ available: true, n: p.length }) });
  assert.deepEqual(await svc.positionRisk([{ ticker: "fpt", weight: 0.5 }]), { available: true, n: 1 });
  await assert.rejects(svc.positionRisk([{ ticker: "FPT", weight: 0.7 }, { ticker: "HPG", weight: 0.5 }]), { statusCode: 400 });
  await assert.rejects(svc.positionRisk([{ ticker: "FPT", weight: 0.2 }, { ticker: "FPT", weight: 0.2 }]), { statusCode: 400 });
  await assert.rejects(svc.positionRisk([]), { statusCode: 400 });
});

test("cổng HTTP: công tắc tắt -> 404; chưa đăng nhập -> 401; chưa mở khoá -> 401 journalLocked; mở khoá -> có sessionExpiresAt", async () => {
  const { svc } = mk();
  let features = { journal: false };
  const users = { "Bearer good": "u1", "Bearer other": "u2" };
  const h = createJournalHandlers({
    getService: () => svc, getFeatures: () => features, ipOf: () => "1.2.3.4",
    verifyUser: async (a) => { if (!users[a]) throw Object.assign(new Error("x"), { statusCode: 401 }); return users[a]; },
    isAdminReq: (req) => req.headers.authorization === "Bearer admin", findUserIdByEmail: async (e) => (e === "a@b.c" ? "u1" : null),
  });
  const req = (o = {}) => ({ headers: { authorization: "Bearer good", ...(o.headers ?? {}) }, body: o.body ?? {}, params: o.params ?? {} });
  assert.equal((await h.status(req())).status, 404);
  assert.equal((await h.status(req())).body.disabled, true);
  features = { journal: true };
  assert.equal((await h.status(req({ headers: { authorization: "Bearer nope" } }))).status, 401);
  const setup = await h.setup(req({ body: { password: PW } }));
  assert.equal(setup.status, 201);
  const locked = await h.fills(req());
  assert.equal(locked.status, 401);
  assert.equal(locked.body.journalLocked, true);
  const okRes = await h.fills(req({ headers: { "x-journal-token": setup.body.token } }));
  assert.equal(okRes.status, 200);
  assert.deepEqual(okRes.body.fills, []);
  assert.ok(okRes.body.sessionExpiresAt);
  const stolen = await h.fills(req({ headers: { authorization: "Bearer other", "x-journal-token": setup.body.token } }));
  assert.equal(stolen.status, 401, "mã mở khoá của người khác không dùng được");
  assert.equal((await h.adminReset(req({ body: { email: "a@b.c" } }))).status, 403);
  assert.equal((await h.adminReset(req({ headers: { authorization: "Bearer admin" }, body: { email: "x@y.z" } }))).status, 404);
  assert.equal((await h.adminReset(req({ headers: { authorization: "Bearer admin" }, body: { email: "A@B.C" } }))).status, 200);
});

test("cổng HTTP: giới hạn 30 lần mở khoá / 15 phút / IP", async () => {
  const { svc } = mk();
  const h = createJournalHandlers({ getService: () => svc, getFeatures: () => ({ journal: true }), ipOf: () => "9.9.9.9", verifyUser: async () => "u9", isAdminReq: () => false, findUserIdByEmail: async () => null });
  let last;
  for (let i = 0; i < 31; i++) last = await h.unlock({ headers: {}, body: { password: "x" } });
  assert.equal(last.status, 429);
  assert.ok(last.body.retryAfterSec > 0);
});

test("đọc số kiểu Việt Nam và thư báo cáo", () => {
  assert.equal(parseNumberVN("1.234.567"), 1234567);
  assert.equal(parseNumberVN("1,234,567"), 1234567);
  assert.equal(parseNumberVN("1.234,5"), 1234.5);
  assert.equal(parseNumberVN("-3,2%"), -3.2);
  assert.equal(parseNumberVN("(1.000)"), -1000);
  assert.equal(parseNumberVN("12.34"), 12.34);
  assert.equal(parseNumberVN("abc"), null);
  assert.equal(htmlToText("<table><tr><td>Sức mua</td><td>1.000</td></tr></table>").includes("Sức mua\t"), true);
  const p = parseVpsEod("<p>Ngày 05/12/2026</p><table><tr><td>Tiền mặt</td><td>120.500.000</td></tr><tr><td>HPG</td><td>2.000</td><td>27.500</td></tr></table><p>Bán VNM 500 61,2</p>");
  assert.equal(p.date, "2026-12-05");
  assert.equal(p.summary.cash, 120_500_000);
  assert.deepEqual(p.holdings[0], { ticker: "HPG", values: [2000, 27500] });
  assert.deepEqual(p.fills[0], { ticker: "VNM", side: "S", qty: 500, price: 61.2, date: "2026-12-05" });
});

test("rà soát 13/12: hai lần gửi cùng thư song song chỉ ghi một báo cáo", async () => {
  const { svc } = mk();
  await svc.setup("u1", { password: PW });
  const { key } = await svc.createIntakeKey("u1");
  const mail = { messageId: "m-song-song", subject: "VPS 12/12/2026", text: "Tổng tài sản: 1.000.000\nFPT 100 95.500 96.000" };
  const rs = await Promise.all([svc.intakeEod(key, mail), svc.intakeEod(key, mail), svc.intakeEod(key, mail)]);
  assert.equal(rs.filter((r) => !r.duplicate).length, 1);
  assert.equal((await svc.list("u1", "eod")).length, 1);
});

test("rà soát 13/12: giới hạn 60 thư/giờ tính theo khoá dù IP gửi thay đổi", async () => {
  const svc = { intakeEod: async () => ({ ok: true, duplicate: false }) };
  let ip = 0;
  const h = createJournalHandlers({ getService: () => svc, getFeatures: () => ({ journal: true }), ipOf: () => `10.0.0.${++ip}`, verifyUser: async () => "u1", isAdminReq: () => false, findUserIdByEmail: async () => null });
  const req = () => ({ headers: { "x-journal-intake": "jk_cung_mot_khoa_nhan_abcdef" }, body: { text: "x" }, params: {} });
  const codes = [];
  for (let i = 0; i < 61; i++) codes.push((await h.intakeEod(req())).status);
  assert.equal(codes.filter((c) => c === 429).length, 1);
  assert.equal(codes[60], 429);
});

test("rà soát 13/12: thẻ xác thực AES-GCM bị cắt ngắn thì không giải mã", () => {
  const dk = newDataKey();
  const box = encryptJson(dk, "u1", "fill", "f1", { a: 1 });
  assert.deepEqual(decryptJson(dk, "u1", "fill", "f1", box), { a: 1 });
  const short = { ...box, t: Buffer.from(box.t, "base64url").subarray(0, 4).toString("base64url") };
  assert.throws(() => decryptJson(dk, "u1", "fill", "f1", short));
});
