// Cycle3D v1.3 · giao diện: ô đồng thuận trong các bộ lọc, bảng Phần 1b, cửa sổ thời gian chỉ hiện khi C3D/H-ENS-3 đã kiểm định, bảng 3D theo giá.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Cycle3DSummaryRow } from "../../../lib/quant-core/cycle3d";

const state = vi.hoisted(() => ({ summary: null as unknown, detail: null as unknown }));
vi.mock("../../../hooks/useCycle3d", async (orig) => {
  const real = await orig<typeof import("../../../hooks/useCycle3d")>();
  return { ...real, useCycle3dSummary: () => state.summary, useCycle3dDetail: () => state.detail };
});
import Cycle3DPanel from "./Cycle3DPanel";
import Cycle3DCube, { project } from "./Cycle3DCube";
import { Cycle3dCell, unclearWhy } from "./Cycle3dCells";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReturnType<typeof createRoot> | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });
const mount = (node: React.ReactNode) => { const el = document.createElement("div"); document.body.appendChild(el); root = createRoot(el); act(() => root!.render(node)); return el; };
const settle = async () => { for (let i = 0; i < 5; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };

const row = (p: Partial<Cycle3DSummaryRow> = {}): Cycle3DSummaryRow => ({
  ma: "AAA", asOf: "2026-12-11", nhan: "DONG_THUAN_3", da_so: "TANG", k: 3, n: 4, co: [], buyCap: "KHONG_DOI", trang_thai_bang_chung: "MO_TA",
  huong: "TANG", trang_thai_huong: "MO_TA", w: { weinstein: "S2", cong0: "P3", wyckoff: "PHASE_D", timeCycle: "DAY_GAN" }, ...p,
});
const pts = Array.from({ length: 12 }, (_, i) => ({ date: `2026-0${1 + Math.floor(i / 4)}-${String(5 + (i % 4) * 7).padStart(2, "0")}`, close: 10000 + i * 100, ma30: 10000, y: i - 5, z: (i - 6) / 10,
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

describe("bảng 3D theo giá", () => {
  it("chọn tuần bằng phím và đọc đúng Y, Z của tuần đó", () => {
    const el = mount(<Cycle3DCube trajectory={{ weeks: 12, lastClosed: pts[11].date, points: pts }} />);
    const read = () => el.querySelector('[data-testid="c3d-cube-readout"]')!.textContent!;
    expect(read()).toContain(pts[11].date);
    const svg = el.querySelector("svg")!;
    act(() => { svg.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true })); });
    expect(read()).toContain(pts[10].date);
    expect(read()).toContain("Y +5,0%");
    expect(el.querySelectorAll("circle").length).toBe(12);
  });
  it("không có điểm thì báo chưa đủ tuần; phép chiếu giữ tâm", () => {
    const el = mount(<Cycle3DCube trajectory={{ weeks: 0, lastClosed: null, points: [] }} />);
    expect(el.querySelector('[data-testid="c3d-cube-empty"]')).not.toBe(null);
    const [x, y] = project([0, 0, 0], 0.3, 0.2);
    expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
  });
});
