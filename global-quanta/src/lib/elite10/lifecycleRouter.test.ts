// T-190 R1: logic thuần của bộ định tuyến, trên dữ liệu Gateway thật 04/12 (fixture của LifecycleGraph).
import { describe, expect, it } from "vitest";
import fx from "./__fixtures__/lifecycle-2026-12-04.json";
import type { EliteDecision } from "./decisionTypes";
import type { HistSessionLite, WatchLogEntry } from "./cockpit";
import { LC_NODES, lifecycleEdges, resolveLifecycle } from "./lifecycle";
import { RT_MAX_ARCS, RT_MAX_LINES, RT_STAGES, buildCard, filterCounts, filterItems, hubLines, lineBudget, stageTotals, todayArcs, toneTotals } from "./lifecycleRouter";

const lc = resolveLifecycle(fx.d04 as unknown as EliteDecision);
const hist = fx.history.sessions as unknown as HistSessionLite[], log = fx.log as WatchLogEntry[];
const { edges } = lifecycleEdges(hist, log, lc.date, 20);
const none = new Set<string>();
const allTk = new Set(lc.items.keys());

describe("lifecycleRouter — đếm và lọc", () => {
  it("fixture có dữ liệu thật (chặn test rỗng)", () => { expect(lc.items.size).toBeGreaterThan(20); expect(edges.length).toBeGreaterThan(3); });
  it("Tất cả = số mã; các bộ lọc theo nhóm là tập con và không chồng nhau", () => {
    const c = filterCounts(lc, none);
    expect(c.ALL).toBe(lc.items.size);
    expect(c.TODAY).toBe(0);
    expect(c.HELD + c.WAIT + c.BLOCKED).toBeLessThanOrEqual(c.ALL);
    expect(c.HELD).toBe(["HELD_CORE", "HELD_RUNNER", "HELD_NOPZ"].reduce((a, n) => a + lc.byNode[n as "HELD_CORE"].length, 0));
    expect(c.BLOCKED).toBeGreaterThan(0);
  });
  it("Đổi phiên này chỉ lấy mã có trong tập today và có trong sơ đồ", () => {
    const some = [...lc.items.keys()].slice(0, 3);
    const t = new Set([...some, "ZZZ"]);
    expect(filterItems(lc, "TODAY", t).map((x) => x.ticker).sort()).toEqual([...some].sort());
    expect(filterCounts(lc, t).TODAY).toBe(3);
  });
  it("tổng số mã theo giai đoạn = số mã", () => {
    const t = stageTotals(lc);
    expect(RT_STAGES.reduce((a, s) => a + t[s], 0)).toBe(lc.items.size);
  });
});

describe("lifecycleRouter — thẻ giai đoạn", () => {
  it("bộ lọc Tất cả: tổng số mã các thẻ = số mã; chỉ hàng có mã (hoặc mã bị cắt); trạng thái rỗng gộp thành một con số", () => {
    let sum = 0;
    for (const s of RT_STAGES) {
      const card = buildCard(lc, s, "ALL", none);
      sum += card.count;
      const total = LC_NODES.filter((n) => n.stage === s).length;
      expect(card.rows.length + card.emptyNodes).toBe(total);
      for (const r of card.rows) expect(r.items.length > 0 || r.hidden > 0).toBe(true);
    }
    expect(sum).toBe(lc.items.size);
  });
  it("lọc Đổi phiên này: thẻ chỉ giữ mã trong tập, không hiện số mã bị cắt", () => {
    const t = new Set([...lc.items.keys()].slice(0, 2));
    const cards = RT_STAGES.map((s) => buildCard(lc, s, "TODAY", t));
    expect(cards.reduce((a, c) => a + c.count, 0)).toBe(2);
    for (const c of cards) for (const r of c.rows) { expect(r.hidden).toBe(0); for (const it of r.items) expect(t.has(it.ticker)).toBe(true); }
  });
  it("lọc Bị chặn chỉ chứa trạng thái ILLIQUID / SECTOR_* / OFF_HL", () => {
    const ok = new Set(["ILLIQUID", "SECTOR_LAG", "SECTOR_WEAK", "SECTOR_NA", "OFF_HL"]);
    const items = filterItems(lc, "BLOCKED", none);
    expect(items.length).toBeGreaterThan(0);
    for (const it of items) expect(ok.has(it.node)).toBe(true);
  });
});

describe("lifecycleRouter — đường vẽ và dải 20 phiên", () => {
  it("cung phiên này: ≤ 3, khác giai đoạn, chỉ mã trong today, không vượt trần dù xin nhiều hơn", () => {
    const arcs = todayArcs(edges, allTk, 99);
    expect(arcs.length).toBeGreaterThan(0);
    expect(arcs.length).toBeLessThanOrEqual(RT_MAX_ARCS);
    for (const a of arcs) { expect(a.from).not.toBe(a.to); for (const t of a.tickers) expect(allTk.has(t)).toBe(true); }
    expect(lineBudget(arcs)).toBeLessThanOrEqual(RT_MAX_LINES);
    expect(RT_MAX_LINES).toBe(7);
  });
  it("không mã nào đổi phiên này → không cung; thứ tự ổn định giữa hai lần gọi", () => {
    expect(todayArcs(edges, none)).toEqual([]);
    expect(todayArcs(edges, allTk)).toEqual(todayArcs(edges, allTk));
  });
  it("đường từ đĩa: đúng 4, chỉ đường tới giai đoạn của mã đang chọn sáng", () => {
    expect(hubLines(null)).toHaveLength(4);
    expect(hubLines(null).filter((l) => l.bright)).toHaveLength(0);
    const l = hubLines("HELD");
    expect(l.filter((x) => x.bright).map((x) => x.stage)).toEqual(["HELD"]);
  });
  it("thanh loại cạnh: tổng = tổng số lượt của mọi cạnh", () => {
    const tot = toneTotals(edges);
    expect(tot.reduce((a, x) => a + x.n, 0)).toBe(edges.reduce((a, e) => a + e.n, 0));
    expect(tot.every((x) => x.n > 0)).toBe(true);
  });
});
