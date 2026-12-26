// Thang 4 bước (T-258): máy trạng thái, mốc kế, lý do trống, sự kiện. Đối chiếu với bộ đo Python trên giá thật ghi ở docs/mtf-nen-gia/thang-4-buoc.md.
import { describe, expect, it } from "vitest";
import { STEP_RULE, buildSteps, chainAt, nextStep, stepEvents, stepGate, stepRow } from "./steps";
import { FPT, fourSteps, walk } from "./testkit";

const kit = fourSteps(), full = buildSteps(kit.bars, { limit: 0.15 }), stageAt = (i: number) => full.days[i].stage;

describe("máy trạng thái", () => {
  it("đi đủ bốn bước đúng phiên, rồi hỏng khi đóng cửa dưới giá hỏng", () => {
    expect(full.chains).toHaveLength(1);
    expect(full.chains[0]).toMatchObject({ start: kit.at[0], end: kit.fail, at: kit.at, why: "stop" });
    kit.at.forEach((x, k) => expect([stageAt(x - 1), stageAt(x)]).toEqual([k, k + 1]));
    expect(full.days[kit.fail]).toMatchObject({ stage: 0, ended: "stop", stop: null });
    expect(full.days[kit.fail + 1].ended).toBeNull();
  });
  it("giá hỏng: bước 1 cách 20%, bước 2 cách 8%, chỉ nâng; phiên hỏng đóng cửa dưới mức đã in tối hôm trước", () => {
    const c = (i: number) => kit.bars[i].close;
    expect(full.days[kit.at[0]].stop).toBeCloseTo(0.8 * c(kit.at[0]), 6);
    expect(full.days[kit.at[1]].stop).toBeCloseTo(0.92 * c(kit.at[1]), 6);
    let last = 0;
    for (let i = kit.at[0]; i < kit.fail; i++) { expect(full.days[i].stop!).toBeGreaterThanOrEqual(last); expect(c(i)).toBeGreaterThanOrEqual(last); last = full.days[i].stop!; }
    expect(c(kit.fail)).toBeLessThan(last);
    expect(chainAt(full, kit.fail)!.stop).toBeCloseTo(last, 6);
  });
  it("không nhìn trước: mọi tiền tố cho cùng trạng thái; kể cả với chuỗi FPT thật và chuỗi ngẫu nhiên", () => {
    for (const bars of [kit.bars, FPT, walk(700, 11, -0.0002, 0.03).map((b) => ({ ...b, volume: 1e9 }))]) {
      const all = buildSteps(bars, { limit: 0.15 });
      for (let i = 200; i < bars.length; i += 7) expect(buildSteps(bars.slice(0, i + 1), { limit: 0.15 }).days[i]).toEqual(all.days[i]);
    }
  });
  it("nến chưa đóng: bước không đổi giữa phiên", () => {
    const d = buildSteps(kit.bars.slice(0, kit.at[1] + 1), { limit: 0.15, lastClosed: false });
    expect(d.dates).toHaveLength(kit.at[1]);
    expect(d.days[d.days.length - 1].stage).toBe(1);
  });
  it("giá tính bằng đồng: cùng chuỗi nhưng dưới 10 tỷ mỗi phiên thì không xét", () => {
    const thin = buildSteps(kit.bars.map((b) => ({ ...b, volume: Math.round(b.volume / 4) })), { limit: 0.15 });
    expect(thin.chains).toHaveLength(0);
    expect(stepGate(thin, kit.at[0])).toMatchObject({ code: "thin" });
  });
  it("đi ngang quá 250 phiên: hết hạn, không ghi là hỏng", () => {
    const from = kit.at[0] + 1, c = kit.bars[kit.at[0]].close, flat = Array.from({ length: 260 }, (_, i) => ({ ...kit.bars[from - 1], date: new Date(Date.parse("2027-01-01") + i * 864e5).toISOString().slice(0, 10), open: c, high: c * (i % 2 ? 1.06 : 1.01), low: c * 0.94, close: c }));
    const d = buildSteps([...kit.bars.slice(0, from), ...flat], { limit: 0.15 });
    expect(d.chains[0]).toMatchObject({ why: "time", end: kit.at[0] + STEP_RULE.maxBars });
    expect(stepEvents(d, d.chains[0].end)).toEqual([expect.objectContaining({ type: "time", k: 1 })]);
  });
  it("chỗ giá nhảy quá biên độ trong một năm qua: chưa xét, nêu ngày", () => {
    const j = 280, cut = kit.bars.map((b, i) => (i < j ? { ...b, open: b.open * 2, high: b.high * 2, low: b.low * 2, close: b.close * 2, volume: b.volume / 2 } : b)), d = buildSteps(cut, { limit: 0.07 });
    expect(d.jumps).toContain(j);
    expect(d.chains).toHaveLength(0);
    expect(stepGate(d, kit.at[0])).toEqual({ code: "jump", date: kit.bars[j].date });
  });
});

describe("mốc kế và lý do trống", () => {
  it("bước 1 → 2: chưa đủ dài, rồi có mốc; phiên thật sự sang bước đóng cửa trên mốc đã in tối hôm trước", () => {
    expect(nextStep(full, kit.at[0])!.need).toEqual({ code: "young", more: 10 });
    const eve = nextStep(full, kit.at[1] - 1)!;
    expect(eve.need.code).toBe("tight");
    expect(kit.bars[kit.at[1]].close).toBeGreaterThan(eve.level!);
    expect(kit.bars[kit.at[1]].close * kit.bars[kit.at[1]].volume).toBeGreaterThanOrEqual(eve.value!);
  });
  it("bước 3 → 4: nhịp lùi còn ngắn thì chưa có mốc, đủ rồi thì mốc là đỉnh; bước 4 không còn mốc", () => {
    expect(nextStep(full, kit.at[2] + 1)!.need).toEqual({ code: "short", bars: 1, more: 3 });
    const eve = nextStep(full, kit.at[3] - 1)!;
    expect(eve).toMatchObject({ level: kit.bars[kit.at[2]].high, need: { code: "ready" } });
    expect(nextStep(full, kit.at[3])).toEqual({ level: null, value: null, need: { code: "full" } });
    expect(nextStep(full, kit.fail)).toBeNull();
  });
  it("trống: thiếu lịch sử, mã đang mạnh, mã đang chờ; mức chờ khớp phiên bước 1 thật", () => {
    expect(stepGate(full, 100)).toEqual({ code: "history", have: 101, need: 260 });
    expect(stepGate(full, 262)).toMatchObject({ code: "strong" });
    const g = stepGate(full, kit.at[0] - 1)!;
    expect(g).toMatchObject({ code: "wait", lowOk: true, fresh: true });
    if (g.code !== "wait") throw new Error("phải là wait");
    const c = kit.bars[kit.at[0]].close;
    expect(c).toBeGreaterThanOrEqual(g.atLeast);
    expect(c).toBeGreaterThan(g.above);
    expect(stepGate(full, kit.at[0])).toBeNull();
  });
  it("câu 'phiên sau chắc chắn chưa': không bao giờ có bước 1 ngay sau phiên thiếu điều kiện", () => {
    let seen = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const bars = walk(900, seed * 97, -0.0004, 0.035).map((b, i) => ({ ...b, volume: 1e9 * (i % 11 === 0 ? 4 : 1) })), d = buildSteps(bars, { limit: 0.15 });
      for (const c of d.chains) { const g = stepGate(d, c.start - 1); if (g?.code !== "wait") continue; seen++; expect([g.lowOk, g.fresh]).toEqual([true, true]); expect(bars[c.start].close).toBeGreaterThanOrEqual(Math.max(g.atLeast, g.above)); }
    }
    expect(seen).toBeGreaterThan(5);
  });
});

describe("dòng danh sách và sự kiện", () => {
  it("dòng danh sách: bước, số phiên, giá hỏng, mốc; trống khi không có bước", () => {
    const i = kit.at[1] + 3, d = buildSteps(kit.bars.slice(0, i + 1), { limit: 0.15 });
    expect(stepRow(d)).toMatchObject({ k: 2, d: kit.bars[kit.at[1]].date, n: 3, c: kit.bars[i].close });
    expect(stepRow(full)).toBeNull();
  });
  it("mỗi lần đổi bước một sự kiện, hỏng một sự kiện, phiên thường không có", () => {
    expect(kit.at.map((x) => stepEvents(full, x).map((e) => [e.type, e.k]))).toEqual([[["step", 1]], [["step", 2]], [["step", 3]], [["step", 4]]]);
    expect(stepEvents(full, kit.fail)).toEqual([expect.objectContaining({ type: "stop", k: 4 })]);
    expect(stepEvents(full, kit.at[0] + 2)).toEqual([]);
  });
});
