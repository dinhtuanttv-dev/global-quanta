// T-258: sổ sự kiện thang 4 bước (ghi một lần, không sửa) và trường b4 trong bản tóm tắt 15:47; cờ tắt thì bản tóm tắt y như cũ.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createStepLedger, mergeStepEvents } from "../src/market/structure/stepLedger.js";
import { createStructureService } from "../src/market/structure/structureService.js";
import { createStructureDisk } from "../src/market/structure/structureDisk.js";

const ev = (t, d, type = "step", k = 1, c = 100) => ({ t, d, type, k, c, s: 80 });

test("lần đầu chỉ ghi phiên hiện tại; chạy lại không ghi trùng; dòng cũ không đổi dù số tính lại khác", () => {
  const a = mergeStepEvents(null, "2026-12-28", [ev("AAA", "2026-12-20"), ev("BBB", "2026-12-28")], "v1");
  assert.deepEqual(a.events.map((e) => e.t), ["BBB"]);
  const b = mergeStepEvents(a, "2026-12-28", [ev("BBB", "2026-12-28", "step", 1, 999), ev("CCC", "2026-12-28")], "v1");
  assert.deepEqual(b.events.map((e) => [e.t, e.c]), [["BBB", 100], ["CCC", 100]]);
  assert.equal(mergeStepEvents(b, "2026-12-25", [ev("DDD", "2026-12-25")], "v1"), b, "bản quét cũ hơn sổ: bỏ qua");
});
test("nghỉ vài phiên: ghi bù, đánh dấu late; không chen sự kiện vào phiên đã chốt", () => {
  const a = mergeStepEvents(null, "2026-12-28", [ev("AAA", "2026-12-28")], "v1");
  const b = mergeStepEvents(a, "2026-12-31", [ev("ZZZ", "2026-12-28"), ev("BBB", "2026-12-30", "stop", 2), ev("CCC", "2026-12-31")], "v2");
  assert.deepEqual(b.events.map((e) => [e.t, e.d, e.late ?? false, e.v]), [["AAA", "2026-12-28", false, "v1"], ["BBB", "2026-12-30", true, "v2"], ["CCC", "2026-12-31", false, "v2"]]);
  assert.equal(b.through, "2026-12-31");
});
test("sổ nằm trên đĩa: ghi, đọc lại, cộng dồn", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gq-steps-")), disk = createStructureDisk({ dir, log: { warn() {}, info() {} } }), l = createStepLedger({ disk, now: () => 0 });
  assert.equal(await l.read(), null);
  assert.deepEqual(await l.record("2026-12-28", [ev("AAA", "2026-12-28")], "v1"), { added: 1, total: 1, through: "2026-12-28", disk: true });
  assert.equal((await createStepLedger({ disk }).record("2026-12-29", [ev("AAA", "2026-12-29", "stop")], "v1")).total, 2);
});

/** Chuỗi đang ở bước 1 ngay phiên cuối (đỉnh 40.000, xuống 23.800, đi ngang, bật lên với giá trị gấp ba). */
function step1Series() {
  const c = [...Array.from({ length: 270 }, (_, i) => 40_000 + (i % 2) * 100), ...Array.from({ length: 60 }, (_, i) => 40_000 - (i + 1) * 270), ...Array.from({ length: 25 }, (_, i) => 23_900 + (i % 2) * 50), 26_000];
  const days = []; for (let t = Date.parse("2026-12-25"); days.length < c.length; t -= 864e5) if (new Date(t).getUTCDay() % 6) days.unshift(new Date(t).toISOString().slice(0, 10));
  return c.map((x, i) => ({ date: days[i], open: c[i - 1] ?? x, high: Math.max(x, c[i - 1] ?? x) * 1.004, low: Math.min(x, c[i - 1] ?? x) * 0.996, close: x, volume: Math.round(((i === c.length - 1 ? 3 : 1) * 2e10) / x) }));
}
function serviceWith(baseSteps) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gq-steps-svc-")), kv = new Map([["scanner:universe", { value: { tickers: [{ ticker: "AAA", exchange: "HOSE" }, { ticker: "BBB", exchange: "UPCOM" }] } }]]);
  const store = { async getKv(k) { return kv.get(k) ?? null; }, async setKv() {} }, series = { AAA: step1Series(), BBB: step1Series().slice(0, -1).map((b) => ({ ...b, volume: 1000 })) };
  const svc = createStructureService({ service: { store }, taSeries: null, corporateActions: null, now: () => Date.parse("2026-12-25T09:00:00Z"), disk: createStructureDisk({ dir, log: { warn() {}, info() {} } }), seriesSource: { async prepare() { return async (t) => ({ bars: series[t] }); } }, ...(baseSteps === undefined ? {} : { baseSteps }) });
  return { svc, dir };
}
test("cờ bật: dòng tóm tắt có b4 (kèm sàn), mã trống là null, sổ ghi đúng một sự kiện; chạy lại không thêm", async () => {
  const { svc } = serviceWith(true), out = await svc.jobs.scanStructure(), rows = (await svc.summary()).rows;
  assert.deepEqual(rows.find((r) => r.t === "AAA").b4, { k: 1, d: "2026-12-25", n: 0, s: 20_800, c: 26_000, x: null, e: "HOSE" });
  assert.equal(rows.find((r) => r.t === "BBB").b4, null);
  assert.deepEqual([out.steps.added, out.steps.total], [1, 1]);
  assert.equal((await svc.jobs.scanStructure()).steps.added, 0);
  assert.deepEqual((await svc.stepLedger()).events.map((e) => [e.t, e.type, e.k, e.c, e.s]), [["AAA", "step", 1, 26_000, 20_800]]);
});
test("cờ tắt (mặc định): không có khoá b4, không có tệp sổ, kết quả job không có steps", async () => {
  for (const flag of [undefined, false]) {
    const { svc, dir } = serviceWith(flag), out = await svc.jobs.scanStructure(), doc = await svc.summary();
    assert.ok(doc.rows.length === 2 && doc.rows.every((r) => !("b4" in r)));
    assert.equal("steps" in out, false);
    assert.equal(await svc.stepLedger(), null);
    assert.equal(fs.readdirSync(dir).some((f) => f.startsWith("steps-ledger")), false);
  }
});
