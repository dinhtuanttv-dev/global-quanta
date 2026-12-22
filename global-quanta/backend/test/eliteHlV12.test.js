// E4-HL v1.2 (22/12/2026) — danh mục chuẩn: chấm điểm H1–H3 (tầng 1 không đổi), cắt lỗ 8% bán ngay + mua bù từ hàng chờ, cảnh báo thị trường yếu.
import test from "node:test";
import assert from "node:assert/strict";
import { buildHlPortfolio, HL_PF } from "../src/market/elite/eliteHl.js";
import { buildHlPortfolioV11 } from "../src/market/elite/eliteHlUpgrade.js";
import { buildHlPortfolioV12, entryReturn, stopExits, weakMarketWarning, HL_V12, HL_V12_VERSION } from "../src/market/elite/eliteHlV12.js";
import { hlScores, lsPointsContinuous, HL_SCORING_V12, VOTE_IDS, VOTE_IDS_V12 } from "../src/market/elite/confluence.js";
import { archiveKeyOf } from "../src/market/elite/decisionService.js";

const CFG = { ...HL_PF, guardMinShare: 0 };
const TA2 = { sepa_state: 2, base_breakout: 3 };
const T = (i) => `T${String(i).padStart(2, "0")}`;
/** 40 mã: T32–T39 đạt tầng 1, mọi ngành Dẫn dắt -> 8 mã Hợp lưu. */
function world(extra = () => ({})) {
  const ids = Array.from({ length: 40 }, (_, i) => i);
  const panelRows = ids.map((i) => ({ ticker: T(i), values: { ls_v1: i, ...(i >= 30 ? TA2 : {}), rrg_quadrant: 2, ...extra(i) } }));
  const scores = ids.map((i) => ({ ticker: T(i), Z: i / 10, rank: 40 - i, close: 20000, advBn: 50, sigma20: 0.02, sectorKey: `S${i % 5}`, alpha5Pct: 0.1, pOutperform: 0.5 }));
  return { panelRows, scores };
}
const ctx0 = { entries: [{ date: "2026-12-14", rebalance: true }], rrg: null, taxonomy: null, events: [] };
/** Chuỗi điều chỉnh: giá 100 tới `since`, rồi `last` ở phiên `date`. */
const series = (since, date, last, pre = 100) => [{ date: "2026-12-01", closeAdj: pre }, { date: since, closeAdj: pre }, { date, closeAdj: last }];

test("H1 điểm LS liên tục: P80 vẫn 5 điểm, P60 = 2,5, P40 = 0, P100 = 5; không truyền scoring = HL-v1 y như cũ", () => {
  assert.equal(lsPointsContinuous(80), 5); assert.equal(lsPointsContinuous(60), 2.5); assert.equal(lsPointsContinuous(40), 0);
  assert.equal(lsPointsContinuous(100), 5); assert.equal(lsPointsContinuous(79.9), 5); assert.equal(lsPointsContinuous(null), 0);
  const w = world();
  assert.deepEqual(hlScores(w.panelRows), hlScores(w.panelRows, null));
});

test("H4 giữ nguyên: cách chấm v1.2 KHÔNG đổi ai đạt tầng 1; chỉ đổi điểm / thứ tự / phiếu", () => {
  const w = world((i) => ({ stealth5: i % 3 === 0 ? -2 : 0, kq_nowcast: i % 2 ? 0.4 : -0.3, camslim_cup: i % 4 === 0 ? 2 : 1, sepa_s2: i % 5 === 0 ? 1 : 0, net_intent: 1, foreign_net_buy: 1 }));
  const a = hlScores(w.panelRows), b = hlScores(w.panelRows, HL_SCORING_V12);
  const pass = (L) => L.filter((x) => x.pass1).map((x) => x.ticker).sort();
  assert.deepEqual(pass(b), pass(a));
  assert.ok(pass(a).length > 0);
  const x = b.find((r) => r.ticker === "T33"); // lẻ -> KQKD +; 33 % 3 === 0 -> Stealth 5 −1
  assert.deepEqual(Object.keys(x.votes), [...VOTE_IDS_V12]);
  assert.equal(x.votes.kq_nowcast, 1); assert.equal(x.votes.stealth5, -1, "H2: Stealth 5 đối xứng");
  assert.equal(b.find((r) => r.ticker === "T34").votes.kq_nowcast, -1, "KQKD giảm ≤ −25% -> −1");
  assert.equal(b.find((r) => r.ticker === "T36").votes.camslim_cup, 1, "CAN SLIM phá vỡ (= 2) -> +1");
  assert.equal(b.find((r) => r.ticker === "T35").votes.sepa_s2, 1);
  assert.ok(!("net_intent" in x.votes) && !("foreign_net_buy" in x.votes) && !("top20_alpha" in x.votes), "H3: bỏ 3 phiếu bậc C");
  assert.deepEqual(Object.keys(a.find((r) => r.ticker === "T33").votes), [...VOTE_IDS], "HL-v1 giữ 9 phiếu cũ");
  assert.equal(a.find((r) => r.ticker === "T33").votes.stealth5, 0, "HL-v1: Stealth 5 không trừ");
});

test("entryReturn dùng CÙNG một chuỗi điều chỉnh: đợt chia cổ phiếu (chuỗi được điều chỉnh lại) không bị đọc thành giảm giá", () => {
  // Chuỗi cộng dồn sau đợt chia 20%: giá cũ được điều chỉnh xuống 83,3; giá hôm nay 83 (thực tế đi ngang). `ref` lưu lúc mua là 100.
  const s = [{ date: "2026-12-10", closeAdj: 83.3 }, { date: "2026-12-22", closeAdj: 83 }];
  const r = entryReturn(s, "2026-12-10", "2026-12-22");
  assert.ok(Math.abs(r - (83 / 83.3 - 1)) < 1e-12);
  assert.ok(r > -0.01, "không phải −17%");
  assert.equal(entryReturn(s, "2026-12-10", "2026-12-23"), null, "chưa có giá phiên đang dựng -> không kết luận");
  assert.equal(entryReturn([{ date: "2026-12-15", closeAdj: 90 }], "2026-12-10", "2026-12-15"), null, "chuỗi bắt đầu sau phiên vào -> không kết luận");
});

test("V2 cắt lỗ: giảm đúng 8% -> bán; 7,9% -> giữ; mã mua hôm nay không xét", () => {
  const prev = [{ ticker: "A", since: "2026-12-10" }, { ticker: "B", since: "2026-12-10" }, { ticker: "C", since: "2026-12-22" }];
  const prices = new Map([["A", series("2026-12-10", "2026-12-22", 92)], ["B", series("2026-12-10", "2026-12-22", 92.1)], ["C", series("2026-12-10", "2026-12-22", 50)]]);
  const m = stopExits(prev, prices, "2026-12-22");
  assert.deepEqual([...m.keys()], ["A"]);
  assert.equal(m.get("A").code, "stop");
  assert.match(m.get("A").reasonVi, /Giảm 8% từ giá lúc vào 10\/12 \(ngưỡng −8%\)/);
});

test("V2 + U2: phiên KHÔNG cân bằng, mã đang giữ giảm 9% -> bán ngay và mua bù ngay từ hàng chờ (mã Hợp lưu xếp hạng cao nhất chưa giữ)", () => {
  const w = world();
  const prev = ["T39", "T38", "T37", "T36", "T35", "T34", "T33"].map((t) => ({ ticker: t, weight: 0.1, since: "2026-12-10" }));
  const prices = new Map(prev.map((p) => [p.ticker, series("2026-12-10", "2026-12-17", p.ticker === "T38" ? 91 : 101)]));
  const args = { panelRows: w.panelRows, scores: w.scores, prev, date: "2026-12-17", cfg: CFG, rebalance: false };
  const v11 = buildHlPortfolioV11(args, ctx0);
  assert.equal(v11.hl.changes.exits.length, 0, "v1.1: không có luật cắt lỗ");
  const H = buildHlPortfolioV12(args, { ...ctx0, prices });
  assert.deepEqual(H.hl.changes.exits.map((x) => [x.ticker, x.code]), [["T38", "stop"]]);
  assert.deepEqual(H.hl.changes.added, ["T32"], "mua bù ngay mã đang chờ");
  assert.ok(H.hl.queue.some((q) => q.ticker === "T38" && q.code === "stopped"), "mã vừa cắt lỗ không bị mua lại trong cùng phiên");
  assert.ok(!H.portfolio.some((x) => x.ticker === "T38"));
  assert.equal(H.hl.version, HL_V12_VERSION);
  assert.deepEqual(H.hl.v12.stopped, [{ ticker: "T38", ret: -0.09 }]);
});

test("V2 vẫn bán khi bảng tín hiệu bị chốt dữ liệu (giá vẫn có), nhưng không mua bù", () => {
  const w = world();
  const frozenRows = w.panelRows.map((r) => ({ ...r, values: { ...r.values, ls_v1: null } })); // LS-v1 mất cả bảng -> chốt dữ liệu
  const prev = [{ ticker: "T38", weight: 0.1, since: "2026-12-10" }];
  const prices = new Map([["T38", series("2026-12-10", "2026-12-17", 90)]]);
  const H = buildHlPortfolioV12({ panelRows: frozenRows, scores: w.scores, prev, date: "2026-12-17", cfg: { ...HL_PF }, rebalance: false }, { ...ctx0, prices });
  assert.equal(H.hl.dataGuard.frozen, true);
  assert.deepEqual(H.hl.changes.exits.map((x) => x.code), ["stop"]);
  assert.deepEqual(H.hl.changes.added, []);
});

test("V4: 'từ lúc vào' và nhãn Chạy lãi tính trên chuỗi điều chỉnh, không theo `ref` đã lưu", () => {
  const w = world();
  const prev = [{ ticker: "T39", weight: 0.1, since: "2026-12-10", ref: 30000 }]; // ref lệch (trước đợt chia) -> v1.1 sẽ ra −33%
  const prices = new Map([["T39", series("2026-12-10", "2026-12-17", 110)]]);
  const args = { panelRows: w.panelRows, scores: w.scores, prev, date: "2026-12-17", cfg: CFG, rebalance: false };
  const old = buildHlPortfolioV11(args, ctx0).portfolio.find((x) => x.ticker === "T39");
  assert.ok(old.hl.sinceRet < -0.3, "lỗi có sẵn của v1.1: dùng ref đã lưu");
  const x = buildHlPortfolioV12(args, { ...ctx0, prices }).portfolio.find((p) => p.ticker === "T39");
  assert.equal(x.hl.sinceRet, 0.1);
  assert.deepEqual(x.hl.runner, { sinceRet: 0.1, minRet: 0.08 });
  const near = buildHlPortfolioV12(args, { ...ctx0, prices: new Map([["T39", series("2026-12-10", "2026-12-17", 94)]]) }).portfolio.find((p) => p.ticker === "T39");
  assert.ok(near.hl.warnings.some((w) => /Giảm 6% từ giá lúc vào — còn 2 điểm tới ngưỡng cắt lỗ −8%/.test(w)), "cảnh báo sớm ở −6%");
  assert.equal(near.hl.runner, undefined);
});

test("không có cắt lỗ và không truyền giá: v1.2 giữ cùng danh mục / hàng chờ với v1.1 khi chấm điểm không làm đổi thứ tự", () => {
  const w = world();
  const args = { panelRows: w.panelRows, scores: w.scores, date: "2026-12-15", cfg: CFG, rebalance: true };
  const strip = (H) => H.portfolio.map((x) => `${x.ticker}:${x.weight}`).sort().join(" ");
  assert.equal(strip(buildHlPortfolioV12(args, ctx0)), strip(buildHlPortfolioV11(args, ctx0)));
  assert.equal(strip(buildHlPortfolio({ ...args, forceExit: new Map() })), strip(buildHlPortfolio(args)), "forceExit rỗng = hàm gốc");
});

test("V3 thị trường yếu: cảnh báo vàng, không chặn mua; chế độ khác -> không cảnh báo", () => {
  const w = weakMarketWarning({ regime: "WEAK", breadth: 24.8 });
  assert.equal(w.level, "yellow");
  assert.match(w.textVi, /Thị trường yếu, độ rộng 24,8% mã trên MA20 — vẫn mua mới/);
  assert.equal(weakMarketWarning({ regime: "UP", breadth: 70 }), null);
  assert.equal(weakMarketWarning(null), null);
  assert.equal(HL_V12.stopLoss, 0.08);
});

test("khoá lưu trữ sổ: E3 / E4-HL v1 giữ khoá cũ; v1.1 trở đi có số phiên bản (không ghi đè bản lưu v1)", () => {
  assert.equal(archiveKeyOf("E3-v1 (prereg 2026-10-17)"), "E3-v1");
  assert.equal(archiveKeyOf("E4-HL v1 (G2r, 12/11/2026)"), "E4-HL");
  assert.equal(archiveKeyOf("E4-HL v1.1 (G2r + U0–U4, 21/11/2026)"), "E4-HL-v1.1");
  assert.equal(archiveKeyOf(HL_V12_VERSION), "E4-HL-v1.2");
});
