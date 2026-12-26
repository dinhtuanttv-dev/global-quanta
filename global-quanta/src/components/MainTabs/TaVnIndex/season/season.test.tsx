// T-253 (cờ taSeason): lựa chọn, mô hình hiển thị, chữ, và hai danh sách chỉ có Mùa vụ khi cờ bật.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_LAYER_STATE } from "../../../../lib/ta-command-center/LayerManager";
import { segments } from "../../../../lib/ta-command-center/chart/SeasonPrimitive";
import IndicatorPicker, { CATALOG } from "../workspace/IndicatorPicker";
import LayerMenu, { LAYER_GROUPS, layerGroupsFor } from "../workspace/LayerMenu";
import { DEFAULT_INDICATORS } from "../workspace/indicatorSettings";
import { SeasonChip } from "./useSeasonLayer";
import { DEFAULT_SEASON_PREFS, aheadBars, buildSeason, chipMonth, parseSeasonPrefs, pctText, toggleSeasonPref } from "./seasonModel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReturnType<typeof createRoot> | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });
const mount = (node: React.ReactNode) => { const el = document.createElement("div"); document.body.appendChild(el); root = createRoot(el); act(() => root!.render(node)); return el; };

const history = (from: number) => { const out: { date: string; close: number }[] = []; let p = 100;
  for (let t = Date.UTC(from, 0, 1); t <= Date.UTC(2026, 11, 25); t += 864e5) { const d = new Date(t); if (d.getUTCDay() % 6) { p *= 1 + (d.getUTCMonth() === 0 ? 0.002 : 0.0001) + 0.0005 * Math.sin(t / 3e8); out.push({ date: d.toISOString().slice(0, 10), close: p }); } } return out; };
const build = (from: number, prefs = DEFAULT_SEASON_PREFS) => { const h = history(from); return buildSeason({ history: h, dates: h.slice(-300).map((b) => b.date), future: ["2026-12-28", "2027-01-04", "2027-01-05"], timeframe: "D", asOf: "2026-12-25", prefs }); };

describe("mô hình Mùa vụ", () => {
  it("đủ 10 năm: hai đường, 5 năm nằm trên, một dải của đường 10 năm; ba tháng vắt sang năm sau", () => {
    const m = build(2012)!;
    expect(m.spans).toEqual([5, 10]); expect(m.short).toBe(false);
    expect(m.drawing.lines.map((l) => [l.label, Boolean(l.band)])).toEqual([["10 năm", true], ["5 năm", false]]);
    expect(m.months.map((r) => `${r.month}/${r.year}`)).toEqual(["12/2026", "1/2027", "2/2027"]);
    expect(m.months[1].y5).toMatchObject({ n: 5, up: 5 }); expect(m.months[1].y10!.n).toBe(10);
    expect(m.values).toHaveLength(300);
  });
  it("mã mới có 4 năm trọn vẹn: một đường, nói rõ số năm thật; dưới 3 năm: không vẽ", () => {
    const m = build(2021, { ...DEFAULT_SEASON_PREFS, y5: false })!; // chỉ bật 10 năm vẫn phải thấy đường đang có
    expect(m.short).toBe(true); expect(m.spans).toEqual([5]);
    expect(m.series.lines[0].current!.years).toEqual([2022, 2023, 2024, 2025]);
    expect(build(2024)).toBeNull();
  });
  it("chip: tháng này tới ngày 19, từ ngày 20 thì tháng sau", () => {
    const m = build(2012)!;
    expect([chipMonth(m, "2026-12-19").month, chipMonth(m, "2026-12-20").month]).toEqual([12, 1]);
  });
  it("không bao giờ tắt cả hai đường; dữ liệu lưu hỏng thì về mặc định", () => {
    expect(toggleSeasonPref({ ...DEFAULT_SEASON_PREFS, y10: false }, "y5")).toMatchObject({ y5: false, y10: true });
    expect(parseSeasonPrefs("{")).toEqual(DEFAULT_SEASON_PREFS);
    expect(parseSeasonPrefs('{"y5":false,"y10":false,"band":"x"}')).toMatchObject({ y5: true, band: true });
  });
  it("định dạng phần trăm kiểu Việt; số nến ba tháng theo khung", () => {
    expect([pctText(2.345), pctText(-1.2), pctText(0.01), pctText(12.4, 0)]).toEqual(["+2,3%", "−1,2%", "0%", "+12%"]);
    expect([aheadBars("D"), aheadBars("W"), aheadBars("M")]).toEqual([63, 13, 3]);
  });
  it("đường ngắt ở đầu năm, không nối 31/12 với 01/01", () => {
    const p = (i: number, year: number) => ({ i, year, date: "", mid: 0, lo: 0, hi: 0 });
    expect(segments([p(0, 2025), p(1, 2025), p(2, 2026), p(3, 2026), p(5, 2026)], 0, 9).map((s) => s.map((x) => x.i))).toEqual([[0, 1], [2, 3], [5]]);
  });
});

describe("giao diện Mùa vụ", () => {
  it("chip có số năm tăng, khoảng năm và câu không phải tín hiệu; nút tắt / bật và dời chart chạy", () => {
    const calls: string[] = [];
    const el = mount(<SeasonChip ticker="FPT" model={build(2012)!} asOf="2026-12-25" prefs={DEFAULT_SEASON_PREFS} onToggle={(k) => calls.push(k)} onAhead={() => calls.push("ahead")} />);
    // Trình duyệt thử không có Popover API: phát đúng sự kiện mà trình duyệt thật phát khi mở bảng.
    act(() => { el.querySelector("[data-testid=season-panel]")!.dispatchEvent(Object.assign(new Event("toggle"), { newState: "open" })); });
    const text = document.querySelector("[data-testid=season-panel]")!.textContent!;
    expect(text).toContain("5/5 năm tăng"); expect(text).toContain("2021 đến 2025"); expect(text).toContain("2016 đến 2025"); expect(text).toContain("không phải tín hiệu");
    act(() => document.querySelector<HTMLButtonElement>("[data-season-option=detrend]")!.click());
    act(() => document.querySelector<HTMLButtonElement>("[data-testid=season-ahead]")!.click());
    expect(calls).toEqual(["detrend", "ahead"]);
  });
  it("cờ tắt: hai danh sách y như trước; bật: thêm đúng một mục", () => {
    expect(layerGroupsFor(false)).toBe(LAYER_GROUPS);
    const settings = { value: DEFAULT_INDICATORS, onChange: () => {}, ticker: "FPT", anchor: null, onPickAnchor: () => {}, onClearAnchor: () => {} };
    const count = (on: boolean) => {
      const el = mount(<><LayerMenu state={DEFAULT_LAYER_STATE} onToggle={() => {}} season={on} /><IndicatorPicker open onClose={() => {}} state={DEFAULT_LAYER_STATE} onToggle={() => {}} settings={settings} season={on} /></>);
      const n = [el.querySelectorAll('[data-layer="season"]').length, document.body.querySelectorAll('[data-picker-item="season"]').length, document.body.querySelectorAll("[data-picker-item]").length];
      act(() => root!.unmount()); root = null; document.body.innerHTML = "";
      return n;
    };
    expect(count(false)).toEqual([0, 0, CATALOG.length]);
    expect(count(true)).toEqual([1, 1, CATALOG.length + 1]);
    expect(DEFAULT_LAYER_STATE.season).toBe(false);
  });
});
