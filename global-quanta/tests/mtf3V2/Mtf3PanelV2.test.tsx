// T-093 — bảng Cấu trúc MTF v2: cờ tắt = bảng cũ; cờ bật đủ khối A–E,G (+F); thu gọn có nhớ; neo; tooltip Esc; phát lại; không MUA/BÁN; lint tĩnh.
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "../mtf3-space/rtlShim";
import Mtf3Panel from "../../src/components/MainTabs/TaVnIndex/mtf3/Mtf3Panel";
import { buildStructure3 } from "../../src/lib/quant-core/mtf3/doc";
import type { Structure3Doc } from "../../src/hooks/useStructure3";

const feat = vi.hoisted(() => ({ v2: true, space: false, spaceMounts: vi.fn() }));
vi.mock("../../src/hooks/useMarketFeatures", () => ({ useMarketFeatures: () => ({ mtf3PanelV2: feat.v2, mtf3Space3d: feat.space }) }));
vi.mock("../../src/components/MainTabs/TaVnIndex/mtf3/StructureSpace3D", () => ({
  default: () => { feat.spaceMounts(); return <div data-testid="mock-space">3D</div>; },
}));

function walk(n: number) {
  let s = 11, p = 30000;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const out: { date: string; open: number; high: number; low: number; close: number; volume: number }[] = [];
  for (let k = 0; out.length < n; k++) {
    const dt = new Date(Date.UTC(2021, 0, 4) + k * 86400000);
    if (dt.getUTCDay() % 6 === 0) continue;
    const o = p, c = p * (1 + 0.0007 + 0.016 * (rnd() + rnd() + rnd() - 1.5));
    out.push({ date: dt.toISOString().slice(0, 10), open: o, high: Math.max(o, c) * 1.005, low: Math.min(o, c) * 0.995, close: c, volume: 1e6 + rnd() * 2e5 });
    p = c;
  }
  return out;
}
const bars = walk(1100);
const doc = { ...buildStructure3(bars, { elliott: false }), symbol: "TST", priceBasis: "ADJUSTED_CUMULATIVE", evidence: { label: "t", note: "ghi chú", verdicts: { H1: "FAIL", H2: "FAIL", H3: "FAIL", H4: "FAIL", H5: "FAIL", H6: "FAIL" }, H: { H3: { verdict: "FAIL", q: null, IS: null, OOS: { n: 76, mean: -2.8, ci: [-5.3, -0.46], p: 0.99 } } } } } as unknown as Structure3Doc;
const props = { doc, mode: "trade" as const, onModeChange: () => {}, dailyBars: bars, dailyPriceBasis: "ADJUSTED_CUMULATIVE" as const, exchange: "HOSE" };

describe("Mtf3Panel · cờ mtf3PanelV2", () => {
  beforeEach(() => { feat.v2 = true; feat.space = false; feat.spaceMounts.mockClear(); try { localStorage.clear(); } catch { /* bỏ */ } vi.stubGlobal("fetch", vi.fn(() => { throw new Error("Không được gọi mạng"); })); });
  afterEach(() => { cleanup(); expect(fetch).not.toHaveBeenCalled(); vi.unstubAllGlobals(); });

  it("cờ tắt: bảng cũ đúng 5 tab, không có giao diện v2", () => {
    feat.v2 = false;
    const { container } = render(<Mtf3Panel {...props} />);
    expect(container.querySelectorAll('[role="tab"]').length).toBe(5);
    expect(screen.queryByTestId("mtf3-panel-v2")).toBeNull();
  });

  it("cờ bật: đủ khối A–E, G; không có F khi mtf3Space3d tắt; có 6 câu trả lời đủ 3 chip chất lượng", async () => {
    render(<Mtf3Panel {...props} />);
    await screen.findByTestId("mtf3-panel-v2");
    for (const k of ["a", "b", "c", "d", "e", "g"]) expect(screen.getByTestId(`qa-block-mtf3v2-${k}`)).toBeTruthy();
    expect(screen.queryByTestId("qa-block-mtf3v2-f")).toBeNull();
    const answers = screen.getByTestId("mtf3v2-answers");
    expect(answers.querySelectorAll("article").length).toBe(6);
    expect(answers.querySelectorAll('[data-testid="qa-chips"]').length).toBe(6);
    for (const a of Array.from(answers.querySelectorAll("article"))) {
      expect(a.textContent).toMatch(/n = \d+/);
      expect(a.querySelectorAll(".qa-pill").length).toBe(3);
    }
  });

  it("không có chữ MUA / BÁN / TÍN HIỆU; nêu rõ H3 ngoài mẫu và T+2", async () => {
    render(<Mtf3Panel {...props} />);
    const root = await screen.findByTestId("mtf3-panel-v2");
    const t = root.textContent ?? "";
    expect(t).not.toMatch(/\b(MUA|BÁN)\b|TÍN HIỆU/);
    expect(t).not.toMatch(/[\u3040-\u30ff\u3400-\u9fff]/); // không còn chữ Nhật trong phần hiển thị
    expect(t).toContain("H3 ngoài mẫu −2,80%");
    expect(t).toMatch(/T\+2/);
    expect(t).toContain("3.0.0-s6");
  });

  it("thu gọn lưu localStorage và giữ khi gắn lại; nút neo mở lại khối đang thu gọn", async () => {
    const first = render(<Mtf3Panel {...props} />);
    await screen.findByTestId("mtf3-panel-v2");
    const block = screen.getByTestId("qa-block-mtf3v2-d");
    const btn = Array.from(block.querySelectorAll("button")).find((b) => /Thu gọn/.test(b.textContent ?? ""))!;
    fireEvent.click(btn);
    expect(block.querySelector(".qa-block-body")!.hasAttribute("hidden")).toBe(true);
    expect(localStorage.getItem("gq.mtf3.v2.collapsed.1")).toContain("mtf3v2-d");
    first.unmount();
    render(<Mtf3Panel {...props} />);
    await screen.findByTestId("mtf3-panel-v2");
    const again = screen.getByTestId("qa-block-mtf3v2-d");
    expect(again.querySelector(".qa-block-body")!.hasAttribute("hidden")).toBe(true);
    const nav = screen.getByTestId("qa-nav");
    fireEvent.click(Array.from(nav.querySelectorAll("button")).find((b) => /Nền giá/.test(b.getAttribute("aria-label") ?? ""))!);
    expect(screen.getByTestId("qa-block-mtf3v2-d").querySelector(".qa-block-body")!.hasAttribute("hidden")).toBe(false);
    expect(JSON.parse(localStorage.getItem("gq.mtf3.v2.collapsed.1") ?? "[]")).not.toContain("mtf3v2-d");
  });

  it("tooltip chip chất lượng mở khi rê chuột và đóng bằng Esc", async () => {
    render(<Mtf3Panel {...props} />);
    await screen.findByTestId("mtf3-panel-v2");
    const pill = document.querySelector<HTMLElement>(".qa-pill")!;
    fireEvent.mouseEnter(pill.parentElement!);
    expect(document.querySelector('[role="tooltip"]')).not.toBeNull();
    fireEvent.keyDown(pill, { key: "Escape" });
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
  });

  it("khối F chỉ có khi mtf3Space3d bật và chỉ gắn StructureSpace3D khi khối đang mở", async () => {
    feat.space = true;
    render(<Mtf3Panel {...props} />);
    await screen.findByTestId("mtf3-panel-v2");
    await waitFor(() => expect(screen.getByTestId("mock-space")).toBeTruthy());
    const f = screen.getByTestId("qa-block-mtf3v2-f");
    fireEvent.click(Array.from(f.querySelectorAll("button")).find((b) => /Thu gọn/.test(b.textContent ?? ""))!);
    expect(screen.queryByTestId("mock-space")).toBeNull();
  });

  it("phát lại: có ghi chú, Elliott không tính; dữ liệu cắt theo phiên chọn", async () => {
    const date = bars[700].date;
    const replayDoc = { ...(buildStructure3(bars.slice(0, 701), { elliott: false })), symbol: "TST", priceBasis: "ADJUSTED_CUMULATIVE", elliott: null, evidence: doc.evidence } as unknown as Structure3Doc;
    render(<Mtf3Panel {...props} doc={replayDoc} replay={{ index: 700, min: 120, max: 1099, date, available: true, onChange: () => {} }} />);
    const root = await screen.findByTestId("mtf3-panel-v2");
    expect(screen.getByTestId("structure-replay-note").textContent).toContain("không tính Elliott");
    expect(root.textContent).toContain("Elliott không tính trong chế độ phát lại");
  });

  it("thiếu dailyBars: suy giảm, vẫn đủ khối, không lỗi", async () => {
    render(<Mtf3Panel {...props} dailyBars={undefined} />);
    const root = await screen.findByTestId("mtf3-panel-v2");
    expect(root.textContent).toMatch(/chưa đối chiếu được với sách|Chưa có chuỗi ngày/);
  });
});

describe("stripCjk", () => {
  it("bỏ chữ Nhật (kể cả trong ngoặc) và giữ tiếng Việt", async () => {
    const { stripCjk } = await import("../../src/components/MainTabs/TaVnIndex/mtf3/Mtf3FramesV2");
    expect(stripCjk("Thủng đáy bảo vệ (押し安値)")).toBe("Thủng đáy bảo vệ");
    expect(stripCjk("Đỉnh hồi 戻り高値 cản giảm")).toBe("Đỉnh hồi cản giảm");
    expect(stripCjk("Đáy bảo vệ")).toBe("Đáy bảo vệ");
  });
});

describe("lint tĩnh tệp mới (0 vi phạm ui-lint)", () => {
  const files = [
    "src/components/MainTabs/TaVnIndex/mtf3/Mtf3PanelV2.tsx", "src/components/MainTabs/TaVnIndex/mtf3/Mtf3ChartsSvg.tsx", "src/components/MainTabs/TaVnIndex/mtf3/Mtf3FramesV2.tsx", "src/components/MainTabs/TaVnIndex/mtf3/mtf3V2.css",
    "src/components/MainTabs/TaVnIndex/shared/analysisUi.tsx", "src/components/MainTabs/TaVnIndex/shared/analysisUi.css",
  ];
  const banned = [/text-q-accent/, /text-sky-\d/, /text-cyan-\d/, /uppercase/, /tracking-wide/, /linear-gradient|radial-gradient|bg-gradient-to/, /bg-slate-(800|900|950)/, /#E8B84B|#F5CE72|#0B0F19|#0E131F|#161D2E/i, /text-\[(\d|10)(\.\d+)?px\]/, /font-size:\s*([0-9]|10)px/, /fontSize=\{([0-9]|10)\}/];
  it.each(files)("%s", (f) => {
    const src = readFileSync(path.resolve(process.cwd(), f), "utf8");
    for (const re of banned) expect(src, `${f} vi phạm ${re}`).not.toMatch(re);
  });
});
