import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { aggregateBars, closeOnlyUntil, createElliottHistory, elliottHistoryDirFromEnv, seamCheck, stitchSegments } from "../src/market/elliott/history.js";

const bar = (date, c, o = c, h = c * 1.01, l = c * 0.99, v = 10) => ({ date, open: o, high: h, low: l, close: c, volume: v });
/** n phiên làm việc (bỏ T7/CN) bắt đầu từ ngày from. */
function weekdays(from, n) {
  const out = [];
  const d = new Date(`${from}T00:00:00Z`);
  while (out.length < n) { if (![0, 6].includes(d.getUTCDay())) out.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); }
  return out;
}

test("seamCheck: đạt khi ≥ 90% phiên chồng lệch ≤ 0,5%, trượt khi lệch lớn", () => {
  const dates = weekdays("2017-07-03", 60);
  const prev = dates.map((d, i) => bar(d, 700 + i));
  const good = dates.slice(30).map((d, i) => bar(d, (700 + 30 + i) * 1.002));
  assert.equal(seamCheck(prev, good).ok, true);
  const bad = dates.slice(30).map((d, i) => bar(d, (700 + 30 + i) * (i % 3 === 0 ? 1.02 : 1)));
  const r = seamCheck(prev, bad);
  assert.equal(r.ok, false);
  assert.match(r.reason, /lệch giá đóng cửa/);
  assert.equal(seamCheck(prev, [bar("2030-01-01", 1)]).ok, false);
});

test("stitchSegments: đoạn sau thay đoạn trước từ ngày đầu của nó; nguồn ghi đúng khoảng", () => {
  const a = weekdays("2017-07-03", 60).map((d, i) => bar(d, 700 + i));
  const b = weekdays("2017-08-24", 40).map((d) => bar(d, a.find((x) => x.date === d)?.close ?? 800));
  const s = stitchSegments([{ source: "DNSE", bars: a }, { source: "VNDIRECT_FINFO", bars: b }]);
  assert.deepEqual(s.gaps, []);
  assert.equal(s.sources[0].source, "DNSE");
  assert.equal(s.sources[0].to, "2017-08-23");
  assert.equal(s.sources[1].from, "2017-08-24");
  assert.equal(new Set(s.bars.map((x) => x.date)).size, s.bars.length);
  assert.ok(s.bars.every((x, i) => i === 0 || x.date > s.bars[i - 1].date));
});

test("stitchSegments: mối nối trượt -> bỏ đoạn trước, ghi gaps", () => {
  const a = weekdays("2017-07-03", 60).map((d, i) => bar(d, 700 + i));
  const b = weekdays("2017-08-24", 40).map((d) => bar(d, 2000));
  const s = stitchSegments([{ source: "DNSE", bars: a }, { source: "VNDIRECT_FINFO", bars: b }]);
  assert.equal(s.gaps.length, 1);
  assert.deepEqual(s.gaps[0].dropped, ["DNSE"]);
  assert.equal(s.bars[0].date, "2017-08-24");
  assert.deepEqual(s.sources.map((x) => x.source), ["VNDIRECT_FINFO"]);
});

test("closeOnlyUntil: báo ngày cuối của giai đoạn nến dẹt dày đặc", () => {
  const dates = weekdays("2003-01-01", 800);
  const bars = dates.map((d, i) => (i < 400 ? bar(d, 200 + i, 200 + i, 200 + i, 200 + i) : bar(d, 600)));
  const until = closeOnlyUntil(bars);
  assert.ok(until > dates[400] && until < dates[600], until);
  assert.equal(closeOnlyUntil(dates.map((d) => bar(d, 100))), null);
});

test("aggregateBars: tuần Thứ Hai → Thứ Sáu và tháng dương lịch; ngày đại diện = phiên cuối", () => {
  const d = weekdays("2024-01-01", 25).map((x, i) => bar(x, 100 + i, 100 + i, 110 + i, 90 + i, 1));
  const w = aggregateBars(d, "W");
  assert.equal(w.length, 5);
  assert.equal(w[0].date, "2024-01-05");
  assert.deepEqual([w[0].open, w[0].high, w[0].low, w[0].close, w[0].volume], [100, 114, 90, 104, 5]);
  const m = aggregateBars(d, "M");
  assert.equal(m.length, 2);
  assert.equal(m[0].date, "2024-01-31");
  assert.equal(m[1].open, d.find((x) => x.date >= "2024-02-01").open);
  assert.equal(aggregateBars(d, "D"), d);
});

test("elliottHistoryDirFromEnv: ưu tiên ELLIOTT_HISTORY_DIR, rồi ổ Railway", () => {
  assert.equal(elliottHistoryDirFromEnv({ RAILWAY_VOLUME_MOUNT_PATH: "/data/" }), "/data/elliott/history");
  assert.equal(elliottHistoryDirFromEnv({ ELLIOTT_HISTORY_DIR: "/x/y" }), path.resolve("/x/y"));
});

/** Giả lập DNSE + VNDirect: VNINDEX 2000-07 → hôm nay; VNDirect phân trang chỉ trả totalPages ở trang 1 (như thật). */
function fakeSources({ today = "2026-12-03", failVnd = false } = {}) {
  const all = weekdays("2000-07-28", 7000).filter((d) => d <= today).map((d, i) => bar(d, 100 + i * 0.2));
  const calls = { dnse: 0, vnd: 0 };
  const fetchImpl = async (url) => {
    const u = new URL(url);
    if (u.hostname.includes("entrade")) {
      calls.dnse++;
      const f = Number(u.searchParams.get("from")), t = Number(u.searchParams.get("to"));
      const rows = all.filter((b) => { const s = Date.parse(`${b.date}T00:00:00Z`) / 1000 - 7 * 3600; return s >= f && s <= t; });
      return { ok: true, json: async () => ({ t: rows.map((b) => Date.parse(`${b.date}T00:00:00Z`) / 1000 - 7 * 3600), o: rows.map((b) => b.open), h: rows.map((b) => b.high), l: rows.map((b) => b.low), c: rows.map((b) => b.close), v: rows.map((b) => b.volume) }) };
    }
    calls.vnd++;
    if (failVnd) return { ok: false, status: 503, json: async () => ({}) };
    const q = u.searchParams.get("q");
    const from = /date:gte:([\d-]+)/.exec(q)[1], to = /date:lte:([\d-]+)/.exec(q)[1];
    const size = Number(u.searchParams.get("size")), page = Number(u.searchParams.get("page"));
    const rows = all.filter((b) => b.date >= from && b.date <= to && b.date >= "2017-08-24");
    const data = rows.slice((page - 1) * size, page * size).map((b) => ({ date: b.date, open: b.open, high: b.high, low: b.low, close: b.close, nmVolume: b.volume }));
    return { ok: true, json: async () => (page === 1 ? { data, totalPages: Math.ceil(rows.length / size), totalElements: rows.length } : { data }) };
  };
  return { fetchImpl, calls, all };
}

test("createElliottHistory: VNINDEX ghép DNSE + VNDirect qua nhiều trang, lưu tệp, đọc lại không gọi nguồn", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "eh-"));
  const src = fakeSources();
  let t = Date.parse("2026-12-03T10:00:00Z");
  const h = createElliottHistory({ dir, fetchImpl: src.fetchImpl, now: () => t, log: { warn() {} } });
  const d = await h.get({ symbol: "VNINDEX", tf: "D" });
  assert.equal(d.sources[0].from, "2000-07-28");
  assert.equal(d.rows.length, 6500, "khung D giới hạn 6.500 phiên cuối");
  assert.equal(d.asOf, "2026-12-03");
  assert.equal(d.total, src.all.length);
  assert.deepEqual(d.sources.map((s) => s.source), ["DNSE", "VNDIRECT_FINFO"]);
  assert.ok(src.calls.vnd >= 3, "phải đọc hết các trang VNDirect");
  const w = await h.get({ symbol: "VNINDEX", tf: "W", limit: 50 });
  assert.equal(w.rows.length, 50);
  assert.deepEqual(w.cols, ["date", "open", "high", "low", "close", "volume"]);
  assert.ok(fs.existsSync(path.join(dir, "VNINDEX.json.gz")));
  const before = { ...src.calls };
  const h2 = createElliottHistory({ dir, fetchImpl: src.fetchImpl, now: () => t, log: { warn() {} } });
  assert.equal((await h2.get({ symbol: "VNINDEX", tf: "M" })).asOf, "2026-12-03");
  assert.deepEqual(src.calls, before, "tệp còn mới -> không gọi nguồn");
  // Quá 3 giờ: chỉ nối đuôi VNDirect, KHÔNG gọi lại DNSE.
  t += 4 * 3600_000;
  await h2.get({ symbol: "VNINDEX", tf: "D" });
  assert.equal(src.calls.dnse, before.dnse);
  assert.ok(src.calls.vnd > before.vnd);
  await assert.rejects(h2.get({ symbol: "VNINDEX", tf: "X" }), /tf phải là/);
});

test("createElliottHistory: nguồn lỗi -> trả bản đã lưu, gắn stale", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "eh-"));
  let t = Date.parse("2026-12-03T10:00:00Z");
  const ok = fakeSources();
  await createElliottHistory({ dir, fetchImpl: ok.fetchImpl, now: () => t, log: { warn() {} } }).get({ symbol: "VNINDEX", tf: "W" });
  t += 5 * 3600_000;
  const bad = fakeSources({ failVnd: true });
  const r = await createElliottHistory({ dir, fetchImpl: bad.fetchImpl, now: () => t, log: { warn() {} } }).get({ symbol: "VNINDEX", tf: "W" });
  assert.equal(r.stale, true);
  assert.equal(r.asOf, "2026-12-03");
});
