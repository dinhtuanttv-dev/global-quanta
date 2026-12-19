// T-060 PI-3c: giao diện Pring Insight v2 — cờ tắt y như PI-1; bật: thẻ Mô hình chính, kịch bản, nút Vẽ, dòng thời gian, dự báo thu gọn, khung không vẽ được.
import { act, useState } from "react";
import type { InsightView } from "../../../../lib/ta-command-center/chart/pringInsightFocus";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PringInsightDoc } from "../../../../hooks/usePringInsight";
import type { PringInsightShape } from "../../../../lib/ta-command-center/chart/pringScene";

const h = vi.hoisted(() => ({ v2: false, err: false }));
vi.mock("../../../../hooks/useMarketFeatures", async (orig) => {
  const real = await orig<typeof import("../../../../hooks/useMarketFeatures")>();
  return { ...real, useMarketFeatures: () => ({ ...real.FEATURES_DEFAULT, pringInsight: true, pringInsightV2: h.v2 }) };
});
vi.mock("../../../../hooks/usePringInsight", async (orig) => {
  const real = await orig<typeof import("../../../../hooks/usePringInsight")>();
  return { ...real, usePringInsight: (_s: string, enabled: boolean) => ({ data: enabled && !h.err ? DOC : null, error: h.err ? new Error("TypeError: Failed to fetch https://gateway.example/api/market/pring/insight/DIG") : undefined, isLoading: false }) };
});
import PringInsightBlock, { shapeSummary, vnDate } from "./PringInsightBlock";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const FORM: PringInsightShape = {
  key: "F1", kind: "forming", type: "SYM_TRIANGLE", label: "Tam giác đối xứng", dir: "bull", role: "continuation", stateLabel: "Đang hình thành",
  startDate: "2026-11-20", endDate: "2026-12-17", points: [], lines: [], breakout: null, failLevel: null, targets: [24000],
  levelNow: 22100, distancePct: -2.1, invalidation: 20500, apexBarsAhead: 5, scenario: { trigger: 22100, target: 24000, invalidation: 20500 },
};
const CONF: PringInsightShape = {
  key: "C1", kind: "confirmed", type: "DOUBLE_TOP", label: "Đỉnh đôi", dir: "bear", role: "reversal", stateLabel: "Phá vỡ đã xác nhận",
  startDate: "2026-10-01", endDate: "2026-11-10", points: [], lines: [], breakout: { date: "2026-11-12", price: 21000 }, failLevel: 22500, targets: [19000],
  levelNow: 21200, distancePct: 1, invalidation: 23500, apexBarsAhead: null, confirmDate: "2026-11-13", outcome: { kind: "TARGET1", date: "2026-11-28" },
};
const WK: PringInsightShape = { ...CONF, key: "W1", label: "Cờ đuôi nheo", role: "continuation", outcome: null };
const model = { engine: "pring-forecast/PCF-1", horizon: 60, dataTo: "2024-12-31", n: 1, label: "Mô tả, chưa kiểm định", skill: { holdout: "2022..2024", train: "2014..2021", nTrain: 1, nTest: 1, brierSkill9: 0.03, brierSkillDir: 0.008, logLossGain: 0.08 } };
const DOC: PringInsightDoc = {
  symbol: "DIG", engine: "pring-insight/PI-1", label: "Mô tả, chưa kiểm định", dataAsOf: "2026-12-18", priceBasis: "ADJUSTED",
  context: { bearTrap: null, whipsaw: null, bullTrap: null, chain: [
    { date: "2026-11-13", kind: "BEAR_CONFIRMED", label: "Đỉnh đôi", group: "G1", price: 21000 },
    { date: "2026-11-28", kind: "TARGET1", label: "Đỉnh đôi", group: "G1", price: null },
  ] },
  forecast: { forming: [{ label: "Tam giác đối xứng", type: "SYM_TRIANGLE", dir: "bull", group: "G2", levelNow: 22100, distancePct: -2.1, apexBarsAhead: 5, startDate: "2026-11-20", endDate: "2026-12-17" }],
    next: { from: { cat: "bear:G1", date: "2026-11-13", label: "Đỉnh đôi", barsAgo: 25 }, horizonLeft: 35, sample: 300, pBull: 0.4, pBear: 0.5, pNone: 0.1, baseBull: 0.45, baseBear: 0.49, baseNone: 0.06, top: [] }, model },
  baseline: { excessPct: -0.54, window: "2022–2024" },
  ob: { zones: [], verdict: null, ready: true }, consensus: null,
  weekly: { dataAsOf: "2026-12-12", partialDropped: true, forecast: { forming: [], next: null, model: { ...model, engine: "pring-forecast/PCF-1W", horizon: 26 } }, geometry: { dataAsOf: "2026-12-12", patterns: [WK], mainKey: "W1" } },
  geometry: { dataAsOf: "2026-12-18", patterns: [FORM, CONF], mainKey: "F1" },
};

const roots: ReturnType<typeof createRoot>[] = [];
afterEach(() => { act(() => { for (const r of roots.splice(0)) r.unmount(); }); document.body.innerHTML = ""; });
async function render(node: React.ReactNode) {
  const el = document.createElement("div"); document.body.appendChild(el);
  const root = createRoot(el); roots.push(root);
  await act(async () => { root.render(node); });
  return el;
}
const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`);

describe("Pring Insight v2 — giao diện", () => {
  it("cờ v2 tắt (dù có timeframe + geometry): giao diện PI-1 — không thẻ mô hình chính, dự báo mở sẵn, danh sách chuỗi hiện", async () => {
    h.v2 = false;
    const el = await render(<PringInsightBlock ticker="DIG" onMarkers={() => {}} timeframe="D" />);
    expect(q(el, "pring-main")).toBeNull();
    expect(q(el, "pring-chain-strip")).toBeNull();
    expect(q(el, "pring-next")).not.toBeNull();
    expect(q(el, "pring-forming")).not.toBeNull();
    expect(el.querySelectorAll('[data-testid="pring-chain"] li').length).toBe(2);
    expect(q(el, "pring-chain-details")).toBeNull();
  });

  it("bật v2, khung ngày: mô hình chính = đang hình thành, vai trò tiếp diễn, kịch bản đúng chiều; dự báo thu gọn; dòng thời gian", async () => {
    h.v2 = true;
    const el = await render(<PringInsightBlock ticker="DIG" onMarkers={() => {}} timeframe="D" />);
    expect(q(el, "pring-main")?.textContent).toContain("Tam giác đối xứng");
    expect(q(el, "pring-main-role")?.textContent).toBe("tiếp diễn");
    expect(q(el, "pring-main-summary")?.textContent).toContain("Nếu đóng cửa trên 22.100 → mục tiêu 1× 24.000; vô hiệu khi đóng cửa dưới 20.500");
    expect(q(el, "pring-main-list")?.querySelectorAll("button").length).toBe(2);
    expect(q(el, "pring-scenario-backtest")?.textContent).toContain("không hơn vào lệnh ngẫu nhiên");
    expect(q(el, "pring-next")).toBeNull(); // phần tần suất PCF-1 đóng sẵn
    expect(q(el, "pring-forecast")?.textContent).toContain("kỹ năng ≈ 0");
    expect(q(el, "pring-forming")).toBeNull(); // đã chuyển lên thẻ mô hình chính
    expect(q(el, "pring-chain-strip")?.querySelectorAll("button").length).toBe(2);
    expect(q(el, "pring-chain-details")).not.toBeNull();
  });

  it("Vẽ / chọn mô hình: gọi onFocus với khoá và bật hiện trên chart", async () => {
    h.v2 = true;
    const onFocus = vi.fn(), onShownChange = vi.fn();
    const el = await render(<PringInsightBlock ticker="DIG" shown={false} onShownChange={onShownChange} onMarkers={() => {}} timeframe="D" onFocus={onFocus} />);
    await act(async () => { (q(el, "pring-main-draw") as HTMLButtonElement).click(); });
    expect(onFocus).toHaveBeenLastCalledWith("F1");
    expect(onShownChange).toHaveBeenLastCalledWith(true);
    const chip = Array.from(q(el, "pring-main-list")!.querySelectorAll("button")).find((b) => b.textContent?.includes("Đỉnh đôi")) as HTMLButtonElement;
    await act(async () => { chip.click(); });
    expect(onFocus).toHaveBeenLastCalledWith("C1");
    expect(onFocus.mock.calls).toEqual([["F1"], ["C1"]]);
  });

  it("hai bản khối dùng chung chế độ, một lần bấm chip chỉ phát một thay đổi", async () => {
    h.v2 = true;
    const changed = vi.fn(), onFocus = vi.fn(), onMarkers = vi.fn();

    function Pair() {
      const [view, setView] = useState<InsightView>({ mode: "off" });
      return <>{[1, 2].map((id) => (
        <PringInsightBlock key={id} ticker="DIG" timeframe="D" view={view} onFocus={onFocus}
          onViewChange={(next) => { changed(next); setView(next); }} onMarkers={onMarkers} />
      ))}</>;
    }

    const el = await render(<Pair />);
    const click = async (id: string) => {
      await act(async () => { (q(el, id) as HTMLButtonElement).click(); });
    };
    const pressed = (mode: string) =>
      expect(el.querySelectorAll(`[data-testid="pring-view-${mode}"][aria-pressed="true"]`)).toHaveLength(2);

    pressed("off");
    expect(q(el, "pring-structure")?.textContent)
      .toBe("Cấu trúc khung tuần: Cờ đuôi nheo · tiếp diễn · đã xác nhận ngày 13/11/2026");
    expect(q(el, "pring-main-list")?.querySelector("b")?.textContent).toBe("tiếp diễn");

    await click("pring-view-pattern");
    pressed("pattern");
    expect(onMarkers).toHaveBeenLastCalledWith(DOC);

    await click("pring-view-chain");
    pressed("chain");

    const chip = q(el, "pring-main-list")!.querySelectorAll("button")[1];
    await act(async () => { chip.click(); });

    pressed("pattern");
    expect(onFocus).not.toHaveBeenCalled();
    expect(q(el, "pring-main-summary")?.textContent).toContain("đạt mục tiêu 1×");

    await click("pring-view-pattern");
    expect(q(el, "pring-main-summary")?.textContent).toContain("Nếu đóng cửa");

    await click("pring-view-off");
    pressed("off");
    expect(onMarkers).toHaveBeenLastCalledWith(null);

    expect(changed.mock.calls).toEqual([
      [{ mode: "pattern", key: null }],
      [{ mode: "chain" }],
      [{ mode: "pattern", key: "C1" }],
      [{ mode: "pattern", key: null }],
      [{ mode: "off" }],
    ]);
  });

  it("W không có nền tuần và báo chuỗi chỉ có ở khung ngày", async () => {
    h.v2 = true;
    const el = await render(
      <PringInsightBlock ticker="DIG" timeframe="W" view={{ mode: "chain" }} onViewChange={() => {}} />
    );

    expect(q(el, "pring-structure")).toBeNull();
    expect(q(el, "pring-view-chain")?.getAttribute("aria-pressed")).toBe("true");
    expect(q(el, "pring-chain-daily")?.textContent).toBe("Chuỗi sự kiện chỉ có ở khung ngày.");
  });

  it("mô hình đang chọn (focusKey) lên thẻ, mô tả kết cục của mô hình đã xác nhận", async () => {
    h.v2 = true;
    const el = await render(<PringInsightBlock ticker="DIG" onMarkers={() => {}} timeframe="D" focusKey="C1" />);
    expect(q(el, "pring-main")?.textContent).toContain("đang chọn");
    expect(q(el, "pring-main-summary")?.textContent).toContain("đạt mục tiêu 1× ngày 28/11/2026");
    expect(q(el, "pring-scenario-backtest")).toBeNull(); // chỉ cho kịch bản của mô hình đang hình thành
  });

  it("khung tuần dùng hình khung tuần", async () => {
    h.v2 = true;
    const el = await render(<PringInsightBlock ticker="DIG" onMarkers={() => {}} timeframe="W" />);
    expect(q(el, "pring-main")?.textContent).toContain("Cờ đuôi nheo");
    expect(q(el, "pring-main")?.textContent).toContain("khung tuần");
  });

  it("khung phút: nút Hiện trên chart bị khoá kèm lý do, không có nút Vẽ", async () => {
    h.v2 = true;
    const el = await render(<PringInsightBlock ticker="DIG" onMarkers={() => {}} timeframe="15" />);
    const btn = q(el, "pring-insight-show") as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(btn.title).toContain("khung ngày");
    expect(q(el, "pring-tf-note")).not.toBeNull();
    expect(q(el, "pring-main-draw")).toBeNull();
    for (const name of ["pattern", "chain", "off"]) {
      expect((q(el, `pring-view-${name}`) as HTMLButtonElement).disabled).toBe(true);
    }
    expect(q(el, "pring-structure")).toBeNull();
  });

  it("báo mô hình nằm ngoài vùng nến / bị cắt", async () => {
    h.v2 = true;
    const el = await render(<PringInsightBlock ticker="DIG" onMarkers={() => {}} timeframe="D" sceneInfo={{ drawn: 1, dropped: 1, clipped: 1 }} />);
    expect(q(el, "pring-scene-info")?.textContent).toContain("ngoài vùng nến");
    expect(q(el, "pring-scene-info")?.textContent).toContain("bị cắt");
  });

  it("không có mô hình nào -> câu trống rõ ràng", async () => {
    h.v2 = true;
    const saved = DOC.geometry;
    DOC.geometry = { dataAsOf: "2026-12-18", patterns: [], mainKey: null };
    try {
      const el = await render(<PringInsightBlock ticker="DIG" onMarkers={() => {}} timeframe="D" />);
      expect(q(el, "pring-main-empty")).not.toBeNull();
    } finally { DOC.geometry = saved; }
  });

  it("kịch bản null (Gateway thấy mức sai chiều) -> không in câu 'nếu đóng cửa'", () => {
    const s = shapeSummary({ ...FORM, scenario: null });
    expect(s).toContain("Không dựng kịch bản");
    expect(s).not.toContain("Nếu đóng cửa");
  });

  it("shapeSummary: mô hình giảm đang hình thành nói 'dưới' phá vỡ, 'trên' vô hiệu", () => {
    const s = shapeSummary({ ...FORM, dir: "bear", scenario: { trigger: 20000, target: 18000, invalidation: 21500 } });
    expect(s).toBe("Nếu đóng cửa dưới 20.000 → mục tiêu 1× 18.000; vô hiệu khi đóng cửa trên 21.500.");
  });

  // ───── T-066 PR1: các lỗi nhỏ đã xác nhận (mỗi test LỖI trên mã trước PR1) ─────
  it("N3: khung tuần ghi '20 tuần', khung ngày ghi '20 phiên'", () => {
    const open = { ...CONF, outcome: null };
    expect(shapeSummary(open)).toContain("trong 20 phiên sau xác nhận");
    expect(shapeSummary(open, "tuần")).toContain("trong 20 tuần sau xác nhận");
    expect(shapeSummary(open, "tuần")).not.toContain("20 phiên");
  });

  it("N3: thẻ khung tuần không in dòng backtest kịch bản của khung NGÀY", async () => {
    h.v2 = true;
    const saved = DOC.weekly?.geometry;
    try {
      DOC.weekly!.geometry = { dataAsOf: "2026-12-12", patterns: [FORM], mainKey: "F1" };
      const w = await render(<PringInsightBlock ticker="DIG" onMarkers={() => {}} timeframe="W" />);
      expect(q(w, "pring-main-summary")?.textContent).toContain("Nếu đóng cửa"); // có kịch bản hình thành ở W
      expect(q(w, "pring-scenario-backtest")).toBeNull();
      const d = await render(<PringInsightBlock ticker="DIG" onMarkers={() => {}} timeframe="D" />);
      expect(q(d, "pring-scenario-backtest")).not.toBeNull(); // khung ngày vẫn có
    } finally { DOC.weekly!.geometry = saved; }
  });

  it("ngày hiển thị dd/mm/yyyy (header, kết cục, cấu trúc tuần); dữ liệu gốc vẫn ISO", async () => {
    h.v2 = true;
    const el = await render(<PringInsightBlock ticker="DIG" onMarkers={() => {}} timeframe="D" />);
    expect(q(el, "pring-insight")?.textContent).toContain("dữ liệu 18/12/2026");
    expect(q(el, "pring-insight")?.textContent).not.toContain("2026-12-18");
    expect(vnDate("2026-12-18")).toBe("18/12/2026");
    expect(vnDate(null)).toBe("—");
  });

  it("điều kiện nghiên cứu ghi đủ ba điều kiện, có 260 phiên", async () => {
    h.v2 = true;
    const saved = DOC.eligibleNow;
    try {
      DOC.eligibleNow = false;
      const el = await render(<PringInsightBlock ticker="DIG" onMarkers={() => {}} timeframe="D" />);
      const t = q(el, "pring-insight")?.textContent ?? "";
      expect(t).toContain("chưa đủ 260 phiên");
      expect(t).not.toContain("dưới ngưỡng thanh khoản nghiên cứu");
    } finally { DOC.eligibleNow = saved; }
  });

  it("cơ sở giá chưa điều chỉnh -> cảnh báo; giá đã điều chỉnh -> không", async () => {
    h.v2 = true;
    const saved = DOC.priceBasis;
    try {
      for (const [basis, warn] of [["ADJUSTED_CUMULATIVE", false], ["SSI_LATEST_EVENT_ADJUSTED", false], ["NOMINAL_UNADJUSTED", true], ["UNKNOWN", true]] as const) {
        DOC.priceBasis = basis;
        const el = await render(<PringInsightBlock ticker="DIG" onMarkers={() => {}} timeframe="D" />);
        expect(q(el, "pring-price-basis") !== null, basis).toBe(warn);
        if (warn) expect(q(el, "pring-price-basis")?.textContent).toContain("chưa điều chỉnh quyền");
      }
    } finally { DOC.priceBasis = saved; }
  });

  it("OB: chưa có tài liệu OBP-r1 -> không ghi 'không đạt'; có tài liệu -> ghi đúng đạt / không đạt và Brier skill định dạng", async () => {
    h.v2 = true;
    const saved = DOC.ob;
    try {
      const open = async () => {
        const el = await render(<PringInsightBlock ticker="DIG" onMarkers={() => {}} timeframe="D" />);
        await act(async () => { (q(el, "pring-ob")?.querySelector("button") as HTMLButtonElement).click(); });
        return q(el, "pring-ob")?.textContent ?? "";
      };
      DOC.ob = { zones: [], verdict: null, ready: true } as typeof DOC.ob;
      const none = await open();
      expect(none).toContain("chưa có tài liệu kiểm định OBP-r1");
      expect(none).not.toContain("không đạt");
      DOC.ob = { zones: [], verdict: { pass: false, skill: -0.0123456, n: 300 }, ready: true } as typeof DOC.ob;
      const failed = await open();
      expect(failed).toContain("kiểm định OBP-r1 không đạt (Brier skill -0,0123)");
    } finally { DOC.ob = saved; }
  });

  it("lỗi mạng: không in nguyên thông báo kỹ thuật của trình duyệt", async () => {
    h.v2 = true; h.err = true;
    try {
      const el = await render(<PringInsightBlock ticker="DIG" onMarkers={() => {}} timeframe="D" />);
      const t = q(el, "pring-insight-error")?.textContent ?? "";
      expect(t).toContain("chưa tải được dữ liệu");
      expect(t).not.toContain("Failed to fetch");
    } finally { h.err = false; }
  });

  // ───── T-066 PR4: nhãn bằng chứng và "chưa rõ hướng" chỉ xuất hiện khi Gateway gửi `map` ─────
  it("có map: thẻ chính ghi 'chưa rõ hướng' thay 'tiếp diễn' + nhãn bằng chứng; MỌI mô hình vẫn hiện (không ẩn)", async () => {
    h.v2 = true;
    const saved = DOC.map;
    try {
      DOC.map = { v: 1, items: [
        { id: "pring|D|F1", tf: "D", direction: "unclear", evidence: { level: "unverified", note: "" } },
        { id: "pring|D|C1", tf: "D", direction: "down", evidence: { level: "engine-match", note: "" } },
      ] };
      const el = await render(<PringInsightBlock ticker="DIG" onMarkers={() => {}} timeframe="D" />);
      expect(q(el, "pring-main-role")?.textContent).toBe("chưa rõ hướng");
      expect(q(el, "pring-main-evidence")?.textContent).toBe("chưa đối chiếu");
      const list = q(el, "pring-main-list")?.textContent ?? "";
      expect(list).toContain("Tam giác đối xứng"); expect(list).toContain("Đỉnh đôi"); // cả hai vẫn có trong danh sách
      expect(list).toContain("chưa đối chiếu");
      expect(q(el, "pring-main-list")?.querySelector("b")).toBeNull(); // không còn chữ "tiếp diễn" đậm cho mô hình chưa rõ hướng
    } finally { DOC.map = saved; }
  });
  it("không có map (cờ tắt): thẻ y như trước — vẫn 'tiếp diễn', không có nhãn bằng chứng", async () => {
    h.v2 = true;
    const el = await render(<PringInsightBlock ticker="DIG" onMarkers={() => {}} timeframe="D" />);
    expect(q(el, "pring-main-role")?.textContent).toBe("tiếp diễn");
    expect(q(el, "pring-main-evidence")).toBeNull();
  });

  // ───── T-066 GĐ2: bộ lọc khác (CAN SLIM, IHS, Base) trong bản đồ ─────
  const OTHER = (o: object) => ({ id: "note|x", tf: "D", direction: "up", source: "base-breakout", label: "Nền giá chặt + phá vỡ", status: "breakout", knownAt: "2026-12-18", series: { stale: false },
    levels: { named: [{ label: "Pivot nền (phá vỡ)", kind: "pivot", price: 13300 }, { label: "Cắt lỗ", kind: "stop", price: 12600 }, { label: "POC 60 phiên", kind: "ref", price: 12950 }] },
    evidence: { level: "unverified", note: "Chưa đối chiếu hình học.", filterLabel: null, passed: ["prefix-real"] }, ...o });
  it("có map với CAN SLIM / IHS / Base: liệt kê mọi mô hình, kèm nhãn bằng chứng, mức giá và ngày quét; không liệt kê Pring ở đây", async () => {
    h.v2 = true;
    const saved = DOC.map;
    try {
      DOC.map = { v: 1, items: [OTHER({}), OTHER({ id: "note|y", source: "ihs", label: "Vai đầu vai ngược", status: "forming", direction: "up", series: { stale: true } }),
        { id: "pring|D|F1", tf: "D", direction: "unclear", source: "pring", evidence: { level: "unverified", note: "" } }] } as typeof DOC.map;
      const el = await render(<PringInsightBlock ticker="DIG" onMarkers={() => {}} timeframe="D" />);
      const rows = [...el.querySelectorAll('[data-testid="pring-map-other"]')].map((x) => x.textContent ?? "");
      expect(rows).toHaveLength(2);
      expect(rows[0]).toContain("Nền giá chặt + phá vỡ"); expect(rows[0]).toContain("Base Breakout"); expect(rows[0]).toContain("đã phá vỡ");
      expect(rows[0]).toContain("chưa đối chiếu"); expect(rows[0]).toContain("Pivot nền (phá vỡ) 13.300"); expect(rows[0]).toContain("Cắt lỗ 12.600"); expect(rows[0]).not.toContain("POC"); expect(rows[0]).toContain("quét 18/12/2026");
      expect(rows[1]).toContain("Vai đầu vai ngược"); expect(rows[1]).toContain("đang hình thành"); expect(rows[1]).toContain("dữ liệu cũ");
      expect(q(el, "pring-map-others")?.textContent).toContain("2 mô hình");
      expect(el.querySelector('[data-testid="pring-map-other-evidence"]')?.getAttribute("title")).toContain("Đã kiểm: prefix-real");
    } finally { DOC.map = saved; }
  });
  it("không có map (hoặc chỉ có Pring): không có mục 'Bản đồ · bộ lọc khác'", async () => {
    h.v2 = true;
    const el = await render(<PringInsightBlock ticker="DIG" onMarkers={() => {}} timeframe="D" />);
    expect(q(el, "pring-map-others")).toBeNull();
  });
});
