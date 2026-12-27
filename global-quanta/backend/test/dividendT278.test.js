// T-278 (đợt 3) + T-280 (đợt 5): ngày chốt quyền họp, nhật ký, kiểm chéo, đợt chỉ CafeF có; độ bền cổ tức theo cổ đông công ty mẹ, Lintner có hệ số chặn.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { cafefOnlyDividends, CE_VERSION, crossCheck, datesInTitle, diffEvents, migrateDoc, normalize } from "../src/market/events/corpEvents.js";
import { createCorpEvents } from "../src/market/events/corpEventsService.js";
import { dividendQuality, lintner } from "../src/market/events/dividendQuality.js";
import { buildScreener, parentDividendStats } from "../src/market/events/dividendScreener.js";

const wk = (d) => ![0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay());
const ev = (o) => normalize({ id: `${o.code}${o.type}${o.effectiveDate}`, ...o }, wk);

test("T-278 chốt quyền họp: PNJ 10/02/2025 là GDKHQ, danh sách chốt 11/02/2025", () => {
  const e = ev({ code: "PNJ", type: "meetingRight", effectiveDate: "2025-02-10", actualDate: "2025-04-26" });
  assert.deepEqual([e.ex, e.record, e.meeting], ["2025-02-10", "2025-02-11", "2025-04-26"]);
});

test("T-278 chuyển kho CE-v1: đảo ngày đúng như nạp mới, lần so kế tiếp không sinh thay đổi giả; bỏ lịch sử cũ khỏi nhật ký", () => {
  const cur = ev({ code: "TCO", type: "meetingRight", effectiveDate: "2026-12-29", disclosureDate: "2026-12-10" });
  const old = { ...cur, record: "2026-12-29", ex: "2026-12-28" };
  const hist = ev({ code: "VBB", type: "DIVIDEND", effectiveDate: "2023-05-05", disclosureDate: "2023-04-20", dividend: 500 });
  const at = "2026-12-27T00:00:00Z", c = (kind, e) => ({ at, kind, id: e.id, t: e.t });
  const m = migrateDoc({ version: "CE-v1 (2026-11-07)", events: [old, hist], changes: [c("NEW", hist), c("NEW", cur), { at, kind: "REMOVED", id: "x", t: "APS" }, { at, kind: "CHANGED", id: hist.id, t: "VBB" }] }, wk);
  assert.equal(m.version, CE_VERSION); assert.deepEqual(m.events[0], cur);
  assert.deepEqual(diffEvents(new Map(m.events.map((e) => [e.id, e])), new Map([cur, hist].map((e) => [e.id, e])), at), []);
  assert.deepEqual(m.changes.map((x) => `${x.kind}:${x.t}`), ["NEW:TCO", "CHANGED:VBB"]);
  assert.equal(migrateDoc(m, wk), m); assert.equal(migrateDoc(null, wk), null);
});

test("T-278 nhật ký: mã vừa vào danh mục không sinh mới công bố, mã rời danh mục không sinh huỷ; lịch sử cũ không phải tin mới", () => {
  const f = (code, eff, disc) => ev({ code, type: "DIVIDEND", effectiveDate: eff, disclosureDate: disc, dividend: 1000 });
  const a = f("FPT", "2027-01-10", "2026-12-26"), b = f("BIG", "2027-01-12", "2026-12-26"), h = f("FPT", "2022-01-10", "2021-12-26"), gone = f("APS", "2027-01-05", "2026-12-20"), off = f("FPT", "2027-02-05", "2026-12-20");
  const r = diffEvents(new Map([gone, off].map((e) => [e.id, e])), new Map([a, b, h].map((e) => [e.id, e])), "2026-12-27T00:00:00Z", { known: new Set(["FPT", "APS"]), current: new Set(["FPT", "BIG"]) });
  assert.deepEqual(r.map((x) => `${x.kind}:${x.t}:${x.date}`), ["NEW:FPT:2027-01-10", "REMOVED:FPT:2027-02-05"]);
});

test("T-278 kiểm chéo: ngày không tồn tại, gõ sai năm, tin của quyền khác không thành lệch nguồn; lệch thật vẫn báo", () => {
  assert.deepEqual(datesInTitle("NTP: 29.2.2026, ngày GDKHQ"), []); assert.deepEqual(datesInTitle("29.2.2024"), ["2024-02-29"]);
  const c = (code, eff, disc, rows, type = "DIVIDEND") => crossCheck(ev({ code, type, effectiveDate: eff, disclosureDate: disc }), rows).level;
  assert.equal(c("NTP", "2026-12-29", "2026-12-16", [["2026-12-17", "NTP: 29.2.2026, ngày GDKHQ tạm ứng cổ tức năm 2026 bằng tiền (5.000 đ/cp)"]]), "ANNOUNCED_2");
  assert.equal(c("QNS", "2026-01-13", "2026-01-05", [["2026-01-07", "QNS: 13.01.2025, ngày GDKHQ trả cổ tức bằng tiền mặt (1.000đ/cp)"]]), "ANNOUNCED_2");
  assert.equal(c("VHM", "2026-08-06", "2026-07-01", [["2026-06-24", "VHM: 29.06.2026, ngày GDKHQ thanh toán cổ tức năm 2025 bằng tiền mặt (6.000đ/cp)"]], "STOCKDIV"), "SINGLE");
  assert.equal(c("IDC", "2026-07-23", "2026-07-10", [["2026-07-14", "IDC: 23.7.2026, ngày GDKHQ trả cổ tức năm 2025 bằng cp (tỷ lệ 100:10) và 1.500 đ/cp"]]), "CONFIRMED_2");
  assert.equal(c("VND", "2026-11-24", "2026-11-04", [["2026-11-11", "VND: 23.11.2026, ngày GDKHQ tham dự ĐHĐCĐ bất thường"]], "meetingRight"), "CONFLICT");
});

test("T-278 đợt chỉ CafeF có: KSV được báo; ĐHĐCĐ thường niên, đợt VNDirect đã có, đợt đã qua thì không", () => {
  const ksv = [["2026-12-23", "KSV: 29.12.2026, ngày GDKHQ trả cổ tức bằng tiền mặt (1713.43đ/cp)"], ["2026-12-25", "KSV: Thông báo chi trả cổ tức năm 2024 bằng tiền"]];
  const r = cafefOnlyDividends("KSV", ksv, [], "2026-12-27");
  assert.deepEqual(r.map((x) => [x.t, x.ex, x.cash, x.reported]), [["KSV", "2026-12-29", 1713.43, "2026-12-23"]]);
  assert.deepEqual(cafefOnlyDividends("KSV", ksv, [ev({ code: "KSV", type: "DIVIDEND", effectiveDate: "2026-12-30" })], "2026-12-27"), []);
  assert.deepEqual(cafefOnlyDividends("KSV", ksv, [], "2026-12-30"), []);
  assert.deepEqual(cafefOnlyDividends("TCO", [["2026-12-11", "TCO: 29.12.2026, ngày GDKHQ tham dự ĐHĐCĐ thường niên năm 2027"]], [], "2026-12-27"), []);
  assert.equal(cafefOnlyDividends("IDC", [["2026-12-23", "IDC: 05.01.2027, ngày GDKHQ trả cổ tức bằng tiền mặt (2.000đ/cp)"]], [], "2026-12-27")[0].cash, 2000);
});

test("T-278 dịch vụ: đọc kho CE-v1 đã lưu, trả cafefOnly, checkOf; loại không kiểm chéo thì không gắn nhãn; nếp lịch sử cùng kỳ đếm", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ce2-"));
  const div = (y) => ({ id: `q${y}`, code: "QNS", type: "DIVIDEND", effectiveDate: `${y}-01-15`, disclosureDate: `${y}-01-03`, dividend: 1000 });
  const raw = [2022, 2023, 2024, 2025, 2026].map(div).concat({ id: "l", code: "QNS", type: "LISTED", effectiveDate: "2026-12-30", disclosureDate: "2026-12-20" }, { id: "p", code: "NTP", type: "DIVIDEND", effectiveDate: "2026-12-29", disclosureDate: "2026-12-16", dividend: 5000 }, { id: "m", code: "NTP", type: "meetingRight", effectiveDate: "2026-12-29", disclosureDate: "2026-12-16" });
  const doc = { version: "CE-v1 (2026-11-07)", fetchedAt: "2026-12-26T14:00:00Z", tickers: 2, events: raw.map((r) => normalize(r, wk)).map((e) => (e.cat === "AGM_RECORD" ? { ...e, ex: "2026-12-28", record: "2026-12-29" } : e)), changes: [] };
  fs.writeFileSync(path.join(dir, "corp-events.json.gz"), zlib.gzipSync(JSON.stringify(doc)));
  const ce = createCorpEvents({ dir, universe: async () => ["KSV", "NTP", "QNS"], isTradingDay: wk, now: () => Date.parse("2026-12-27T03:00:00Z"), log: { log() {} }, fetchImpl: async () => ({ ok: true, json: async () => ({ data: raw }) }),
    cafefNews: (t) => (t === "KSV" ? [["2026-12-23", "KSV: 29.12.2026, ngày GDKHQ trả cổ tức bằng tiền mặt (1713.43đ/cp)"]] : t === "NTP" ? [["2026-12-17", "NTP: 29.12.2026, ngày GDKHQ trả cổ tức bằng tiền"]] : null) });
  assert.equal(ce.window({}).events.find((e) => e.id === "m").ex, "2026-12-29");
  await ce.refresh(); const w = ce.window({});
  assert.deepEqual(w.changes, []); assert.deepEqual(w.cafefOnly.map((x) => x.t), ["KSV"]); assert.deepEqual(ce.window({ tickers: ["NTP"] }).cafefOnly, []);
  assert.equal(w.events.find((e) => e.id === "l").check, undefined); assert.equal(ce.checkOf("NTP", "2026-12-29"), "CONFIRMED_2"); assert.equal(ce.checkOf("NTP", "2020-01-01"), null);
  const h = ce.habits({ days: 60 }).rows.find((r) => r.t === "QNS"); assert.deepEqual([h.paidYears, h.years], [5, 5]);
  fs.rmSync(dir, { recursive: true, force: true });
});

// ---------------- T-280 ----------------
const cash = (y, ex, c, o = {}) => ({ t: "X", cat: "CASH", ex, date: ex, cash: c, year: y, period: null, ...o });
test("T-280 chuỗi niên độ theo cổ đông công ty mẹ: đủ 5; dừng ở khoảng trống thật; dừng ở mép dữ liệu; mã mới lên sàn", () => {
  const five = [2021, 2022, 2023, 2024, 2025].map((y) => cash(y, `${y + 1}-06-10`, 1000 + y));
  assert.deepEqual(parentDividendStats(five, "2026-12-27"), { from: 2022, to: 2025, streak: 5, gapKnown: false, cuts: 0, comps: 3 });
  assert.equal(parentDividendStats(five.slice(1), "2026-12-27").gapKnown, false); // 2021 không thấy: chưa biết
  const gap = parentDividendStats([five[0], five[1], five[4]], "2026-12-27"); assert.deepEqual([gap.streak, gap.gapKnown, gap.cuts], [1, true, 1]);
  const vic = parentDividendStats([{ t: "VIC", cat: "AGM", date: "2022-05-11", meeting: "2022-05-11" }], "2026-12-27"); assert.deepEqual([vic.streak, vic.gapKnown], [0, true]);
  const ipo = parentDividendStats([{ cat: "LISTING", date: "2025-03-01" }, cash(2025, "2026-06-01", 500)], "2026-12-27"); assert.deepEqual([ipo.streak, ipo.gapKnown], [1, false]);
  // 01/01/2027: niên độ 2026 chưa trọn, không làm đứt chuỗi. Cổ tức cổ phiếu 100% không thành "cắt".
  assert.equal(parentDividendStats(five, "2027-01-02").streak, 5);
  const split = parentDividendStats([cash(2022, "2023-06-01", 2000), cash(2023, "2024-06-01", 2000), { cat: "BONUS", ex: "2024-09-01", date: "2024-09-01", ratio: 100 }, cash(2024, "2025-06-01", 1000), cash(2025, "2026-06-01", 1000)], "2026-12-27");
  assert.deepEqual([split.cuts, split.comps], [0, 3]);
});

// D_t = D_{t-1} + 50 + 0,4·(0,6·E_t − D_{t-1}): có hệ số chặn 50
const synth = () => { const out = []; let D = 100; for (let i = 0; i < 14; i++) { const E = 400 + 30 * i + (i % 3) * 40; D = D + 50 + 0.4 * (0.6 * E - D); out.push({ year: 2012 + i, E, D, cfo: E, capex: -E * 0.2 }); } return out; };
test("T-280 Lintner: hệ số chặn đúng 50, dự báo trùng phương trình; tắt công tắc y như cũ", () => {
  const s = synth(), last = s.at(-1), args = { series: s, price: 20000, mcap: 1e12, ttmCash: 1000, fy: null, risk: null, kq: {}, financial: false };
  assert.equal(lintner(s, { withIntercept: true }).intercept, 50); assert.equal("intercept" in lintner(s), false);
  const parent = parentDividendStats([], "2026-12-27"), on = dividendQuality({ ...args, parent }), off = dividendQuality(args);
  assert.equal(on.lintnerNextD, Math.round(last.D + 50 + 0.4 * (0.6 * last.E - last.D))); assert.equal(on.lintnerNextD - off.lintnerNextD, 50);
  assert.match(on.version, /DQ-v2/); assert.equal("parent" in off, false);
  assert.equal(off.checks.find((c) => c.id === "streak").pass, true); // hợp nhất: 14 năm có tiền ra
});
test("T-280 Bộ lọc: VIC không còn đạt ≥ 5 năm; tắt công tắc giữ nguyên", () => {
  const inp = { universe: [{ ticker: "VIC" }], scanItems: [{ ticker: "VIC", price: 100000 }], kqRows: [], eventsByTicker: new Map([["VIC", [{ t: "VIC", cat: "AGM", date: "2022-05-11", meeting: "2022-05-11" }]]]), exByTicker: {}, dqByTicker: { VIC: { series: synth(), risk: null } }, today: "2026-12-27", yieldV3: true };
  const pass = (o, id) => buildScreener({ ...inp, ...o }).rows[0].dq.checks.find((c) => c.id === id).pass;
  assert.equal(pass({}, "streak"), true); assert.equal(pass({ qualityV2: true }, "streak"), false); assert.equal(pass({ qualityV2: true }, "cuts"), null);
});
