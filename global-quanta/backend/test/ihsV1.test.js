import test from "node:test";
import assert from "node:assert/strict";
import { IHS, IHS_ENGINE, IHS_SIGNAL_STATUSES, detectIhs, ihsCfg, ihsLevels, prepareIhs, scanIhs, zigzag } from "../src/market/strategies/ihsV1.js";
import { prepareCs } from "../src/market/strategies/canSlimV2.js";

const day = (i) => new Date(Date.UTC(2020, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);
const bar = (i, c, prev, volume) => ({ date: day(i), open: prev, high: Math.max(c, prev) * 1.003, low: Math.min(c, prev) * 0.997, close: c, volume });

/** Nối các đoạn thẳng [giá đích, số phiên] từ giá đầu. */
function path(start, legs) {
  const out = [start];
  for (const [to, n] of legs) { const from = out.at(-1); for (let k = 1; k <= n; k++) out.push(from + ((to - from) * k) / n); }
  return out;
}
function toBars(closes, { volume = 1_000_000, lastVolume = volume } = {}) {
  return closes.map((c, i) => bar(i, c, i ? closes[i - 1] : c, i === closes.length - 1 ? lastVolume : volume));
}

// Trước mẫu: TIẾP DIỄN = nền phẳng 150 phiên ở 40 rồi tăng lên 100 (150 phiên); ĐÁY = giảm từ 160 về 100.
const PRE = { cont: [[40, 150], [100, 150]], bottom: [[160, 150], [100, 150]] };
const START = { cont: 40, bottom: 160 };
/** Vai trái 88, đầu 80, vai phải `rs`, đường cổ 100 (ngang). `tail` = các giá đóng cửa sau khi vai phải hồi về `rsTop`. */
function ihsCloses({ kind = "cont", rs = 88, rsTop = 100, tail = [103.5], headLen = 20 } = {}) {
  return [...path(START[kind], [...PRE[kind], [88, 15], [100, 15], [80, headLen], [100, headLen], [rs, 15], [rsTop, 12]]), ...tail];
}
const ISO = (S, t) => detectIhs(S, t);

test("mẫu chuẩn tiếp diễn: phá vỡ đường cổ × 1,03 → BREAKOUT; mức đóng băng đúng đặc tả §6", () => {
  const bars = toBars(ihsCloses(), { lastVolume: 2_000_000 });
  const S = prepareIhs(bars);
  const p = ISO(S, S.n - 1);
  assert.ok(p, "phải nhận mẫu");
  assert.equal(p.status, "BREAKOUT");
  assert.ok(IHS_SIGNAL_STATUSES.includes(p.status));
  const g = p.ihs;
  assert.equal(g.engine, IHS_ENGINE);
  assert.equal(g.kind, "CONTINUATION");
  assert.equal(g.variant, "SIMPLE");
  assert.equal(g.label, "Mô tả, chưa kiểm định");
  assert.ok(Math.abs(g.neck - 100.3) < 1.6, `đường cổ ${g.neck}`);
  assert.ok(Math.abs(g.trigger - g.neck * 1.03) < 0.02);
  assert.ok(g.head.price < 80 && g.head.price > 79, `đầu ${g.head.price}`);
  assert.ok(Math.abs(g.target - (g.neck + (g.neck - g.head.price))) < 0.02, "mục tiêu = đường cổ + chiều cao");
  assert.equal(g.stops.type4, g.rightShoulder.price, "loại 4 = đáy vai phải");
  assert.equal(g.stops.type2, g.neck, "loại 2 = đường cổ");
  assert.ok(g.stops.type3 >= g.stops.type4 && g.stops.type3 < g.neck, "loại 3 nằm giữa vai phải và đường cổ");
  assert.ok(g.neckline.touches.length >= 2);
  assert.equal(g.stages.length, 3);
  assert.ok(g.breakout && Math.abs(g.breakout.volRatio - 2) < 0.05, `volRatio ${g.breakout?.volRatio}`);
  assert.equal(detectIhs(S, S.n - 1, { breakoutOnly: true })?.status, "BREAKOUT");
});

test("KL phá vỡ thấp vẫn là BREAKOUT (quyết định 3: theo Kibar, KL chỉ ghi lại cho IHS-H8)", () => {
  const S = prepareIhs(toBars(ihsCloses(), { lastVolume: 500_000 }));
  const p = detectIhs(S, S.n - 1);
  assert.equal(p?.status, "BREAKOUT");
  assert.equal(p.ihs.checklist.find((x) => x.key === "breakoutVol").ok, false);
});

test("vượt đường cổ nhưng dưới lọc 3% → WEAK_BREAKOUT; dưới đường cổ trong 5% → SETUP; không vào sổ tín hiệu", () => {
  const weak = prepareIhs(toBars(ihsCloses({ tail: [101.6] })));
  assert.equal(detectIhs(weak, weak.n - 1)?.status, "WEAK_BREAKOUT");
  assert.equal(detectIhs(weak, weak.n - 1, { breakoutOnly: true }), null);
  const setup = prepareIhs(toBars(ihsCloses({ rsTop: 96, tail: [97] })));
  assert.equal(detectIhs(setup, setup.n - 1)?.status, "SETUP");
});

test("mẫu đáy: sau đà giảm, dưới MA200 đang đi xuống → BOTTOM", () => {
  const S = prepareIhs(toBars(ihsCloses({ kind: "bottom" })));
  const p = detectIhs(S, S.n - 1);
  assert.equal(p?.status, "BREAKOUT");
  assert.equal(p.ihs.kind, "BOTTOM");
});

test("loại: vai phải thấp hơn đầu (G1) / vai phải sát đầu (G2) / dao động nông dưới ngưỡng zigzag 5% (không có điểm xoay)", () => {
  const g1 = prepareIhs(toBars(ihsCloses({ rs: 78 })));
  assert.equal(detectIhs(g1, g1.n - 1), null, "vai phải 78 < đầu 80");
  const g2 = prepareIhs(toBars(ihsCloses({ rs: 81 })));
  assert.equal(detectIhs(g2, g2.n - 1), null, "vai phải 81 chỉ cao hơn đầu ~1%");
  const shallow = [...path(40, [...PRE.cont, [96, 15], [100, 15], [94, 20], [100, 20], [96, 15], [100, 12]]), 103.5];
  const g3 = prepareIhs(toBars(shallow));
  assert.equal(detectIhs(g3, g3.n - 1), null, "đầu sâu 6%, vai 4%: không đủ điểm xoay");
});

test("loại: lệch thời gian quá lớn (G5) — vai phải dài gấp > 3 lần vai trái", () => {
  const closes = [...path(40, [...PRE.cont, [88, 8], [100, 8], [80, 10], [100, 30], [88, 40], [100, 30]]), 103.5];
  const S = prepareIhs(toBars(closes));
  assert.equal(detectIhs(S, S.n - 1), null, "tỉ lệ (rs−đầu)/(đầu−ls) = 70/18 ≈ 3,9");
  // đối chứng: cùng vai phải dài nhưng vai trái dài hơn → tỉ lệ 70/30 ≈ 2,33 → được nhận
  const ok = [...path(40, [...PRE.cont, [88, 15], [100, 15], [80, 15], [100, 30], [88, 40], [100, 30]]), 103.5];
  const S2 = prepareIhs(toBars(ok));
  assert.equal(detectIhs(S2, S2.n - 1)?.status, "BREAKOUT");
});

test("không nhìn trước: kết quả tại t không đổi khi nối thêm dữ liệu sau t; zigzag tại ci ≤ t−1 trùng chạy trên tiền tố", () => {
  const closes = ihsCloses({ tail: [103.5, 106, 108, 70, 65] });
  const full = prepareIhs(toBars(closes));
  const t = closes.length - 5;
  const prefix = prepareIhs(toBars(closes.slice(0, t + 1)));
  const a0 = detectIhs(full, t);
  assert.equal(a0?.status, "BREAKOUT", "phải so hai kết quả khác null");
  assert.deepEqual(a0.ihs, detectIhs(prefix, t)?.ihs);
  for (const lv of IHS.levels) {
    const a = zigzag(full, lv).filter((p) => p.ci <= t - 1), b = zigzag(prefix, lv).filter((p) => p.ci <= t - 1);
    assert.deepEqual(a, b, `bậc ${lv.key}`);
  }
});

test("sau phá vỡ: mức đóng băng tại bo; POST_BREAKOUT → EXTENDED → TARGET; phủ nhận dưới đáy vai phải → FAILED", () => {
  const base = ihsCloses();
  const bo = base.length - 1;
  const post = prepareIhs(toBars([...base, 104, 104.5]));
  const r = scanIhs(post, post.n - 1);
  assert.equal(r?.status, "POST_BREAKOUT");
  assert.equal(r.ihs.daysSinceBreakout, 2);
  const at0 = detectIhs(post, bo);
  assert.deepEqual(r.ihs.stops, at0.ihs.stops, "mức dừng không đổi sau phá vỡ");
  assert.equal(scanIhs(prepareIhs(toBars([...base, 110])), bo + 1)?.status, "EXTENDED");
  assert.equal(scanIhs(prepareIhs(toBars([...base, 112, 118, 122])), bo + 3)?.status, "TARGET");
  assert.equal(scanIhs(prepareIhs(toBars([...base, 95, 86])), bo + 2)?.status, "FAILED");
});

test("dừng lỗ loại 3 = đáy LAST FULL DAY (phiên cuối có đỉnh ≤ đường cổ trước phá vỡ)", () => {
  const S = prepareIhs(toBars(ihsCloses()));
  const p = detectIhs(S, S.n - 1);
  const lv = ihsLevels(S, p.raw, S.n - 1);
  const i = lv.stops.type3Idx;
  assert.ok(i < S.n - 1 && S.H[i] <= lv.neck);
  for (let k = i + 1; k < S.n - 1; k++) assert.ok(S.H[k] > p.raw.line.a + p.raw.line.b * k, "các phiên sau LFD đều vượt đường cổ");
  assert.equal(lv.stops.type3, S.L[i]);
});

test("biến thể phức hợp: vai phải hai đáy ngăn bởi một lần chạm đường cổ → COMPLEX, vai phải = đáy thấp nhất", () => {
  const closes = [...path(40, [...PRE.cont, [88, 15], [100, 15], [80, 20], [100, 20], [89, 12], [99.6, 10], [87, 12], [100, 10]]), 103.5];
  const S = prepareIhs(toBars(closes));
  const p = detectIhs(S, S.n - 1);
  assert.equal(p?.status, "BREAKOUT");
  assert.equal(p.ihs.variant, "COMPLEX");
  assert.ok(p.ihs.rightShoulder.price < 87.1, `vai phải ${p.ihs.rightShoulder.price}`);
});

test("chạy được trên S của CAN SLIM (prepareCs) với kết quả giống prepareIhs", () => {
  const bars = toBars(ihsCloses());
  const a = detectIhs(prepareIhs(bars), bars.length - 1), b = detectIhs(prepareCs(bars), bars.length - 1);
  assert.equal(b?.status, "BREAKOUT");
  assert.equal(b.ihs.trigger, a.ihs.trigger);
  assert.deepEqual(b.ihs.stops, a.ihs.stops);
});

test("đường cổ dốc xuống: giá đi ngang khi mức phá vỡ trượt xuống dưới giá KHÔNG phải phá vỡ (phải đóng cửa cao hơn phiên trước)", () => {
  // pA 104 → pB 100 (đường cổ giảm ~0,1/phiên); vai phải hồi lên 97 rồi đứng yên 60 phiên. Mã cũ báo BREAKOUT ở phiên đứng yên.
  const base = path(40, [...PRE.cont, [90, 15], [104, 15], [82, 20], [100, 20], [89, 15], [97, 12]]);
  const closes = [...base, ...Array(60).fill(97)];
  const S = prepareIhs(toBars(closes));
  for (let t = base.length; t < S.n; t++) {
    assert.notEqual(detectIhs(S, t)?.status, "BREAKOUT", `phiên ${t}: giá đi ngang`);
    assert.equal(detectIhs(S, t, { breakoutOnly: true }), null);
  }
  // cùng hình, giá thật sự tăng qua mức phá vỡ → BREAKOUT
  const up = prepareIhs(toBars([...base, 98, 99.5, 101.5]));
  assert.equal(detectIhs(up, up.n - 1)?.status, "BREAKOUT");
});

test("lưới IHS-r1 (opts.cfg): không truyền = mặc định; truyền đúng giá trị mặc định = kết quả y hệt; G3 chặt hơn loại mẫu; khoá lạ bị chặn", () => {
  assert.equal(ihsCfg(), IHS);
  const bars = toBars(ihsCloses(), { lastVolume: 2_000_000 });
  const a = detectIhs(prepareIhs(bars), bars.length - 1);
  const b = detectIhs(prepareIhs(bars), bars.length - 1, { cfg: { headDepthMin: 0.08, midBase: 0.05, midAtrK: 2.5 } });
  assert.deepEqual(b.ihs, a.ihs);
  // cùng S: bộ đệm zigzag theo ngưỡng không làm lẫn kết quả giữa các tổ hợp
  const S = prepareIhs(bars);
  assert.equal(detectIhs(S, S.n - 1, { cfg: { headDepthMin: 0.25 } }), null, "đầu sâu ~20% < 25%");
  assert.equal(detectIhs(S, S.n - 1, { cfg: { midBase: 0.07, midAtrK: 3 } })?.status, "BREAKOUT");
  assert.deepEqual(detectIhs(S, S.n - 1).ihs, a.ihs);
  assert.throws(() => ihsCfg({ trigger: 1.05 }), /không thuộc lưới/);
});
