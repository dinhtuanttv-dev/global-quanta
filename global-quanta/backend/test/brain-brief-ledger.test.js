// Sổ chấm bản tin (T-128, phương án B PR B5, FEATURE_BRAIN_BRIEF_LEDGER): ghi mã bản tin nhắc tới ở ngày dữ liệu; sau 5 và 20 phiên chấm lợi suất
// và lợi suất vượt VN-Index (MÔ TẢ); bản tin cũ không ghi; chấm một lần mỗi kỳ hạn; tắt → không ghi, không chấm.
import test from "node:test";
import assert from "node:assert/strict";
import { createVault } from "../src/market/brain/vault.js";
import { createBriefLedger, mentionedTickers, forward, LEDGER_STATE } from "../src/market/brain/briefLedger.js";
import { createBriefService } from "../src/market/brain/briefs.js";

const quiet = { warn() {}, info() {}, log() {} };
const day = (k) => new Date(Date.UTC(2026, 11, 1) + k * 864e5).toISOString().slice(0, 10);
/** 40 phiên liên tiếp (không nghỉ cho đơn giản), giá = base × (1 + step)^k. */
const bars = (base, step) => Array.from({ length: 40 }, (_, k) => ({ date: day(k), close: Math.round(base * (1 + step) ** k * 100) / 100 }));
const SERIES = { VNINDEX: bars(1200, 0.001), HPG: bars(25000, 0.004), FPT: bars(150000, -0.002) };

test("mentionedTickers: thứ tự xuất hiện, bỏ trùng, bỏ thuật ngữ, lọc theo universe; forward: phiên thứ h sau ngày dữ liệu", () => {
  assert.deepEqual(mentionedTickers("HPG và FPT, RSI của VSA; HPG lần nữa; ABC [1]."), ["HPG", "FPT", "ABC"]);
  assert.deepEqual(mentionedTickers("HPG và ABC", { known: new Set(["HPG"]) }), ["HPG"]);
  assert.deepEqual(forward(SERIES.HPG, day(3), 5), { c0: SERIES.HPG[3].close, ch: SERIES.HPG[8].close, dateH: day(8) });
  assert.equal(forward(SERIES.HPG, day(36), 5), null, "chưa đủ phiên");
  assert.equal(forward(SERIES.HPG, "2025-01-01", 5), null);
  assert.equal(forward([{ date: day(0), close: 1 }, { date: day(1), close: 2, partial: true }], day(0), 1), null, "bỏ nến chưa đóng");
});

test("Sổ: tắt → không ghi; ghi bản tin không cũ; chấm 5 phiên rồi 20 phiên; mã tăng mạnh hơn VN-Index thì vượt; tóm tắt MÔ TẢ", async () => {
  let on = false;
  const vault = createVault();
  const L = createBriefLedger({ enabled: () => on, getVault: () => vault, series: async (t) => ({ bars: SERIES[t] ?? [] }), log: quiet });
  const brief = { key: `${day(5)}:chieu`, slot: "chieu", date: day(5), dataDate: day(5), stale: false, text: "HPG dẫn dắt [1]. FPT yếu [2]. XYZ [3]." };
  assert.equal(await L.record(brief), null);
  on = true;
  assert.equal(await L.record({ ...brief, key: "k-cu", stale: true }), null, "bản tin cũ không ghi");
  const e = await L.record(brief);
  assert.deepEqual(e.tickers, ["HPG", "FPT", "XYZ"]);
  assert.equal(await L.record(brief), null, "không ghi trùng");
  assert.deepEqual(await L.score(), { scored: 2 });
  assert.deepEqual(await L.score(), { scored: 0 }, "đã chấm");
  const st = await vault.readJson(LEDGER_STATE);
  const s5 = st.entries[0].scores[5];
  assert.equal(s5.n, 2, "XYZ không có chuỗi giá → bỏ");
  assert.equal(s5.beat, 1);
  assert.ok(s5.rows.find((r) => r.t === "HPG").excess > 0 && s5.rows.find((r) => r.t === "FPT").excess < 0);
  const sum = await L.summary();
  assert.equal(sum.label, "MÔ TẢ"); assert.equal(sum.horizons[5].briefs, 1); assert.equal(sum.horizons[20].beatShare, 0.5);
  assert.equal(sum.latest[0].key, brief.key);
});

test("Bản tin → sổ: runSlot ghi vào sổ khi bản tin không cũ; tick sau 16:30 chấm một lần / ngày", async () => {
  const vault = createVault();
  const L = createBriefLedger({ enabled: () => true, getVault: () => vault, series: async (t) => ({ bars: SERIES[t] ?? [] }), log: quiet });
  let t = Date.parse(`${day(5)}T15:35:00+07:00`);
  const assist = { available: () => true, run: async () => ({ text: "HPG tăng [1].", sources: [{ n: 1, kind: "tab", asOf: day(5), labelVi: "x" }], model: "m", noData: false }) };
  const svc = createBriefService({ enabled: () => true, getVault: () => vault, assist, owner: () => "owner", now: () => t, log: quiet, ledger: L, freshDate: (k, d) => d });
  await svc.runSlot("chieu");
  assert.equal((await vault.readJson(LEDGER_STATE)).entries.length, 1);
  t = Date.parse(`${day(30)}T16:40:00+07:00`);
  const r = await svc.tick();
  assert.deepEqual(r.at(-1), { ledger: { scored: 2 } });
  const r2 = await svc.tick();
  assert.equal(r2.some((x) => x.ledger), false, "một lần / ngày");
});
