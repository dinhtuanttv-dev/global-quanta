
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "./rtlShim";
import { SWRConfig } from "swr";
import type { ReactNode } from "react";
import {
  buildTimeCenter,
  closeTimestamp,
  DESCRIPTION,
  type TimeCenterInput,
} from "../../src/lib/time-center";
import { pathBars } from "../../src/lib/quant-core/cycle3d/structure/__fixtures__/synth";
import TimeCenterPanel from "../../src/components/MainTabs/TaVnIndex/timeCenter/TimeCenterPanel";
import TimeSpace3D, {
  makeTimeSpace,
} from "../../src/components/MainTabs/TaVnIndex/timeCenter/TimeSpace3D";
import type { TimeCenterProps } from "../../src/components/MainTabs/TaVnIndex/timeCenter/useTimeCenter";

const calls = vi.hoisted(() => ({
  corp: vi.fn(),
  earnings: vi.fn(),
  pressure: vi.fn(),
  holidays: vi.fn(),
  taSeries: vi.fn(),
  elliott: vi.fn(),
}));

vi.mock("../../src/config/marketGateway", () => ({
  getMarketGateway: () => ({
    enabled: false,
    baseUrl: "https://gateway.test",
    scannerSource: "projectA",
  }),
}));

vi.mock("../../src/hooks/useCorpEvents", () => ({
  useCorpEventsTicker: (ticker: string | null) => {
    calls.corp(ticker);
    return null;
  },
}));

vi.mock("../../src/hooks/useKqkd", () => ({
  useKqkdCalendar: (enabled: boolean) => {
    calls.earnings(enabled);

    return {
      data: null,
      error: null,
      isLoading: false,
    };
  },
}));

vi.mock("../../src/hooks/useTaSeries", async importOriginal => {
  const actual = await importOriginal<
    typeof import("../../src/hooks/useTaSeries")
  >();

  return {
    ...actual,
    useTaSeries: calls.taSeries,
  };
});

vi.mock("../../src/hooks/useElliottHistory", () => ({
  useElliottHistory: calls.elliott,
}));

vi.mock(
  "../../src/components/MainTabs/TaVnIndex/flowCenter/PressureViews",
  () => ({
    usePressure: calls.pressure,
  }),
);

vi.mock(
  "../../src/lib/cotuc/vn-trading-calendar",
  async importOriginal => {
    const actual = await importOriginal<
      typeof import("../../src/lib/cotuc/vn-trading-calendar")
    >();

    return {
      ...actual,
      fetchGatewayHolidays: calls.holidays,
    };
  },
);

const bars = pathBars([[750, 0.001, 0.015, 1]]);
const lastDate = bars[bars.length - 1].date;
const observedAt = closeTimestamp(lastDate);

function input(n = 750): TimeCenterInput {
  const selected = bars.slice(0, n);
  const date = selected[selected.length - 1]?.date ?? lastDate;

  return {
    ticker: "TEST",
    seriesTicker: "TEST",
    bars: selected,
    observedAt: closeTimestamp(date),
    priceBasis: "ADJUSTED_CUMULATIVE",
    replay: true,
    pointInTimePrices: true,
    exchangeHistory: [{
      from: "2015-01-01",
      exchange: "HOSE",
      knownAt: 0,
    }],
    calendar: {
      version: "fixture",
      from: "2015-01-01",
      to: "2030-12-31",
      holidays: new Set<string>(),
      knownAt: 0,
    },
  };
}

function props(
  overrides: Partial<TimeCenterProps> = {},
): TimeCenterProps {
  const fixture = input();

  return {
    active: true,
    ticker: "TEST",
    seriesTicker: "TEST",
    dailyBars: bars,
    priceBasis: "ADJUSTED_CUMULATIVE",
    now: observedAt,
    exchange: "HOSE",
    replayDate: lastDate,
    archive: {
      calendar: fixture.calendar,
      exchangeHistory: fixture.exchangeHistory,
      pointInTimePrices: true,
    },
    ...overrides,
  };
}

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <SWRConfig
      value={{
        provider: () => new Map(),
        revalidateOnFocus: false,
        shouldRetryOnError: false,
      }}
    >
      {children}
    </SWRConfig>
  );
}

function renderPanel(overrides: Partial<TimeCenterProps> = {}) {
  return render(
    <TimeCenterPanel {...props(overrides)} />,
    { wrapper: Wrapper },
  );
}

beforeEach(() => {
  vi.clearAllMocks();

  // Dùng nhánh dự phòng để chạy logic thật trong happy-dom.
  vi.stubGlobal("Worker", undefined);

  vi.spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockImplementation(() => null);

  calls.pressure.mockReturnValue({
    data: null,
    error: null,
    isLoading: false,
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("T-075 · Trung tâm Thời gian", () => {
  it("hiển thị đủ tám khối A–H và nhãn mô tả", async () => {
    renderPanel();

    await screen.findByTestId("time-block-a");

    for (const id of "abcdefgh") {
      expect(screen.getByTestId(`time-block-${id}`)).toBeTruthy();
    }

    expect(screen.getAllByText(DESCRIPTION).length)
      .toBeGreaterThan(0);

    expect(screen.getByRole("heading", {
      name: /Thời gian · TEST/i,
    })).toBeTruthy();

    const root = screen.getByTestId("time-center-panel");

    expect(root.querySelector('[data-quality="ok"]')).toBeTruthy();
    expect(root.querySelector('[data-quality="na"]')).toBeTruthy();
  });

  it("không có nút hoặc nội dung Backtest", async () => {
    renderPanel();

    await screen.findByTestId("time-block-h");

    const root = screen.getByTestId("time-center-panel");

    expect(root.textContent).not.toMatch(/backtest/i);

    expect(
      within(root).queryByRole("button", { name: /backtest/i }),
    ).toBeNull();

    expect(root.querySelector('[data-testid*="backtest"]')).toBeNull();
  });

  it("có trạng thái tải độc lập", () => {
    renderPanel({ loading: true });

    expect(screen.getByTestId("time-center-loading")).toBeTruthy();

    expect(
      screen.getByTestId("time-center-panel")
        .getAttribute("aria-busy"),
    ).toBe("true");

    expect(screen.queryByTestId("time-space-canvas")).toBeNull();
  });

  it("không có giá vẫn giữ giao diện và lý do thiếu dữ liệu", async () => {
    renderPanel({ dailyBars: [] });

    const empty = await screen.findByTestId("time-center-empty");

    expect(empty.textContent).toMatch(/Chưa có nến ngày hoàn tất/i);
    expect(screen.getByTestId("time-block-g")).toBeTruthy();
    expect(screen.getByTestId("time-space-empty")).toBeTruthy();
    expect(screen.queryByTestId("time-space-canvas")).toBeNull();

    const root = screen.getByTestId("time-center-panel");

    expect(root.textContent).not.toMatch(/\bNaN\b|Infinity|undefined/);
  });

  it("mã có ít lịch sử không tự sinh Stage hoặc chu kỳ", async () => {
    renderPanel({
      dailyBars: bars.slice(0, 10),
      replayDate: bars[9].date,
      now: closeTimestamp(bars[9].date),
    });

    const stage = await screen.findByTestId("time-block-c");
    const cycle = screen.getByTestId("time-block-d");

    expect(stage.querySelector('[data-quality="na"]')).toBeTruthy();
    expect(cycle.querySelector('[data-quality="na"]')).toBeTruthy();
    expect(cycle.textContent).not.toMatch(/NaN|Infinity/);
  });

  it("thể hiện lỗi chuỗi giá sai mã", async () => {
    renderPanel({ seriesTicker: "OTHER" });

    const alert = await screen.findByRole("alert");

    expect(alert.textContent).toMatch(/chưa khớp mã/i);
    expect(screen.queryByTestId("time-space-canvas")).toBeNull();
  });

  it("chuyển sang mã mới không giữ bảng cũ", async () => {
    const view = renderPanel();

    await screen.findByTestId("time-block-a");

    view.rerender(
      <TimeCenterPanel
        {...props({
          ticker: "NEW",
          seriesTicker: "NEW",
          dailyBars: [],
        })}
      />,
    );

    await screen.findByTestId("time-center-empty");

    expect(screen.queryByText("Thời gian · TEST")).toBeNull();
    expect(screen.getByText("Thời gian · NEW")).toBeTruthy();
  });

  it("dock ẩn không khởi động hook dữ liệu và worker", () => {
    const worker = vi.fn();
    vi.stubGlobal("Worker", worker);

    const { container } = renderPanel({ active: false });

    expect(container.textContent).toBe("");
    expect(worker).not.toHaveBeenCalled();
    expect(calls.corp).not.toHaveBeenCalled();
    expect(calls.earnings).not.toHaveBeenCalled();
    expect(calls.pressure).not.toHaveBeenCalled();
    expect(calls.holidays).not.toHaveBeenCalled();
    expect(calls.taSeries).not.toHaveBeenCalled();
    expect(calls.elliott).not.toHaveBeenCalled();
  });

  it("không gọi lại hook chuỗi TA và lịch sử Elliott", async () => {
    renderPanel();

    await screen.findByTestId("time-block-h");

    expect(calls.taSeries).not.toHaveBeenCalled();
    expect(calls.elliott).not.toHaveBeenCalled();
  });

  it("hồi phát khóa các nguồn sự kiện hiện tại", async () => {
    renderPanel({ flowPressure: true });

    await screen.findByTestId("time-block-f");

    expect(calls.corp.mock.calls.every(call => call[0] === null))
      .toBe(true);

    expect(calls.earnings.mock.calls.every(call => call[0] === false))
      .toBe(true);

    expect(calls.holidays).not.toHaveBeenCalled();
    expect(calls.pressure).not.toHaveBeenCalled();

    expect(
      screen.getByText(/Chưa có bản lưu sự kiện tại thời điểm hồi phát/i),
    ).toBeTruthy();
  });

  it("không đưa nến tương lai vào kết quả hồi phát", async () => {
    const date = bars[149].date;

    renderPanel({
      now: observedAt,
      replayDate: date,
    });

    await screen.findByTestId("time-block-a");

    const summary = screen.getByTestId("time-block-a");

    expect(summary.textContent).toContain(date);
    expect(summary.textContent).toContain("150 D");
    expect(summary.textContent).not.toContain(lastDate);
  });

  it("loại nến cuối đang được Gateway đánh dấu partial", async () => {
    renderPanel({
      provenance: {
        source: "fixture",
        asOf: bars[748].date,
        fetchedAt: null,
        isStale: false,
        fallbackReason: null,
        partialToday: true,
      },
    });

    const summary = await screen.findByTestId("time-block-a");

    expect(summary.textContent).toContain("749 D");
    expect(summary.textContent).toContain(bars[748].date);
    expect(bars[749]).not.toHaveProperty("partial");
  });

  it("cho phép mô phỏng ngày thanh toán", async () => {
    renderPanel();

    const session = await screen.findByTestId("time-block-g");

    const date = within(session).getByLabelText("Ngày mua giả định");

    expect(date.getAttribute("placeholder")).toBe("dd/mm/yyyy");
    expect((date as HTMLInputElement).type).toBe("text");

    // Ngày không tồn tại hoặc sai định dạng không tạo kết quả thanh toán.
    fireEvent.change(date, { target: { value: "31/02/2017" } });
    expect(date.getAttribute("aria-invalid")).toBe("true");
    expect(session.textContent).not.toContain("2017-11-16");

    fireEvent.change(date, {
      target: { value: "13/11/2017" },
    });

    await waitFor(() => {
      expect(session.textContent).toContain("T+3");
      expect(session.textContent).toContain("2017-11-16");
    });

    fireEvent.click(
      within(session).getByRole("button", { name: "Xóa ngày" }),
    );

    expect((date as HTMLInputElement).value).toBe("");
  });

  it("chỉ số không hiện điều khiển mua giả định", async () => {
    renderPanel({
      ticker: "VNINDEX",
      seriesTicker: "VNINDEX",
      isIndex: true,
      priceBasis: "INDEX_POINTS",
    });

    const session = await screen.findByTestId("time-block-g");

    expect(
      within(session).queryByLabelText("Ngày mua giả định"),
    ).toBeNull();

    expect(session.textContent).toMatch(/không áp dụng thanh toán/i);
  });
});

describe("T-075 · Bảng mô phỏng 3D", () => {
  it("có canvas mang tên truy cập và bảng số liệu tương đương", () => {
    const model = buildTimeCenter(input());

    render(<TimeSpace3D model={model} />);

    const canvas = screen.getByRole("img", {
      name: /Mô phỏng 3D TEST/i,
    });

    expect(canvas.getAttribute("tabindex")).toBe("0");
    expect(canvas.getAttribute("aria-describedby")).toBeTruthy();

    const table = screen.getByRole("table", {
      name: "Bảng số liệu mô phỏng 3D",
    });

    for (const frame of ["D", "W", "M"]) {
      expect(
        within(table).getByRole("rowheader", { name: frame }),
      ).toBeTruthy();
    }
  });

  it("vẫn đọc được số liệu nếu Canvas 2D không khả dụng", () => {
    render(<TimeSpace3D model={buildTimeCenter(input())} />);

    expect(screen.getByTestId("time-space-table")).toBeTruthy();
    expect(screen.getByText(/chưa hỗ trợ Canvas 2D/i)).toBeTruthy();
  });

  it("zoom và đặt lại được bằng bàn phím", () => {
    render(<TimeSpace3D model={buildTimeCenter(input())} />);

    const canvas = screen.getByTestId("time-space-canvas");
    const output = screen.getByTestId("time-space-zoom");

    expect(output.textContent).toBe("100%");

    fireEvent.keyDown(canvas, { key: "+" });
    expect(output.textContent).toBe("110%");

    fireEvent.keyDown(canvas, { key: "ArrowLeft" });
    fireEvent.keyDown(canvas, { key: "ArrowUp" });
    fireEvent.keyDown(canvas, { key: "Home" });

    expect(output.textContent).toBe("100%");
  });

  it("các nút zoom bị giới hạn và có thể đặt lại", () => {
    render(<TimeSpace3D model={buildTimeCenter(input())} />);

    const bigger = screen.getByRole("button", { name: "Phóng to" });
    const smaller = screen.getByRole("button", { name: "Thu nhỏ" });

    const output = screen.getByTestId("time-space-zoom");

    for (let i = 0; i < 30; i++) fireEvent.click(bigger);
    expect(output.textContent).toBe("240%");

    for (let i = 0; i < 40; i++) fireEvent.click(smaller);
    expect(output.textContent).toBe("60%");

    fireEvent.click(screen.getByRole("button", { name: "Đặt lại" }));

    expect(output.textContent).toBe("100%");
  });

  it("tôn trọng tùy chọn giảm chuyển động", () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({
      matches: true,
      media: "(prefers-reduced-motion: reduce)",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));

    render(<TimeSpace3D model={buildTimeCenter(input())} />);

    expect(
      screen.getByTestId("time-space-canvas")
        .getAttribute("data-reduced-motion"),
    ).toBe("true");
  });

  it.each([1, 10, 150, 750])(
    "hình học hữu hạn với %i nến",
    n => {
      const model = buildTimeCenter(input(n));
      const space = makeTimeSpace(model, 252);

      expect(space).not.toBeNull();

      for (const item of space!.scene.items) {
        const points = item.kind === "line" || item.kind === "poly"
          ? item.pts
          : [item.p];

        for (const point of points) {
          expect(Number.isFinite(point.x)).toBe(true);
          expect(Number.isFinite(point.y)).toBe(true);
          expect(Number.isFinite(point.z)).toBe(true);
        }
      }

      expect(space!.rows[0].values[0]).toBeCloseTo(100, 8);
    },
  );

  it("vẽ băng giai đoạn, dải nhịp và ngày quan sát", () => {
    const model = buildTimeCenter(input());
    const space = makeTimeSpace(model, 252)!;

    const polygons = space.scene.items.filter(item =>
      item.kind === "poly",
    );

    expect(polygons.length).toBeGreaterThan(0);

    expect(space.scene.items.some(item =>
      item.kind === "dot" && item.label === "R",
    )).toBe(true);
  });

  it("chuỗi giá dừng tại ngày có dữ liệu dù lịch có sự kiện tương lai", () => {
    const fixture = input();

    const model = buildTimeCenter({
      ...fixture,
      eventSnapshots: [{
        ticker: "TEST",
        knownAt: fixture.observedAt,
        archived: true,
        corporate: [{
          id: "event-1",
          t: "TEST",
          ex: "2017-11-24",
          record: "2017-11-27",
          pay: "2017-12-15",
          disclosed: "2017-11-10",
          changed: null,
        }],
        earnings: [],
      }],
    });

    const space = makeTimeSpace(model, 252)!;

    expect(space.events.length).toBeGreaterThan(0);

    expect(space.scene.items.some(item =>
      item.kind === "dot" &&
      item.id === "corp:event-1:GDKHQ",
    )).toBe(true);

    for (const row of space.rows) {
      expect(row.bars.every(bar => bar.date <= lastDate)).toBe(true);
    }
  });

  it("không sinh hình học khi không có nến", () => {
    const model = buildTimeCenter(input(0));

    expect(makeTimeSpace(model, 252)).toBeNull();

    render(<TimeSpace3D model={model} />);

    expect(screen.getByTestId("time-space-empty")).toBeTruthy();
  });
});
