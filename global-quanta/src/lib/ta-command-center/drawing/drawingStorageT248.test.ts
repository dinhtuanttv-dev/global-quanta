// @vitest-environment node
// T-248 — bước 1 lộ trình công cụ vẽ: chỗ lưu giữ được kiểu dáng / tham số / kiểu hình của bản mới hơn, và mức lưu do máy chủ báo.
import { afterEach, describe, expect, it, vi } from "vitest";
import { DrawingManager, sanitizePrimitives, shiftPrimitive, type DrawnPrimitive, type ShapeMarking } from "../DrawingManager";
import { cloudLimitReason, forgetSynced, loadCloud, loadLocal, resolveOnLoad, saveLocal, setCloudLimits, syncDrawings } from "../chartDrawingsStore";
import { sanitizeProps } from "./props";
import { SHAPE_KINDS, compactStroke } from "./shapes";
import { MarketApiError } from "../../../services/marketDataClient";
// @ts-expect-error -- module JS của Gateway (không có khai báo kiểu)
import { CHART_LIMITS, sanitizeChartPrimitives, sanitizeProps as gatewayProps } from "../../../../backend/src/market/watchlists/userChartState.js";

const fetchJson = vi.hoisted(() => vi.fn());
vi.mock("../../../services/marketDataClient", async (orig) => ({ ...(await orig<object>()), fetchMarketJson: fetchJson, isMarketGatewayEnabled: () => true }));
vi.mock("../../../services/api", async (orig) => ({ ...(await orig<object>()), getAccessToken: async () => "phien-thu" }));
const kho = new Map<string, string>();
vi.mock("../userScope", () => ({ userScope: () => "guest", readScoped: (k: string) => kho.get(k) ?? null, writeScoped: (k: string, v: string) => { kho.set(k, v); } }));
afterEach(() => { fetchJson.mockReset(); kho.clear(); forgetSynced(); setCloudLimits(null); });

const A = { date: "2026-10-01", price: 10 }, B = { date: "2026-10-09", price: 12 };
const line = (id: string, more: object = {}) => ({ id, toolType: "trendline", p1: A, p2: B, createdAt: 1, ...more }) as DrawnPrimitive;
const fork = (id: string, createdAt = 2) => ({ id, toolType: "shape", kind: "pitchfork", points: [A, B, A], createdAt, style: { color: "#ffffff" } });
const style = { color: "#ffffff", width: 2, levels: [{ r: 0.618, on: true }] };
const bodyOf = (n: number) => JSON.parse(fetchJson.mock.calls[n][2].body).primitives;

describe("kiểu dáng, tham số, thứ tự, khung hiện", () => {
  it("đi trọn vòng: giao diện -> máy chủ -> giao diện, không mất trường nào", () => {
    const p = line("a", { style, params: { fee: 0.4, risk: 1 }, z: 5, tf: ["D", "W"], name: "Kênh", locked: true });
    expect(sanitizePrimitives(sanitizeChartPrimitives(sanitizePrimitives([p])))).toEqual([p]);
  });
  it("hình cũ (không có trường mới) đi qua cả hai phía vẫn y nguyên", () => {
    const old = [line("a"), { id: "f", toolType: "fibonacci", p1: A, p2: B, levels: [{ ratio: 0.5, price: 11 }], createdAt: 1 }, { id: "t", toolType: "shape", kind: "text", points: [A], text: "ghi chú", createdAt: 1, hidden: true }];
    expect(sanitizePrimitives(old)).toEqual(old);
    expect(sanitizeChartPrimitives(old)).toEqual(old);
  });
  it("luật lọc túi khoá giống hệt máy chủ", () => {
    for (const raw of [style, null, [], "x", { "Bad key": 1, ok: true }, { a: NaN, b: { deep: 1 }, c: "y".repeat(300) }, { l: [1, NaN, { "x y": 1 }, { r: 1, c: "#fff" }], e: [] },
      Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`k${i}`, i]))]) expect(sanitizeProps(raw)).toEqual(gatewayProps(raw));
    expect(Object.keys(sanitizeProps(Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`k${i}`, i])))!)).toHaveLength(32);
  });
  it("đổi kiểu dáng là một bước hoàn tác, đổi được cả khi hình đang khoá vị trí", () => {
    const m = new DrawingManager();
    m.replaceAll([line("a", { locked: true })]);
    expect(m.updatePrimitive("a", { style })).toBe(true);
    expect(m.getPrimitives()[0].style).toEqual(style);
    m.undo();
    expect(m.getPrimitives()[0].style).toBeUndefined();
  });
  it("phần lẻ của nến: giữ khi lưu, khi gọn nét cọ và khi dời hình", () => {
    const pts = [{ ...A, f: 0.2 }, { ...A, f: 0.2, price: 11 }, { ...A, f: 0.6 }, A];
    expect(compactStroke(pts)).toEqual(pts);
    const b = { id: "b", toolType: "shape", kind: "brush", points: pts, createdAt: 1 } as ShapeMarking;
    expect(sanitizeChartPrimitives(sanitizePrimitives([b]))).toEqual([b]);
    expect(shiftPrimitive(b, 1, 0, ["2026-10-01", "2026-10-02"]).points!.map((p) => [p.date, p.f])).toEqual([["2026-10-02", 0.2], ["2026-10-02", 0.2], ["2026-10-02", 0.6], ["2026-10-02", undefined]]);
  });
});

describe("hình của bản giao diện mới hơn", () => {
  it("không hiện ở bản này nhưng còn nguyên sau khi mở, sửa và lưu lại", async () => {
    fetchJson.mockResolvedValueOnce({ primitives: [line("a"), fork("p")], updatedAt: "v1", limits: CHART_LIMITS });
    const best = resolveOnLoad(loadLocal("FPT"), await loadCloud("FPT"));
    expect(best.primitives.map((p) => p.id)).toEqual(["a"]);
    saveLocal("FPT", best);
    fetchJson.mockResolvedValueOnce({ updatedAt: "v2" });
    expect(await syncDrawings("FPT", [line("a"), line("b")])).toMatchObject({ state: "cloud", primitives: [{ id: "a" }, { id: "b" }] });
    // T-251: không gửi trả hình lạ nữa (gửi trả là đè bản mới hơn / làm hình đã xoá sống lại); máy chủ tự giữ nhờ danh sách kiểu bản này biết.
    expect(bodyOf(1).map((p: { id: string }) => p.id)).toEqual(["a", "b"]);
    expect(JSON.parse(fetchJson.mock.calls[1][2].body).kinds).toEqual(SHAPE_KINDS);
    expect(loadLocal("FPT").opaque).toEqual([fork("p")]);
  });
  it("thiết bị khác vừa thêm hình kiểu mới (409): gộp, giữ hình của cả hai", async () => {
    saveLocal("FPT", { primitives: [line("a")], updatedAt: "v1", dirty: false, opaque: [fork("p") as never] });
    fetchJson.mockRejectedValueOnce(new MarketApiError("đã đổi", 409, { current: { primitives: [line("a"), fork("p"), fork("q", 3)], updatedAt: "v2", limits: CHART_LIMITS } }));
    fetchJson.mockResolvedValueOnce({ updatedAt: "v3" });
    await syncDrawings("FPT", [line("a"), line("b")]);
    expect(bodyOf(1).map((p: { id: string }) => p.id)).toEqual(["a", "b"]);
    expect(loadLocal("FPT").opaque!.map((p) => p.id)).toEqual(["p", "q"]);
  });
  it("bản mới xoá hình đó -> bản cũ không làm nó sống lại", async () => {
    saveLocal("FPT", { primitives: [line("a")], updatedAt: "v1", dirty: false, opaque: [fork("p") as never] });
    fetchJson.mockResolvedValueOnce({ primitives: [line("a")], updatedAt: "v2", limits: CHART_LIMITS });
    const best = resolveOnLoad(loadLocal("FPT"), await loadCloud("FPT"));
    expect(best.opaque).toBeUndefined();
  });
});

describe("mức lưu do máy chủ báo", () => {
  const many = Array.from({ length: 103 }, (_, i) => line(`h${i}`));
  it("máy chủ cũ (không gửi mức): vẫn chặn ở 100; máy chủ mới: gửi đủ 103 hình", async () => {
    fetchJson.mockResolvedValueOnce({ primitives: [], updatedAt: null });
    await loadCloud("FPT");
    expect(cloudLimitReason(many)).toContain("100 hình");
    fetchJson.mockResolvedValueOnce({ primitives: [], updatedAt: null, limits: CHART_LIMITS });
    await loadCloud("FPT");
    fetchJson.mockResolvedValueOnce({ updatedAt: "v1" });
    expect(await syncDrawings("FPT", many)).toMatchObject({ state: "cloud" });
    expect(sanitizeChartPrimitives(bodyOf(2))).toHaveLength(103);
  });
  it("20 nét cọ dài vẫn lên được tài khoản (tiêu chí nghiệm thu bước 1)", () => {
    const stroke = (id: string) => ({ id, toolType: "shape", kind: "brush", createdAt: 1, points: Array.from({ length: 400 }, (_, k) => ({ date: `2026-${String(1 + Math.floor(k / 280)).padStart(2, "0")}-${String(1 + (Math.floor(k / 10) % 28)).padStart(2, "0")}`, price: 113_500.123 + 900 * Math.sin(k / 9) })) });
    const list = sanitizePrimitives(Array.from({ length: 20 }, (_, i) => stroke(`s${i}`)));
    setCloudLimits(CHART_LIMITS);
    expect(cloudLimitReason(list)).toBeNull();
    expect(sanitizeChartPrimitives(list)).toHaveLength(20);
    setCloudLimits(null);
    expect(cloudLimitReason(list)).toMatch(/64 KB/); // máy chủ cũ: báo, không gửi
  });
});
