// Cycle3D v1.3 · giao diện: ô đồng thuận trong các bộ lọc, bảng Phần 1b, cửa sổ thời gian chỉ hiện khi C3D/H-ENS-3 đã kiểm định, bảng 3D theo giá.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Cycle3DSummaryRow } from "../../../lib/quant-core/cycle3d";

const state = vi.hoisted(() => ({ summary: null as unknown, detail: null as unknown, asked: [] as string[] }));
vi.mock("../../../hooks/useCycle3d", async (orig) => {
  const real = await orig<typeof import("../../../hooks/useCycle3d")>();
  return { ...real, useCycle3dSummary: () => state.summary, useCycle3dDetail: (s: string) => { if (state.asked[state.asked.length - 1] !== s) state.asked.push(s); return state.detail; } };
});
import Cycle3DPanel from "./Cycle3DPanel";
import Cycle3DCube from "./Cycle3DCube";
import type { WeekState } from "../../../lib/quant-core/cycle3d";
import { Cycle3dCell, unclearWhy } from "./Cycle3dCells";
import { stageSpans } from "./Cycle3dStructurePanels";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReturnType<typeof createRoot> | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });
const mount = (node: React.ReactNode) => { const el = document.createElement("div"); document.body.appendChild(el); root = createRoot(el); act(() => root!.render(node)); return el; };
const settle = async () => { for (let i = 0; i < 5; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };

const row = (p: Partial<Cycle3DSummaryRow> = {}): Cycle3DSummaryRow => ({
  ma: "AAA", asOf: "2026-12-11", nhan: "DONG_THUAN_3", da_so: "TANG", k: 3, n: 4, co: [], buyCap: "KHONG_DOI", trang_thai_bang_chung: "MO_TA",
  huong: "TANG", trang_thai_huong: "MO_TA", w: { weinstein: "S2", cong0: "P3", wyckoff: "PHASE_D", timeCycle: "DAY_GAN" }, ...p,
});
const pts = Array.from({ length: 12 }, (_, i) => ({ date: `2026-0${1 + Math.floor(i / 4)}-${String(5 + (i % 4) * 7).padStart(2, "0")}`, close: 9500 + i * 100, ma30: 10000, y: i - 5, z: (i - 6) / 10,
  q: (i > 5 ? "TREN_LEN" : "DUOI_XUONG") as "TREN_LEN" | "DUOI_XUONG" }));
const detail = (ens3: string) => ({ data: { symbol: "AAA", asOf: "2026-12-11", ruleVersion: "c3d-1.3.0", cfgHash: "x", statuses: { "C3D/H-ENS-3": ens3 },
  views: { W: [{ school: "timeCycle", frame: "W", state: "TANG", nativeLabel: "DAY_GAN", window: { from: "2026-12-14", to: "2027-01-11", prob: 0.4 } }] },
  ensemble: { flags: [] }, row: row(), trajectory: { weeks: 12, lastClosed: pts[11].date, points: pts } }, error: undefined, isLoading: false });

describe("ô Đồng thuận trong bộ lọc", () => {
  it("nhãn, hướng và mức bằng chứng; mã chưa có dòng thì để trống", () => {
    const el = mount(<table><tbody><tr><td><Cycle3dCell row={row({ co: ["MA_LECH_NHIEU"] })} /></td><td><Cycle3dCell row={undefined} /></td></tr></tbody></table>);
    const cells = el.querySelectorAll("td");
    const cell = cells[0].querySelector('[data-testid="c3d-cell"]')!;
    expect(cell.textContent).toContain("tăng");
    expect(cell.getAttribute("title")).toMatch(/3\/4 phiếu/);
    expect(cell.getAttribute("title")).toMatch(/biến thể chỉ theo hướng/);
    expect(cells[0].querySelector('[data-testid="c3d-evidence"]')?.textContent).toBe("Mô tả, chưa kiểm định");
    expect(cells[1].textContent).toBe("—");
  });
  it("Thiếu tín hiệu: tooltip nói trường phái nào không rõ và vì sao, tên trường phái bằng tiếng Việt", () => {
    const el = mount(<Cycle3dCell row={row({ nhan: "THIEU_TIN_HIEU", da_so: null, huong: null,
      khong_ro: [{ s: "wyckoff", ly_do: "KHONG_CO_CAU_TRUC" }, { s: "timeCycle", ly_do: "CHU_KY_YEU" }] })} />);
    const t = el.querySelector('[data-testid="c3d-cell"]')!.getAttribute("title")!;
    expect(t).toContain("không rõ — Wyckoff: chưa có vùng tích lũy / phân phối");
    expect(t).toContain("không rõ — Chu kỳ thời gian: chu kỳ yếu, dưới ngưỡng độ mạnh");
    expect(t).not.toMatch(/^timeCycle:/m);
    expect(el.textContent).toContain("Thiếu tín hiệu");
  });
  it("Thiếu tín hiệu: mã không có nhãn không hiện thô; mã có hậu tố (TUAN_DANG_CHAY:P3) vẫn có nhãn", () => {
    const el = mount(<Cycle3dCell row={row({ nhan: "THIEU_TIN_HIEU", da_so: null, huong: null,
      khong_ro: [{ s: "weinstein", ly_do: "CHUA_CO_BANG_KM" }, { s: "cong0", ly_do: "TUAN_DANG_CHAY:P3" }, { s: "wyckoff", ly_do: null }] })} />);
    const t = el.querySelector('[data-testid="c3d-cell"]')!.getAttribute("title")!;
    expect(t).not.toContain("CHUA_CO_BANG_KM");
    expect(t).not.toContain("TUAN_DANG_CHAY");
    expect(t).toContain("không rõ — Weinstein: không rõ lý do");
    expect(t).toContain("tuần đang chạy, chờ đóng nến tuần");
  });
  it("unclearWhy: lấy lý do đầu tiên có nhãn trong cảnh báo của bảng chi tiết", () => {
    expect(unclearWhy(["CHUA_CO_BANG_KM", "CHUA_DU_DU_LIEU"])).toBe("chưa đủ dữ liệu");
    expect(unclearWhy(["CHUA_CO_BANG_KM"])).toBeNull();
    expect(unclearWhy(undefined)).toBeNull();
  });
});

describe("Phần 1b · bảng đồng thuận", () => {
  it("tắt cờ thì không hiện gì", () => {
    state.summary = { enabled: false, data: undefined, byTicker: new Map(), error: undefined, isLoading: false };
    expect(mount(<Cycle3DPanel />).innerHTML).toBe("");
  });
  it("lọc theo nhãn và mở chi tiết; cửa sổ ẩn khi H-ENS-3 chưa kiểm định", async () => {
    const rows = [row(), row({ ma: "BBB", nhan: "LECH_NGUOC", k: 2 })];
    state.summary = { enabled: true, data: { asOf: "2026-12-11", ruleVersion: "c3d-1.3.0", rows, counts: { DONG_THUAN_3: 1, LECH_NGUOC: 1 } }, byTicker: new Map(rows.map((r) => [r.ma, r])), error: undefined, isLoading: false };
    state.detail = detail("MO_TA");
    const el = mount(<Cycle3DPanel />);
    expect(el.querySelectorAll('[data-testid="c3d-row"]').length).toBe(2);
    act(() => (el.querySelector('[data-testid="c3d-label-LECH_NGUOC"]') as HTMLButtonElement).click());
    expect(el.querySelectorAll('[data-testid="c3d-row"]').length).toBe(1);
    act(() => (el.querySelector('[data-testid="c3d-label-LECH_NGUOC"]') as HTMLButtonElement).click());
    act(() => (el.querySelector('[data-testid="c3d-row"] button') as HTMLButtonElement).click());
    await settle();
    expect(el.querySelector('[data-testid="c3d-window"]')).toBe(null);
    expect(el.querySelector('[data-testid="c3d-window-hidden"]')).not.toBe(null);
    expect(el.querySelector('[data-testid="c3d-disclaimer"]')).not.toBe(null);
  });
  it("cửa sổ hiện kèm xác suất khi H-ENS-3 đã kiểm định", async () => {
    state.detail = detail("DA_KIEM_DINH");
    const el = mount(<Cycle3DPanel />);
    act(() => (el.querySelector('[data-testid="c3d-row"] button') as HTMLButtonElement).click());
    await settle();
    expect(el.querySelector('[data-testid="c3d-window"]')?.textContent).toContain("40%");
    expect(el.querySelector('[data-testid="c3d-window-hidden"]')).toBe(null);
  });
});

describe("Phần 1b · chọn mã", () => {
  it("tự vẽ mã đầu bảng; tìm mã lọc bảng và Enter vẽ mã đó", async () => {
    const rows = [row(), row({ ma: "BBB" }), row({ ma: "CCC" })];
    state.summary = { enabled: true, data: { asOf: "2026-12-11", ruleVersion: "c3d-1.3.0", rows, counts: { DONG_THUAN_3: 3 } }, byTicker: new Map(rows.map((r) => [r.ma, r])), error: undefined, isLoading: false };
    state.detail = detail("MO_TA");
    const el = mount(<Cycle3DPanel />);
    await settle();
    expect(el.querySelector('[data-testid="c3d-cube"]')).not.toBe(null);
    expect(el.querySelector('[data-testid="c3d-row"][aria-selected="true"]')?.textContent).toContain("AAA");
    const input = el.querySelector('[data-testid="c3d-search"]') as HTMLInputElement;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    state.asked.length = 0;
    act(() => { set.call(input, "c"); input.dispatchEvent(new Event("input", { bubbles: true })); });
    act(() => { set.call(input, "bb"); input.dispatchEvent(new Event("input", { bubbles: true })); });
    expect(el.querySelectorAll('[data-testid="c3d-row"]').length).toBe(1);
    // Gõ chưa Enter: vẫn vẽ mã cũ, không gọi Gateway cho từng chữ gõ.
    expect(state.asked.filter((s) => s !== "AAA")).toEqual([]);
    act(() => { input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
    expect(state.asked[state.asked.length - 1]).toBe("BBB");
    expect(el.querySelector('[data-testid="c3d-row"][aria-selected="true"]')?.textContent).toContain("BBB");
    act(() => { set.call(input, "zz"); input.dispatchEvent(new Event("input", { bubbles: true })); });
    expect(el.querySelector('[data-testid="c3d-empty"]')).not.toBe(null);
  });
});

const traj = { weeks: 12, lastClosed: pts[11].date, points: pts };
const ohlc = pts.map((p, i) => ({ ...p, open: p.close - 50, high: p.close + 80 + (i === 3 ? 900 : 0), low: p.close - 120 }));
const hist = (labels: string[]): WeekState[] => pts.map((p, i) => ({ date: p.date, asOf: p.date, votes: { weinstein: "TANG", cong0: "TANG", wyckoff: "KHONG_RO", timeCycle: "TANG" },
  label: labels[i] ?? "THIEU_TIN_HIEU", majority: (labels[i] ?? "").startsWith("DONG_THUAN") ? "TANG" : null, k: 3, n: 4, flags: [] }) as unknown as WeekState);

describe("bảng 3D theo giá", () => {
  const ptr = (type: string, x: number, buttons: number) => {
    const e = new MouseEvent(type, { bubbles: true, clientX: x, clientY: 10, buttons });
    Object.defineProperty(e, "pointerType", { value: "mouse" }); Object.defineProperty(e, "pointerId", { value: 1 });
    return e;
  };
  it("kéo chuột xoay hình; nhả chuột ở ngoài hình rồi rê lại không xoay tiếp", () => {
    const el = mount(<Cycle3DCube trajectory={traj} />);
    const svg = el.querySelector('[data-testid="c3d-3d"]')!;
    const seg = () => el.querySelector('[data-testid="c3d-seg"]')!.getAttribute("x1");
    const s0 = seg();
    act(() => { svg.dispatchEvent(ptr("pointerdown", 10, 1)); svg.dispatchEvent(ptr("pointermove", 60, 1)); });
    const s1 = seg();
    expect(s1).not.toBe(s0); // đang giữ chuột: xoay
    // Nhả ngoài hình (không có pointerup trên hình), rồi rê chuột không giữ nút qua hình: không được xoay.
    act(() => { svg.dispatchEvent(ptr("pointermove", 160, 0)); });
    expect(seg()).toBe(s1);
  });
  it("chọn tuần bằng phím; hai hình cùng tuần; đọc đúng ngày, Y, Z", () => {
    const el = mount(<Cycle3DCube trajectory={traj} />);
    const read = () => el.querySelector('[data-testid="c3d-cube-readout"]')!.textContent!;
    expect(read()).toContain("26/03/2026");
    expect(el.querySelector('[data-testid="c3d-week-date"]')!.textContent).toContain("tuần mới nhất");
    act(() => { el.querySelector('[data-testid="c3d-3d"]')!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true })); });
    expect(read()).toContain("19/03/2026");
    expect(read()).toContain("Y +5,0%");
    expect(el.querySelector('[data-testid="c3d-week-date"]')!.textContent).toContain("cách tuần mới nhất 1 tuần");
    act(() => { el.querySelector('[data-testid="c3d-2d"]')!.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true })); });
    expect(read()).toContain("05/01/2026");
    act(() => { (el.querySelectorAll('[data-testid="c3d-hit"]')[6] as SVGElement).dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(read()).toContain(`Y ${pts[6].y > 0 ? "+" : ""}${pts[6].y},0%`);
    expect(el.querySelectorAll('[data-testid="c3d-hit"]').length).toBe(12);
    expect(el.querySelectorAll('[data-testid="c3d-seg"]').length).toBe(11);
  });
  it("không có lịch sử: chỉ tô theo vị trí giá, có ghi chú; không có giá nến tuần thì vẽ đường giá đóng cửa", () => {
    const el = mount(<Cycle3DCube trajectory={traj} />);
    expect(el.querySelector('[data-testid="c3d-no-history"]')).not.toBe(null);
    expect(el.querySelector('[data-testid="c3d-color-cons"]')).toBe(null);
    expect(el.querySelector('[data-testid="c3d-close-line"]')).not.toBe(null);
    expect(el.querySelectorAll('[data-testid="c3d-candle"]').length).toBe(0);
    expect(el.querySelector('[data-testid="c3d-checks-badge"]')!.textContent).toBe("Khớp giá");
  });
  it("có giá nến tuần: mỗi tuần một nến, khớp số điểm của hình 3D", () => {
    const el = mount(<Cycle3DCube trajectory={{ ...traj, points: ohlc }} />);
    expect(el.querySelectorAll('[data-testid="c3d-candle"]').length).toBe(12);
    expect(el.querySelector('[data-testid="c3d-close-line"]')).toBe(null);
  });
  it("đồng thuận đủ nhiều thì mặc định tô theo đồng thuận và hiện phiếu từng trường phái của tuần chọn", () => {
    const el = mount(<Cycle3DCube trajectory={{ ...traj, points: ohlc }} history={hist(pts.map(() => "DONG_THUAN_3"))} />);
    expect(el.querySelector('[data-testid="c3d-color-cons"]')!.getAttribute("aria-pressed")).toBe("true");
    expect(el.querySelector('[data-testid="c3d-color-cons"]')!.textContent).toContain("12/12");
    expect(el.querySelector('[data-testid="c3d-auto-note"]')).toBe(null);
    expect(el.querySelector('[data-testid="c3d-week-cons"]')!.textContent).toMatch(/tăng/i);
    expect(el.querySelector('[data-testid="c3d-week-votes"]')!.textContent).toContain("Weinstein");
  });
  it("đồng thuận hiếm: tự tô theo trường phái rõ nhất, có ghi chú; bấm Đồng thuận thì đổi lại", () => {
    const el = mount(<Cycle3DCube trajectory={{ ...traj, points: ohlc }} history={hist([])} />);
    expect(el.querySelector('[data-testid="c3d-color-weinstein"]')!.getAttribute("aria-pressed")).toBe("true");
    expect(el.querySelector('[data-testid="c3d-auto-note"]')!.textContent).toContain("0/12");
    act(() => (el.querySelector('[data-testid="c3d-color-cons"]') as HTMLButtonElement).click());
    expect(el.querySelector('[data-testid="c3d-color-cons"]')!.getAttribute("aria-pressed")).toBe("true");
    expect(el.querySelector('[data-testid="c3d-auto-note"]')).toBe(null);
  });
  it("đổi góc nhìn: hai mặt cắt phẳng không có bóng và đường chiếu; đặt lại góc nhìn", () => {
    const el = mount(<Cycle3DCube trajectory={traj} />);
    expect(el.querySelector('[data-testid="c3d-shadow"]')).not.toBe(null);
    act(() => (el.querySelector('[data-testid="c3d-view-xy"]') as HTMLButtonElement).click());
    expect(el.querySelector('[data-testid="c3d-shadow"]')).toBe(null);
    expect(el.querySelector('[data-testid="c3d-plane"]')).toBe(null);
    act(() => (el.querySelector('[data-testid="c3d-view-3d"]') as HTMLButtonElement).click());
    expect(el.querySelectorAll('[data-testid="c3d-drop"]').length).toBe(2);
  });
  // Lớp cấu trúc giả: 4 tuần GĐ1 (1B), 4 tuần GĐ2 (2A rồi 2B), 2 tuần GĐ3 không khớp pha con, 2 tuần GĐ4 (4A).
  const stage = (j: number) => (j < 4 ? 1 : j < 8 ? 2 : j < 10 ? 3 : 4) as 1 | 2 | 3 | 4;
  const sub = (j: number) => (j < 4 ? "1B" : j < 6 ? "2A" : j < 8 ? "2B" : j < 10 ? null : "4A") as "1B" | "2A" | "2B" | "4A" | null;
  const structure = { version: "c3d-st-1.2.0", evidence: "MÔ TẢ" as const, asOf: "2026-12-11", hasIndex: true, zones: [], scenario: null, warnings: [],
    latest: null, weeks: pts.map((p, j) => ({ date: p.date, stage: stage(j), sub: sub(j), conf: 0.8, age: j < 4 ? j + 1 : j < 8 ? j - 3 : j < 10 ? j - 7 : j - 9,
      quad: 1 as const, quadRaw: 1 as const, y: 0, z: 0, rs: 0, vr: 1, s30: 0, flags: [] })) };
  it("có lớp cấu trúc: mặc định tô theo giai đoạn (màu từng tuần đúng giai đoạn), đồng thuận là lớp phụ; đọc giai đoạn, pha con, số tuần", () => {
    const el = mount(<Cycle3DCube trajectory={{ ...traj, points: ohlc }} history={hist(pts.map(() => "DONG_THUAN_3"))} structure={structure} />);
    expect(el.querySelector('[data-testid="c3d-color-pha"]')!.getAttribute("aria-pressed")).toBe("true");
    expect(el.querySelector('[data-testid="c3d-color-cons"]')!.getAttribute("aria-pressed")).toBe("false");
    expect(el.querySelector('[data-testid="c3d-pha-note"]')).not.toBe(null);
    const band = [...el.querySelectorAll('[data-testid="c3d-band"]')].map((b) => b.getAttribute("fill"));
    expect(band).toEqual(pts.map((_, j) => ({ 1: "#b8c4ff", 2: "#8ce0cd", 3: "#fbbf24", 4: "#e3a493" })[stage(j)]));
    const legend = [...el.querySelectorAll('[data-testid="c3d-legend"]')].map((l) => l.textContent);
    expect(legend).toContain("GĐ2 · Tăng");
    // Tuần mới nhất: GĐ4, pha con 4A, tuần thứ 2 trong giai đoạn.
    const info = el.querySelector('[data-testid="c3d-week-stage"]')!.textContent!;
    expect(info).toContain("GĐ4 · Giảm");
    expect(info).toContain("4A Khởi đầu giảm");
    expect(info).toContain("tuần thứ 2 trong giai đoạn");
    act(() => (el.querySelector('[data-testid="c3d-color-phaCon"]') as HTMLButtonElement).click());
    const band2 = [...el.querySelectorAll('[data-testid="c3d-band"]')].map((b) => b.getAttribute("fill"));
    expect(band2[0]).toBe("#b8c4ff"); // 1B
    expect(band2[4]).toBe("#c2f2e7"); // 2A
    expect(band2[8]).toBe("#fbbf24"); // GĐ3 không khớp pha con: màu giai đoạn
    expect(el.querySelector('[data-testid="c3d-color-phaCon"]')!.textContent).toContain("10/12");
    act(() => (el.querySelector('[data-testid="c3d-color-cons"]') as HTMLButtonElement).click());
    expect(el.querySelector('[data-testid="c3d-color-cons"]')!.getAttribute("aria-pressed")).toBe("true");
    expect(el.querySelector('[data-testid="c3d-pha-note"]')).toBe(null);
  });
  it("trục Chu kỳ: chỉ có khi có lớp cấu trúc, mặc định vẫn trục Giá; đổi sang Chu kỳ thì đọc cấu trúc, động lượng, góc phần tư", () => {
    const st2 = { ...structure, weeks: structure.weeks.map((w, j) => ({ ...w, y: (j - 6) / 10, z: j / 20, quad: (j > 6 ? 2 : 1) as 1 | 2, quadRaw: (j > 6 ? 2 : 1) as 1 | 2 })) };
    const el = mount(<Cycle3DCube trajectory={{ ...traj, points: ohlc }} structure={st2} />);
    const read = () => el.querySelector('[data-testid="c3d-cube-readout"]')!.textContent!;
    expect(el.querySelector('[data-testid="c3d-axis-gia"]')!.getAttribute("aria-pressed")).toBe("true");
    expect(read()).toContain("%/tuần");
    expect(el.querySelectorAll('[data-testid="c3d-neutral"]').length).toBe(0);
    act(() => (el.querySelector('[data-testid="c3d-axis-chuky"]') as HTMLButtonElement).click());
    expect(el.querySelector('[data-testid="c3d-axis-note"]')).not.toBe(null);
    expect(read()).toContain("cấu trúc +0,50");
    expect(read()).toContain("động lượng +0,55");
    expect(el.querySelectorAll('[data-testid="c3d-neutral"]').length).toBe(6);
    expect(el.querySelector('[data-testid="c3d-week-quad"]')!.textContent).toContain("2 · Dẫn dắt");
    expect(el.querySelectorAll('[data-testid="c3d-candle"]').length).toBe(12); // biểu đồ giá giữ nguyên
    act(() => (el.querySelector('[data-testid="c3d-axis-gia"]') as HTMLButtonElement).click());
    expect(el.querySelector('[data-testid="c3d-axis-note"]')).toBe(null);
  });
  it("bảng cấu trúc: mặt phẳng Y–Z với vệt tối đa 26 tuần tới tuần chọn, điều kiện pha con của tuần cuối, kịch bản không có xác suất", () => {
    const st3 = { ...structure, weeks: structure.weeks.map((w, j) => ({ ...w, y: (j - 6) / 10, z: j / 20 })),
      latest: { date: pts[11].date, stage: 4 as const, sub: "4A" as const, conf: 0.75, age: 2, checks: [{ name: "C < MA30w", ok: true }, { name: "S30 < 0", ok: true }, { name: "RS < 0", ok: true }, { name: "đóng dưới đáy vùng 13 tuần trước", ok: false }] },
      scenario: { checkpoint: "Cờ giảm 4B · 2026-03-26", branches: [
        { name: "Gãy cờ, giảm tiếp", kind: "forward" as const, transition: "Giữ 4B", trigger: ["đóng dưới đáy cờ"], invalidation: ["đóng trên đỉnh cờ"], triggerPrice: 9000, invalidationPrice: 11000, probability: 0.61 },
        { name: "Cờ kéo dài", kind: "extend" as const, transition: "Giữ 4B", trigger: ["đi ngang thêm"], invalidation: [] },
        { name: "Hồi chữ V", kind: "reverse" as const, transition: "4 → 1", trigger: ["vượt MA30w"], invalidation: [] }] } };
    const el = mount(<Cycle3DCube trajectory={{ ...traj, points: ohlc }} structure={st3} />);
    expect(el.querySelectorAll('[data-testid="c3d-yz-pt"]').length).toBe(12);
    expect(el.querySelector('[data-testid="c3d-yz-neutral"]')).not.toBe(null);
    expect(el.querySelector('[data-testid="c3d-sub-score"]')!.textContent).toContain("Đạt 3/4 điều kiện của 4A");
    expect(el.querySelectorAll('[data-testid="c3d-sub-check"]').length).toBe(4);
    expect(el.querySelectorAll('[data-testid="c3d-branch"]').length).toBe(3);
    const sc = el.querySelector('[data-testid="c3d-scenario"]')!.textContent!;
    expect(sc).toContain("Gãy cờ, giảm tiếp");
    expect(sc).not.toContain("61"); // không hiện xác suất khi chưa kiểm định
    expect(el.querySelectorAll('[data-testid="c3d-stage-band"]').length).toBe(12);
    // Chọn tuần đầu: vệt chỉ còn 1 tuần.
    act(() => { el.querySelector('[data-testid="c3d-3d"]')!.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true })); });
    expect(el.querySelectorAll('[data-testid="c3d-yz-pt"]').length).toBe(1);
  });
  it("thời gian các giai đoạn: mới nhất trước, giai đoạn đang diễn ra, giai đoạn bắt đầu trước cửa sổ vẫn có độ dài thật", () => {
    const dates = pts.map((p) => p.date);
    const sp = stageSpans(structure.weeks, dates);
    expect(sp.map((x) => [x.tone, x.weeks, x.ongoing])).toEqual([["GD4", 2, true], ["GD3", 2, false], ["GD2", 4, false], ["GD1", 4, false]]);
    expect(sp[0].from).toBe(dates[10]);
    const longer = structure.weeks.map((w, j) => (j < 4 ? { ...w, age: 30 + j } : w));
    const sp2 = stageSpans(longer, dates);
    expect(sp2[3]).toMatchObject({ tone: "GD1", weeks: 33, beforeWindow: true, from: null });
    const el = mount(<Cycle3DCube trajectory={{ ...traj, points: ohlc }} structure={{ ...structure, weeks: longer }} />);
    const t = el.querySelector('[data-testid="c3d-timeline"]')!.textContent!;
    expect(t).toContain("33 tuần");
    expect(t).toContain("bắt đầu trước");
    expect(t).toContain("đang diễn ra");
  });
  it("không có lớp cấu trúc (công tắc tắt): không có nút Giai đoạn, Pha con, giao diện như trước", () => {
    const el = mount(<Cycle3DCube trajectory={{ ...traj, points: ohlc }} history={hist(pts.map(() => "DONG_THUAN_3"))} />);
    expect(el.querySelector('[data-testid="c3d-color-pha"]')).toBe(null);
    expect(el.querySelector('[data-testid="c3d-color-phaCon"]')).toBe(null);
    expect(el.querySelector('[data-testid="c3d-week-stage"]')).toBe(null);
    expect(el.querySelector('[data-testid="c3d-axis-chuky"]')).toBe(null);
    expect(el.querySelector('[data-testid="c3d-week-cycle"]')).toBe(null);
    expect(el.querySelector('[data-testid="c3d-structure"]')).toBe(null);
    expect(el.querySelectorAll('[data-testid="c3d-stage-band"]').length).toBe(0);
    expect(el.querySelectorAll('[data-testid="c3d-zone"]').length).toBe(0);
    expect(el.querySelector('[data-testid="c3d-color-cons"]')!.getAttribute("aria-pressed")).toBe("true");
  });
  it("không có điểm thì báo chưa đủ tuần", () => {
    const el = mount(<Cycle3DCube trajectory={{ weeks: 0, lastClosed: null, points: [] }} />);
    expect(el.querySelector('[data-testid="c3d-cube-empty"]')).not.toBe(null);
  });
});
