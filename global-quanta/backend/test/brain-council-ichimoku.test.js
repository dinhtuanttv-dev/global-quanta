// Hội đồng phương pháp M6 (FEATURE_BRAIN_COUNCIL): thành viên Ichimoku 9/26/52, dời mây 26, chỉ phiên đã đóng cửa.
import test from "node:test";
import assert from "node:assert/strict";
import { ichimokuAt, ichimokuReading, ichimokuReader, vnDayClosed, ICHIMOKU_MIN_BARS } from "../src/market/brain/council/ichimoku.js";
import { buildCouncil } from "../src/market/brain/council/council.js";

const D0 = Date.UTC(2026, 0, 1);
const mk = (closes, partialLast = false) => closes.map((c, i) => ({ date: new Date(D0 + i * 864e5).toISOString().slice(0, 10), open: c, high: c + 1, low: c - 1, close: c, ...(partialLast && i === closes.length - 1 ? { partial: true } : {}) }));
const line = (n, f) => Array.from({ length: n }, (_, i) => f(i));

test("Thiếu phiên → null; đủ 78 phiên mới có nhận định", () => {
  assert.equal(ICHIMOKU_MIN_BARS, 78);
  assert.equal(ichimokuReading(mk(line(77, (i) => 100 + i))), null);
  assert.ok(ichimokuReading(mk(line(78, (i) => 100 + i))));
});

test("Đúng công thức: Tenkan/Kijun tại phiên cuối, mây từ 26 phiên trước", () => {
  const k = ichimokuAt(mk(line(80, (i) => 100 + i)));
  // phiên cuối i=79, close 179; Tenkan = (HH 9 + LL 9)/2 = ((179+1)+(171-1))/2 = 175; Kijun = ((180)+(154-1))/2 = 166.5
  assert.equal(k.close, 179);
  assert.equal(k.tenkan, 175);
  assert.equal(k.kijun, 166.5);
  // j = 53: Tenkan 149, Kijun 140.5 → A 144.75; B = ((153+1)+(102-1))/2 = 127.5
  assert.equal(k.spanA, 144.75);
  assert.equal(k.spanB, 127.5);
});

test("Trên mây → TANG, mức đổi ý = Kijun; dưới mây → GIAM; trong mây → KHONG_RO; bỏ phiên chưa đóng", () => {
  const up = ichimokuReading(mk(line(90, (i) => 100 + i)));
  assert.equal(up.method, "ichimoku");
  assert.equal(up.frame, "D");
  assert.equal(up.state, "TANG");
  assert.match(up.labelVi, /giá trên mây, Tenkan trên Kijun/);
  assert.equal(up.invalidation, 176.5);
  const down = ichimokuReading(mk(line(90, (i) => 300 - i)));
  assert.equal(down.state, "GIAM");
  const flat = ichimokuReading(mk(line(90, () => 100)));
  assert.equal(flat.state, "KHONG_RO");
  assert.equal(flat.invalidation, null);
  // Phiên cuối chưa đóng cửa (sập mạnh) không được tính.
  const xs = mk([...line(90, (i) => 100 + i), 10], true);
  assert.equal(ichimokuReading(xs).state, "TANG");
  assert.equal(ichimokuReading(xs).date, xs[89].date);
});

test("Reader vào bảng Hội đồng: đếm ở khung ngày, không bỏ phiếu khung tuần", async () => {
  const read = ichimokuReader(async () => ({ bars: mk(line(90, (i) => 100 + i)) }));
  const r = await read("HPG");
  const c = buildCouncil({ ticker: "HPG", readings: [r] });
  assert.equal(c.counts.D.up, 1);
  assert.equal(c.counts.W?.methods ?? 0, 0);
  assert.equal(await ichimokuReader(async () => null)("XYZ"), null);
});

test("Reader bỏ phiên hôm nay khi sàn chưa đóng cửa (giờ Việt Nam)", async () => {
  assert.equal(vnDayClosed("2026-12-22", Date.UTC(2026, 11, 22, 7, 59)), false); // 14:59 VN
  assert.equal(vnDayClosed("2026-12-22", Date.UTC(2026, 11, 22, 8, 0)), true);   // 15:00 VN
  assert.equal(vnDayClosed("2026-12-21", Date.UTC(2026, 11, 22, 2, 0)), true);
  const xs = mk([...line(90, (i) => 100 + i), 10]); // phiên cuối không gắn cờ partial
  const open = ichimokuReader(async () => ({ bars: xs }), { isClosed: (d) => d !== xs.at(-1).date });
  assert.equal((await open("HPG")).date, xs[89].date);
});
