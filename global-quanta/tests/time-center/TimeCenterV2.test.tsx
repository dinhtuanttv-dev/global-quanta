
import { act } from "react";

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { SWRConfig } from "swr";

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "./rtlShim";

import {
  buildTimeCenter,
  closeTimestamp,
  type CalendarSnapshot,
  type InputBar,
  type SourceSnapshot,
  type TimeCenterInput,
  type TimeCenterModel,
} from "../../src/lib/time-center";

import TimeCenterPanel from "../../src/components/MainTabs/TaVnIndex/timeCenter/TimeCenterPanel";

import TimeSpace3D from "../../src/components/MainTabs/TaVnIndex/timeCenter/TimeSpace3D";

import {
  calendarRanges,
  closedBarsKey,
  loadTimeCalendar,
  type TimeCenterProps,
} from "../../src/components/MainTabs/TaVnIndex/timeCenter/useTimeCenter";

import {
  histogramBins,
} from "../../src/components/MainTabs/TaVnIndex/timeCenter/DurationCharts";

import {
  monthMatrix,
} from "../../src/components/MainTabs/TaVnIndex/timeCenter/SeasonHeatmap";

const mocks = vi.hoisted(() => ({
  gateway: false,
  elliott: vi.fn(),
  corp: vi.fn(),
  earnings: vi.fn(),
  pressure: vi.fn(),
  holidays: vi.fn(),
  taSeries: vi.fn(),
}));

vi.mock("../../src/config/marketGateway", () => ({
  getMarketGateway: () => ({
    enabled: mocks.gateway,
    baseUrl: "https://gateway.test",
    scannerSource: "projectA",
  }),
}));

vi.mock("../../src/hooks/useElliottHistory", () => ({
  useElliottHistory: mocks.elliott,
}));

vi.mock("../../src/hooks/useCorpEvents", () => ({
  useCorpEventsTicker: mocks.corp,
}));

vi.mock("../../src/hooks/useKqkd", () => ({
  useKqkdCalendar: mocks.earnings,
}));

vi.mock("../../src/hooks/useTaSeries", async importOriginal => {
  const actual = await importOriginal<
    typeof import("../../src/hooks/useTaSeries")
  >();

  return {
    ...actual,
    useTaSeries: mocks.taSeries,
  };
});

vi.mock(
  "../../src/components/MainTabs/TaVnIndex/flowCenter/PressureViews",
  () => ({
    usePressure: mocks.pressure,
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
      fetchGatewayHolidays: mocks.holidays,
    };
  },
);

function makeBars(n: number): InputBar[] {
  const result: InputBar[] = [];

  for (let offset = 0; result.length < n; offset++) {
    const date = new Date(Date.UTC(2009, 0, 2 + offset));

    if (date.getUTCDay() % 6 === 0) continue;

    const i = result.length;

    const close = 100 +
      7 * Math.sin(i * 0.17) +
      3 * Math.cos(i * 0.061) +
      i * 0.003;

    result.push({
      date: date.toISOString().slice(0, 10),
      open: close,
      high: close + 0.8,
      low: close - 0.8,
      close,
      volume: 1000 + i,
    });
  }

  return result;
}

const full = makeBars(3481);
const recent = full.slice(-750);

const last = recent[recent.length - 1].date;
const observedAt = closeTimestamp(last);

const inside = recent[recent.length - 20].date;
const outside = full[10].date;
const conflictDate = recent[recent.length - 15].date;

const calendar: CalendarSnapshot = {
  from: "2009-01-01",
  to: "2030-12-31",
  holidays: new Set<string>(),
  version: "test-calendar",
  knownAt: 0,
};

function corporateSnapshot(
  ticker: string,
): SourceSnapshot {
  const row = {
    t: ticker,
    ex: null,
    record: null,
    pay: null,
    disclosed: null,
    changed: null,
  };

  return {
    source: "corporate",
    ticker,
    archived: true,
    knownAt: observedAt - 86_400_000,

    rows: [
      {
        ...row,
        id: "meeting-1",
        meeting: inside,
        label: "ĐHĐCĐ thường niên",
        type: "MEETING",
        cat: "AGM",
        check: { level: "CONFIRMED_2" },
      },

      {
        ...row,
        id: "old-1",
        ex: outside,
        label: "Cổ tức tiền mặt",
        type: "CASH",
        cat: "DIVIDEND",
      },

      {
        ...row,
        id: "conflict-1",
        ex: conflictDate,
        label: "Quyền có ngày mâu thuẫn",
        type: "CASH",
        cat: "DIVIDEND",
        check: { level: "CONFLICT" },
      },
    ],
  };
}

// Archive dùng chung giữa các lần render để tham chiếu mảng ổn định (hook khoá job theo tham chiếu của archive).
let archiveCache: TimeCenterProps["archive"] | undefined;

function fixture(
  overrides: Partial<TimeCenterProps> = {},
): TimeCenterProps {
  return {
    active: true,
    v2: true,
    ticker: "HPG",
    seriesTicker: "HPG",
    dailyBars: recent,
    priceBasis: "ADJUSTED_CUMULATIVE",
    now: observedAt,
    exchange: "HOSE",
    replayDate: last,

    archive: (archiveCache ??= {
      calendar,
      pointInTimePrices: true,

      exchangeHistory: [{
        from: "2009-01-01",
        knownAt: 0,
        exchange: "HOSE",
      }],

      longDaily: full,

      longProvenance: {
        ticker: "HPG",
        tf: "D",
        pointInTime: true,
      },

      benchmarkDaily: recent,

      benchmarkProvenance: {
        ticker: "VNINDEX",
      },

      sourceSnapshots: [corporateSnapshot("HPG")],
    }),

    ...overrides,
  };
}

function inputOf(props: TimeCenterProps): TimeCenterInput {
  return {
    ticker: props.ticker,
    seriesTicker: props.seriesTicker,
    bars: props.dailyBars,
    priceBasis: props.priceBasis ?? "",
    observedAt: props.replayDate
      ? closeTimestamp(props.replayDate)
      : props.now,

    replay: props.replayDate != null,
    v2: props.v2,

    ...props.archive,
  };
}

function mount(overrides: Partial<TimeCenterProps> = {}) {
  const provider = new Map();

  const ui = (props: TimeCenterProps) => (
    <SWRConfig
      value={{
        provider: () => provider,
        revalidateOnFocus: false,
        shouldRetryOnError: false,
      }}
    >
      <TimeCenterPanel {...props} />
    </SWRConfig>
  );

  const result = render(ui(fixture(overrides)));

  return {
    ...result,

    update: (props: Partial<TimeCenterProps>) => {
      result.rerender(ui(fixture(props)));
    },
  };
}

/**
 * Worker giả chạy phép tính mô tả thật.
 * Bootstrap và BH có test logic riêng của Phần A.
 * Không mất thời gian lấy mẫu trong từng test DOM.
 */
class TestWorker {
  static instances: TestWorker[] = [];
  static auto = true;

  request?: TimeCenterInput;
  terminated = false;

  onmessage: ((event: MessageEvent<TimeCenterModel | null>) => void) | null =
    null;

  onerror: ((event: ErrorEvent) => void) | null = null;
  onmessageerror: (() => void) | null = null;

  constructor() {
    TestWorker.instances.push(this);
  }

  postMessage(input: TimeCenterInput) {
    this.request = input;

    if (TestWorker.auto) {
      queueMicrotask(() => {
        if (!this.terminated) this.reply();
      });
    }
  }

  reply() {
    if (!this.request) throw new Error("Thiếu job");

    this.onmessage?.({
      data: buildTimeCenter(this.request),
    } as MessageEvent<TimeCenterModel>);
  }

  terminate() {
    this.terminated = true;
  }
}

beforeEach(() => {
  vi.clearAllMocks();

  mocks.gateway = false;

  TestWorker.instances = [];
  TestWorker.auto = true;

  vi.stubGlobal("Worker", TestWorker);

  vi.spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockImplementation(() => null);

  mocks.elliott.mockReturnValue({
    enabled: false,
    data: null,
    error: undefined,
    isLoading: false,
  });

  mocks.corp.mockReturnValue(null);

  mocks.earnings.mockReturnValue({
    data: null,
    error: null,
    isLoading: false,
  });

  mocks.pressure.mockReturnValue({
    data: null,
    error: null,
    isLoading: false,
  });

  mocks.holidays.mockImplementation(
    async (_base: string, from: string, to: string) => ({
      from,
      to,
      holidays: new Set<string>(),
    }),
  );

  localStorage.removeItem("gq.time-center.v2.collapsed.1");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();

  localStorage.removeItem("gq.time-center.v2.collapsed.1");
});

describe("T-077 · Tương thích v1", () => {
  it("v2=false và không truyền cờ tạo cùng DOM", async () => {
    const first = mount({ v2: false });

    await screen.findByTestId("time-block-h");

    const normalize = (html: string) =>
      html
        .replace(/:r[0-9a-z]+:/gi, ":id:")
        .replace(/_r_[0-9a-z]+_/gi, "_id_");

    const before = normalize(
      screen.getByTestId("time-center-panel").innerHTML,
    );

    expect(screen.queryByTestId("time-v2-nav")).toBeNull();
    expect(mocks.elliott).not.toHaveBeenCalled();

    first.update({ v2: undefined });

    await screen.findByTestId("time-block-h");

    const after = normalize(
      screen.getByTestId("time-center-panel").innerHTML,
    );

    expect(after).toBe(before);
    expect(mocks.elliott).not.toHaveBeenCalled();

    expect(TestWorker.instances[0].request?.v2).toBeUndefined();
    expect(TestWorker.instances[0].request?.longDaily).toBeUndefined();
  });

  it("dock ẩn không tạo worker và không gọi hook nguồn", () => {
    mount({ active: false, v2: true });

    expect(screen.queryByTestId("time-center-panel")).toBeNull();

    expect(TestWorker.instances).toHaveLength(0);
    expect(mocks.elliott).not.toHaveBeenCalled();
    expect(mocks.corp).not.toHaveBeenCalled();
    expect(mocks.earnings).not.toHaveBeenCalled();
    expect(mocks.holidays).not.toHaveBeenCalled();
    expect(mocks.taSeries).not.toHaveBeenCalled();
    expect(mocks.pressure).not.toHaveBeenCalled();
  });
});

describe("T-077 · Bố cục v2", () => {
  it("có đủ A–H, nhãn mô tả, lịch sử và các thẻ mới", async () => {
    mount();

    await screen.findByTestId("time-block-h");

    const root = screen.getByTestId("time-center-panel");

    expect(root.dataset.timeVersion).toBe("2");

    for (const id of "abcdefgh") {
      expect(screen.getByTestId(`time-block-${id}`)).toBeTruthy();
    }

    expect(screen.getByTestId("time-v2-nav")).toBeTruthy();
    expect(screen.getByTestId("time-v2-benchmark")).toBeTruthy();
    expect(screen.getByTestId("time-v2-drawdown")).toBeTruthy();
    expect(screen.getByTestId("time-v2-heatmap")).toBeTruthy();
    expect(screen.getByTestId("time-v2-stage-history")).toBeTruthy();

    expect(root.textContent).toContain("Mô tả, chưa kiểm định");
    expect(root.textContent).toContain("Câu trả lời");
    expect(root.textContent).toContain("So với VN-Index");
    expect(root.textContent).toContain("Thời lượng dưới đỉnh");
    expect(root.textContent).toContain("Độ trễ xác nhận");
    expect(root.textContent).toContain("MTF3-W");
    expect(root.textContent).toContain("/220");

    expect(root.textContent).toContain(
      "Khoảng tin cậy chứa 0 = chưa có ý nghĩa thống kê",
    );

    expect(root.textContent).not.toMatch(/NaN|Infinity|undefined/);

    const nav = screen.getByTestId("time-v2-nav");

    expect(nav.querySelectorAll("a")).toHaveLength(8);
  });

  it("mỗi câu có n và đúng ba chiều chất lượng", async () => {
    mount();

    const block = await screen.findByTestId("time-block-a");

    const cards = block.querySelectorAll<HTMLElement>("[data-answer]");

    expect(cards.length).toBeGreaterThan(0);
    expect(cards.length).toBeLessThanOrEqual(6);

    for (const card of cards) {
      const chips = card.querySelectorAll<HTMLElement>("[data-axis]");

      expect(chips).toHaveLength(3);

      expect([...chips].map(chip => chip.dataset.axis)).toEqual([
        "data",
        "sample",
        "validation",
      ]);

      expect(card.querySelector(".tv2-count")?.textContent).toMatch(/n=\d+/);

      for (const chip of chips) {
        expect(["ok", "partial", "na"]).toContain(chip.dataset.quality);
        expect(chip.title.length).toBeGreaterThan(8);

        const target = chip.getAttribute("aria-describedby");

        expect(target).toBeTruthy();
        expect(document.getElementById(target!)).toBeTruthy();
      }

      expect(chips[2].textContent).toContain("Mô tả");
    }
  });

  it("mở và đóng căn cứ bằng nút", async () => {
    mount();

    const root = await screen.findByTestId("time-block-a");
    const card = root.querySelector<HTMLElement>("[data-answer]")!;

    const button = within(card).getByRole("button", {
      name: "Xem căn cứ",
    });

    expect(button.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(button);

    const region = document.getElementById(
      button.getAttribute("aria-controls")!,
    )!;

    expect(region.hidden).toBe(false);
    expect(region.textContent!.length).toBeGreaterThan(20);

    fireEvent.click(button);

    expect(region.hidden).toBe(true);
  });

  it("ghi nhớ trạng thái thu gọn và mở lại từ thanh neo", async () => {
    mount();

    await screen.findByTestId("time-v2-nav");

    const button = screen.getByRole("button", {
      name: "Thu gọn E. Mùa vụ",
    });

    fireEvent.click(button);

    expect(button.getAttribute("aria-expanded")).toBe("false");

    expect(
      JSON.parse(localStorage.getItem("gq.time-center.v2.collapsed.1")!),
    ).toContain("E");

    const nav = screen.getByTestId("time-v2-nav");
    const link = nav.querySelector<HTMLElement>('a[aria-label="E. Mùa vụ"]')!;

    fireEvent.click(link);

    expect(button.getAttribute("aria-expanded")).toBe("true");
  });

  it("localStorage bị chặn vẫn hiển thị bảng", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });

    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });

    mount();

    expect(await screen.findByTestId("time-block-h")).toBeTruthy();
  });

  it("thiếu mẫu ghi rõ số lượng cần thêm", async () => {
    const small = recent.slice(-25);

    mount({
      dailyBars: small,
      archive: {
        calendar,
        pointInTimePrices: true,
      },
    });

    const block = await screen.findByTestId("time-block-e");

    expect(block.textContent).toMatch(/Cần thêm \d+ mẫu/);
    expect(screen.queryByTestId("time-v2-heatmap")).toBeNull();

    const stage = screen.getByTestId("time-block-c");

    expect(stage.textContent).toContain("220");
    expect(stage.textContent).toContain("Còn thiếu");
  });
});

describe("T-077 · Lịch sự kiện", () => {
  it("một nguồn doanh nghiệp vẫn hiện khi thiếu KQKD", async () => {
    mount();

    const block = await screen.findByTestId("time-block-f");

    expect(block.textContent).toContain("ĐHĐCĐ thường niên");
    expect(block.textContent).toContain("Chưa có bản dữ liệu");
    expect(block.textContent).toContain("Loại quyền");
    expect(block.textContent).toContain("CASH");
  });

  it("Tới nến chỉ hiện cho ngày thực nằm trong chuỗi", async () => {
    const onJump = vi.fn();

    mount({ onJump });

    const block = await screen.findByTestId("time-block-f");

    const buttons = block.querySelectorAll<HTMLButtonElement>(
      'button[aria-label^="Tới nến"]',
    );

    expect(buttons).toHaveLength(1);
    expect(buttons[0].getAttribute("aria-label")).toContain(inside);

    fireEvent.click(buttons[0]);

    expect(onJump).toHaveBeenCalledTimes(1);
    expect(onJump).toHaveBeenCalledWith(inside);

    expect(block.querySelector(
      `button[aria-label^="Tới nến ${outside}"]`,
    )).toBeNull();

    expect(block.querySelector(
      `button[aria-label^="Tới nến ${conflictDate}"]`,
    )).toBeNull();
  });

  it("ẩn nút khi khung chart không có nến tương ứng", async () => {
    mount({
      onJump: vi.fn(),
      canJump: () => false,
    });

    const block = await screen.findByTestId("time-block-f");

    expect(block.querySelector('button[aria-label^="Tới nến"]')).toBeNull();
  });

  it("tạo Blob ICS đúng tên, nội dung và thu hồi URL", async () => {
    const create = vi.fn(() => "blob:time-test");
    const revoke = vi.fn();

    const OriginalURL = globalThis.URL;

    class DownloadURL extends OriginalURL {
      static createObjectURL = create;
      static revokeObjectURL = revoke;
    }

    vi.stubGlobal("URL", DownloadURL);

    let fileName = "";
    let href = "";

    const click = vi.spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        fileName = this.download;
        href = this.href;
      });

    mount();

    const block = await screen.findByTestId("time-block-f");

    const meeting = block.querySelector<HTMLElement>(
      '[data-event-kind="MEETING"]',
    )!;

    fireEvent.click(
      within(meeting).getByRole("button", { name: "Xuất lịch (.ics)" }),
    );

    expect(click).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledTimes(1);
    expect(fileName).toBe("HPG-lich-su-kien.ics");
    expect(href).toContain("blob:time-test");

    const blob = (create.mock.calls[0] as unknown as [Blob])[0];

    expect(blob.type).toContain("text/calendar");

    const text = await blob.text();

    expect(text).toContain("BEGIN:VCALENDAR");
    expect(text).toContain("BEGIN:VEVENT");
    expect(text).toContain(`DTSTART;VALUE=DATE:${inside.replace(/-/g, "")}`);
    expect(text).toContain("END:VCALENDAR");
    expect(text).not.toContain("conflict-1");

    await waitFor(() => {
      expect(revoke).toHaveBeenCalledWith("blob:time-test");
    }, 2500);

    expect(document.querySelector('a[download$=".ics"]')).toBeNull();
  });

  it("mốc xung đột có cảnh báo và không xuất được", async () => {
    mount();

    const block = await screen.findByTestId("time-block-f");

    const conflict = block.querySelector<HTMLElement>(
      '[data-conflict="true"]',
    )!;

    expect(conflict.textContent).toContain("mâu thuẫn");

    const button = within(conflict).getByRole("button", {
      name: "Xuất lịch (.ics)",
    }) as HTMLButtonElement;

    expect(button.disabled).toBe(true);
  });

  it("khoảng đang diễn ra dùng số phiên tới cuối khoảng", async () => {
    const tomorrow = new Date(
      Date.parse(`${last}T00:00:00Z`) + 5 * 86_400_000,
    ).toISOString().slice(0, 10);

    const source: SourceSnapshot = {
      ticker: "HPG",
      source: "corporate",
      knownAt: observedAt - 1000,
      archived: true,

      rows: [{
        id: "meeting-live",
        t: "HPG",
        ex: null,
        pay: null,
        record: null,
        disclosed: null,
        changed: null,
        meeting: inside,
        end: tomorrow,
        label: "Họp trong khoảng",
      }],
    };

    mount({
      archive: {
        calendar,
        sourceSnapshots: [source],
      },
    });

    const block = await screen.findByTestId("time-block-f");

    expect(block.textContent).toMatch(
      /Đang trong khoảng, còn \d+ phiên đến cuối/,
    );

    expect(block.textContent).not.toMatch(/còn -\d+ phiên/i);
  });
});

describe("T-077 · Không gian 3D", () => {
  it("đổi cả ba chế độ và đọc được bảng số liệu", () => {
    const model = buildTimeCenter(inputOf(fixture()));

    render(<TimeSpace3D model={model} />);

    const root = screen.getByTestId("time-v2-space");

    const swings = within(root).getByRole("button", {
      name: "Nhịp cùng pha",
    });

    fireEvent.click(swings);

    expect(swings.getAttribute("aria-pressed")).toBe("true");

    expect(
      within(root).getByRole("table", {
        name: "Nhịp cùng pha theo tuổi nến",
      }),
    ).toBeTruthy();

    const projection = screen.getByTestId("time-v2-projection");

    fireEvent.keyDown(projection, { key: "ArrowRight" });
    fireEvent.keyDown(projection, { key: "+" });
    fireEvent.keyDown(projection, { key: "Home" });

    const season = within(root).getByRole("button", {
      name: "Tháng × năm",
    });

    fireEvent.click(season);

    expect(season.getAttribute("aria-pressed")).toBe("true");

    expect(
      within(root).getByRole("table", {
        name: "Số liệu mặt mùa vụ tháng × năm",
      }),
    ).toBeTruthy();

    fireEvent.click(
      within(root).getByRole("button", { name: "Giá D/W/M" }),
    );

    expect(screen.getByTestId("time-space-table")).toBeTruthy();
  });

  it("không mở mặt mùa vụ khi nguồn dài bị từ chối", () => {
    const model = buildTimeCenter({
      ...inputOf(fixture()),
      longDaily: [],
    });

    render(<TimeSpace3D model={model} />);

    const button = screen.getByRole("button", {
      name: "Tháng × năm",
    }) as HTMLButtonElement;

    expect(button.disabled).toBe(true);
  });

  it("ma trận giữ nguyên quan sát thiếu và giá trị 0", () => {
    const matrix = monthMatrix([
      { block: 2020, g: 0, x: 0 },
      { block: 2020, g: 2, x: -0.15 },
      { block: 2021, g: 0, x: 0.1 },
    ]);

    expect(matrix.years).toEqual([2020, 2021]);
    expect(matrix.rows[0][0]).toBe(0);
    expect(matrix.rows[0][1]).toBeNull();
    expect(matrix.rows[0][2]).toBe(-0.15);
    expect(matrix.maxAbs).toBe(0.15);
  });

  it("tổng số ô hợp lệ bằng số tháng của engine", () => {
    const model = buildTimeCenter(inputOf(fixture()));
    const season = model.v2!.season;
    const matrix = monthMatrix(season.observations);

    const count = matrix.rows.flat().filter(value => value !== null).length;

    expect(count).toBe(season.completedMonths.value);

    expect(count).toBe(
      season.months.reduce((total, bucket) =>
        total + (bucket.n.value ?? 0), 0),
    );
  });

  it("histogram không đưa nhịp đang chạy vào mẫu", () => {
    const bins = histogramBins([2, 2, 4, 8, 16], 60);

    expect(bins.reduce((sum, bin) => sum + bin.count, 0)).toBe(5);
    expect(bins[bins.length - 1].to).toBeGreaterThanOrEqual(60);
  });
});

describe("T-077 · Worker, khóa nội dung và nguồn", () => {
  it("đổi mã hủy worker cũ và loại kết quả trả muộn", async () => {
    TestWorker.auto = false;

    const view = mount();

    expect(TestWorker.instances).toHaveLength(1);

    const old = TestWorker.instances[0];

    view.update({
      ticker: "FPT",
      seriesTicker: "FPT",
      archive: {
        calendar,
        pointInTimePrices: true,
      },
    });

    expect(old.terminated).toBe(true);

    const next = TestWorker.instances[TestWorker.instances.length - 1];

    expect(next.request?.ticker).toBe("FPT");

    await act(async () => {
      old.reply();
    });

    expect(screen.queryByTestId("time-block-a")).toBeNull();

    await act(async () => {
      next.reply();
    });

    const block = await screen.findByTestId("time-block-a");

    expect(block.textContent).toContain("FPT");
    expect(block.textContent).not.toContain("HPG");
  });

  it("tham chiếu mảng mới và đồng hồ cùng phía giờ đóng không tạo worker mới", async () => {
    const view = mount();

    await screen.findByTestId("time-block-h");
    await new Promise(resolve => setTimeout(resolve, 300)); // chờ lịch / nguồn tải xong rồi mới đếm worker

    const count = TestWorker.instances.length;

    view.update({
      dailyBars: recent.map(bar => ({ ...bar })),
      now: observedAt + 60_000,
    });

    await screen.findByTestId("time-block-h");

    expect(TestWorker.instances).toHaveLength(count);
  });

  it("thay đổi OHLCV giữa chuỗi phải tạo worker mới", async () => {
    const view = mount();

    await screen.findByTestId("time-block-h");

    const count = TestWorker.instances.length;

    const changed = recent.map((bar, index) =>
      index === 120 ? { ...bar, volume: bar.volume + 5 } : bar,
    );

    view.update({ dailyBars: changed });

    await waitFor(() => {
      expect(TestWorker.instances.length).toBeGreaterThan(count);
    });
  });

  it("nến đang chạy không đổi khóa, qua giờ đóng đổi khóa", () => {
    const before = observedAt - 60_000;

    const modified = recent.map((bar, index) =>
      index === recent.length - 1
        ? { ...bar, volume: bar.volume + 500 }
        : bar,
    );

    expect(closedBarsKey(recent, before))
      .toBe(closedBarsKey(modified, before));

    expect(closedBarsKey(recent, observedAt))
      .not.toBe(closedBarsKey(modified, observedAt));
  });

  it("đóng dock khi đang tính phải terminate worker", () => {
    TestWorker.auto = false;

    const view = mount();

    const worker = TestWorker.instances[0];

    view.update({ active: false });

    expect(worker.terminated).toBe(true);
    expect(screen.queryByTestId("time-center-panel")).toBeNull();
  });

  it("nguồn dài và VNINDEX đi vào worker, không fetch lại TA", async () => {
    mount();

    await screen.findByTestId("time-block-a");

    const request = TestWorker.instances[0].request!;

    expect(request.v2).toBe(true);
    expect(request.longDaily).toHaveLength(full.length);
    expect(request.benchmarkDaily).toHaveLength(recent.length);
    expect(request.benchmarkProvenance?.ticker).toBe("VNINDEX");

    expect(mocks.taSeries).not.toHaveBeenCalled();
  });

  it("hồi phát không gọi nguồn lịch sử trực tiếp", async () => {
    mocks.gateway = true;

    mount();

    await screen.findByTestId("time-block-a");

    expect(
      mocks.elliott.mock.calls.every(call => call[0] === null),
    ).toBe(true);

    expect(mocks.holidays).not.toHaveBeenCalled();

    expect(
      mocks.corp.mock.calls.every(call => call[0] === null),
    ).toBe(true);

    expect(
      mocks.earnings.mock.calls.every(call => call[0] === false),
    ).toBe(true);
  });

  it("v2 trực tiếp chỉ đăng ký Elliott D đúng mã", async () => {
    mocks.gateway = true;

    mocks.elliott.mockReturnValue({
      enabled: true,
      data: {
        symbol: "HPG",
        tf: "D",
        stale: false,
        bars: full,
        asOf: last,
      },
      isLoading: false,
      error: undefined,
    });

    mount({
      replayDate: null,
      archive: undefined,
      now: Date.now(),
      benchmarkBars: recent,
    });

    await waitFor(() => {
      expect(TestWorker.instances.length).toBeGreaterThan(0);
    });

    expect(mocks.elliott).toHaveBeenCalledWith("HPG", "D");

    expect(
      mocks.elliott.mock.calls.every(call => call[1] === "D"),
    ).toBe(true);

    expect(mocks.taSeries).not.toHaveBeenCalled();

    const request = TestWorker.instances[
      TestWorker.instances.length - 1
    ].request!;

    expect(request.longDaily).toHaveLength(full.length);
    expect(request.benchmarkDaily).toHaveLength(recent.length);

    expect(request.calendar?.from).toBe("2009-01-01");
  });

  it("đã có Elliott D hợp lệ thì không đăng ký tải lại", async () => {
    mocks.gateway = true;

    mount({
      replayDate: null,
      archive: undefined,
      now: Date.now(),

      history: {
        symbol: "HPG",
        tf: "D",
        asOf: last,
        fetchedAt: new Date().toISOString(),
        stale: false,
        sources: [],
        gaps: [],
        closeOnlyUntil: null,
        total: full.length,
        bars: [...full],
      },
    });

    await waitFor(() => {
      expect(TestWorker.instances.length).toBeGreaterThan(0);
    });

    expect(
      mocks.elliott.mock.calls.every(call => call[0] === null),
    ).toBe(true);
  });

  it("chặn lịch sử dài của mã cũ", async () => {
    mocks.gateway = true;

    mocks.elliott.mockReturnValue({
      enabled: true,
      data: {
        symbol: "FPT",
        tf: "D",
        stale: false,
        bars: full,
      },
      isLoading: false,
    });

    mount({
      replayDate: null,
      archive: undefined,
      now: Date.now(),
    });

    await waitFor(() => {
      expect(TestWorker.instances.length).toBeGreaterThan(0);
    });

    expect(TestWorker.instances[0].request?.longDaily).toBeUndefined();
  });

  it("v2 thiếu worker báo lỗi và không chạy phân tích dài trên UI", async () => {
    vi.stubGlobal("Worker", undefined);

    mount();

    const alert = await screen.findByRole("alert");

    expect(alert.textContent).toContain("bộ tính nền");
  });
});

describe("T-077 · Độ phủ lịch nghỉ", () => {
  it("chia thành các khoảng liên tục tối đa sáu năm", () => {
    expect(calendarRanges(2013, 2027)).toEqual([
      { from: "2022-01-01", to: "2027-12-31" },
      { from: "2016-01-01", to: "2021-12-31" },
      { from: "2013-01-01", to: "2015-12-31" },
    ]);
  });

  it("ghép đủ ngày nghỉ ở cả ba đoạn", async () => {
    mocks.holidays.mockImplementation(
      async (_base: string, from: string, to: string) => ({
        from,
        to,
        holidays: new Set([from]),
      }),
    );

    const result = await loadTimeCalendar(
      "https://gateway.test",
      2013,
      2027,
    );

    expect(mocks.holidays).toHaveBeenCalledTimes(3);
    expect(result.from).toBe("2013-01-01");
    expect(result.to).toBe("2027-12-31");
    expect(result.holidays.size).toBe(3);
  });

  it("mất đoạn giữa không công bố độ phủ giả", async () => {
    mocks.holidays.mockImplementation(
      async (_base: string, from: string, to: string) =>
        from === "2016-01-01"
          ? null
          : { from, to, holidays: new Set<string>() },
    );

    const result = await loadTimeCalendar(
      "https://gateway.test",
      2013,
      2027,
    );

    expect(result.from).toBe("2022-01-01");
    expect(result.to).toBe("2027-12-31");
  });

  it("mất đoạn gần nhất trả lỗi để dùng lịch quy tắc", async () => {
    mocks.holidays.mockResolvedValue(null);

    await expect(
      loadTimeCalendar("https://gateway.test", 2013, 2027),
    ).rejects.toThrow("Chưa nhận được lịch giao dịch Gateway");
  });
});
