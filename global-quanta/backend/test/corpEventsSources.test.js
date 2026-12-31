// T-314 (cờ taTimeSources): quyền mới chỉ CafeF có, lượt hỏi nhẹ VNDirect, và phần `more` tách riêng khỏi kho.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { cafefMissingRights, cafefTitleRights } from "../src/market/events/corpEvents.js";
import { createCorpEvents } from "../src/market/events/corpEventsService.js";

const VSC = "VSC: 5.1.2027, ngày GDKHQ nhận cổ tức bằng cp (tỷ lệ 20:1), bán ưu đãi (tỷ lệ 2:1)";
const brief = (p) => p && [p.ex, ...p.rights.map((r) => [r.cat, r.cash ?? r.ratio])];
test("T-314 đọc tiêu đề CafeF: nhiều quyền, tiền, phần trăm, giá chào bán không thành cổ tức tiền", () => {
  assert.deepEqual(brief(cafefTitleRights("VSC", "2026-12-25", VSC)), ["2027-01-05", ["STOCK", 5], ["RIGHTS", 50]]);
  assert.deepEqual(brief(cafefTitleRights("QNS", "2026-12-28", "QNS: 08.01.2027, ngày GDKHQ tạm ứng cổ tức bằng tiền (1.000đ/cp)")), ["2027-01-08", ["CASH", 1000]]);
  assert.deepEqual(brief(cafefTitleRights("AAA", "2026-12-20", "AAA: 5.1.2027, ngày GDKHQ trả cổ tức bằng cổ phiếu (tỷ lệ 15%)")), ["2027-01-05", ["STOCK", 15]]);
  const p = cafefTitleRights("AAA", "2026-12-20", "AAA: 5.1.2027, ngày GDKHQ chào bán cp cho cổ đông hiện hữu (tỷ lệ 2:1, giá 10.000 đ/cp)");
  assert.deepEqual(brief(p), ["2027-01-05", ["RIGHTS", 50]]); assert.equal(p.rights[0].price, 10000);
});
test("T-314 tiêu đề phải bỏ: ngày gõ sai, tin huỷ / điều chỉnh, chỉ họp, mã khác", () => {
  for (const [t, d, s] of [
    ["NTP", "2026-12-14", "NTP: 29.2.2026, ngày GDKHQ trả cổ tức bằng tiền mặt (5.000đ/cp)"], ["VGT", "2026-12-17", "VGT: 25.12.026, ngày GDKHQ trả cổ tức bằng tiền mặt (500đ/cp)"],
    ["TCM", "2025-12-18", "TCM: 6.1.2025, ngày GDKHQ tạm ứng cổ tức đợt 1/2025 (500 đ/cp)"], ["VSC", "2026-12-25", VSC.replace("ngày GDKHQ", "điều chỉnh ngày GDKHQ")],
    ["VSC", "2026-12-25", "VSC: Huỷ ngày GDKHQ 5.1.2027 trả cổ tức bằng tiền (500đ/cp)"], ["AAA", "2026-12-20", "AAA: 5.1.2027, ngày GDKHQ tham dự ĐHĐCĐ bất thường"], ["HAH", "2026-12-25", VSC],
  ]) assert.equal(cafefTitleRights(t, d, s), null, s);
});
test("T-314 thiếu theo từng loại quyền: có cổ tức cổ phiếu vẫn báo thiếu quyền mua; đủ thì im; lệch ngày để cho kiểm chéo", () => {
  const stock = { cat: "STOCK", ex: "2027-01-05", ratio: 5 }, right = { cat: "RIGHTS", ex: "2027-01-05", ratio: 50 }, miss = (ev, today = "2026-12-31", rows = [["2026-12-25", VSC]]) => cafefMissingRights("VSC", rows, ev, today).map((r) => [r.cat, r.ratio]);
  assert.deepEqual(miss([stock]), [["RIGHTS", 50]]); assert.deepEqual(miss([stock, right]), []); assert.deepEqual(miss([]), [["STOCK", 5], ["RIGHTS", 50]]);
  assert.deepEqual(miss([stock, { ...right, ex: "2027-01-07" }]), []); assert.deepEqual(miss([], "2026-12-24"), [], "chưa đăng thì chưa biết");
  assert.deepEqual(miss([stock], "2026-12-31", [["2026-12-25", VSC], ["2026-12-26", VSC]]), [["RIGHTS", 50]], "tin lặp chỉ tính một lần");
  assert.deepEqual(miss([], "2026-12-31", [["2026-12-25", VSC.replace("5.1.2027", "9.1.2027")]]), [], "thứ Bảy");
});

const raw = (o) => ({ id: "1", code: "VSC", group: "investorRight", type: "DIVIDEND", note: "Cổ tức", disclosureDate: "2026-12-20", effectiveDate: "2027-01-05", expiredDate: "2027-01-06", actualDate: "2027-01-29", dividend: 500, ratio: 5, locale: "VN", ...o });
const setup = async (sources, light) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gq-t314-")), urls = []; let now = Date.parse("2026-12-31T01:00:00Z"), fail = false;
  const s = createCorpEvents({ dir, universe: async () => ["VSC", "QNS"], isTradingDay: (d) => ![0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay()), now: () => now, log: { log() {} }, cafefNews: (t) => (t === "VSC" ? [["2026-12-25", VSC]] : []), ...(sources ? { sources } : {}),
    fetchImpl: async (u) => { urls.push(u); if (fail) return { ok: false, status: 500 }; return { ok: true, json: async () => ({ data: u.includes("disclosureDate:gte") ? light : [raw()] }) }; } });
  await s.refresh(); return { s, dir, urls, tick: (ms) => (now += ms), fail: () => (fail = true) };
};
test("T-314 tắt cờ: ticker không có `more`, lượt nhẹ không gọi mạng", async () => {
  const x = await setup(false, []); assert.equal("more" in x.s.ticker("VSC"), false);
  const n = x.urls.length; assert.deepEqual(await x.s.refreshLight(), { skipped: true }); assert.equal(x.urls.length, n);
});
test("T-314 bật cờ: `events`, cửa sổ lịch và tệp kho không đổi; tin mới chỉ nằm ở `more`; nạp đủ thì lớp nhẹ hết tác dụng", async () => {
  const off = await setup(false, []), x = await setup(true, [raw({ id: "9", code: "QNS", dividend: 1000, disclosureDate: "2026-12-31", effectiveDate: "2027-01-08", expiredDate: "2027-01-11" }), raw(), raw({ id: "8", code: "ZZZ" })]);
  const same = () => { const { more, ...rest } = x.s.ticker("VSC"); assert.deepEqual(rest, off.s.ticker("VSC")); assert.deepEqual(x.s.window({}), off.s.window({})); }; same();
  assert.deepEqual(x.s.ticker("QNS").more.events, []);
  const files = () => fs.readdirSync(x.dir).filter((f) => fs.statSync(path.join(x.dir, f)).isFile()).sort().map((f) => fs.readFileSync(path.join(x.dir, f)).toString("base64")), before = files();
  x.tick(36e5); const r = await x.s.refreshLight(); assert.equal(r.tickers, 2, "mã ngoài tập bị bỏ"); assert.deepEqual(files(), before); same();
  const q = x.s.ticker("QNS"); assert.equal(q.events.length, 0); assert.deepEqual(q.more.events.map((e) => [e.cat, e.ex, e.cash]), [["CASH", "2027-01-08", 1000]]); assert.ok(q.more.at > q.fetchedAt);
  assert.deepEqual(x.s.ticker("VSC").more.events, [], "không đổi thì không gửi lại"); assert.ok(x.s.ticker("VSC").more.cafef.some((c) => c.cat === "RIGHTS" && c.ratio === 50));
  x.tick(36e5); await x.s.refresh(); assert.deepEqual(x.s.ticker("QNS").more.events, []);
  x.fail(); await assert.rejects(x.s.refreshLight(), /500/); assert.ok(x.s.ticker("VSC").more);
});
