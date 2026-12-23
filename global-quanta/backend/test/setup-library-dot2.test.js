// Thư viện setup đợt 2 (T-207): nỗ lực / kết quả, giả lực đẩy, kiểm tra lại khối lượng thấp (Uneeb), nến Nhật (Tudela), hộp Darvas.
// Thư viện viết bằng TypeScript (src/lib/setup-library): Node ≥ 22.18 tự bỏ kiểu.
import test from "node:test";
import assert from "node:assert/strict";

const LIB = await import("../../src/lib/setup-library/index.ts").catch(() => null);
const FIX = await import("../../src/lib/price-action/paParityFixture.ts").catch(() => null);
const skip = !LIB || !FIX ? "Node chưa tự bỏ kiểu TypeScript (cần ≥ 22.18)" : false;

/** n phiên nền: nến tăng / giảm xen kẽ, thân 100, biên độ 300, KL 1.000. */
function flat(n = 25) {
  const out = [];
  const d = new Date(Date.UTC(2026, 0, 5));
  while (out.length < n) {
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) {
      const up = out.length % 2 === 0;
      out.push({ date: d.toISOString().slice(0, 10), open: up ? 10_000 : 10_100, close: up ? 10_100 : 10_000, high: 10_200, low: 9_900, volume: 1000 });
    }
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}
const nextDate = (bars) => { const d = new Date(`${bars.at(-1).date}T00:00:00Z`); do d.setUTCDate(d.getUTCDate() + 1); while (d.getUTCDay() === 0 || d.getUTCDay() === 6); return d.toISOString().slice(0, 10); };
const add = (bars, ...more) => { const out = [...bars]; for (const b of more) out.push({ date: nextDate(out), ...b }); return out; };
const lastRules = (hits, bars) => hits.filter((h) => h.index === bars.length - 1).map((h) => h.rule);
const vsa = (bars) => lastRules(LIB.detectVsaUneeb(bars), bars);
const candle = (bars) => LIB.detectCandleTudela(bars).filter((h) => h.index === bars.length - 1).map((h) => `${h.rule}:${h.direction}`);

test("Sổ đợt 2: 13 setup mới, trích có trang, nến Nhật ghi cả trang in, Darvas / nến Nhật chưa có thành viên Hội đồng", { skip }, () => {
  const ids = ["vsa.effort-less-result-down", "vsa.effort-more-result-down", "vsa.effort-less-result-up", "vsa.effort-more-result-up",
    "vsa.pseudo-down-thrust", "vsa.pseudo-upthrust", "vsa.sos-retest", "vsa.sow-retest", "nhat.dark-cloud", "nhat.kicker", "nhat.star",
    "darvas.breakout", "darvas.breakdown"];
  for (const id of ids) {
    const d = LIB.setupById(id);
    assert.ok(d, id);
    assert.equal(typeof d.book.page, "number", id);
    assert.equal(d.evidence.status, "untested", id);
    assert.ok(d.uncodedVi.length > 0, `${id}: phải ghi phần chưa mã hoá`);
  }
  for (const id of ["nhat.dark-cloud", "nhat.kicker", "nhat.star", "darvas.breakout", "darvas.breakdown"]) assert.equal(LIB.setupById(id).methodId, null, id);
  assert.equal(LIB.citationVi(LIB.setupById("nhat.kicker")), "The Secret Code of Japanese Candlesticks, Felipe Tudela (tệp \"nến nhật.pdf\"), tr. 45 PDF (trang in 33)");
  assert.equal(LIB.SETUP_LIBRARY.length, 28);
  // Mỗi luật của các engine có đúng một setup trong sổ.
  for (const map of [LIB.VSA_RULE_TO_SETUP, LIB.CANDLE_RULE_TO_SETUP, LIB.DARVAS_RULE_TO_SETUP]) for (const id of Object.values(map)) assert.ok(LIB.setupById(id), id);
  assert.equal(Object.keys(LIB.VSA_RULE_TO_SETUP).length, 14);
});

test("Uneeb tr. 29 / 30 / 38 / 39: nỗ lực và kết quả so với ĐÚNG nến trước", { skip }, () => {
  const base = flat();
  // Nến giảm thân 300 (> thân trước 100 và > TB 100), KL 900 < 1.000.
  const lessDown = { open: 10_300, close: 10_000, high: 10_320, low: 9_980, volume: 900 };
  assert.ok(vsa(add(base, lessDown)).includes("effort-less-result-down"));
  assert.ok(!vsa(add(base, { ...lessDown, volume: 1100 })).includes("effort-less-result-down"), "KL cao hơn nến trước: không phải nỗ lực ít");
  // Nến giảm thân 50 < 100, KL 1.200 > 1.000.
  const moreDown = { open: 10_080, close: 10_030, high: 10_150, low: 9_950, volume: 1200 };
  assert.ok(vsa(add(base, moreDown)).includes("effort-more-result-down"));
  assert.ok(!vsa(add(base, { ...moreDown, volume: 1000 })).includes("effort-more-result-down"), "KL bằng nến trước: không phải cao hơn");
  const lessUp = { open: 10_000, close: 10_300, high: 10_320, low: 9_980, volume: 900 };
  assert.ok(vsa(add(base, lessUp)).includes("effort-less-result-up"));
  assert.ok(!vsa(add(base, lessUp)).includes("effort-less-result-down"));
  const moreUp = { open: 10_030, close: 10_080, high: 10_150, low: 9_950, volume: 1200 };
  assert.ok(vsa(add(base, moreUp)).includes("effort-more-result-up"));
});

test("Uneeb tr. 31 / 41: giả lực đẩy = pin bar + KL thấp hơn 2 nến trước (khác lực đẩy KL cao)", { skip }, () => {
  const base = flat();
  const bull = vsa(add(base, { open: 10_150, close: 10_180, high: 10_200, low: 9_500, volume: 900 }));
  assert.ok(bull.includes("pseudo-down-thrust"));
  assert.ok(!bull.includes("down-thrust"));
  const bear = vsa(add(base, { open: 10_050, close: 10_020, high: 10_700, low: 10_000, volume: 900 }));
  assert.ok(bear.includes("pseudo-upthrust"));
  assert.ok(!bear.includes("upthrust"));
});

test("Uneeb tr. 60 / 62 / 71: kiểm tra lại Điểm Mạnh chỉ khi giá đã đi lên và KL thấp hơn nến gốc", { skip }, () => {
  const base = flat();
  const sos1 = { open: 10_150, close: 10_180, high: 10_200, low: 9_500, volume: 2000 }; // lực đẩy xuống
  const up = { open: 10_180, close: 10_300, high: 10_350, low: 10_150, volume: 1000 }; // đóng trên đỉnh nến gốc
  const retest = (v) => ({ open: 10_250, close: 10_280, high: 10_300, low: 9_700, volume: v }); // lực đẩy xuống mới
  const ok = add(base, sos1, up, retest(1500));
  assert.ok(vsa(ok).includes("down-thrust"), "nến kiểm tra lại phải là Điểm Mạnh");
  assert.ok(vsa(ok).includes("sos-retest"));
  const hit = LIB.detectVsaUneeb(ok).find((h) => h.rule === "sos-retest");
  assert.equal(hit.direction, "bullish");
  assert.equal(hit.invalidation, 9_500);
  assert.match(hit.basisVi, new RegExp(ok.at(-3).date));
  assert.ok(!vsa(add(base, sos1, up, retest(2500))).includes("sos-retest"), "KL cao hơn nến gốc: lần kiểm tra thất bại");
  const noMove = { open: 10_180, close: 10_150, high: 10_190, low: 10_100, volume: 1000 };
  assert.ok(!vsa(add(base, sos1, noMove, retest(1500))).includes("sos-retest"), "giá chưa đi lên sau nến gốc");
  // Đối xứng: Điểm Yếu.
  const sow1 = { open: 10_050, close: 10_020, high: 10_700, low: 10_000, volume: 2000 };
  const down = { open: 10_020, close: 9_900, high: 10_050, low: 9_850, volume: 1000 };
  const sow2 = { open: 9_950, close: 9_920, high: 10_500, low: 9_900, volume: 1500 };
  assert.ok(vsa(add(base, sow1, down, sow2)).includes("sow-retest"));
});

test("Tudela tr. 43 / 45 PDF: mây đen che, kicker, sao mai / hôm theo câu định nghĩa", { skip }, () => {
  const base = flat();
  const w = { open: 10_000, close: 10_150, high: 10_200, low: 9_950, volume: 1000 };
  assert.deepEqual(candle(add(base, w, { open: 10_180, close: 10_040, high: 10_200, low: 10_000, volume: 1000 })), ["dark-cloud:bearish"]);
  assert.deepEqual(candle(add(base, w, { open: 10_180, close: 10_100, high: 10_200, low: 10_050, volume: 1000 })), [], "đóng trên điểm giữa");
  const blackMaru = { open: 10_100, close: 9_950, high: 10_100, low: 9_900, volume: 1000 };
  assert.deepEqual(candle(add(base, blackMaru, { open: 10_150, close: 10_300, high: 10_320, low: 10_150, volume: 1000 })), ["kicker:bullish"]);
  assert.deepEqual(candle(add(base, blackMaru, { open: 10_150, close: 10_300, high: 10_320, low: 10_050, volume: 1000 })), [], "không có khoảng trống");
  assert.deepEqual(candle(add(base, blackMaru, { open: 10_150, close: 10_300, high: 10_320, low: 10_120, volume: 1000 })), [], "nến sau không phải Marubozu");
  const longBlack = { open: 10_400, close: 10_000, high: 10_420, low: 9_980, volume: 1000 };
  const star = { open: 9_900, close: 9_920, high: 9_960, low: 9_850, volume: 1000 };
  const white3 = { open: 10_000, close: 10_200, high: 10_220, low: 9_990, volume: 1000 };
  assert.ok(candle(add(base, longBlack, star, white3)).includes("star:bullish"));
  assert.ok(!candle(add(base, longBlack, { ...star, open: 9_990, close: 10_010, high: 10_040 }, white3)).includes("star:bullish"), "thân sao chạm thân nến trước");
  const longWhite = { open: 10_000, close: 10_400, high: 10_420, low: 9_980, volume: 1000 };
  const eveStar = { open: 10_480, close: 10_500, high: 10_550, low: 10_440, volume: 1000 };
  const black3 = { open: 10_400, close: 10_150, high: 10_410, low: 10_100, volume: 1000 };
  assert.ok(candle(add(base, longWhite, eveStar, black3)).includes("star:bearish"));
});

test("Darvas tr. 6 / 13 / 16: hộp xác lập rồi vượt đỉnh kèm KL tăng vọt, hoặc phá đáy", { skip }, () => {
  const base = flat(70);
  const top = { open: 10_100, close: 10_500, high: 10_600, low: 10_050, volume: 1000 };
  const inBox = { open: 10_400, close: 10_450, high: 10_500, low: 10_300, volume: 1000 };
  const box = add(base, top, inBox, inBox, inBox, inBox);
  const brk = (v) => ({ open: 10_500, close: 10_700, high: 10_720, low: 10_480, volume: v });
  const hits = LIB.detectDarvas(add(box, brk(2000)));
  assert.equal(hits.length, 1);
  assert.equal(hits[0].rule, "breakout");
  assert.equal(hits[0].boxTop, 10_600);
  assert.equal(hits[0].boxBottom, 10_300);
  assert.equal(hits[0].invalidation, 10_600);
  assert.deepEqual(LIB.detectDarvas(add(box, brk(1200))), [], "KL 1,2× chưa phải tăng vọt");
  // Hộp chưa xác lập (mới 2 phiên sau đỉnh): vượt đỉnh không ra dòng.
  assert.deepEqual(LIB.detectDarvas(add(base, top, inBox, inBox, brk(2000))), []);
  const down = LIB.detectDarvas(add(box, { open: 10_350, close: 10_250, high: 10_380, low: 10_200, volume: 1000 }));
  assert.deepEqual(down.map((h) => [h.rule, h.direction]), [["breakdown", "bearish"]]);
});

test("Nến Nhật và Darvas: không nhìn trước, nến chưa đóng bị bỏ; quét gộp đủ bốn engine", { skip }, () => {
  for (const detect of [LIB.detectCandleTudela, LIB.detectDarvas, LIB.detectVsaUneeb]) {
    for (const seed of [7, 3]) {
      const bars = FIX.paParityBars(seed);
      const full = detect(bars);
      for (const k of [90, 150, 200]) {
        const part = detect(bars.slice(0, k)).map((h) => `${h.index}|${h.rule}|${h.direction}`);
        assert.deepEqual(part, full.filter((h) => h.index < k).map((h) => `${h.index}|${h.rule}|${h.direction}`), `${detect.name} cắt ở ${k}`);
      }
      assert.ok(detect(bars, { isClosed: false }).every((h) => h.index < bars.length - 1));
    }
  }
  const engines = new Set();
  for (const seed of [7, 11, 5, 3, 9]) for (const h of LIB.scanSetupLibrary({ bars: FIX.paParityBars(seed), priceAction: null })) engines.add(h.engine);
  assert.deepEqual([...engines].sort(), ["candle-tudela-1", "darvas-1", "vsa-uneeb-1"]);
  // Setup đợt 2 đều "chưa kiểm" nên bộ lọc mặc định ẩn hết.
  assert.deepEqual(LIB.visibleHits(LIB.scanSetupLibrary({ bars: FIX.paParityBars(7), priceAction: null })), []);
});
