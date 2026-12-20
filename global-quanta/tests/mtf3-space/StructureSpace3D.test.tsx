import { act } from "react";

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "./rtlShim";

import StructureSpace3D from "../../src/components/MainTabs/TaVnIndex/mtf3/StructureSpace3D";

import {
  buildMtf3SpaceScene,
  DEFAULT_ROT,
  DEFAULT_SPACE_OPTS,
  hitTestSpace,
  renderScene,
  type SpaceBar,
} from "../../src/lib/ta-command-center/chart/mtf3Space";

import {
  buildStructure3,
} from "../../src/lib/quant-core/mtf3/doc";

import type {
  Structure3Doc,
} from "../../src/hooks/useStructure3";

const WIDTH = 640;
const HEIGHT = 360;

const source: SpaceBar[] = Array.from(
  { length: 520 },
  (_, i) => {
    const close = 100 + i * 0.05 + 5 * Math.sin(i / 12);

    return {
      date: new Date(Date.UTC(2021, 0, 1 + i))
        .toISOString()
        .slice(0, 10),
      open: close,
      high: close + 1,
      low: close - 1,
      close,
      volume: 1000 + i,
    };
  },
);

function documentFor(bars: SpaceBar[]): Structure3Doc {
  return {
    ...buildStructure3(bars, { elliott: false }),
    symbol: "TST",
    priceBasis: "INDEX_POINTS",
    evidence: { label: "", note: "" },
  } as Structure3Doc;
}

const doc = documentFor(source);

const baseProps = {
  doc,
  dailyBars: source,
  dailyPriceBasis: "INDEX_POINTS" as const,
};

function vivoBars(): SpaceBar[] {
  const knots: [number, number][] = [
    [0, 65],
    [50, 100],
    [80, 69],
    [110, 99],
    [135, 82.17],
    [160, 98],
    [180, 90.16],
    [205, 97],
    [225, 94.09],
    [249, 96.8],
  ];

  return Array.from({ length: 250 }, (_, i) => {
    let k = 1;

    while (k < knots.length - 1 && knots[k][0] < i) {
      k++;
    }

    const [a, x] = knots[k - 1];
    const [b, y] = knots[k];
    const close = x + (y - x) * (i - a) / (b - a);

    return {
      date: new Date(Date.UTC(2020, 0, 1 + i))
        .toISOString()
        .slice(0, 10),
      open: close,
      high: close,
      low: close,
      close,
      volume: 100,
    };
  });
}

function makeContext() {
  return {
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    fill: vi.fn(),
    arc: vi.fn(),
    setLineDash: vi.fn(),
    fillText: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    measureText: vi.fn((text: string) => ({
      width: text.length * 6,
    })),
    textBaseline: "alphabetic",
    textAlign: "left",
    font: "",
    lineWidth: 1,
    fillStyle: "",
    strokeStyle: "",
  };
}

type MockContext = ReturnType<typeof makeContext>;

let context: MockContext;
let fetchMock: ReturnType<typeof vi.fn>;
let canvasAvailable: boolean;
let measuredWidth: number;
let measuredHeight: number;

const observers = new Set<ResizeObserverCallback>();

class TestResizeObserver {
  private readonly callback: ResizeObserverCallback;

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
  }

  observe() {
    observers.add(this.callback);
  }

  unobserve() {
    observers.delete(this.callback);
  }

  disconnect() {
    observers.delete(this.callback);
  }
}

function notifyResize() {
  act(() => {
    for (const callback of observers) {
      callback([], {} as ResizeObserver);
    }
  });
}

function motion(reduced: boolean) {
  vi.stubGlobal("matchMedia", vi.fn(() => ({
    matches: reduced,
    media: "(prefers-reduced-motion: reduce)",
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
    onchange: null,
  })));
}

function canvas() {
  return screen.getByTestId("m3s-canvas") as HTMLCanvasElement;
}

function button(name: string) {
  return screen.getByRole("button", { name });
}

function click(name: string) {
  fireEvent.click(button(name));
}

function key(value: string) {
  fireEvent.keyDown(canvas(), { key: value });
}

function pointer(
  node: HTMLCanvasElement,
  type: string,
  x: number,
  y: number,
  pointerType = "mouse",
) {
  const init = {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y,
    pointerId: 7,
    pointerType,
    isPrimary: true,
    button: 0,
    buttons: type === "pointerup" ? 0 : 1,
  };

  const event =
    typeof PointerEvent === "function"
      ? new PointerEvent(type, init)
      : new MouseEvent(type, init);

  if (!("pointerId" in event)) {
    Object.defineProperties(event, {
      pointerId: { value: 7 },
      pointerType: { value: pointerType },
      isPrimary: { value: true },
    });
  }

  act(() => {
    node.dispatchEvent(event);
  });
}

function wheel(
  node: HTMLCanvasElement,
  options: WheelEventInit = {},
) {
  const event = new WheelEvent("wheel", {
    bubbles: true,
    cancelable: true,
    deltaY: -100,
    ...options,
  });

  // happy-dom bỏ qua phím bổ trợ trong WheelEventInit (MouseEvent thì giữ): gán lại để mô phỏng trình duyệt thật.
  for (const key of ["shiftKey", "ctrlKey", "metaKey", "altKey"] as const) {
    Object.defineProperty(event, key, { value: Boolean(options[key]) });
  }

  act(() => {
    node.dispatchEvent(event);
  });

  return event;
}

function projectedDailyHit() {
  const view = buildMtf3SpaceScene(
    {
      ...baseProps,
      mode: "tunnel",
    },
    DEFAULT_SPACE_OPTS,
  );

  // Dùng chính bộ chiếu và bộ vẽ của repo.
  // Không giả lập hitTestSpace hay thay danh sách hit bằng hằng số.
  const hits = renderScene(
    makeContext() as unknown as CanvasRenderingContext2D,
    view.scene,
    DEFAULT_ROT,
    WIDTH,
    HEIGHT,
  );

  const found = hits.find(hit => {
    const target = hit.id ? view.hitTargets[hit.id] : undefined;

    return (
      target?.tf === "D" &&
      target.date === doc.asOf &&
      target.jumpable
    );
  });

  if (!found) {
    throw new Error("Fixture thiếu điểm đóng cửa ngày cuối");
  }

  const x = Math.round(found.x);
  const y = Math.round(found.y);

  const target = hitTestSpace(
    hits,
    view.hitTargets,
    x,
    y,
  );

  if (!target || target.date !== doc.asOf) {
    throw new Error("Điểm chiếu không khớp ngày oracle");
  }

  return { x, y, target };
}

function assertTable(caption: string) {
  const table = screen.getByRole("table", {
    name: caption,
  });

  expect(table.querySelector("caption")?.textContent)
    .toBe(caption);

  const headers = Array.from(
    table.querySelectorAll("thead th"),
  );

  expect(headers.length).toBeGreaterThan(0);

  for (const header of headers) {
    expect(header.getAttribute("scope")).toBe("col");
  }

  for (const header of table.querySelectorAll("tbody th")) {
    expect(header.getAttribute("scope")).toBe("row");
  }

  return table;
}

function assertDescriptiveText() {
  const root = screen.getByTestId("mtf3-space");
  const text = root.textContent ?? "";

  expect(text).not.toMatch(
    /(?:^|[^\p{L}])(?:MUA|BÁN|TÍN HIỆU)(?=$|[^\p{L}])/iu,
  );
}

beforeEach(() => {
  context = makeContext();
  canvasAvailable = true;
  measuredWidth = WIDTH;
  measuredHeight = HEIGHT;
  observers.clear();

  fetchMock = vi.fn(() => {
    throw new Error("Test mô phỏng không được gọi mạng");
  });

  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("ResizeObserver", TestResizeObserver);

  motion(false);

  vi.spyOn(
    HTMLCanvasElement.prototype,
    "getContext",
  ).mockImplementation(
    (() => canvasAvailable ? context : null) as unknown as
      HTMLCanvasElement["getContext"],
  );

  vi.spyOn(
    HTMLCanvasElement.prototype,
    "getBoundingClientRect",
  ).mockImplementation(() => ({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    width: measuredWidth,
    height: measuredHeight,
    right: measuredWidth,
    bottom: measuredHeight,
    toJSON: () => ({}),
  } as DOMRect));
});

afterEach(() => {
  cleanup();

  try {
    expect(fetchMock).not.toHaveBeenCalled();
    expect(observers.size).toBe(0);
  } finally {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});

describe("T-092 · Giao diện cấu trúc 3D", () => {
  it("mặc định có một canvas, đủ ba chế độ và đúng các lớp", () => {
    const { container } = render(
      <StructureSpace3D {...baseProps} />,
    );

    expect(container.querySelectorAll("canvas")).toHaveLength(1);

    const group = screen.getByRole("group", {
      name: "Chế độ mô phỏng 3D",
    });

    for (const label of [
      "Đường hầm D/W/M",
      "Phễu VCP",
      "Quỹ đạo chu kỳ",
    ]) {
      expect(
        within(group).getByRole("button", { name: label }),
      ).toBeTruthy();
    }

    expect(button("Đường hầm D/W/M").getAttribute("aria-pressed"))
      .toBe("true");

    expect(button("252 phiên").getAttribute("aria-pressed"))
      .toBe("true");

    expect(button("Chỉ số 100").getAttribute("aria-pressed"))
      .toBe("true");

    for (const label of [
      "D",
      "W",
      "M",
      "Dải MA",
      "GĐ S1–S4",
      "Nền · Pivot",
      "Dow",
    ]) {
      expect(button(label).getAttribute("aria-pressed")).toBe("true");
    }

    for (const label of ["S/R", "Sóng", "Elliott"]) {
      expect(button(label).getAttribute("aria-pressed")).toBe("false");
    }

    expect(context.clearRect).toHaveBeenCalled();
    expect(context.save).toHaveBeenCalled();
    expect(context.restore).toHaveBeenCalled();

    assertDescriptiveText();
  });

  it("đổi khung và lớp, giữ ít nhất một khung", () => {
    render(<StructureSpace3D {...baseProps} />);

    click("63 phiên");
    click("Lệch EMA50 (ATR)");
    click("S/R");
    click("Sóng");
    click("Elliott");

    expect(button("63 phiên").getAttribute("aria-pressed"))
      .toBe("true");

    expect(button("Lệch EMA50 (ATR)").getAttribute("aria-pressed"))
      .toBe("true");

    expect(button("S/R").getAttribute("aria-pressed"))
      .toBe("true");

    click("W");
    click("M");

    expect((button("D") as HTMLButtonElement).disabled).toBe(true);
    expect((button("W") as HTMLButtonElement).disabled).toBe(false);

    click("W");

    expect((button("D") as HTMLButtonElement).disabled).toBe(false);

    expect(screen.getByTestId("mtf3-space").textContent)
      .toContain("So EMA50/ATR cùng khung");
  });

  it("đổi ba chế độ và giữ lựa chọn riêng của từng chế độ", () => {
    const { container } = render(
      <StructureSpace3D {...baseProps} />,
    );

    click("126 phiên");
    click("Lệch EMA50 (ATR)");

    click("Phễu VCP");

    expect(screen.getByTestId("mtf3-space").dataset.mode)
      .toBe("vcp");

    expect(button("Vùng sách 10–35%").getAttribute("aria-pressed"))
      .toBe("true");

    click("Vùng sách 10–35%");
    click("Đánh dấu giảm mạnh / cầu lớn");
    click("W");

    expect(button("W").getAttribute("aria-pressed")).toBe("true");

    expect(button("Vùng sách 10–35%").getAttribute("aria-pressed"))
      .toBe("false");

    expect(screen.getByTestId("m3s-h3").textContent)
      .toBe("H3 ngoài mẫu −2,80% [−5,31%; −0,46%] · KHÔNG ĐẠT");

    assertTable("Phễu VCP W · các nhịp co");
    assertDescriptiveText();

    click("Quỹ đạo chu kỳ");

    expect(screen.getByTestId("mtf3-space").dataset.mode)
      .toBe("trajectory");

    expect(button("252 phiên").getAttribute("aria-pressed"))
      .toBe("true");

    expect(button("Lệch MA200 (ATR)").getAttribute("aria-pressed"))
      .toBe("true");

    click("500 phiên");
    click("Điểm TT");
    click("Dốc 5 tháng");

    expect(button("500 phiên").getAttribute("aria-pressed"))
      .toBe("true");

    expect(button("Điểm TT").getAttribute("aria-pressed"))
      .toBe("true");

    expect(button("Dốc 5 tháng").getAttribute("aria-pressed"))
      .toBe("true");

    expect(container.querySelectorAll("canvas")).toHaveLength(1);

    assertTable("Quỹ đạo chu kỳ · 12 phiên gần nhất");

    expect(screen.getByTestId("m3s-data").textContent)
      .toContain("#8 RS");

    assertDescriptiveText();

    click("Đường hầm D/W/M");

    expect(button("126 phiên").getAttribute("aria-pressed"))
      .toBe("true");

    expect(button("Lệch EMA50 (ATR)").getAttribute("aria-pressed"))
      .toBe("true");

    click("Phễu VCP");

    expect(button("W").getAttribute("aria-pressed")).toBe("true");

    expect(button("Vùng sách 10–35%").getAttribute("aria-pressed"))
      .toBe("false");
  });

  it("VCP hiển thị các nhịp co từ fixture VIVO của phần A", () => {
    const bars = vivoBars();

    render(
      <StructureSpace3D
        doc={documentFor(bars)}
        dailyBars={bars}
        dailyPriceBasis="INDEX_POINTS"
      />,
    );

    click("Phễu VCP");

    const table = assertTable("Phễu VCP D · các nhịp co");

    for (const name of ["T1", "T2", "T3", "T4"]) {
      expect(
        within(table).getByRole("rowheader", { name }),
      ).toBeTruthy();
    }

    expect(table.textContent).toContain("31%");
    expect(table.textContent).toContain("17%");
    expect(table.textContent).toContain("8%");
    expect(table.textContent).toContain("3%");

    expect(screen.getByTestId("m3s-data").textContent)
      .toContain("40W 31/3 4T");

    assertDescriptiveText();
  });

  it("huy hiệu nêu đúng hai phiên bản engine", () => {
    render(<StructureSpace3D {...baseProps} />);

    const badge = screen.getByTestId("m3s-validation");

    expect(badge.textContent)
      .toContain("MÔ TẢ · kiểm định MTF-v3 KHÔNG ĐẠT");

    expect(badge.getAttribute("title")).toContain("3.0.0-s6");
    expect(badge.getAttribute("title")).toContain("3.1.0-s6");
    expect(badge.getAttribute("tabindex")).toBe("0");

    const description = badge.getAttribute("aria-describedby");

    expect(description).toBeTruthy();
    expect(document.getElementById(description!)?.textContent)
      .toContain("chưa được kiểm định lại");
  });

  it("canvas có tên, hướng dẫn và liên kết đúng bảng tương đương", () => {
    render(<StructureSpace3D {...baseProps} />);

    const image = screen.getByRole("img", {
      name: /Mô phỏng 3D TST.*Đường hầm/,
    });

    expect(image.getAttribute("tabindex")).toBe("0");

    const ids = image.getAttribute("aria-describedby")!.split(/\s+/);

    expect(ids).toHaveLength(2);

    expect(document.getElementById(ids[0])?.tagName)
      .toBe("FIGCAPTION");

    const table = assertTable("Đường hầm · số liệu ba khung");

    expect(table.id).toBe(ids[1]);

    for (const name of ["D", "W", "M"]) {
      expect(
        within(table).getByRole("rowheader", { name }),
      ).toBeTruthy();
    }

    expect(document.querySelector(".m3s-data dl")).toBeTruthy();
    expect(document.querySelector(".m3s-legend i")).toBeTruthy();
  });

  it("mũi tên xoay thật, +/− thu phóng, Home và 0 đặt lại", () => {
    render(<StructureSpace3D {...baseProps} />);

    const node = canvas();
    const output = screen.getByTestId("m3s-zoom");

    expect(output.textContent).toBe("100%");

    key("ArrowLeft");

    expect(Number(node.dataset.yaw))
      .toBeCloseTo(DEFAULT_ROT.yaw - 0.1);

    key("ArrowUp");

    expect(Number(node.dataset.pitch))
      .toBeCloseTo(DEFAULT_ROT.pitch - 0.1);

    key("+");
    expect(output.textContent).toBe("110%");

    key("-");
    expect(output.textContent).toBe("100%");

    key("=");
    key("Home");

    expect(output.textContent).toBe("100%");
    expect(Number(node.dataset.yaw)).toBe(DEFAULT_ROT.yaw);
    expect(Number(node.dataset.pitch)).toBe(DEFAULT_ROT.pitch);

    key("ArrowRight");
    key("ArrowDown");
    key("+");
    key("0");

    expect(output.textContent).toBe("100%");
    expect(Number(node.dataset.yaw)).toBe(DEFAULT_ROT.yaw);
    expect(Number(node.dataset.pitch)).toBe(DEFAULT_ROT.pitch);

    act(() => node.focus());

    expect(document.activeElement).toBe(node);

    key("Escape");

    expect(document.activeElement).not.toBe(node);
  });

  it("giới hạn zoom trong khoảng 60–240%", () => {
    render(<StructureSpace3D {...baseProps} />);

    for (let i = 0; i < 18; i++) click("Phóng to");

    expect(screen.getByTestId("m3s-zoom").textContent).toBe("240%");
    expect((button("Phóng to") as HTMLButtonElement).disabled)
      .toBe(true);

    for (let i = 0; i < 24; i++) click("Thu nhỏ");

    expect(screen.getByTestId("m3s-zoom").textContent).toBe("60%");
    expect((button("Thu nhỏ") as HTMLButtonElement).disabled)
      .toBe(true);

    click("Đặt lại");

    expect(screen.getByTestId("m3s-zoom").textContent).toBe("100%");
  });

  it("wheel chỉ thu phóng khi focus hoặc giữ Shift", () => {
    render(<StructureSpace3D {...baseProps} />);

    const node = canvas();
    const output = screen.getByTestId("m3s-zoom");

    expect(wheel(node).defaultPrevented).toBe(false);
    expect(output.textContent).toBe("100%");

    expect(wheel(node, { shiftKey: true }).defaultPrevented)
      .toBe(true);

    expect(output.textContent).toBe("110%");

    act(() => node.focus());

    expect(wheel(node, { deltaY: 100 }).defaultPrevented)
      .toBe(true);

    expect(output.textContent).toBe("100%");

    expect(wheel(node, { ctrlKey: true }).defaultPrevented)
      .toBe(false);

    expect(output.textContent).toBe("100%");

    key("Escape");

    expect(wheel(node).defaultPrevented).toBe(false);
  });

  it("hover dùng điểm chiếu thật và nhấn chọn đúng ngày", () => {
    const jump = vi.fn();

    render(
      <StructureSpace3D {...baseProps} onJumpDate={jump} />,
    );

    const node = canvas();
    const { x, y, target } = projectedDailyHit();

    pointer(node, "pointermove", x, y);

    const tooltip = document.querySelector(".m3s-tooltip");

    expect(tooltip?.getAttribute("role")).toBe("tooltip");
    expect(tooltip?.textContent).toContain(target.title);
    expect(tooltip?.textContent).toContain("Đóng cửa");
    expect(jump).not.toHaveBeenCalled();

    pointer(node, "pointerdown", x, y);
    pointer(node, "pointerup", x, y);

    expect(jump).toHaveBeenCalledTimes(1);
    expect(jump).toHaveBeenCalledWith(doc.asOf);

    expect(document.querySelector(".m3s-selection")?.textContent)
      .toContain(doc.asOf);

    click("Bỏ chọn");

    expect(document.querySelector(".m3s-selection")?.textContent)
      .toBe("");
  });

  it("dịch 4px vẫn là nhấn, dịch 5px là kéo", () => {
    const jump = vi.fn();

    render(
      <StructureSpace3D {...baseProps} onJumpDate={jump} />,
    );

    const node = canvas();
    const { x, y } = projectedDailyHit();

    pointer(node, "pointerdown", x, y);
    pointer(node, "pointermove", x + 4, y);
    pointer(node, "pointerup", x + 4, y);

    expect(jump).toHaveBeenCalledTimes(1);
    expect(jump).toHaveBeenCalledWith(doc.asOf);

    jump.mockClear();

    pointer(node, "pointerdown", x, y);
    pointer(node, "pointermove", x + 5, y);
    pointer(node, "pointerup", x + 5, y);

    expect(jump).not.toHaveBeenCalled();

    expect(Number(node.dataset.yaw))
      .toBeCloseTo(DEFAULT_ROT.yaw + 5 * 0.008);
  });

  it("kéo xa rồi quay về điểm xuất phát không gọi nhảy ngày", () => {
    const jump = vi.fn();

    render(
      <StructureSpace3D {...baseProps} onJumpDate={jump} />,
    );

    const node = canvas();
    const { x, y } = projectedDailyHit();

    pointer(node, "pointerdown", x, y);
    pointer(node, "pointermove", x + 50, y + 20);
    pointer(node, "pointermove", x, y);
    pointer(node, "pointerup", x, y);

    expect(jump).not.toHaveBeenCalled();

    pointer(node, "pointerdown", x, y);
    pointer(node, "pointercancel", x, y);
    pointer(node, "pointerup", x, y);

    expect(jump).not.toHaveBeenCalled();
  });

  it("cảm ứng chọn được điểm và không tạo tooltip khi chỉ di chuyển", () => {
    const jump = vi.fn();

    render(
      <StructureSpace3D {...baseProps} onJumpDate={jump} />,
    );

    const node = canvas();
    const { x, y } = projectedDailyHit();

    pointer(node, "pointermove", x, y, "touch");

    expect(document.querySelector(".m3s-tooltip")).toBeNull();

    pointer(node, "pointerdown", x, y, "touch");
    pointer(node, "pointerup", x, y, "touch");

    expect(jump).toHaveBeenCalledWith(doc.asOf);
  });

  it("reduced-motion giảm độ nhạy kéo còn 0,7", () => {
    motion(true);

    render(<StructureSpace3D {...baseProps} />);

    const node = canvas();

    expect(node.dataset.reducedMotion).toBe("true");

    pointer(node, "pointerdown", 100, 100);
    pointer(node, "pointermove", 150, 120);
    pointer(node, "pointerup", 150, 120);

    expect(Number(node.dataset.yaw))
      .toBeCloseTo(DEFAULT_ROT.yaw + 50 * 0.008 * 0.7);

    expect(Number(node.dataset.pitch))
      .toBeCloseTo(DEFAULT_ROT.pitch + 20 * 0.006 * 0.7);
  });

  it("ResizeObserver làm tròn CSS px và không vẽ lại khi kích thước nguyên không đổi", () => {
    render(<StructureSpace3D {...baseProps} />);

    measuredWidth = 719.7;
    measuredHeight = 359.8;

    notifyResize();

    expect(context.clearRect)
      .toHaveBeenLastCalledWith(0, 0, 720, 360);

    const count = context.clearRect.mock.calls.length;

    measuredWidth = 720.2;
    measuredHeight = 360.2;

    notifyResize();

    expect(context.clearRect).toHaveBeenCalledTimes(count);
  });

  it("không đăng ký vòng requestAnimationFrame thường trực", () => {
    const raf = vi.fn(() => 1);

    vi.stubGlobal("requestAnimationFrame", raf);
    vi.stubGlobal("cancelAnimationFrame", vi.fn());

    render(<StructureSpace3D {...baseProps} />);

    key("ArrowLeft");
    click("Phóng to");
    click("Đặt lại");

    expect(raf).not.toHaveBeenCalled();
    expect(context.clearRect).toHaveBeenCalled();
  });

  it("thiếu dailyBars dùng snapshot và vô hiệu hóa trục ATR", () => {
    render(<StructureSpace3D doc={doc} />);

    expect(screen.getByTestId("m3s-degraded").textContent)
      .toContain("Chưa có chuỗi ngày cùng cơ sở giá");

    expect(
      (button("Lệch EMA50 (ATR)") as HTMLButtonElement).disabled,
    ).toBe(true);

    expect(screen.getByTestId("m3s-data").textContent)
      .toContain("Giá tài liệu");

    assertTable("Đường hầm · số liệu ba khung");

    click("Phễu VCP");

    expect(screen.getByTestId("m3s-degraded").textContent)
      .toContain("phác khung");

    expect(
      (button("Đánh dấu giảm mạnh / cầu lớn") as HTMLButtonElement)
        .disabled,
    ).toBe(true);

    assertTable("Phễu VCP D · các nhịp co");

    click("Quỹ đạo chu kỳ");

    expect(screen.getByTestId("m3s-degraded").textContent)
      .toContain("dailyBars");

    expect(screen.getByTestId("m3s-empty").textContent)
      .toContain("200 phiên");

    expect(screen.queryByTestId("m3s-canvas")).toBeNull();

    click("Xem Đường hầm D/W/M");

    expect(screen.getByTestId("m3s-canvas")).toBeTruthy();

    assertDescriptiveText();
  });

  it("lệch cơ sở giá không trộn nến với snapshot", () => {
    render(
      <StructureSpace3D
        {...baseProps}
        dailyPriceBasis="ADJUSTED_CUMULATIVE"
      />,
    );

    expect(screen.getByTestId("m3s-degraded").textContent)
      .toContain("Lệch cơ sở giá");

    click("Quỹ đạo chu kỳ");

    expect(screen.getByTestId("m3s-empty")).toBeTruthy();
    expect(screen.queryByTestId("m3s-canvas")).toBeNull();
  });

  it("mảng rỗng không tự phục hồi snapshot", () => {
    render(
      <StructureSpace3D
        {...baseProps}
        dailyBars={[]}
      />,
    );

    expect(screen.getByTestId("m3s-empty").textContent)
      .toContain("Chưa đủ nến ngày");

    expect(screen.queryByTestId("m3s-canvas")).toBeNull();

    assertTable("Đường hầm · số liệu ba khung");
  });

  it("getContext null vẫn đọc được bảng ở cả ba chế độ", () => {
    canvasAvailable = false;

    render(<StructureSpace3D {...baseProps} />);

    expect(screen.getByTestId("mtf3-space").textContent)
      .toContain("chưa hỗ trợ Canvas 2D");

    expect(canvas().dataset.available).toBe("false");

    assertTable("Đường hầm · số liệu ba khung");

    click("Phễu VCP");
    assertTable("Phễu VCP D · các nhịp co");

    click("Quỹ đạo chu kỳ");
    assertTable("Quỹ đạo chu kỳ · 12 phiên gần nhất");

    expect(screen.getByTestId("m3s-data").textContent)
      .toContain("Trend Template");

    assertDescriptiveText();
  });

  it("lỗi getContext không làm mất bảng", () => {
    vi.mocked(HTMLCanvasElement.prototype.getContext)
      .mockImplementation(() => {
        throw new Error("Canvas unavailable");
      });

    render(<StructureSpace3D {...baseProps} />);

    expect(screen.getByTestId("mtf3-space").textContent)
      .toContain("không thể vẽ cảnh");

    assertTable("Đường hầm · số liệu ba khung");
  });

  it("nến trùng ngày hiển thị lỗi dữ liệu và không vẽ cảnh", () => {
    render(
      <StructureSpace3D
        {...baseProps}
        dailyBars={[...source, source[source.length - 1]]}
      />,
    );

    expect(screen.getByRole("alert").textContent)
      .toContain("không trùng ngày");

    expect(screen.queryByTestId("m3s-canvas")).toBeNull();
  });

  it("đánh dấu nến trực tiếp trên bản sao, giữ nguyên nguồn", () => {
    const last = source[source.length - 1];
    const previous = source[source.length - 2];

    render(
      <StructureSpace3D
        {...baseProps}
        dailyLastPartial
      />,
    );

    expect(last.partial).toBeUndefined();

    expect(screen.getByTestId("mtf3-space").textContent)
      .toContain("Đã bỏ nến ngày chưa đóng");

    expect(screen.getByTestId("m3s-data").textContent)
      .toContain(previous.date);
  });

  it("phát lại loại ngày tương lai và tắt Elliott", () => {
    const replayDate = source[350].date;

    render(
      <StructureSpace3D
        {...baseProps}
        replayDate={replayDate}
      />,
    );

    expect((button("Elliott") as HTMLButtonElement).disabled)
      .toBe(true);

    expect(screen.getByTestId("m3s-data").textContent)
      .toContain(replayDate);

    click("Quỹ đạo chu kỳ");

    const table = assertTable("Quỹ đạo chu kỳ · 12 phiên gần nhất");

    const dates = Array.from(
      table.querySelectorAll("tbody th[scope='row']"),
      header => header.textContent ?? "",
    );

    expect(dates).toHaveLength(12);
    expect(dates.every(date => date <= replayDate)).toBe(true);
    expect(dates[dates.length - 1]).toBe(replayDate);
    expect(dates).not.toContain(doc.asOf);

    assertDescriptiveText();
  });

  it("thiếu lịch sử MA200 và dốc 5 tháng có lý do riêng", () => {
    const short = source.slice(0, 180);

    const { rerender } = render(
      <StructureSpace3D
        {...baseProps}
        doc={documentFor(short)}
        dailyBars={short}
      />,
    );

    click("Quỹ đạo chu kỳ");

    expect(screen.getByTestId("m3s-empty").textContent)
      .toContain("Chưa đủ 200 phiên");

    const middle = source.slice(0, 250);

    rerender(
      <StructureSpace3D
        {...baseProps}
        doc={documentFor(middle)}
        dailyBars={middle}
      />,
    );

    expect(screen.getByTestId("mtf3-space").textContent)
      .toContain("Biên độ tạm tính");

    click("Dốc 5 tháng");

    expect(screen.getByTestId("m3s-empty").textContent)
      .toContain("300 phiên");

    click("Dốc 1 tháng");

    expect(screen.getByTestId("m3s-canvas")).toBeTruthy();
  });
});
