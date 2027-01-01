// EW-51 — kho snapshot có phiên bản + sổ giả thuyết v5.1 trên Gateway. Số T.. là ca trong docs/elliott-pro-v5-wave-school.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createMemoryStore } from "../src/market/store/memoryStore.js";
import { isLocalOnlyTable } from "../src/market/store/localFirstStore.js";
import { closedRows, createElliottStudy, nextEntry, reconstruct, STUDY_EVENTS_TABLE, STUDY_TABLE } from "../src/market/elliott/studyStore.js";
import { createElliottHistory, needsRefresh } from "../src/market/elliott/history.js";
import { FEATURE_DEFAULTS, featureGate } from "../src/market/featureFlags.js";

const days = (from, n) => { const out = []; for (let t = Date.parse(from); out.length < n; t += 864e5) { const d = new Date(t); if (d.getUTCDay() % 6) out.push(d.toISOString().slice(0, 10)); } return out; };
const row = (d, c, h = c + 1, l = c - 1) => [d, c, h, l, c, 100];
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const D = days("2026-03-02", 60); // 02/03/2026 là thứ Hai
const at = (i, hm = "17:00") => Date.parse(`${D[i]}T${hm}:00+07:00`);

function setup({ upTo = 20, price = () => 50 } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ew51-"));
  const s = { upTo, t: at(upTo), rows: D.map((d, i) => row(d, price(i))), stale: false, free: 500 };
  const store = createMemoryStore();
  const history = { get: async ({ symbol }) => ({ symbol, rows: symbol === "VNINDEX" ? D.slice(0, s.upTo + 1).map((d) => row(d, 1000)) : s.rows.slice(0, s.upTo + 1).filter(Boolean), stale: s.stale, closeOnlyUntil: null }) };
  const make = () => createElliottStudy({ store, history, dir, now: () => s.t, log: { warn() {} }, freeMb: () => s.free });
  return { s, dir, store, make, study: make(), go: (i) => { s.upTo = i; s.t = at(i); } };
}
const draft = (n, x = {}) => ({ id: uuid(n), parentId: null, symbol: "FPT", frame: "D", side: 1, level: 56, invalid: null, expires: 10, branch: "b1", reason: "thử", policy: "{}", changeReason: "first", ...x });

test("cờ mặc định TẮT và hai bảng chỉ ở kho cục bộ", () => {
  assert.equal(FEATURE_DEFAULTS.elliottStudy, false);
  assert.equal(featureGate({ elliottStudy: false }, "elliottStudy").status, 404);
  for (const t of [STUDY_TABLE, STUDY_EVENTS_TABLE]) assert.equal(isLocalOnlyTable(t), true);
});

test("T65 · hai bản 51 và 48 nhận lúc 11h và 14h: phát lại đúng ở 10h, 11h, 13h, 14h", async () => {
  const { s, study, make } = setup();
  s.rows[20] = row(D[20], 51); s.t = at(21, "11:00"); await study.capture("FPT");
  s.rows[20] = row(D[20], 48); s.t = at(21, "14:00"); assert.equal((await study.capture("FPT")).reason, "revision");
  const close = (hm) => make().snapshotAt("FPT", new Date(at(21, hm)).toISOString()).rows.at(-1)[4];
  assert.throws(() => close("10:00"), /Chưa có bản dữ liệu/);
  assert.deepEqual(["11:00", "13:00", "14:00"].map(close), [51, 51, 48]);
});

test("T73 · nến có trước lần chụp đầu không được gán giờ nhận; nến mới thì có", async () => {
  const { s, study, go } = setup();
  await study.capture("FPT"); go(21); await study.capture("FPT");
  const v = study.snapshotAt("FPT", new Date(s.t).toISOString());
  assert.equal(v.knownAt[D[20]], undefined);
  assert.equal(v.knownAt[D[21]], new Date(at(21)).toISOString());
});

test("T27, T28 · snapshot cũ không đổi khi có dữ liệu mới; đổi gốc giá tạo bản mới; dữ liệu y nguyên thì không ghi thêm", async () => {
  const { s, study, go } = setup();
  await study.capture("FPT"); const t0 = new Date(s.t).toISOString(), first = study.snapshotAt("FPT", t0);
  assert.equal((await study.capture("FPT")).unchanged, true);
  go(30); await study.capture("FPT");
  assert.deepEqual(study.snapshotAt("FPT", t0), first);
  const doc = { log: [nextEntry(null, Array.from({ length: 100 }, (_, i) => row(`d${1000 + i}`, 50)), "a")] };
  const half = nextEntry(doc, doc.log[0].rows.map((r) => [r[0], ...r.slice(1, 5).map((x) => x / 2), 100]), "b");
  assert.equal(half.reason, "rebase"); assert.equal(half.full, true);
  doc.log.push(half);
  assert.equal(reconstruct(doc, 1).rows[0][4], 50); assert.equal(reconstruct(doc, 2).rows[0][4], 25);
});

test("nến đang chạy không vào snapshot; nguồn cũ không chụp; ổ đầy thì dừng, không ghi", async () => {
  const { s, study } = setup();
  assert.equal(closedRows([row(D[19], 1), row(D[20], 1)], at(20, "15:59")).length, 1);
  assert.equal(closedRows([row(D[19], 1), row(D[20], 1)], at(20, "16:00")).length, 2);
  s.stale = true; assert.equal((await study.capture("FPT")).awaitingData, true);
  s.stale = false; s.free = 10; await assert.rejects(study.capture("FPT"), /còn 10 MB/);
  assert.equal((await study.versions("FPT")).versions.length, 0);
});

test("tệp snapshot hỏng: báo lỗi và giữ nguyên tệp, không coi là trống rồi ghi đè", async () => {
  const { dir, study } = setup();
  await study.capture("FPT"); const f = path.join(dir, "FPT.json.gz"); fs.writeFileSync(f, "hỏng");
  await assert.rejects(study.capture("FPT"), (e) => e.statusCode === 503);
  assert.equal(fs.readFileSync(f, "utf8"), "hỏng");
});

test("T69 · hạ ngưỡng 56 thành 52 khi giá đã 53: không ghi thành công hồi tố, bản gốc vẫn chấm theo 56", async () => {
  const p = [...Array(21).fill(50), 53, 54, 51, 53, 57];
  const { study, go } = setup({ price: (i) => p[i] ?? 57 });
  const r1 = (await study.add("u", draft(1))).revision;
  assert.equal(r1.lock, D[20]); assert.equal(r1.snapshotId, "FPT@1");
  go(21); const r2 = (await study.add("u", draft(2, { level: 52, parentId: r1.id, changeReason: "parameter" }))).revision;
  assert.equal(r2.revision, 2); assert.equal(r2.hypothesisId, r1.id);
  go(22); let L = Object.fromEntries((await study.list("u", "FPT")).revisions.map((r) => [r.revision, r.result]));
  assert.equal(L[2].state, "ABOVE_AT_LOCK"); assert.equal(L[1].state, "WAITING");
  go(24); L = Object.fromEntries((await study.list("u", "FPT")).revisions.map((r) => [r.revision, r.result]));
  assert.deepEqual([L[2].state, L[2].period], ["CROSSED", D[24]]); // 51 rồi 53: lần cắt MỚI sau khi khoá
  assert.equal(L[1].state, "WAITING");
  go(25); L = Object.fromEntries((await study.list("u", "FPT")).revisions.map((r) => [r.revision, r.result]));
  assert.deepEqual([L[1].state, L[1].period], ["CROSSED", D[25]]);
});

test("kết quả đã chốt không tính lại dù nguồn sửa giá về sau (T72: một sự kiện, một dòng)", async () => {
  const { s, store, study, go } = setup({ price: (i) => (i === 22 ? 57 : 50) });
  await study.add("u", draft(1)); go(23); await study.list("u", "FPT"); await study.list("u", "FPT");
  const before = await store.selectRows(STUDY_EVENTS_TABLE, {});
  assert.equal(before.length, 1);
  s.rows[22] = row(D[22], 50); go(24);
  assert.equal((await study.list("u", "FPT")).revisions[0].result.state, "CROSSED");
  assert.deepEqual(await store.selectRows(STUDY_EVENTS_TABLE, {}), before);
});

test("T66 · thiếu phiên bắt buộc: không chấm từ chuỗi nén; có bù thì chấm đúng hạn gốc", async () => {
  const { s, study, go } = setup({ price: () => 50 });
  await study.add("u", draft(1, { expires: 3 }));
  const kept = s.rows[22]; s.rows[22] = null; go(25);
  assert.equal((await study.list("u", "FPT")).revisions[0].result.state, "MISSING");
  s.rows[22] = kept;
  const r = (await study.list("u", "FPT")).revisions[0].result;
  assert.deepEqual([r.state, r.period], ["EXPIRED", D[23]]);
});

test("T67 · chia tách 2:1 sau khi khoá: ngưỡng quy đổi theo, không báo vô hiệu giả", async () => {
  const { s, study, go } = setup({ price: () => 50 });
  await study.add("u", draft(1, { level: 56, invalid: 45 }));
  s.rows = s.rows.map((r) => [r[0], ...r.slice(1, 5).map((x) => x / 2), 100]); go(22);
  let r = (await study.list("u", "FPT")).revisions[0].result;
  assert.deepEqual([r.state, r.factor, r.level, r.invalid], ["WAITING", 0.5, 28, 22.5]);
  s.rows[23] = row(D[23], 29); go(23);
  assert.equal((await study.list("u", "FPT")).revisions[0].result.state, "CROSSED");
});

test("khoá lúc 10h: nến hôm nay còn chạy không vào snapshot và nến đóng sau đó mới được chấm", async () => {
  const { s, study, go } = setup({ price: (i) => (i === 20 ? 57 : 50) });
  s.t = at(20, "10:00");
  const r = (await study.add("u", draft(1))).revision;
  assert.equal(r.lock, D[19]);
  go(20); assert.deepEqual((await study.list("u", "FPT")).revisions[0].result.period, D[20]);
});

test("khung tuần: đáy các phiên TRƯỚC lúc khoá trong tuần đang chạy không bị tính là vô hiệu", async () => {
  const { s, study, go } = setup({ upTo: 22, price: () => 50 }); // D[20] = thứ Hai
  s.rows[20] = row(D[20], 50, 51, 40);
  const r = (await study.add("u", draft(1, { frame: "W", invalid: 45 }))).revision;
  assert.equal(r.lock, D[19]);
  go(25); assert.equal((await study.list("u", "FPT")).revisions[0].result.state, "WAITING");
  s.rows[26] = row(D[26], 50, 51, 44); go(30);
  assert.equal((await study.list("u", "FPT")).revisions[0].result.state, "INVALID");
});

test("chỉ ghi thêm: gửi lại y hệt chỉ có một dòng; cùng id khác nội dung, hoặc bản trước đã cũ -> 409", async () => {
  const { store, study } = setup();
  await study.add("u", draft(1));
  assert.equal((await study.add("u", draft(1))).repeated, true);
  await assert.rejects(study.add("u", draft(1, { level: 60 })), (e) => e.statusCode === 409);
  await study.add("u", draft(2, { parentId: uuid(1), changeReason: "recount" }));
  await assert.rejects(study.add("u", draft(3, { parentId: uuid(1), changeReason: "recount" })), (e) => e.statusCode === 409 && e.current.id === uuid(2));
  assert.equal((await store.selectRows(STUDY_TABLE, {})).length, 2);
});

test("hai yêu cầu song song: mới khác nhau thì còn đủ cả hai; cùng sửa một bản thì đúng một bản thắng", async () => {
  const { study } = setup();
  await Promise.all([study.add("u", draft(1)), study.add("u", draft(2))]);
  assert.equal((await study.list("u", "FPT")).revisions.length, 2);
  const r = await Promise.allSettled([3, 4].map((n) => study.add("u", draft(n, { parentId: uuid(1), changeReason: "evidence" }))));
  assert.deepEqual(r.map((x) => x.status).sort(), ["fulfilled", "rejected"]);
});

test("tách tài khoản: không thấy, không nối được vào bản của người khác", async () => {
  const { study } = setup();
  await study.add("u1", draft(1));
  assert.equal((await study.list("u2", "FPT")).revisions.length, 0);
  await assert.rejects(study.add("u2", draft(2, { parentId: uuid(1), changeReason: "evidence" })), (e) => e.statusCode === 404);
});

test("đầu vào sai bị từ chối 400, không tự sửa", async () => {
  const { study } = setup();
  for (const x of [{ level: "56" }, { level: 0 }, { level: Infinity }, { side: 2 }, { expires: 1.5 }, { expires: 601 }, { frame: "H" }, { id: "x" }, { reason: " " }, { policy: "x".repeat(4001) }, { symbol: "../X" }, { invalid: 60 }, { changeReason: "data" }, { changeReason: "?" }])
    await assert.rejects(study.add("u", draft(1, x)), (e) => e.statusCode === 400, JSON.stringify(x));
});

test("T59 · không có chuỗi giá thì không khoá được giả thuyết, nên không có gì để chấm", async () => {
  const { s, study, store } = setup(); s.rows = [];
  await assert.rejects(study.add("u", draft(1)), (e) => e.statusCode === 503);
  assert.equal((await store.selectRows(STUDY_TABLE, {})).length, 0);
});

test("job: chụp mã có sổ + danh mục, chạy lại không ghi thêm, chấm sổ", async () => {
  const { store, study, go } = setup({ price: (i) => (i === 21 ? 57 : 50) });
  await store.setKv("scanner:universe", { tickers: [{ ticker: "AAA", exchange: "HNX" }] });
  await study.add("u", draft(1)); go(21);
  const a = await study.run(); assert.deepEqual([a.symbols, a.added, a.failed], [3, 3, 0]);
  const b = await study.run(); assert.deepEqual([b.added, b.unchanged], [0, 3]);
  assert.equal((await store.selectRows(STUDY_EVENTS_TABLE, {})).length, 1);
  assert.equal((await study.versions("AAA")).exchange, "HNX");
});

test("lịch sử dài: bản tải trước giờ đóng phiên phải tải lại sau 15:30", () => {
  const T = (x) => Date.parse(x);
  assert.equal(needsRefresh("2026-12-30T07:00:00Z", T("2026-12-30T08:15:00Z")), false);
  assert.equal(needsRefresh("2026-12-30T07:00:00Z", T("2026-12-30T09:25:00Z")), true);
  assert.equal(needsRefresh("2026-12-30T08:40:00Z", T("2026-12-30T09:25:00Z")), false);
  assert.equal(needsRefresh("2026-12-30T01:00:00Z", T("2026-12-30T05:00:00Z")), true);
});

test("lịch sử dài: nguồn lỗi rồi hồi phục thì hết cờ stale, kể cả sau khởi động lại", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ew51h-")); let t = at(20), fail = false, end = 20;
  const fetchImpl = async (u) => {
    if (fail) throw new Error("mất mạng");
    const m = /gte:([\d-]+)~date:lte:([\d-]+)/.exec(decodeURIComponent(String(u)));
    return { ok: true, json: async () => ({ totalPages: 1, data: D.slice(0, end + 1).filter((d) => d >= m[1] && d <= m[2]).map((d) => ({ date: d, adOpen: 10, adHigh: 11, adLow: 9, adClose: 10, nmVolume: 1 })) }) };
  };
  const mk = () => createElliottHistory({ dir, fetchImpl, now: () => t, log: {} }), get = async (h) => (await h.get({ symbol: "FPT", tf: "D" })).stale;
  let h = mk(); assert.equal(await get(h), false);
  t = at(21); fail = true; assert.equal(await get(h), true);
  t += 120_000; fail = false; end = 21; assert.equal(await get(h), false);
  assert.equal(await get(mk()), false);
});
