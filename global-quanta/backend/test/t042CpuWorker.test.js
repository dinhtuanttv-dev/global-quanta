// T-042 L1b: patternDetail ngoài luồng chính cho cùng kết quả, và event loop không bị chặn trong lúc tính.
import test, { after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { runCpu, cpuPoolStatus, shutdownCpuPoolForTest } from "../src/market/cpuPool.js";
import { patternDetail } from "../src/market/strategies/patternScan.js";

function series(n = 700) {
  const bars = [];
  let p = 20000, d = Date.UTC(2023, 0, 2);
  for (let i = 0; i < n; i++) {
    const day = new Date(d); if (day.getUTCDay() === 0 || day.getUTCDay() === 6) { d += 86400000; i--; continue; }
    const o = p; p = Math.max(1000, p * (1 + Math.sin(i / 17) * 0.012 + Math.cos(i / 5) * 0.006));
    bars.push({ date: day.toISOString().slice(0, 10), open: o, high: Math.max(o, p) * 1.01, low: Math.min(o, p) * 0.99, close: p, volume: 1e6 + (i % 13) * 5e4 });
    d += 86400000;
  }
  return { bars, priceBasis: "ADJUSTED", warnings: [] };
}
afterEach(() => { delete process.env.FEATURE_CPU_WORKER; });
after(() => shutdownCpuPoolForTest());

test("tắt (mặc định): chạy tại chỗ, kết quả y như gọi trực tiếp", async () => {
  const s = series();
  const before = cpuPoolStatus().inline;
  assert.deepEqual(await runCpu("patternDetail", ["FPT", s]), patternDetail("FPT", s));
  assert.equal(cpuPoolStatus().inline, before + 1);
  assert.equal(cpuPoolStatus().alive, false);
});

test("bật: chạy trong worker, cùng kết quả; event loop không bị chặn như khi tính tại chỗ", async () => {
  const s = series(900), syms = Array.from({ length: 30 }, (_, i) => `M${i}`);
  // Vòng cảnh báo tại chỗ: 30 mã tính liền nhau trên luồng chính.
  const t1 = performance.now(); const expected = syms.map((sym) => patternDetail(sym, s)); const inlineMs = performance.now() - t1;
  process.env.FEATURE_CPU_WORKER = "1";
  await runCpu("patternDetail", ["ACB", series(100)]); // khởi động worker trước (nạp mô-đun)
  let last = performance.now(), maxGap = 0;
  const iv = setInterval(() => { const n = performance.now(); maxGap = Math.max(maxGap, n - last); last = n; }, 1);
  const result = await Promise.all(syms.map((sym) => runCpu("patternDetail", [sym, s])));
  clearInterval(iv);
  assert.deepEqual(result, expected);
  assert.equal(cpuPoolStatus().alive, true);
  // Tại chỗ: luồng chính chặn trọn inlineMs. Qua worker: khoảng hở lớn nhất chỉ còn chi phí sao chép dữ liệu.
  assert.ok(inlineMs > 100, `phép thử đủ nặng (${Math.round(inlineMs)} ms)`);
  assert.ok(maxGap < inlineMs * 0.5, `maxGap ${Math.round(maxGap)} ms / tại chỗ ${Math.round(inlineMs)} ms`);
});

test("bật: tham số không gửi được sang worker -> tự chạy tại chỗ, không lỗi", async () => {
  process.env.FEATURE_CPU_WORKER = "1";
  const s = { ...series(300), loader: () => 1 }; // hàm không clone được
  const before = cpuPoolStatus().fallback;
  assert.deepEqual(await runCpu("patternDetail", ["SSI", s]), patternDetail("SSI", s));
  assert.equal(cpuPoolStatus().fallback, before + 1);
});

test("tác vụ không tồn tại -> lỗi rõ ràng (cả hai chế độ)", async () => {
  await assert.rejects(runCpu("khong-co", []), /Không có tác vụ/);
  process.env.FEATURE_CPU_WORKER = "1";
  await assert.rejects(runCpu("khong-co", []), /Không có tác vụ/);
});

test("T-043: worker A quá hạn bị huỷ, worker B tạo trước khi A thoát -> exit muộn của A không giết B", async () => {
  process.env.FEATURE_CPU_WORKER = "1";
  await shutdownCpuPoolForTest();
  const s = series(900);
  await runCpu("patternDetail", ["ACB", series(100)]); // A đã nạp xong
  const before = cpuPoolStatus().fallback;
  let r2;
  const r1 = runCpu("patternDetail", ["FPT", s], { timeoutMs: 1 }); // quá hạn ngay -> huỷ A, chạy tại chỗ
  // Hẹn cùng mốc 1 ms, đăng ký SAU hẹn giờ quá hạn -> chạy ngay sau nó: tạo B khi A vừa bị terminate (exit của A chưa tới).
  await new Promise((resolve) => setTimeout(() => { r2 = runCpu("patternDetail", ["HPG", s]); resolve(); }, 1));
  assert.deepEqual(await r1, patternDetail("FPT", s));
  assert.deepEqual(await r2, patternDetail("HPG", s));
  await new Promise((r) => setTimeout(r, 200)); // để exit của A chắc chắn đã tới
  assert.equal(cpuPoolStatus().fallback, before + 1, "chỉ việc quá hạn của A chạy tại chỗ; việc của B chạy trong B");
  assert.equal(cpuPoolStatus().alive, true, "B vẫn được giữ");
});
