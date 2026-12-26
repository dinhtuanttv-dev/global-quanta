// T-253 (cờ taSeason): dữ liệu hiển thị, chữ, dải trên chart giá, bảng Mùa vụ, và hai danh sách chỉ có Mùa vụ khi cờ bật.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_LAYER_STATE } from "../../../../lib/ta-command-center/LayerManager";
import type { TVChartManager } from "../../../../lib/ta-command-center/TVChartManager";
import { slotDate } from "../../../../lib/ta-command-center/season/seasonPath";
import IndicatorPicker, { CATALOG } from "../workspace/IndicatorPicker";
import LayerMenu, { LAYER_GROUPS, layerGroupsFor } from "../workspace/LayerMenu";
import { DEFAULT_INDICATORS } from "../workspace/indicatorSettings";
import SeasonPanel, { niceStep, spread } from "./SeasonPanel";
import { DEFAULT_SEASON_PREFS, buildSeason, chanceText, parseSeasonPrefs, pctText, seasonBands, yearColor, yearsText, zoneWhen } from "./seasonModel";
import type { Season } from "./useSeason";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReturnType<typeof createRoot> | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });
const mount = (node: React.ReactNode) => { const el = document.createElement("div"); document.body.appendChild(el); root = createRoot(el); act(() => root!.render(node)); return el; };

/** Tháng 1 mọi năm đều tăng mạnh, phần còn lại dao động lệch pha theo năm. */
const history = (from: number) => { const out: { date: string; close: number }[] = []; let p = 100;
  for (let t = Date.UTC(from, 0, 1); t <= Date.UTC(2026, 11, 25); t += 864e5) { const d = new Date(t), y = d.getUTCFullYear(); if (d.getUTCDay() % 6) { p *= 1 + (d.getUTCMonth() === 0 ? 0.004 : 0) + 0.004 * Math.sin(t / (6 * 864e5) + y * 2.4); out.push({ date: d.toISOString().slice(0, 10), close: p }); } } return out; };
const build = (from: number, mode: 5 | 10 = 5, today = "2026-12-26") => { const h = history(from); return buildSeason({ history: h, daily: h.slice(-750), today, mode }); };

describe("dữ liệu Mùa vụ", () => {
  it("5 năm: 2021–2025 và năm nay; 10 năm: 2016–2025; màu một năm không đổi khi đổi chế độ", () => {
    const a = build(2012), b = build(2012, 10);
    expect(a.years.map((y) => y.year)).toEqual([2021, 2022, 2023, 2024, 2025]); expect(a.now!.year).toBe(2026);
    expect(b.years.map((y) => y.year)[0]).toBe(2016); expect(b.years).toHaveLength(10);
    expect(new Set(b.years.map((y) => yearColor(y.year, 2026))).size).toBe(10);
    // Qua 01/01/2027: năm hiện tại là 2027, chưa có phiên nào nên chưa có đường năm nay.
    const c = build(2012, 5, "2027-01-02");
    expect(c.years.map((y) => y.year)).toEqual([2022, 2023, 2024, 2025, 2026]); expect(c.now).toBeNull();
  });
  it("tháng 1 luôn tăng -> có vùng ▲ 5/5 đầu năm; 26/12 thì vùng đó là 'sắp tới', 15/01 là 'đang diễn ra'", () => {
    const d = build(2012), z = d.zones[0];
    expect(z).toMatchObject({ dir: 1, agree: 5, n: 5 }); expect(z.from).toBeLessThan(10);
    expect(zoneWhen(d.zones, "2026-12-26")).toEqual({ i: 0, when: "next" }); expect(zoneWhen(d.zones, "2027-01-15")).toEqual({ i: 0, when: "now" });
    expect(zoneWhen([], "2026-12-26")).toBeNull();
  });
  it("dải trên chart giá: đúng ngày của từng năm, cắt theo dữ liệu, có cả đầu năm sau", () => {
    const d = build(2012), z = d.zones[0], b = seasonBands(d, "2025-06-02", "2027-12-31").filter((i) => i.kind === "band");
    expect(b.map((i) => i.t1)).toContain(slotDate(z.from, 2026)); expect(b.map((i) => i.t1)).toContain(slotDate(z.from, 2027));
    expect(b.every((i) => i.t2 > "2025-06-02")).toBe(true); expect(b.some((i) => i.t1 < "2025-06-02")).toBe(false);
    expect(seasonBands({ ...d, zones: [] }, "2020-01-01", "2027-01-01")).toEqual([]);
  });
  it("câu so với ngẫu nhiên nói thẳng cả khi không có vùng, khi chưa khác ngẫu nhiên và khi thiếu năm", () => {
    const d = build(2012);
    expect(chanceText({ ...d, zones: [], chance: { runs: 200, mean: 1.24, atLeast: 1 } })).toContain("Không có khoảng nào"); expect(chanceText({ ...d, zones: [], chance: { runs: 200, mean: 1.24, atLeast: 1 } })).toContain("trung bình 1,2 vùng");
    expect(chanceText({ ...d, zones: d.zones.slice(0, 1), chance: { runs: 200, mean: 1.2, atLeast: 0.7 } })).toMatch(/70% số lần phủ được từ \d+ ngày: chưa khác ngẫu nhiên/);
    expect(chanceText({ ...d, zones: d.zones.slice(0, 1), chance: { runs: 200, mean: 0.1, atLeast: 0.02 } })).toContain("nhiều hơn mức ngẫu nhiên");
    expect(build(2022).chance).toBeNull(); expect(chanceText(build(2022))).toContain("ít nhất 4 năm");
  });
  it("chữ và số", () => {
    expect([pctText(2.345), pctText(-1.2), pctText(0.01), pctText(12.4)]).toEqual(["+2,3%", "−1,2%", "0%", "+12%"]);
    expect([yearsText([2021, 2022, 2023]), yearsText([2021, 2023]), yearsText([])]).toEqual(["2021 đến 2023", "2021, 2023", ""]);
    expect([parseSeasonPrefs("{"), parseSeasonPrefs('{"mode":10,"zones":false}')]).toEqual([DEFAULT_SEASON_PREFS, { mode: 10, zones: false, onChart: true }]);
    expect([niceStep(100), niceStep(37), niceStep(9)]).toEqual([25, 10, 5]);
    expect(spread([10, 11, 50], 14, 0, 100)).toEqual([10, 24, 50]);
    const s = spread([95, 96, 97], 14, 0, 100); expect(s[2]).toBeLessThanOrEqual(100); expect(s[1] - s[0]).toBeGreaterThanOrEqual(14);
  });
});

describe("bảng Mùa vụ", () => {
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 900 });
  const season = (over: Partial<Season> = {}): Season => ({ on: true, prefs: DEFAULT_SEASON_PREFS, set: () => {}, data: build(2012), status: null, today: "2026-12-26", items: [], ...over });
  const show = (s: Season, extra: { tv?: TVChartManager | null; onClose?: () => void } = {}) => mount(<SeasonPanel s={s} ticker="FPT" tv={extra.tv ?? null} compact={false} onClose={extra.onClose ?? (() => {})} />);

  it("mỗi năm một đường, có nút chọn 5 / 10 năm và nói rõ gốc 0%", () => {
    const set: unknown[] = [], el = show(season({ set: (p) => set.push(p) }));
    expect([...el.querySelectorAll(".sea-lines > path[data-line-year]")].map((p) => p.getAttribute("data-line-year"))).toEqual(["2021", "2022", "2023", "2024", "2025", "2026"]);
    expect(el.textContent).toContain("0% là giá đóng cửa cuối năm trước của từng năm"); expect(el.textContent).toContain("không phải tín hiệu");
    act(() => el.querySelector<HTMLButtonElement>("[data-season-mode='10']")!.click()); expect(set).toEqual([{ mode: 10 }]);
    act(() => root!.unmount());
    const ten = show(season({ data: build(2012, 10), prefs: { ...DEFAULT_SEASON_PREFS, mode: 10 } })); expect(ten.querySelectorAll(".sea-lines > path[data-line-year]")).toHaveLength(11);
  });
  it("bấm một vùng: các con số chuyển sang mức đi trong vùng của từng năm; bấm một năm: các năm khác mờ", () => {
    const d = build(2012), z = d.zones[0], el = show(season({ data: d })), v = () => el.querySelector("[data-season-year='2024'] b")!.textContent;
    const c = d.years.find((y) => y.year === 2024)!, whole = v();
    act(() => el.querySelector<HTMLButtonElement>("[data-testid=season-zones] button")!.click());
    expect(v()).toBe(pctText(Math.expm1(c.log[z.to] - c.log[z.from]) * 100)); expect(v()).not.toBe(whole);
    act(() => el.querySelector<HTMLButtonElement>("[data-season-year='2024']")!.click());
    expect(el.querySelectorAll(".sea-lines > path[data-dim]")).toHaveLength(5);
  });
  it("tắt vùng tương đồng: không còn dải, đường không mờ, không còn câu so ngẫu nhiên", () => {
    const el = show(season({ prefs: { ...DEFAULT_SEASON_PREFS, zones: false } }));
    expect(el.querySelectorAll("[data-testid=season-zone]")).toHaveLength(0); expect(el.querySelector(".sea-lines[data-faded]")).toBeNull(); expect(el.textContent).not.toContain("Xáo lịch");
  });
  it("mã niêm yết chưa đủ năm: ghi có mấy năm, thiếu năm nào; chưa có dữ liệu thì nói lý do", () => {
    expect(show(season({ data: build(2022) })).querySelector("[data-testid=season-note]")!.textContent).toContain("Chỉ có 3 trong 5 năm: 2023 đến 2025. Thiếu 2021, 2022");
    act(() => root!.unmount());
    expect(show(season({ data: null, status: "Chưa tải được lịch sử giá dài của mã này." })).querySelector("[role=status]")!.textContent).toContain("Chưa tải được");
  });
  it("con trỏ trên chart giá đánh dấu cùng ngày; đóng bảng gỡ đăng ký", () => {
    let cb: ((at: { index: number; date: string; price: number | null } | null) => void) | null = null, off = 0;
    const tv = { onPointer: (f: typeof cb) => { cb = f; return () => { off++; }; }, syncNearest: () => {} } as unknown as TVChartManager, el = show(season(), { tv });
    act(() => cb!({ index: 0, date: "2026-07-15", price: null }));
    expect(el.querySelector(".sea-read")!.textContent).toBe("Đầu năm tới 15/07"); expect(el.querySelector(".sea-cross")).not.toBeNull();
    act(() => root!.unmount()); expect(off).toBe(1); root = null;
  });
});

describe("cờ taSeason", () => {
  it("tắt: hai danh sách y như trước; bật: thêm đúng một mục", () => {
    expect(layerGroupsFor(false)).toBe(LAYER_GROUPS);
    // Bật cùng bộ vẽ mới (T-249): vẫn bỏ nhóm hình vẽ tay, vẫn có Mùa vụ.
    expect(layerGroupsFor(true, true, true).map((g) => g.id)).toEqual(["panes", "overlays", "methods"]); expect(layerGroupsFor(true, true, true)[0].keys).toContain("season"); expect(layerGroupsFor(false, true)[0].keys).not.toContain("season");
    const settings = { value: DEFAULT_INDICATORS, onChange: () => {}, ticker: "FPT", anchor: null, onPickAnchor: () => {}, onClearAnchor: () => {} };
    const count = (on: boolean) => {
      const el = mount(<><LayerMenu state={DEFAULT_LAYER_STATE} onToggle={() => {}} season={on} /><IndicatorPicker open onClose={() => {}} state={DEFAULT_LAYER_STATE} onToggle={() => {}} settings={settings} season={on} /></>);
      const n = [el.querySelectorAll('[data-layer="season"]').length, document.body.querySelectorAll('[data-picker-item="season"]').length, document.body.querySelectorAll("[data-picker-item]").length];
      act(() => root!.unmount()); root = null; document.body.innerHTML = "";
      return n;
    };
    expect(count(false)).toEqual([0, 0, CATALOG.length]); expect(count(true)).toEqual([1, 1, CATALOG.length + 1]);
    expect(DEFAULT_LAYER_STATE.season).toBe(false);
  });
});
