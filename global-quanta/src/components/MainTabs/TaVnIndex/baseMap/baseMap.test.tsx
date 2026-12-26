// Giao diện "Nền giá": nút lớp, bảng kết quả, bảng ở dock (dựng tĩnh) và phần thuần của useBaseMap (tham số, phát lại).
import { act } from "react";
import { createRoot } from "react-dom/client";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DEFAULT_BM_PARAMS, bmConfigFrom, cleanBmParams, computeBaseMaps } from "../../../../hooks/useBaseMap";
import mrna from "../../../../lib/quant-core/base-map/__fixtures__/MRNA.json";
import { BM_LAYERS, DEFAULT_BM_LAYERS } from "../../../../lib/ta-command-center/chart/baseMapScene";
import type { KqkdEarnings } from "../../../../lib/kqkd-base-map/earningsFromKqkd";
import type { OhlcvBar } from "../../../../lib/ta-command-center/types";
import { stackUnderLegend } from "./BaseMapEarnings";
import BaseMapEarnings from "./BaseMapEarnings";
import BaseMapLayerChips from "./BaseMapLayerChips";
import BaseMapPanel, { countStartsMidway, readoutsOf } from "./BaseMapPanel";
import { bmAlertDraft } from "./bmAlerts";

const bars: OhlcvBar[] = (mrna.bars as [string, number, number, number, number, number][]).filter((b) => b[0] <= "2026-12-18").map(([date, open, high, low, close, volume]) => ({ date, open, high, low, close, volume }));
const docs = computeBaseMaps({ dailyBars: bars, enabled: true, lastClosed: true, weekClosed: true, priceBasis: "ADJUSTED_CUMULATIVE" }).docs!;
const noop = () => {};
const earnings: KqkdEarnings = { measure: "eps", latest: "Q3/2026", hasEstimate: false, notes: [], epsLabel: "EPS (đ)", salesLabel: "Doanh thu (tỷ)", salesDivisor: 1e9, rows: [
  { period: "2025", kind: "year", eps: 5200, epsPrev: 4900, sales: 7e13, salesPrev: 6.2e13 },
  ...[1, 2, 3].map((q) => ({ period: `Q${q}/2026`, kind: "quarter" as const, eps: 1300 + q * 100, epsPrev: 1200, sales: 1.8e13, salesPrev: 1.6e13 })),
] };

describe("useBaseMap — phần thuần", () => {
  it("tắt lớp hoặc chưa có nến: không tính", () => {
    expect(computeBaseMaps({ dailyBars: bars, enabled: false })).toEqual({ docs: null, error: null });
    expect(computeBaseMaps({ dailyBars: [], enabled: true })).toEqual({ docs: null, error: null });
  });
  it("phát lại: giống hệt khi chỉ đưa nến tới ngày đó (không nhìn trước)", () => {
    const i = 560, a = computeBaseMaps({ dailyBars: bars, enabled: true, replayIndex: i, priceBasis: "X" }).docs!, b = computeBaseMaps({ dailyBars: bars.slice(0, i + 1), enabled: true, lastClosed: true, weekClosed: a.W.lastClosed, priceBasis: "X" }).docs!;
    expect(a.D.asOf).toBe(bars[i].date);
    expect(a).toEqual(b);
  });
  it("tham số: hỏng về mặc định, ngoài khoảng thì kẹp, hai mốc xếp lại; mặc định cho đúng kết quả gốc", () => {
    expect(cleanBmParams(null)).toEqual({ ...DEFAULT_BM_PARAMS });
    expect(cleanBmParams({ stopAtrK: 99, minWeeks: 4.6, hvRatio: "x", target1: 50, target2: 25 })).toEqual({ ...DEFAULT_BM_PARAMS, stopAtrK: 3, minWeeks: 5, target1: 25, target2: 50 });
    expect(computeBaseMaps({ dailyBars: bars, enabled: true, lastClosed: true, weekClosed: true, priceBasis: "ADJUSTED_CUMULATIVE", config: bmConfigFrom({ ...DEFAULT_BM_PARAMS }) }).docs).toEqual(docs);
  });
  it("giai đoạn ngoài sai độ dài: trả lỗi thay vì làm hỏng biểu đồ", () => {
    const r = computeBaseMaps({ dailyBars: bars, enabled: true, stages: { D: ["S1"] } });
    expect(r.docs).toBeNull();
    expect(r.error).toContain("stages");
  });
});

describe("BaseMapLayerChips", () => {
  it("mỗi lớp một nút, aria-pressed đúng trạng thái", () => {
    const h = renderToStaticMarkup(<BaseMapLayerChips layers={DEFAULT_BM_LAYERS} timeframe="M" onToggle={noop} />);
    for (const l of BM_LAYERS) expect(h).toContain(`data-bm-layer="${l.key}"`);
    expect(h.match(/aria-pressed="false"/g)!.length).toBe(2);
    expect(h).toContain("Không vẽ ở khung đang xem");
  });
});

describe("BaseMapEarnings", () => {
  it("đủ bảng; nguồn không có dự báo thì nói rõ", () => {
    const h = renderToStaticMarkup(<BaseMapEarnings earnings={earnings} doc={docs.D} defaultOpen />);
    for (const t of ["Kết quả · Q3/2026", "5.200", "70.000", "17 → 25 → 33%", "tăng tốc hai quý liền", "ATR 8,3%", "Chưa có dự báo"]) expect(h).toContain(t);
  });
  it("thu gọn, đang tải, lỗi", () => {
    expect(renderToStaticMarkup(<BaseMapEarnings earnings={earnings} doc={null} defaultOpen={false} />)).toContain('aria-expanded="false"');
    expect(renderToStaticMarkup(<BaseMapEarnings earnings={null} doc={null} loading defaultOpen />)).toContain("Đang tải");
    expect(renderToStaticMarkup(<BaseMapEarnings earnings={null} doc={null} error="x" defaultOpen />)).toContain("Không tải được");
  });
});

describe("BaseMapPanel", () => {
  const props = { symbol: "MRNA", docs, layers: DEFAULT_BM_LAYERS, onToggleLayer: noop, params: { ...DEFAULT_BM_PARAMS }, onParamsChange: noop, earnings };
  it("8 mục đọc, danh sách nền, tham số, nhãn chưa kiểm định; không có lời khuyên mua bán", () => {
    const h = renderToStaticMarkup(<BaseMapPanel {...props} timeframe="D" />);
    expect(h.match(/data-bm-readout=/g)!.length).toBe(8);
    expect(h.match(/data-bm-param=/g)!.length).toBe(9);
    for (const t of ["MÔ TẢ · chưa kiểm định", "Nền 3 · 5 tuần · 32%", "229,32", "Về mặc định", "Giá mở cửa lệch hơn"]) expect(h).toContain(t);
    expect(h).not.toMatch(/nên mua|nên bán|điểm mua|mua ngay|bán ngay/i);
  });
  it("bật cùng Cấu trúc MTF: giải thích nhãn nào thuộc lớp nào; đứng riêng thì không có dòng đó", () => {
    expect(renderToStaticMarkup(<BaseMapPanel {...props} timeframe="D" besideStructure />)).toContain("vạch màu ở đáy khung giá và mũi tên CH, BOS thuộc Cấu trúc MTF");
    expect(renderToStaticMarkup(<BaseMapPanel {...props} timeframe="D" />)).not.toContain('data-testid="bm-beside"');
  });
  it("mục đọc khớp tài liệu", () => {
    const r = readoutsOf(docs.D, docs.D, null);
    expect(r.map((x) => x.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(r[5].note).toContain("−4,8%");
    expect(r[7].value).toBe("282,5 / 29,06");
    expect(r[6].value).toBe("Chưa có");
  });
  it("khung Tuần dùng tài liệu Tuần và hiện ghi chú khung; chưa có nến thì báo", () => {
    expect(renderToStaticMarkup(<BaseMapPanel {...props} timeframe="W" />)).toContain("MA 30 tuần");
    expect(renderToStaticMarkup(<BaseMapPanel {...props} docs={null} timeframe="D" />)).toContain("Chưa có nến ngày");
    expect(renderToStaticMarkup(<BaseMapPanel {...props} docs={null} error="hỏng" timeframe="D" />)).toContain('role="alert"');
  });
});

describe("Nền giá · sửa sau đợt rà ngược từ ảnh", () => {
  const props = { symbol: "MRNA", docs, layers: DEFAULT_BM_LAYERS, onToggleLayer: noop, params: { ...DEFAULT_BM_PARAMS }, onParamsChange: noop, timeframe: "D" as const };
  it("bảng kết quả như ảnh: dòng tăng tốc quý, ATR% × TB50, ô cuối ghi TB50, tỷ một số lẻ", () => {
    const h = renderToStaticMarkup(<BaseMapEarnings earnings={{ ...earnings, rows: [{ period: "2024", kind: "year", eps: -9.28, epsPrev: -12.33, sales: 3.236e9, salesPrev: 6.848e9 }, ...earnings.rows] }} doc={docs.D} defaultOpen />);
    for (const t of ["Tăng tốc quý", "ATR% × TB50", "TB50 +5%", "+0,6×", ">3,2<", "+25%", "−53%"]) expect(h).toContain(t);
  });
  it("Enter trong ô tham số: đổi giá trị mà không mất tiêu điểm; tham số đổi từ ngoài thì ô đổi theo", async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const host = document.body.appendChild(document.createElement("div")), root = createRoot(host);
    let params = { ...DEFAULT_BM_PARAMS };
    const draw = () => act(async () => { root.render(<BaseMapPanel {...props} params={params} onParamsChange={(p) => { params = p; }} />); });
    await draw();
    const el = host.querySelector<HTMLInputElement>('[data-bm-param="stopAtrK"]')!;
    el.focus(); el.value = "1.5";
    await act(async () => { el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
    expect(params.stopAtrK).toBe(1.5);
    await draw();
    expect(document.activeElement).toBe(el);
    params = { ...DEFAULT_BM_PARAMS };
    await draw();
    expect(el.value).toBe("0.5");
    act(() => root.unmount()); host.remove();
  });
  it("cảnh báo: hai mức cố định theo giá đóng cửa; không gắn khi phiên chưa đóng, chưa đăng nhập hoặc đã gắn", () => {
    expect(bmAlertDraft(docs.D, "pivot")?.condition).toEqual({ type: "level", price: 280.8, side: "above", close: true });
    expect(bmAlertDraft(docs.D, "stop")?.condition).toEqual({ type: "level", price: 229.32, side: "below", close: true });
    expect(bmAlertDraft({ ...docs.D, lastClosed: false }, "stop")).toBeNull();
    expect(bmAlertDraft({ ...docs.D, current: { ...docs.D.current!, suspect: true } }, "pivot")).toBeNull();
    const add = vi.fn(), off = (h: string) => (h.match(/data-bm-alert="[a-z]+"[^>]*disabled=""/g) ?? []).length;
    expect(off(renderToStaticMarkup(<BaseMapPanel {...props} alerts={{ note: null, active: () => false, add }} />))).toBe(0);
    expect(off(renderToStaticMarkup(<BaseMapPanel {...props} alerts={{ note: "Cần đăng nhập", active: () => false, add }} />))).toBe(2);
    expect(renderToStaticMarkup(<BaseMapPanel {...props} alerts={{ note: null, active: () => true, add }} />)).toContain("đã gắn");
    expect(renderToStaticMarkup(<BaseMapPanel {...props} />)).not.toContain("bm-alerts");
    expect(renderToStaticMarkup(<BaseMapPanel {...props} replaying alerts={{ note: null, active: () => false, add }} />)).not.toContain('data-testid="bm-alerts"');
  });
  it("gợi ý trục log chỉ hiện khi được truyền; số thứ tự đếm giữa chừng thì nói rõ", () => {
    expect(renderToStaticMarkup(<BaseMapPanel {...props} onSuggestLog={noop} />)).toContain("Chuyển sang trục log");
    expect(renderToStaticMarkup(<BaseMapPanel {...props} />)).not.toContain("Chuyển sang trục log");
    expect(countStartsMidway(docs.D)).toBe(false);
    expect(countStartsMidway({ ...docs.D, stage: { ...docs.D.stage, segments: docs.D.stage.segments.slice(-1) } })).toBe(true);
  });
  it("bảng giữ những gì chart không vẽ nữa: giá mốc chưa chạm", () => {
    const b = docs.D.bases[docs.D.bases.length - 1], d = { ...docs.D, bases: [{ ...b, targets: [b.targets[0], { ...b.targets[1], hitDate: null, hitIndex: null }] }] };
    expect(readoutsOf(d, d, null)[2].note).toContain("mốc chưa chạm: +30% ở 229,66");
  });
});

describe("xếp chú giải, chip và bảng kết quả (kiểm production 26/12/2026)", () => {
  const legend = { offsetTop: 6, offsetHeight: 54 };
  it("có chip MTF: chip xuống dưới chú giải, bảng xuống dưới chip", () => {
    const chips = { offsetHeight: 28, style: { top: "" } };
    expect(stackUnderLegend(legend, chips)).toBe(60 + 4 + 28 + 6);
    expect(chips.style.top).toBe("64px");
  });
  it("không có chip: như cũ và trả hàng chip về vị trí mặc định", () => {
    const chips = { offsetHeight: 0, style: { top: "64px" } };
    expect(stackUnderLegend(legend, chips)).toBe(66);
    expect(chips.style.top).toBe("");
    expect(stackUnderLegend(legend, null)).toBe(66);
  });
});

describe("bảng thu gọn trên màn chạm", () => {
  it("nút thấp 26px để che ít nến, vùng chạm vẫn đủ 44px (nới 9px mỗi phía, không bị overflow cắt)", () => {
    const css = readFileSync("src/components/MainTabs/TaVnIndex/baseMap/baseMap.css", "utf8");
    expect(css).toMatch(/\.bm-earn\[data-open="false"\] \{ overflow: visible; \}/);
    expect(css).toMatch(/\.bm-earn\[data-open="false"\] \.bm-earn-toggle \{[^}]*min-height: 26px/);
    expect(css).toMatch(/\.bm-earn-toggle::after \{[^}]*inset: -9px 0/);
  });
});
