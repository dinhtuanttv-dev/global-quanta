// @vitest-environment node
// T-257: mất phản hồi khi lưu; hai tab cùng mất mạng. Máy chủ là module Gateway thật, kho giả.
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

it("T-257: máy chủ đã nhận hình nhưng mất phản hồi, người dùng xoá rồi lưu lại: hình không sống lại", async () => {
  const t = await tab();
  await open(t);
  await t.syncDrawings("FPT", [line("a")]);
  const a = t.loadLocal("FPT").primitives[0], x = line("x");
  net.api = async (p, i) => { const r = await api(p, i); if (i?.method === "PUT") throw new TypeError("mất phản hồi"); return r; };
  await t.syncDrawings("FPT", [a, x]);
  expect(saved()).toEqual(["a", "x"]);
  net.api = api;
  const r = await t.syncDrawings("FPT", [a]);
  expect(saved()).toEqual(["a"]);
  expect(r.primitives.map((p) => p.id)).toEqual(["a"]);
});

it("T-257: hai tab cùng mất mạng, mỗi tab vẽ một hình rồi cùng đóng: mở lại còn cả hai", async () => {
  seed(["a"]);
  const t1 = await tab(), t2 = await tab();
  const l1 = await open(t1), l2 = await open(t2);
  net.api = down;
  // chart ghi máy NGAY rồi mới đẩy lên tài khoản
  const x = [...l1, line("x")], y = [...l2, line("y")];
  t1.keepLocal?.("FPT", x);
  await t1.syncDrawings("FPT", x);
  t2.keepLocal?.("FPT", y);
  await t2.syncDrawings("FPT", y);
  expect(onDisk(t2)).toEqual(["a", "x", "y"]);
  net.api = api;
  await open(await tab());
  expect(saved()).toEqual(["a", "x", "y"]);
});

it("T-257: tab xoá hình thì hình không quay lại do tab kia còn giữ", async () => {
  seed(["a", "b"]);
  const t1 = await tab(), t2 = await tab();
  const l1 = await open(t1), l2 = await open(t2);
  net.api = down;
  await t1.syncDrawings("FPT", l1.filter((p) => p.id !== "a"));
  await t2.syncDrawings("FPT", [...l2, line("y")]);
  expect(onDisk(t2)).toEqual(["b", "y"]);
});
