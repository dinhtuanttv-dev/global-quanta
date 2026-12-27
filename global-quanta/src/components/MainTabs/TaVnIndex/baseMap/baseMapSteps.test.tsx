// Thang 4 bước và "Của bạn" trong bảng Nền giá (T-258): chữ theo từng trạng thái, danh sách, ghi lệnh, tiền mất, cờ tắt.
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildSteps } from "../../../../lib/quant-core/base-map/steps";
import { fourSteps } from "../../../../lib/quant-core/base-map/testkit";
import type { StructureSummaryDoc } from "../../../../hooks/useStructure";
import type { SceneItem } from "../../../../lib/ta-command-center/chart/scene";
import { stepSceneItems } from "../../../../lib/ta-command-center/chart/baseMapSteps";
import BaseMapMine from "./BaseMapMine";
import { ceilingDays, holdingOf, lotRows, type MineInput } from "./mineCalc";
import { STEP_EVIDENCE, StepCard, StepList, soonest, stepCardText } from "./BaseMapSteps";
import { MINE_KEY, allStuck, cleanMine, parseVi, withLots, type Mine } from "./mineStore";
import { useBaseSteps, type BaseStepsArgs } from "./useBaseSteps";

const net = vi.hoisted(() => ({ asked: [] as boolean[], data: undefined as unknown }));
vi.mock("../../../../hooks/useStructure", () => ({ useStructureSummary: (on: boolean) => { net.asked.push(on); return { data: net.data, byTicker: new Map(), error: undefined, isLoading: false }; } }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const kit = fourSteps(), full = buildSteps(kit.bars, { limit: 0.15 }), ADVICE = /nên mua|nên bán|điểm mua|mua ngay|bán ngay|cần bán|đạt bước|hoàn thành/i;
const upto = (i: number) => buildSteps(kit.bars.slice(0, i + 1), { limit: 0.15 });
const NO: Mine = { risk: null, lots: {}, seen: {} };
let root: ReturnType<typeof createRoot> | null = null, host: HTMLElement;
beforeEach(() => { localStorage.clear(); net.asked.length = 0; net.data = undefined; host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });
const q = <T extends Element = HTMLElement>(s: string) => host.querySelector<T>(s), tid = (s: string) => q(`[data-testid="${s}"]`);
const click = (el: Element | null) => act(() => { (el as HTMLElement).click(); });
const type = (el: Element | null, v: string) => act(() => { const e = el as HTMLInputElement; Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), "value")!.set!.call(e, v); e.dispatchEvent(new Event(e.tagName === "SELECT" ? "change" : "input", { bubbles: true })); });

describe("thẻ Bước · chữ theo trạng thái", () => {
  it("đang có bước: tên bước, 'chưa phải tín hiệu mua', giá hỏng và số đo thật luôn đi cùng", () => {
    kit.at.forEach((x, k) => {
      const t = stepCardText(full, x, "HOSE")!;
      expect(t).toMatchObject({ kind: "active", stage: k + 1, title: `Vừa sang bước ${k + 1}/4`, warn: "Theo ảnh. Chưa phải tín hiệu mua.", evidence: STEP_EVIDENCE[k] });
      expect(t.lines.some((l) => l.startsWith("Giá hỏng: đóng cửa dưới "))).toBe(true);
    });
    expect(stepCardText(full, kit.at[0] + 3, "HOSE")!.title).toBe("Đang ở bước 1/4, đã 3 phiên");
    expect(stepCardText(full, kit.at[1], "HOSE")!.lines[0]).toBe("Giá hỏng nhảy từ 20.800 lên 25.250, áp cho cả phần thăm dò.");
  });
  it("vừa hỏng, hết hạn, trống: mỗi loại một câu, không lẫn nhau", () => {
    expect(stepCardText(full, kit.fail, "HOSE")!).toMatchObject({ kind: "failed", stage: 4 });
    expect(stepCardText(full, kit.fail, "HOSE")!.title).toMatch(/^Hỏng ở bước 4: đóng cửa 28\.260, dưới giá hỏng /);
    expect(stepCardText(full, 262, "HOSE")!.title).toBe("Thang 4 bước không áp dụng cho mã này");
    expect(stepCardText(full, 100, "HOSE")!.title).toBe("Chưa xét: chưa đủ lịch sử giá");
    const after = stepCardText(full, kit.fail + 2, "HOSE")!;
    expect([after.kind, after.stage]).toEqual(["wait", 0]);
    expect(after.lines.join(" ")).toContain("Lần trước hỏng ngày");
  });
  it("chờ bước 1: chỉ nói 'chắc chắn chưa' khi biết trần; UPCoM và sàn chưa rõ thì không nói trần sàn", () => {
    let sure = 0, may = 0;
    for (let i = 300; i < kit.at[0]; i++) {
      const h = stepCardText(full, i, "HOSE")!, u = stepCardText(full, i, "UPCOM")!, n = stepCardText(full, i, null)!;
      if (h.kind !== "wait") continue;
      if (h.title.includes("chắc chắn chưa")) { sure++; expect(full.days[i + 1].stage).toBe(0); } else may++;
      for (const x of [u, n]) expect([x.title, ...x.lines].join(" ")).not.toMatch(/chắc chắn|trần|Phiên sau có thể/);
    }
    expect([sure > 10, may > 0]).toEqual([true, true]);
  });
  it("mọi phiên đều có chữ, không NaN, không câu khuyên mua bán", () => {
    for (let i = 0; i < full.days.length; i++) for (const v of ["HOSE", "HNX", "UPCOM", null] as const) { const t = stepCardText(full, i, v)!, s = [t.title, t.warn, t.evidence, ...t.lines].join(" "); expect(t.title.length).toBeGreaterThan(5); expect(s).not.toMatch(/NaN|undefined|Infinity/); expect(s).not.toMatch(ADVICE); }
  });
  it("vẽ thẻ: bốn bước, bước đang ở có aria-current, thanh sàn trần; nút vòng số chỉ ở khung Ngày", () => {
    const on = vi.fn();
    act(() => root!.render(<StepCard doc={full} i={kit.at[1]} venue="HOSE" marks onMarks={on} />));
    expect(host.querySelectorAll(".bm-steps li")).toHaveLength(4);
    expect(host.querySelectorAll(".bm-steps li[data-on]")).toHaveLength(2);
    expect(q("[aria-current=step]")!.textContent).toContain("Phá vùng hẹp");
    expect(q(".bm-zones")).not.toBeNull();
    click(tid("bm-step-marks"));
    expect(on).toHaveBeenCalledWith(false);
    act(() => root!.render(<StepCard doc={full} i={kit.at[1]} venue="UPCOM" marks={null} onMarks={on} />));
    expect([q(".bm-zones"), tid("bm-step-marks")]).toEqual([null, null]);
    expect(host.textContent).toContain("UPCoM chưa đủ mẫu");
  });
});

describe("danh sách mã đang có bước", () => {
  const row = (t: string, b4: unknown, asOf = "2026-12-25") => ({ t, asOf, b4 });
  const list = (rows: unknown[]) => ({ doc: { asOf: "2026-12-25", rows } as unknown as StructureSummaryDoc, loading: false, error: false });
  it("đếm, xếp theo lần đổi bước mới nhất (không theo bước), bấm thì mở mã; bỏ mã thiếu phiên", () => {
    const pick = vi.fn();
    act(() => root!.render(<StepList ticker="FPT" onPick={pick} list={list([row("AAA", { k: 4, d: "x", n: 9, s: 90, c: 100, x: null, e: "HOSE" }), row("BBB", { k: 1, d: "x", n: 0, s: 80, c: 100, x: 110, e: "UPCOM" }), row("CCC", null), row("OLD", { k: 2, d: "x", n: 0, s: 1, c: 2, x: null, e: null }, "2026-12-20"), row("FPT", { k: 2, d: "x", n: 3, s: 95, c: 100, x: null, e: "HOSE" })])} />));
    expect(host.textContent).toContain("3 mã đang có bước sau phiên 25/12/2026");
    expect(host.querySelectorAll("li")).toHaveLength(0);
    click(q("button"));
    expect([...host.querySelectorAll("li b")].map((x) => x.textContent)).toEqual(["BBB", "FPT", "AAA"]);
    expect(host.textContent).toContain("không phải gợi ý mua");
    click(host.querySelectorAll("li button")[0]);
    expect(pick).toHaveBeenCalledWith("BBB");
    expect(host.querySelectorAll<HTMLButtonElement>("li button")[1].disabled).toBe(true); // mã đang mở
  });
  it("máy chủ chưa ghi, đang tải, lỗi: nói rõ từng trường hợp, không ghi '0 mã'", () => {
    const text = (l: Parameters<typeof StepList>[0]["list"]) => { act(() => root!.render(<StepList ticker="X" list={l} />)); return host.textContent; };
    expect(text(list([{ t: "AAA", asOf: "2026-12-25" }]))).toContain("sau lần quét 15:47 kế tiếp");
    expect(text({ doc: undefined, loading: true, error: false })).toContain("Đang tải");
    expect(text({ doc: undefined, loading: false, error: true })).toContain("Chưa tải được");
    expect(text(list([row("AAA", null)]))).toContain("0 mã đang có bước");
  });
});

describe("Của bạn", () => {
  const i = kit.at[1] + 5, steps = upto(i), close = kit.bars[i].close, asOf = kit.bars[i].date;
  const input = (p: Partial<MineInput> = {}): MineInput => ({ ticker: "HSG", venue: "HOSE", steps, ref: steps.dates.map(() => null), actions: [], ...p });
  function Box({ a = input(), start = NO }: { a?: MineInput; start?: Mine }) { const [m, set] = useState(start); last = m; return <BaseMapMine a={a} mine={m} onMine={set} today="2026-12-27" />; }
  let last: Mine = NO;
  const say = () => q(".bm-say")?.textContent ?? "";

  it("chưa giữ: chỉ hai nút, không có số nào; bấm tính thì người dùng gõ số cổ, tiền mất đứng trước giới hạn", () => {
    act(() => root!.render(<Box />));
    expect([say(), host.querySelectorAll("input").length]).toEqual(["", 0]);
    click(tid("bm-calc"));
    expect(say()).toMatch(/^Hỏng rồi kẹt 3 phiên sàn: mất /);
    expect(host.textContent).toContain("Nhập mức chịu mất ở trên");
    type(tid("bm-risk"), "5");
    expect(last.risk).toBeNull(); // đang gõ: chưa ghi, chart không dựng lại theo từng phím
    act(() => { tid("bm-risk")!.dispatchEvent(new FocusEvent("focusout", { bubbles: true })); });
    expect(last.risk).toBe(5e6);
    expect(host.textContent).toMatch(/Tối đa [\d.]+ cổ với mức chịu mất 5 triệu, chỉ đúng nếu mua không quá/);
    type(q('input[name="try"]'), "50.000");
    expect(host.textContent).toContain("50.000 cổ vượt giới hạn.");
    expect(host.textContent).toContain("không phải bước 2 của bạn");
    expect(host.textContent).not.toMatch(ADVICE);
  });
  it("ghi lệnh: chặn nhập nghìn đồng, giá hỏng lấy từ thang tối hôm trước ngày mua, lưu rồi hiện khối đang giữ", () => {
    act(() => root!.render(<Box />));
    click(tid("bm-hold"));
    const send = () => act(() => { tid("bm-lot-form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    type(q('input[name="bought"]'), kit.bars[kit.at[1] + 1].date);
    expect(q('select[name="plan"]')!.textContent).toContain("Thang 4 bước: 25.250 lúc mua");
    send(); expect(q("[role=alert]")!.textContent).toContain("Số cổ");
    type(q('input[name="qty"]'), "1.000"); type(q('input[name="price"]'), "27,46");
    send(); expect(q("[role=alert]")!.textContent).toContain("không phải nghìn đồng");
    type(q('input[name="price"]'), "27.460"); send();
    expect(last.lots.HSG).toEqual([expect.objectContaining({ qty: 1000, price: 27_460, plan: "step", basis: asOf })]);
    expect(last.lots.HSG[0].stop0).toBeCloseTo(0.92 * 27_400, 6);
    expect(tid("bm-mine")!.hasAttribute("data-held")).toBe(true);
    expect(say()).toMatch(/^Hỏng rồi kẹt 3 phiên sàn: mất /);
    expect(last.seen.HSG).toMatchObject({ asOf });
    expect(tid("bm-calc")).toBeNull();
  });
  it("vượt mức nhập thì ghi phần vượt, không ghi 'cần bán'; đã hỏng thì ghi đúng ngày hỏng", () => {
    const lot = { id: "a", qty: 5000, price: 27_460, bought: kit.bars[kit.at[1] + 1].date, plan: "step" as const, stop0: 0.92 * 27_400, basis: asOf };
    act(() => root!.render(<Box start={{ risk: 5e6, lots: { HSG: [lot] }, seen: {} }} />));
    expect(host.textContent).toMatch(/Đang giữ 5\.000 cổ\. Hỏng rồi kẹt mất [\d,]+ triệu, hơn mức bạn nhập/);
    expect(host.textContent).not.toMatch(ADVICE);
    act(() => root!.unmount()); root = createRoot(host);
    act(() => root!.render(<Box a={input({ steps: full, ref: full.dates.map(() => null) })} start={{ risk: null, lots: { HSG: [lot] }, seen: {} }} />));
    expect(say()).toMatch(/^Kẹt thêm 3 phiên sàn/);
    expect(tid("bm-lot")!.textContent).toContain(`Hỏng ngày ${kit.bars[kit.fail].date.split("-").reverse().join("/")}`);
  });
  it("ngày quyền sau khi nhập: ẩn tiền, xin nhập lại; xoá lệnh phải bấm hai lần", () => {
    const lot = { id: "a", qty: 100, price: 27_460, bought: kit.bars[kit.at[1] + 1].date, plan: "own" as const, stop0: 20_000, basis: kit.bars[i - 2].date };
    act(() => root!.render(<Box a={input({ actions: [kit.bars[i - 1].date] })} start={{ risk: null, lots: { HSG: [lot] }, seen: {} }} />));
    expect(say()).toBe("");
    expect(host.textContent).toContain("Có ngày quyền");
    click([...host.querySelectorAll("button")].find((b) => b.textContent === "Đã bán, xoá")!);
    expect(last.lots.HSG).toHaveLength(1);
    click(tid("bm-lot-drop"));
    expect(last.lots).toEqual({});
  });
  it("gộp nhiều lệnh khác kế hoạch: mỗi lệnh theo giá hỏng của mình", () => {
    const base = { qty: 1000, price: 27_000, bought: kit.bars[kit.at[1] + 1].date, basis: asOf }, a = input(), rows = lotRows(a, [{ id: "a", ...base, plan: "step", stop0: 25_208 }, { id: "b", ...base, plan: "own", stop0: 20_000 }]);
    const h = holdingOf(a, rows), one = (k: number) => holdingOf(a, [rows[k]]).stuck;
    expect(h.stuck).toBeCloseTo(one(0) + one(1), 6);
    expect(one(1)).toBeLessThan(one(0));
    expect(h.qty).toBe(2000);
    expect(close).toBeGreaterThan(h.stop!);
  });
});

it("sớm nhất mấy phiên: đếm phiên trần liền; đếm phiên trần chỉ ở HOSE và HNX", () => {
  expect([soonest("HOSE", 10_000, 10_650), soonest("HOSE", 10_000, 10_700), soonest("HNX", 10_000, 12_500)]).toEqual([1, 2, 3]);
  let p = 10_000; const bars = Array.from({ length: 300 }, (_, i) => { if (i >= 280 && i % 2) p = Math.floor((p * 1.07) / 50) * 50; return { date: new Date(Date.parse("2026-01-01") + i * 864e5).toISOString().slice(0, 10), open: p, high: p, low: p, close: p, volume: 1e6 }; });
  const a = (venue: MineInput["venue"], n = 300): MineInput => ({ ticker: "X", venue, steps: buildSteps(bars.slice(0, n), {}), ref: [], actions: [] });
  expect([ceilingDays(a("HOSE")), ceilingDays(a("UPCOM")), ceilingDays(a(null)), ceilingDays(a("HOSE", 200))]).toEqual([10, null, null, null]);
});

describe("chỗ lưu trên máy", () => {
  it("đọc số kiểu Việt Nam", () => { expect(["1.000", "2,5", "5.5", " 13 650 ", "1.234.567", "0", "-3", "abc", "", "1.00"].map(parseVi)).toEqual([1000, 2.5, 5.5, 13_650, 1_234_567, null, null, null, null, 1]); });
  it("dữ liệu hỏng thì bỏ đúng phần hỏng", () => {
    const ok = { id: "a", qty: 100, price: 10_000, stop0: 9_000, bought: "2026-12-01", basis: "2026-12-02", plan: "own" };
    for (const raw of [null, 3, "x", [], { lots: 4 }]) expect(cleanMine(raw)).toEqual(NO);
    expect(cleanMine({ risk: -1, lots: { A: [ok, { ...ok, qty: "x" }, { ...ok, plan: "la" }], B: [{}] }, seen: { A: { stuck: -5, asOf: "2026-12-02" }, B: { stuck: 1, asOf: "2026-12-02" } } })).toEqual({ risk: null, lots: { A: [ok] }, seen: { A: { stuck: -5, asOf: "2026-12-02" } } });
  });
  it("mọi mã cùng kẹt: chỉ cộng phần mất, nói rõ mã chưa tính; đổi lệnh thì số cũ bị bỏ", () => {
    const lot = { id: "a", qty: 100, price: 1, stop0: 1, bought: "2026-12-01", basis: "2026-12-01", plan: "own" as const };
    const m: Mine = { risk: null, lots: { A: [lot], B: [lot], C: [lot] }, seen: { A: { stuck: -3e6, asOf: "2026-12-20" }, B: { stuck: 2e6, asOf: "2026-12-25" } } };
    expect(allStuck(m)).toEqual({ lost: 3e6, tickers: 3, missing: 1, oldest: "2026-12-20" });
    expect(withLots(m, "A", []).seen.A).toBeUndefined();
    expect(allStuck({ ...m, lots: { A: [lot] } })).toBeNull();
  });
});

describe("biểu đồ", () => {
  const at = (it: SceneItem) => ("t" in it ? it.t : "t2" in it ? it.t2! : "");
  it("bốn vòng số một màu xám, một vạch giá hỏng; phát lại không vẽ quá phiên đang dừng", () => {
    const i = kit.at[3] + 2, all = stepSceneItems(full, i, { marks: true }), rings = all.filter((x) => x.kind === "ring");
    expect(rings.map((r) => r.kind === "ring" && [r.num, r.t])).toEqual(kit.at.map((x, k) => [String(k + 1), kit.bars[x].date]));
    expect(new Set(rings.map((r) => r.kind === "ring" && r.color)).size).toBe(1);
    expect(all.filter((x) => x.kind === "hline")).toHaveLength(1);
    for (let j = 0; j < full.days.length; j += 3) for (const it of stepSceneItems(full, j, { marks: true })) expect(at(it) <= full.dates[j]).toBe(true);
    expect(stepSceneItems(full, i, { marks: false }).some((x) => x.kind === "ring")).toBe(false);
  });
  it("đang giữ: vạch là giá hỏng của lệnh, không vẽ thêm vạch của thang; mức trùng vẽ một lần", () => {
    const own = [{ price: 26_000, from: kit.bars[kit.at[1]].date }, { price: 26_000, from: kit.bars[kit.at[1] + 1].date }], t = stepSceneItems(full, kit.at[1] + 4, { marks: true, own }).filter((x) => x.kind === "text");
    expect(t.map((x) => x.kind === "text" && x.label.text)).toEqual(["Giá hỏng của bạn 26.000"]);
  });
  it("hết 20 phiên sau khi hỏng thì gỡ vòng số", () => { expect(stepSceneItems(full, kit.fail + 1, { marks: true }).filter((x) => x.kind === "ring")).toHaveLength(4); expect(stepSceneItems({ ...full, chains: [{ ...full.chains[0], end: kit.fail - 30 }] }, kit.fail + 1, { marks: true })).toEqual([]); });
});

describe("useBaseSteps", () => {
  let out: ReturnType<typeof useBaseSteps>, renders = 0;
  const NONE: string[] = [], base: BaseStepsArgs = { on: true, ticker: "HSG", isIndex: false, venue: "HOSE", moved: null, timeframe: "D", dailyBars: kit.bars.slice(0, kit.at[1] + 3), dailyForming: false, replayIndex: null, base: null, actions: NONE, compact: false, today: "2026-12-27", marks: true, onMarks: () => {} };
  function Probe(p: Partial<BaseStepsArgs>) { renders++; out = useBaseSteps({ ...base, ...p }); return <>{out.panel}</>; }
  const show = async (p: Partial<BaseStepsArgs> = {}) => { await act(async () => { root!.render(<Probe {...p} />); }); await act(async () => { await vi.dynamicImportSettled(); }); };
  beforeEach(() => { renders = 0; });
  it("cờ tắt hoặc chỉ số: không vẽ, không gọi máy chủ, không đọc bộ nhớ", async () => {
    const read = vi.spyOn(Storage.prototype, "getItem");
    await show({ on: false });
    expect([out.items.length, out.panel]).toEqual([0, null]);
    await show({ on: true, isIndex: true }); // T-259: chỉ số chỉ có một câu nói rõ, không tính và không tải
    expect([out.items.length, tid("bm-lead")]).toEqual([0, null]);
    expect(tid("bm-lead-index")).not.toBeNull();
    expect(net.asked.every((x) => x === false)).toBe(true);
    expect(read.mock.calls.some(([k]) => k === MINE_KEY)).toBe(false);
    read.mockRestore();
  });
  it("bật: đủ danh sách, thẻ Bước, Của bạn; đang giữ thì Của bạn đứng trên; không dựng lại vô hạn", async () => {
    await show();
    const order = () => [...tid("bm-lead")!.children].map((x) => x.getAttribute("data-testid"));
    expect(order()).toEqual(["bm-step-list-note", "bm-steps", "bm-mine"]);
    expect(out.items.filter((x) => x.kind === "ring")).toHaveLength(2);
    expect(renders).toBeLessThan(6);
    act(() => root!.unmount()); root = createRoot(host); renders = 0;
    localStorage.setItem(MINE_KEY, JSON.stringify({ risk: 5e6, lots: { HSG: [{ id: "a", qty: 100, price: 27_460, bought: base.dailyBars[kit.at[1] + 1].date, plan: "step", stop0: 25_208, basis: base.dailyBars[kit.at[1] + 2].date }] } }));
    await show();
    expect(order()).toEqual(["bm-step-list-note", "bm-mine", "bm-steps"]);
    expect(out.items.some((x) => x.kind === "text" && x.label.text.startsWith("Giá hỏng của bạn"))).toBe(true);
    expect(renders).toBeLessThan(10);
  });
  it("phát lại: đúng trạng thái phiên đang dừng, ẩn phần tiền và danh sách hôm nay", async () => {
    await show({ dailyBars: kit.bars, replayIndex: kit.at[0] });
    expect(host.textContent).toContain("Vừa sang bước 1/4");
    expect([tid("bm-mine"), tid("bm-step-list-note")]).toEqual([null, null]);
    expect(net.asked[net.asked.length - 1]).toBe(false);
  });
  it("khung Tuần: thẻ vẫn theo nến ngày, biểu đồ không vẽ vòng", async () => { await show({ timeframe: "W" }); expect(out.items).toEqual([]); expect(tid("bm-steps")).not.toBeNull(); });
});
