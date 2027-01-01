// PF-01: các lỗi tìm thấy khi tiếp quản (01/01/2027). Mỗi bài đều hỏng trên bản pf-2.0.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { isSessionDate } from "../src/market/calendar.js";
import { createFinder } from "../src/market/patternFinder/service.js";
import { match, prepare, sample, templates, validate } from "../src/market/patternFinder/engine.js";
import { exchangeClosures, marketCalendar } from "../src/market/patternFinder/sessions.js";
import { listing } from "../src/market/patternFinder/listing.js";
import { indexMarket, search } from "../src/market/patternFinder/search.js";
import { createMemoryStore } from "../src/market/store/memoryStore.js";
import { createLocalStore } from "../src/market/store/localStore.js";
import { createLocalFirstStore } from "../src/market/store/localFirstStore.js";
const days = [];
for (let i = 0; days.length < 400; i++) {
  const d = new Date(Date.UTC(2024, 0, 2 + i)).toISOString().slice(0, 10);
  if (isSessionDate(d) && !exchangeClosures.includes(d)) days.push(d);
}
const candle = (date, close, volume = 1000) => ({ date, open: close, high: close * 1.01, low: close * 0.99, close, volume });
const code = (i) => "A" + String.fromCharCode(65 + Math.floor(i / 26)) + String.fromCharCode(65 + (i % 26));
// Mỗi mã lặp lại mẫu VCP; lệch pha để mẫu kết thúc ở các ngày khác nhau.
function market(n, last = 399, skip = []) {
  const shape = sample(templates.vcp, 63),
    seriesOf = new Map();
  for (let s = 0; s < n; s++)
    seriesOf.set(
      code(s),
      days.slice(0, last + 1).flatMap((date, i) => {
        const phase = (((i - last + 62 + s * 9) % 100) + 100) % 100;
        return skip.includes(date) ? [] : [candle(date, 100 + 30 * (shape[phase] ?? 1 - (phase - 62) / 38) + 0.4 * Math.sin(i * (s + 2)))];
      }),
    );
  return {
    universe: [...seriesOf.keys()].map((ticker) => ({ ticker, exchange: "HOSE" })),
    benchBars: days.slice(0, last + 1).filter((d) => !skip.includes(d)).map((d, i) => candle(d, 1000 + i)),
    seriesOf,
  };
}
const query = { preset: "vcp", window: 63, mode: "advanced", where: "now", min: 65, filters: [], logic: "all", proOptions: {} };

test("lệch vài phiên vẫn cùng hướng nhịp; đảo nhịp thì không", () => {
  const ref = prepare(templates.up),
    y = sample(templates.up, 126),
    late = y.map((_, i) => 100 + 30 * y[Math.max(0, i - 3)]);
  assert.deepEqual(match(ref, late, "advanced", "up").reasons, []);
  assert.ok(match(ref, [...y].reverse().map((v) => 100 + 30 * v), "advanced", "up").reasons.includes("Khác hướng nhịp"));
});
test("mẫu phẳng sau khi nội suy bị từ chối bằng mã 400, không phải lỗi máy chủ", () => {
  const spike = Array(512).fill(0.5);
  assert.throws(() => validate({ ...query, preset: undefined, series: spike }), { statusCode: 400 });
});
test("mã nguồn dài hơn 128 phiên so với chính nó đạt 100 điểm", () => {
  const raw = Array.from({ length: 252 }, (_, i) => 100 + 10 * Math.sin(i / 3) + i / 10);
  assert.ok(match(prepare(raw), raw, "advanced").parts.shape > 99.9);
});
test("nghỉ đột xuất chưa khai báo không xoá sạch kết quả; VNINDEX thiếu nến không tự thành ngày nghỉ", () => {
  const off = days[380],
    shut = market(25, 399, [off]);
  const closed = marketCalendar(shut, days[399]);
  assert.ok(!closed.dates.includes(off));
  const idx = indexMarket({ ...shut, expected: closed.dates }, closed.day);
  assert.equal(search(idx, query).scanned, 25);
  const hole = market(25);
  hole.benchBars = hole.benchBars.filter((b) => b.date !== off);
  assert.ok(marketCalendar(hole, days[399]).dates.includes(off));
});
test("dải 20 phiên chỉ gắn vào mẫu kết thúc ở ngày chốt, lấy từ mẫu đã xong", () => {
  const idx = indexMarket(market(30), days[399]);
  const now = search(idx, query);
  assert.equal(now.near, false);
  for (const r of now.rows) {
    assert.equal(r.end, idx.asOf);
    assert.equal(r.fan.horizons.length, 20);
    assert.ok(r.fan.count >= 8);
    assert.ok(Number.isFinite(r.fan.base.p50));
  }
  const past = search(idx, { ...query, where: "history" });
  assert.ok(past.rows.some((r) => r.end !== idx.asOf));
  for (const r of past.rows) assert.equal(!!r.fan, r.end === idx.asOf);
  assert.ok(past.baseRate[20] >= 0 && past.baseRate[20] <= 1);
});
test("ít hơn 8 mẫu đã xong thì không có dải", () => {
  const r = search(indexMarket(market(5), days[399]), query);
  assert.ok(r.total > 0);
  assert.ok(r.rows.every((x) => !x.fan));
  assert.ok(r.fanFound < r.fanNeed);
});
test("danh sách chuyển sàn lấy từ kho, không chỉ 33 mã viết sẵn", () => {
  const list = days.slice(0, 5),
    pos = new Map(list.map((d, i) => [d, i]));
  const calendar = ["2026-12-23", "2026-12-24", "2026-12-25", "2026-12-28"],
    at = new Map(calendar.map((d, i) => [d, i])),
    moved = new Map([["ZZZ", { from: "HNX", to: "HOSE", effective: "2026-12-28" }]]);
  const info = listing("ZZZ", "HOSE", calendar, at, calendar[3], moved);
  assert.equal(info.at("2026-12-23"), "HNX");
  assert.equal(info.at("2026-12-28"), "HOSE");
  assert.equal(listing("ZZZ", "HOSE", list, pos, list[4]).at(list[0]), "HOSE");
});
test("phiên mới chưa về: vẫn phục vụ phiên trước, chỉ nạp lại một lần", async (t) => {
  let today = days[398],
    loads = 0;
  const finder = createFinder({ store: createMemoryStore(), day: () => today, load: async () => (loads++, market(25, 398)) });
  t.after(() => finder.close());
  assert.equal((await finder.scan(query)).asOf, days[398]);
  today = days[399];
  for (let i = 0; i < 3; i++) {
    const r = await finder.scan({ ...query, min: 65 + i });
    assert.equal(r.asOf, days[398]);
    assert.equal(r.target, days[399]);
  }
  assert.equal(loads, 2);
});
test("theo dõi: phiên cũ không được ghi là đã cập nhật", async (t) => {
  const finder = createFinder({ store: createMemoryStore(), day: () => days[399], load: async () => market(25, 398) });
  t.after(() => finder.close());
  await finder.save("u", { name: "x", watch: true, query });
  await assert.rejects(finder.refresh());
  assert.equal((await finder.saved("u"))[0].asOf, undefined);
});
test("một tài khoản không chiếm hết hàng đợi; truy vấn giống nhau dùng chung", async (t) => {
  const finder = createFinder({ store: createMemoryStore(), day: () => days[399], load: async () => market(25) });
  t.after(() => finder.close());
  const jobs = [1, 2].map((i) => finder.scan({ ...query, min: 60 + i }, { user: "a" }));
  assert.throws(() => finder.scan({ ...query, min: 70 }, { user: "a" }), { statusCode: 429 });
  jobs.push(finder.scan({ ...query, min: 71 }, { user: "b" }));
  assert.equal(finder.scan({ ...query, min: 61 }, { user: "a" }), jobs[0]);
  await Promise.all(jobs);
});
test("worker tự đóng khi rảnh rồi mở lại được", async (t) => {
  const finder = createFinder({ store: createMemoryStore(), day: () => days[399], load: async () => market(25), idleMs: 30 });
  t.after(() => finder.close());
  await finder.scan(query);
  await new Promise((r) => setTimeout(r, 120));
  assert.equal(finder.status().health.ready, false);
  assert.equal((await finder.scan({ ...query, min: 66 })).asOf, days[399]);
});
test("mẫu đã lưu: chỉ ở kho cục bộ, kho ngoài hỏng không ảnh hưởng, ghi lỗi thì báo lỗi", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pf-store-")),
    quiet = { info() {}, warn() {}, error() {} },
    down = async () => {
      throw new Error("offline");
    };
  const sent = [],
    local = createLocalStore({ dir, log: quiet }),
    store = createLocalFirstStore({ local, log: quiet, inner: { finderKeys: down, getKv: down, setKv: async (k) => sent.push(k) } });
  await store.setKv("pf1:saved:u", [{ id: "1" }]);
  assert.deepEqual(await store.finderKeys(), ["pf1:saved:u"]);
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(sent, []);
  const file = fs.readdirSync(dir, { recursive: true, withFileTypes: true }).find((f) => f.isFile() && f.name.includes("saved"));
  assert.ok(file, "ghi ngay xuống đĩa");
  fs.writeFileSync(path.join(file.parentPath ?? file.path, file.name), "hỏng");
  const again = createLocalStore({ dir, log: quiet });
  await assert.rejects(again.getKv("pf1:saved:u"), { statusCode: 503 });
  assert.equal(await again.getKv("pf1:saved:khac"), null);
});
