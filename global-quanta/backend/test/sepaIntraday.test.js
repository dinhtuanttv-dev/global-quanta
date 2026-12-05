// SEPA SP6 — cảnh báo phá vỡ trong phiên: phút giao dịch HOSE, ngoại suy KL (s.270), trạng thái so với pivot (s.265).
import test from "node:test";
import assert from "node:assert/strict";
import { HOSE_SESSION_MINUTES, hoseMinutesElapsed, intradayBreakout } from "../src/market/strategies/sepa/intraday.js";
import { buildSepaIntraday, sepaIntradayCandidates } from "../src/market/strategies/sepaIntraday.js";

test("phút giao dịch HOSE: 9:00–11:30 + 13:00–14:45 = 255 phút; nghỉ trưa không tính", () => {
  assert.equal(HOSE_SESSION_MINUTES, 255);
  assert.equal(hoseMinutesElapsed(8 * 60 + 50), 0);
  assert.equal(hoseMinutesElapsed(10 * 60), 60);
  assert.equal(hoseMinutesElapsed(12 * 60), 150);
  assert.equal(hoseMinutesElapsed(13 * 60 + 30), 180);
  assert.equal(hoseMinutesElapsed(15 * 60), 255);
});

test("trạng thái: phá vỡ đạt KL dự phóng ≥ 1,4× TB50, KL yếu, quá vùng mua +5%, gần pivot, dưới pivot", () => {
  const base = { pivot: 100, vol50: 1_000_000, minutesElapsed: 120 };
  // 120/255 phút với 700k cp -> dự phóng ~1,49tr = 1,49× TB50
  const bo = intradayBreakout({ ...base, price: 101, totalVolume: 700_000 });
  assert.equal(bo.state, "BREAKOUT");
  assert.ok(Math.abs(bo.projRatio - (700_000 * 255) / 120 / 1e6) < 1e-9);
  assert.equal(intradayBreakout({ ...base, price: 101, totalVolume: 300_000 }).state, "BREAKOUT_LOW_VOL");
  assert.equal(intradayBreakout({ ...base, price: 105.5, totalVolume: 900_000 }).state, "EXTENDED");
  assert.equal(intradayBreakout({ ...base, price: 98, totalVolume: 900_000 }).state, "NEAR");
  assert.equal(intradayBreakout({ ...base, price: 90, totalVolume: 900_000 }).state, "BELOW");
  assert.equal(intradayBreakout({ ...base, minutesElapsed: 10, price: 101, totalVolume: 100_000 }).reliable, false);
  assert.equal(intradayBreakout({ ...base, pivot: 0, price: 1, totalVolume: 1 }), null);
});

const doc = {
  dataAsOf: "2026-10-09",
  results: [
    { ticker: "AAA", list: "CẢNH BÁO MUA", status: "NEAR_PIVOT", metrics: { pivot: 100, vol50: 1e6, pattern: "VCP", footprint: "8W 20/4 3T", stopPct: 6 } },
    { ticker: "BBB", list: "THEO DÕI", status: "FORMING", metrics: { pivot: 50, vol50: 2e6 } },
    { ticker: "CCC", list: "SẴN SÀNG MUA", status: "BREAKOUT", metrics: { pivot: 20, vol50: 1e6 } }, // đã phá vỡ ở phiên quét
    { ticker: "DDD", list: "LOẠI", status: "NEAR_PIVOT", metrics: { pivot: 10, vol50: 1e6 } },
    { ticker: "EEE", list: "CẢNH BÁO MUA", status: "SQUAT", metrics: { pivot: 30, vol50: 5e5 } },
  ],
};

test("ứng viên: chỉ 3 danh sách, có pivot + TB50, CHƯA phá vỡ ở phiên quét (đang hình thành / gần pivot / squat)", () => {
  assert.deepEqual(sepaIntradayCandidates(doc).map((r) => r.ticker), ["AAA", "BBB", "EEE"]);
});

test("bảng trong phiên: xếp phá vỡ trước; giữ thời điểm đầu tiên thấy phá vỡ trong ngày; báo mã thiếu giá", () => {
  const now = new Date("2026-10-12T03:00:00Z"); // 10:00 giờ VN, thứ Hai
  const firstSeen = new Map();
  const quotes = {
    AAA: { price: 101, totalVolume: 600_000, time: "2026-10-12T09:59:00+07:00" }, // 60 phút -> dự phóng 2,55× -> BREAKOUT
    BBB: { price: 49, totalVolume: 100_000, time: "2026-10-12T09:59:00+07:00" },
  };
  const r = buildSepaIntraday({ doc, quotes, now, firstSeen });
  assert.equal(r.session, "LO");
  assert.equal(r.minutesElapsed, 60);
  assert.equal(r.rows[0].ticker, "AAA");
  assert.equal(r.rows[0].state, "BREAKOUT");
  assert.equal(r.counts.breakout, 1);
  assert.equal(r.rows.find((x) => x.ticker === "BBB").state, "NEAR");
  assert.equal(r.rows.find((x) => x.ticker === "EEE").reason, "NO_QUOTE");
  const since = r.rows[0].since;
  const later = buildSepaIntraday({ doc, quotes, now: new Date("2026-10-12T03:30:00Z"), firstSeen });
  assert.equal(later.rows[0].since, since, "giữ thời điểm phát hiện đầu tiên");
  // IA0: giá không mới hơn bản quét (cùng ngày 09/10) -> không đánh giá (trước đây ra BREAKOUT_LOW_VOL giả)
  const stale = buildSepaIntraday({ doc, quotes: { AAA: { ...quotes.AAA, time: "2026-10-09T14:45:00+07:00" } }, now });
  const s = stale.rows.find((x) => x.ticker === "AAA");
  assert.deepEqual([s.state, s.reason, s.projRatio], [null, "NO_NEW_QUOTE", undefined]);
});

test("SP6 live check 23/10/2026: giá đã khớp nhưng nguồn trả KL = 0 (ABB UPCoM) -> không ngoại suy từ 0, không 'đáng tin', vượt pivot = BREAKOUT_NO_VOL", async () => {
  const { buildSepaIntraday } = await import("../src/market/strategies/sepaIntraday.js");
  const base = { pivot: 100, vol50: 1_000_000, minutesElapsed: 150 };
  const near = intradayBreakout({ ...base, price: 98, totalVolume: 0, volumeMissing: true });
  assert.equal(near.state, "NEAR");
  assert.equal(near.projRatio, null);
  assert.equal(near.reliable, false);
  assert.equal(intradayBreakout({ ...base, price: 101, totalVolume: 0, volumeMissing: true }).state, "BREAKOUT_NO_VOL");
  // Builder: quote đã khớp hôm nay (giá ≠ tham chiếu) mà KL = 0 -> volumeMissing; mã không khớp (giá = tham chiếu, không biên độ) -> không.
  const doc = { dataAsOf: "2026-10-22", results: [
    { ticker: "ABB", list: "SẴN SÀNG MUA", status: "NEAR_PIVOT", metrics: { pivot: 18200, vol50: 882122, pattern: "x", footprint: "x", stopPct: 6 } },
    { ticker: "ZZZ", list: "CẢNH BÁO MUA", status: "NEAR_PIVOT", metrics: { pivot: 10000, vol50: 1000, pattern: "x", footprint: "x", stopPct: 6 } },
  ] };
  const now = new Date("2026-10-23T04:38:00Z");
  const quotes = {
    ABB: { price: 17700, refPrice: 17600, high: 17800, low: 17600, totalVolume: 0, time: "2026-10-23T00:00:00+07:00" },
    ZZZ: { price: 9800, refPrice: 9800, high: 9800, low: 9800, totalVolume: 0, time: "2026-10-23T00:00:00+07:00" },
  };
  const out = buildSepaIntraday({ doc, quotes, now });
  const abb = out.rows.find((r) => r.ticker === "ABB"), zzz = out.rows.find((r) => r.ticker === "ZZZ");
  assert.ok(abb && zzz, "cả hai mã là ứng viên");
  assert.deepEqual([abb.volumeMissing, abb.reliable, abb.projRatio, abb.state], [true, false, null, "NEAR"]);
  assert.equal(zzz.volumeMissing, false);
});

// ------------------------------------------------------------------ IA0 (05/12/2026): các lỗi T-012 đã xác minh
import { exchangeOf, exchangePhase, minutesElapsedAt, SESSION_MINUTES } from "../src/market/strategies/sepa/intraday.js";
import { corpFactor, expectedScanDate } from "../src/market/strategies/sepaIntraday.js";

const at = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
const one = (metrics, extra = {}) => ({ dataAsOf: "2026-10-09", results: [{ ticker: "AAA", list: "CẢNH BÁO MUA", status: "NEAR_PIVOT", metrics: { pivot: 100, vol50: 1e6, close: 99, ...metrics }, ...extra }] });
const NOW_10H = new Date("2026-10-12T03:00:00Z"); // 10:00 VN thứ Hai

test("IA0 #2: đồng hồ theo sàn — HNX không có ATO, UPCoM khớp tới 15:00, PLO HNX", () => {
  assert.deepEqual([exchangeOf("HOSE"), exchangeOf("HSX"), exchangeOf("hnx"), exchangeOf("UPCOM"), exchangeOf("HNX_UPCOM"), exchangeOf(null)], ["HOSE", "HOSE", "HNX", "UPCOM", "UPCOM", "HOSE"]);
  assert.equal(exchangePhase("HOSE", at("09:10")), "ATO");
  assert.equal(exchangePhase("HNX", at("09:10")), "LO");
  assert.equal(exchangePhase("HNX", at("14:50")), "PLO");
  assert.equal(exchangePhase("UPCOM", at("14:50")), "LO");
  assert.equal(exchangePhase("HOSE", at("14:50")), "CLOSED");
  assert.deepEqual(SESSION_MINUTES, { HOSE: 255, HNX: 270, UPCOM: 270 });
  assert.equal(minutesElapsedAt("UPCOM", at("14:50")), 260);
  assert.equal(minutesElapsedAt("HOSE", at("14:50")), 255);
  assert.equal(minutesElapsedAt("HNX", at("16:00")), 270);
});

test("IA0 #5: số phút theo GIỜ CỦA QUOTE; quote 09:15 lúc 10:00 -> giá cũ, không 'đáng tin'", () => {
  const q = { price: 101, refPrice: 99, high: 101, low: 99, totalVolume: 400_000, time: "2026-10-12T09:15:00+07:00", exchange: "HOSE" };
  const r = buildSepaIntraday({ doc: one({}), quotes: { AAA: q }, now: NOW_10H }).rows[0];
  assert.equal(r.minutesElapsed, 15, "15 phút tại giờ quote, không phải 60 phút");
  assert.equal(r.staleQuote, true);
  assert.equal(r.reliable, false);
  const fresh = buildSepaIntraday({ doc: one({}), quotes: { AAA: { ...q, time: "2026-10-12T09:59:00+07:00" } }, now: NOW_10H }).rows[0];
  assert.deepEqual([fresh.staleQuote, fresh.minutesElapsed], [false, 59]);
});

test("IA0 #2: mã UPCoM lúc 14:50 vẫn đang khớp, ngoại suy theo 270 phút", () => {
  const now = new Date("2026-10-12T07:50:00Z"); // 14:50 VN
  const q = { price: 101, refPrice: 99, high: 101, low: 99, totalVolume: 1_300_000, time: "2026-10-12T14:50:00+07:00", exchange: "UPCOM" };
  const out = buildSepaIntraday({ doc: one({}), quotes: { AAA: q }, now });
  const r = out.rows[0];
  assert.equal(out.live, true, "UPCoM còn khớp nên tài liệu vẫn 'trong phiên'");
  assert.deepEqual([r.exchange, r.phase, r.minutesElapsed, r.sessionMinutes], ["UPCOM", "LO", 260, 270]);
  assert.ok(Math.abs(r.projRatio - (1_300_000 * 270) / 260 / 1e6) < 1e-9);
});

test("IA0 #3: chạm trần — gắn cờ, không đổi trạng thái; trắng bên bán chỉ khi nguồn có sổ lệnh", () => {
  const q = { price: 106.5, refPrice: 99.5, ceiling: 106.5, high: 106.5, low: 100, totalVolume: 900_000, time: "2026-10-12T09:59:00+07:00", exchange: "HOSE" };
  const doc = one({ pivot: 104, close: 99.5 });
  const noDepth = buildSepaIntraday({ doc, quotes: { AAA: q }, now: NOW_10H }).rows[0];
  assert.deepEqual([noDepth.state, noDepth.ceilingFlag], ["BREAKOUT", "AT_CEILING"]);
  const empty = buildSepaIntraday({ doc, quotes: { AAA: { ...q, bid: [{ price: 106.5, volume: 500_000 }], ask: [] } }, now: NOW_10H }).rows[0];
  assert.equal(empty.ceilingFlag, "NO_ASK");
  const below = buildSepaIntraday({ doc, quotes: { AAA: { ...q, price: 105 } }, now: NOW_10H }).rows[0];
  assert.equal(below.ceilingFlag, null);
});

test("IA0 #4: ngày GDKHQ chia tách 2:1 -> pivot × 0,5, TB50 × 2; giá 25.500 vượt pivot quy đổi 25.000", () => {
  assert.deepEqual(corpFactor([{ exDate: "2026-10-12", cash: 0, ratio: 1, label: "Thưởng CP 100%" }], { scanDate: "2026-10-09", quoteDate: "2026-10-12", prevClose: 49_000 }),
    { price: 0.5, volume: 2, label: "Thưởng CP 100%" });
  assert.equal(corpFactor([{ exDate: "2026-10-09", cash: 0, ratio: 1 }], { scanDate: "2026-10-09", quoteDate: "2026-10-12", prevClose: 49_000 }), null, "sự kiện đã nằm trong bản quét");
  const doc = one({ pivot: 50_000, vol50: 1e6, close: 49_000 });
  const q = { price: 25_500, refPrice: 24_500, high: 25_600, low: 24_500, totalVolume: 1_000_000, time: "2026-10-12T09:59:00+07:00", exchange: "HOSE" };
  const events = new Map([["AAA", [{ exDate: "2026-10-12", cash: 0, ratio: 1, label: "Thưởng CP 100%" }]]]);
  const r = buildSepaIntraday({ doc, quotes: { AAA: q }, now: NOW_10H, corpEvents: events }).rows[0];
  assert.equal(r.pivot, 25_000);
  assert.equal(r.vol50, 2e6);
  assert.equal(r.scanPivot, 50_000);
  assert.ok(r.state.startsWith("BREAKOUT"), r.state);
  assert.equal(r.corpAction.label, "Thưởng CP 100%");
  // Không có dữ liệu sự kiện: HOSE giá tham chiếu lệch giá đóng cửa -> tạm ngừng (không đoán); UPCoM (tham chiếu = giá bình quân) -> bỏ qua kiểm này
  const unk = buildSepaIntraday({ doc, quotes: { AAA: q }, now: NOW_10H }).rows[0];
  assert.deepEqual([unk.state, unk.reason], [null, "CORP_ACTION_UNKNOWN"]);
  const up = buildSepaIntraday({ doc: one({ pivot: 100, close: 99 }), quotes: { AAA: { price: 98, refPrice: 97, high: 99, low: 97, totalVolume: 1, time: "2026-10-12T09:59:00+07:00", exchange: "UPCOM" } }, now: NOW_10H }).rows[0];
  assert.equal(up.state, "NEAR");
});

test("IA0 #6: bản quét quá hạn -> tạm ngừng; bản quét đã gồm hôm nay -> chế độ phiên kế tiếp", () => {
  assert.equal(expectedScanDate(NOW_10H), "2026-10-09", "thứ Hai -> thứ Sáu");
  assert.equal(expectedScanDate(new Date("2026-10-10T03:00:00Z")), "2026-10-09", "thứ Bảy -> thứ Sáu");
  const q = { AAA: { price: 101, refPrice: 99, high: 101, low: 99, totalVolume: 600_000, time: "2026-10-12T09:59:00+07:00" } };
  const old = buildSepaIntraday({ doc: { ...one({}), dataAsOf: "2026-10-05" }, quotes: q, now: NOW_10H });
  assert.equal(old.scanMode, "STALE");
  assert.deepEqual([old.rows[0].state, old.rows[0].reason], [null, "SCAN_STALE"]);
  const next = buildSepaIntraday({ doc: { ...one({}), dataAsOf: "2026-10-12" }, quotes: q, now: new Date("2026-10-12T10:00:00Z") });
  assert.equal(next.scanMode, "NEXT");
  assert.equal(next.rows[0].reason, "NO_NEW_QUOTE");
  assert.equal(buildSepaIntraday({ doc: one({}), quotes: q, now: NOW_10H }).scanMode, "LIVE");
});

test("IA0 #8: mã thuộc lô lấy giá lỗi -> NO_QUOTE, các mã khác vẫn đánh giá", () => {
  const out = buildSepaIntraday({ doc, quotes: { BBB: { price: 49, totalVolume: 100_000, time: "2026-10-12T09:59:00+07:00" } }, now: NOW_10H, missing: ["AAA"] });
  assert.equal(out.rows.find((x) => x.ticker === "AAA").reason, "NO_QUOTE");
  assert.equal(out.rows.find((x) => x.ticker === "BBB").state, "NEAR");
  assert.deepEqual(out.missing, ["AAA"]);
});
