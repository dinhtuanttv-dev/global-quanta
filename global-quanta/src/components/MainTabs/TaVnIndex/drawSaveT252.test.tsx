// T-252 — TVChartPanel thật + máy chủ thật (module Gateway, kho giả): các đường từng làm mất hình khi đổi mã, rời tab hay mạng chậm.
import { StrictMode, act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DrawingManager } from "../../../lib/ta-command-center/DrawingManager";
// @ts-expect-error -- module JS của Gateway (không có khai báo kiểu)
import * as gateway from "../../../../backend/src/market/watchlists/userChartState.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const dates: string[] = [];
for (let t = Date.UTC(2026, 0, 5); dates.length < 160; t += 86_400_000) if (new Date(t).getUTCDay() % 6) dates.push(new Date(t).toISOString().slice(0, 10));
const bars = dates.map((date, i) => ({ date, open: 100, high: 102 + (i % 3), low: 98, close: 100 + (i % 2), volume: 1000 + i }));
const env = vi.hoisted(() => ({ ctl: null as unknown, user: "u1" as string | null }));
vi.mock("../../../services/api", async (orig) => ({ ...(await orig<object>()), getAccessToken: async () => "phien-thu", currentUser: () => (env.user ? { id: env.user } : null) }));
vi.mock("../../../lib/ta-command-center/AnalysisController", async (orig) => {
  const real = await orig<{ AnalysisController: new (...a: never[]) => object }>();
  return { ...real, AnalysisController: class extends real.AnalysisController { constructor(...a: never[]) { super(...a); env.ctl = this; } } };
});
vi.mock("../../../lib/ta-command-center/TVChartManager", async (orig) => {
  const base: Record<string, unknown> = { clientToDomain: (x: number, y: number) => ({ date: dates[x], price: 200 - y }), domainToPixel: (d: string, p: number) => ({ x: dates.indexOf(d), y: 200 - p }), pricePaneSize: () => ({ width: 400, height: 300 }),
    futureDates: () => [], paneInfo: () => [], panes: () => [], getPanes: () => [], paneLayout: () => [], getScaleMode: () => ({ mode: "normal", inverted: false }) };
  class Fake { constructor() { return new Proxy(this, { get: (_o, k: string) => (k === "then" ? undefined : base[k] ?? (() => () => undefined)) }); } }
  return { ...(await orig<object>()), TVChartManager: Fake };
});
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

type Shape = { id: string; toolType: string; createdAt: number };
const rows = new Map<string, { user_id: string; symbol: string; primitives: Shape[]; updated_at: string }>();
let puts = 0, clock = 0, hold: ((method: string) => Promise<void>) | null = null;
const db = { selectRows: async (_t: string, q: { eq: { symbol: string } }) => { const r = rows.get(q.eq.symbol); return r ? [structuredClone(r)] : []; }, upsertRows: async (_t: string, l: { symbol: string }[]) => { for (const r of l) rows.set(r.symbol, structuredClone(r) as never); } };
const server = async (url: string, init: { method?: string; body?: string } = {}) => {
  if (!String(url).includes("chart-state")) throw new TypeError("không có mạng trong kiểm thử");
  if (init.method === "PUT") puts++;
  await hold?.(init.method ?? "GET");
  const symbol = new URL(url, "http://x").searchParams.get("symbol")!, reply = (status: number, b: object) => ({ ok: status < 400, status, json: async () => JSON.parse(JSON.stringify(b)) });
  try { return reply(200, init.method === "PUT" ? await gateway.saveUserChartState(db, "u1", symbol, JSON.parse(init.body!), new Date(1.8e12 + 1000 * ++clock)) : await gateway.getUserChartState(db, "u1", symbol)); }
  catch (e) { const x = e as { statusCode?: number; message: string; current?: object }; return reply(x.statusCode ?? 500, { error: x.message, current: x.current }); }
};
const line = (y: number, id = "") => ({ id, toolType: "trendline" as const, p1: { date: dates[10], price: y }, p2: { date: dates[40], price: y + 5 }, createdAt: 1 });
const other = (symbol: string, ...y: number[]) => rows.set(symbol, { user_id: "u1", symbol, primitives: [...(rows.get(symbol)?.primitives ?? []), ...y.map((v) => line(v, `khac${v}`))], updated_at: `2029-01-01T00:00:00.00${rows.size}Z` });

let root: ReturnType<typeof createRoot>, host: HTMLElement;
const sleep = async (ms: number) => { const end = Date.now() + ms; while (Date.now() < end) await act(async () => { await new Promise((r) => setTimeout(r, 15)); }); };
const show = async (ticker: string) => { const { default: Panel } = await import("./TVChartPanel"); await act(async () => { root.render(<Panel bars={bars as never} ticker={ticker} />); }); };
const mount = async (ticker = "FPT") => { host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host); await show(ticker); };
const drawing = () => (env.ctl as { drawing: DrawingManager }).drawing;
const draw = (y: number) => act(async () => { drawing().addPrimitives([line(y)]); });
const prices = (l: readonly { p1?: { price: number } }[]) => l.map((p) => p.p1!.price).sort((a, b) => a - b);
const onChart = () => prices(drawing().getPrimitives() as never), onServer = (s = "FPT") => prices((rows.get(s)?.primitives ?? []) as never);
beforeEach(() => { env.user = "u1"; puts = 0; rows.clear(); hold = null; clock = 0; localStorage.clear(); vi.stubEnv("VITE_MARKET_GATEWAY_ENABLED", "true"); globalThis.fetch = vi.fn(server) as never; });
afterEach(async () => { hold = null; await act(async () => { root.unmount(); }); document.body.innerHTML = ""; vi.unstubAllEnvs(); });

describe("T-252 — không mất hình khi lưu", () => {
  it("vẽ xong đổi mã ngay (chưa đủ 1 giây): hình vẫn lên tài khoản và còn khi quay lại", async () => {
    await mount(); await sleep(60);
    await draw(100); await sleep(150);
    await show("VNM"); await sleep(200);
    expect(onServer()).toEqual([100]);
    expect(onServer("VNM")).toEqual([]);
    await show("FPT"); await sleep(100);
    expect(onChart()).toEqual([100]);
  });
  it("chỉ mở mã rồi thoát, hoặc mạng chậm: không tự ghi gì, bản mới hơn của thiết bị khác còn nguyên", async () => {
    await mount(); await sleep(60); await draw(100); await sleep(1200);
    await act(async () => { root.unmount(); });
    rows.set("FPT", { ...rows.get("FPT")!, primitives: rows.get("FPT")!.primitives.map((p) => ({ ...p, p1: { date: dates[10], price: 99 } }) as never), updated_at: "2029-01-01T00:00:00.000Z" });
    puts = 0;
    let go = () => {}; const gate = new Promise<void>((r) => { go = r; });
    hold = async (m) => { if (m === "GET") await gate; };
    await mount(); await sleep(1300);
    expect(puts).toBe(0);
    go(); await sleep(200);
    expect([puts, onServer(), onChart()]).toEqual([0, [99], [99]]);
  });
  it("React dựng hai lần (chế độ kiểm tra khi phát triển): không xoá trắng hình đã lưu", async () => {
    other("FPT", 50, 60);
    host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
    const { default: Panel } = await import("./TVChartPanel");
    hold = async () => { await new Promise((r) => setTimeout(r, 100)); };
    await act(async () => { root.render(<StrictMode><Panel bars={bars as never} ticker="FPT" /></StrictMode>); });
    await sleep(1500);
    expect([onServer(), onChart()]).toEqual([[50, 60], [50, 60]]);
  });
  it("đăng xuất ngay sau khi vẽ: hình không sang danh sách của khách", async () => {
    await mount(); await sleep(60); await draw(100);
    env.user = null;
    await act(async () => { root.unmount(); });
    await sleep(60);
    expect(localStorage.getItem("gq.ta.drawings.v1:FPT@guest")).toBeNull();
    expect(localStorage.getItem("gq.ta.drawings.v1:FPT@u1")).toContain('"price":100');
    root = createRoot(host);
  });
  it("vẽ xong rời tab ngay: hình vẫn được lưu", async () => {
    await mount(); await sleep(60);
    await draw(100);
    await act(async () => { root.unmount(); });
    await sleep(100);
    expect(onServer()).toEqual([100]);
    await mount();
    expect(onChart()).toEqual([100]);
  });
  it("vẽ trước khi máy chủ trả danh sách: giữ cả hình cũ lẫn hình vừa vẽ", async () => {
    other("FPT", 50);
    let go = () => {}; const gate = new Promise<void>((r) => { go = r; });
    hold = async (m) => { if (m === "GET") await gate; };
    await mount(); await draw(100); await sleep(150);
    go(); await sleep(1300);
    expect(onChart()).toEqual([50, 100]);
    expect(onServer()).toEqual([50, 100]);
  });
  it("lần lưu gặp xung đột mà vẫn vẽ tiếp: gộp xong còn đủ hình của cả hai thiết bị", async () => {
    await mount(); await sleep(60);
    await draw(100); await sleep(1200);
    other("FPT", 50);
    let go = () => {}; const gate = new Promise<void>((r) => { go = r; });
    hold = async (m) => { if (m === "PUT") await gate; };
    await draw(110); await sleep(1200);
    await draw(120); await sleep(100);
    go(); await sleep(1500);
    expect(onChart()).toEqual([50, 100, 110, 120]);
    expect(onServer()).toEqual([50, 100, 110, 120]);
  });
});
