// @vitest-environment node
// T-256: lưu hình theo tài khoản khi lần đọc đầu lỗi / đang chờ, và khi gộp xung đột. Máy chủ là module Gateway thật, kho giả.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DrawnPrimitive } from "../DrawingManager";
import { MarketApiError } from "../../../services/marketDataClient";
// @ts-expect-error -- module JS của Gateway (không có khai báo kiểu)
import * as gateway from "../../../../backend/src/market/watchlists/userChartState.js";

type Row = { user_id: string; symbol: string; primitives: { id: string }[]; updated_at: string };
type Init = { method?: string; body?: string };
type Api = (params: { symbol: string }, init?: Init) => Promise<unknown>;
const net = vi.hoisted(() => ({ api: null as null | ((p: { symbol: string }, i?: { method?: string; body?: string }) => Promise<unknown>), store: new Map<string, string>() }));
vi.mock("../../../services/marketDataClient", async (orig) => ({ ...(await orig<object>()), isMarketGatewayEnabled: () => true, fetchMarketJson: (_p: string, params: { symbol: string }, init?: object) => net.api!(params, init as never) }));
vi.mock("../../../services/api", async (orig) => ({ ...(await orig<object>()), getAccessToken: async () => "phien-thu" }));
vi.mock("../userScope", () => ({ userScope: () => "u1", readScoped: (k: string) => net.store.get(k) ?? null, writeScoped: (k: string, v: string) => { net.store.set(k, v); } }));

const rows = new Map<string, Row>();
let clock = 0;
const db = {
  selectRows: async (_t: string, q: { eq: { user_id: string; symbol: string } }) => { const r = rows.get(`${q.eq.user_id}|${q.eq.symbol}`); return r ? [structuredClone(r)] : []; },
  upsertRows: async (_t: string, list: Row[]) => { for (const r of list) rows.set(`${r.user_id}|${r.symbol}`, structuredClone(r)); },
};
const api: Api = async ({ symbol }, init) => {
  try {
    if (init?.method !== "PUT") return JSON.parse(JSON.stringify(await gateway.getUserChartState(db, "u1", symbol)));
    return JSON.parse(JSON.stringify(await gateway.saveUserChartState(db, "u1", symbol, JSON.parse(init.body!), new Date(1.8e12 + 1000 * ++clock))));
  } catch (e) { const x = e as { statusCode?: number; message: string; current?: object }; throw new MarketApiError(x.message, x.statusCode ?? 500, x.current ? { current: x.current } : {}); }
};
const down: Api = async () => { throw new TypeError("mất mạng"); };
type Store = typeof import("../chartDrawingsStore");
const tab = async (): Promise<Store> => { vi.resetModules(); return import("../chartDrawingsStore"); };
const open = async (s: Store): Promise<DrawnPrimitive[]> => {
  const best = s.resolveOnLoad(s.loadLocal("FPT"), await s.loadCloud("FPT"));
  s.saveLocal("FPT", best);
  return best.dirty ? (await s.syncDrawings("FPT", best.primitives)).primitives : best.primitives;
};
let n = 0;
const line = (id: string) => ({ id, toolType: "trendline", p1: { date: "2026-10-01", price: 10 }, p2: { date: "2026-10-09", price: 12 }, createdAt: ++n }) as unknown as DrawnPrimitive;
const seed = (ids: string[]) => rows.set("u1|FPT", { user_id: "u1", symbol: "FPT", primitives: ids.map(line), updated_at: "2026-01-01T00:00:00.000Z" });
const saved = () => (rows.get("u1|FPT")?.primitives ?? []).map((p) => p.id).sort();
const onDisk = (s: Store) => s.loadLocal("FPT").primitives.map((p) => p.id).sort();
beforeEach(() => { net.api = api; net.store = new Map(); rows.clear(); clock = 0; });

describe("T-256: tab chưa đọc được máy chủ không đè hình của tab khác", () => {
  it("lần đọc đầu lỗi: lưu sau bị 409 rồi gộp", async () => {
    const t1 = await tab(), t2 = await tab();
    net.api = down;
    await open(t2);
    net.api = api;
    await open(t1);
    await t1.syncDrawings("FPT", [line("x")]);
    const r = await t2.syncDrawings("FPT", [line("y")]);
    expect(saved()).toEqual(["x", "y"]);
    expect(r.merged).toBe(true);
  });
  it("lần đọc đầu còn đang chờ: lưu sau bị 409 rồi gộp", async () => {
    const t1 = await tab(), t2 = await tab();
    let go = () => {}; const gate = new Promise<void>((r) => { go = r; });
    net.api = async (p, i) => { await gate; return api(p, i); };
    const pending = t2.loadCloud("FPT");
    await new Promise((r) => setTimeout(r, 5)); // lần đọc của t2 đã vào chờ
    net.api = api;
    await open(t1);
    await t1.syncDrawings("FPT", [line("x")]);
    const r = await t2.syncDrawings("FPT", [line("y")]);
    go(); await pending;
    expect(saved()).toEqual(["x", "y"]);
    expect(r.merged).toBe(true);
  });
});

it("T-256: lần đọc lỗi, hơn 100 hình không bị từ chối khi máy chủ báo mức 500", async () => {
  const t = await tab();
  net.api = down;
  await open(t);
  net.api = api;
  const many = Array.from({ length: 101 }, (_, i) => line(`l${i}`));
  const r = await t.syncDrawings("FPT", many);
  expect(r).toMatchObject({ state: "cloud" });
  expect(saved()).toHaveLength(101);
});

it("T-256: gộp xung đột khi trên máy đã có danh sách mới hơn: hình của thiết bị kia vẫn nằm trên máy", async () => {
  const t = await tab();
  await open(t);
  await t.syncDrawings("FPT", [line("a")]);
  seed(["a", "khac"]);
  rows.get("u1|FPT")!.primitives = [t.loadLocal("FPT").primitives[0], line("khac")];
  const mine = t.loadLocal("FPT").primitives;
  // Lần lưu thứ hai không bao giờ tới máy chủ (đóng tab giữa chừng): chỉ còn bản trên máy sau lần thứ nhất.
  let puts = 0, hang = false;
  net.api = async (p, i) => { if (hang) return new Promise(() => {}); const r = api(p, i); if (i?.method === "PUT" && ++puts === 2) return r.then((v) => { hang = true; return v; }); return r; };
  const p1 = t.syncDrawings("FPT", [...mine, line("b")]);
  void t.syncDrawings("FPT", [...t.loadLocal("FPT").primitives, line("c")]);
  await p1;
  expect(onDisk(t)).toEqual(["a", "b", "c", "khac"]);
  // Tải lại trang: hình của thiết bị kia không bị coi là "đã xoá".
  net.api = api;
  await open(await tab());
  expect(saved()).toEqual(["a", "b", "c", "khac"]);
});
