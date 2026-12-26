// @vitest-environment node
// T-252 — rà soát trước khi lên bản thật: lưu hình với máy chủ THẬT (module Gateway, kho giả), nhiều tab / thiết bị / phiên bản giao diện cùng ghi.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DrawnPrimitive } from "../DrawingManager";
import { MarketApiError } from "../../../services/marketDataClient";
import { SHAPE_KINDS } from "./shapes";
// @ts-expect-error -- module JS của Gateway (không có khai báo kiểu)
import * as gateway from "../../../../backend/src/market/watchlists/userChartState.js";

type Row = { user_id: string; symbol: string; primitives: Shape[]; updated_at: string };
type Shape = { id: string; toolType: string; kind?: string; createdAt: number; name?: string; points?: object[]; style?: object };
const net = vi.hoisted(() => ({ api: null as null | ((params: { symbol: string }, init?: { method?: string; body?: string }) => Promise<unknown>), user: "u1", store: new Map<string, string>(), full: false }));
vi.mock("../../../services/marketDataClient", async (orig) => ({ ...(await orig<object>()), isMarketGatewayEnabled: () => true, fetchMarketJson: (_p: string, params: { symbol: string }, init?: object) => net.api!(params, init as never) }));
vi.mock("../../../services/api", async (orig) => ({ ...(await orig<object>()), getAccessToken: async () => "phien-thu" }));
vi.mock("../userScope", () => ({ userScope: () => net.user, readScoped: (k: string) => net.store.get(`${k}@${net.user}`) ?? null, writeScoped: (k: string, v: string) => { if (!net.full) net.store.set(`${k}@${net.user}`, v); } }));

const rows = new Map<string, Row>(), puts: { primitives: Shape[] }[] = [];
let clock = 0;
const db = {
  selectRows: async (_t: string, q: { eq: { user_id: string; symbol: string } }) => { const r = rows.get(`${q.eq.user_id}|${q.eq.symbol}`); return r ? [structuredClone(r)] : []; },
  // jsonb trả khoá theo thứ tự khác lúc gửi -> đảo thứ tự khoá để so sánh không dựa vào thứ tự
  upsertRows: async (_t: string, list: Row[]) => { for (const r of list) rows.set(`${r.user_id}|${r.symbol}`, { ...structuredClone(r), primitives: r.primitives.map((p) => Object.fromEntries(Object.entries(structuredClone(p)).reverse()) as never) }); },
};
const api: NonNullable<typeof net.api> = async ({ symbol }, init) => {
  const user = net.user;
  try {
    if (init?.method !== "PUT") return JSON.parse(JSON.stringify(await gateway.getUserChartState(db, user, symbol)));
    const body = JSON.parse(init.body!); puts.push(body);
    return JSON.parse(JSON.stringify(await gateway.saveUserChartState(db, user, symbol, body, new Date(1.8e12 + 1000 * ++clock))));
  } catch (e) { const x = e as { statusCode?: number; message: string; current?: object }; throw new MarketApiError(x.message, x.statusCode ?? 500, x.current ? { current: x.current } : {}); }
};
/** Một tab trình duyệt = một bản riêng của module (trạng thái đồng bộ nằm trong bộ nhớ của tab). */
type Store = typeof import("../chartDrawingsStore");
const tab = async (): Promise<Store> => { vi.resetModules(); return import("../chartDrawingsStore"); };
const open = async (s: Store): Promise<DrawnPrimitive[]> => {
  const local = s.loadLocal("FPT"), best = s.resolveOnLoad(local, await s.loadCloud("FPT"));
  s.saveLocal("FPT", best);
  return best.dirty ? (await s.syncDrawings("FPT", best.primitives)).primitives : best.primitives;
};
/** Máy khác: kho máy riêng. */
const onDevice = async <T>(m: Map<string, string>, fn: () => Promise<T>): Promise<T> => { const keep = net.store; net.store = m; try { return await fn(); } finally { net.store = keep; } };

const A = { date: "2026-10-01", price: 10 }, B = { date: "2026-10-09", price: 12 };
let n = 0;
const line = (id: string, more: object = {}) => ({ id, toolType: "trendline", p1: A, p2: B, createdAt: ++n, ...more }) as unknown as DrawnPrimitive;
const future = (id: string, more: object = {}): Shape => ({ id, toolType: "shape", kind: "pitchfork", points: [A, B, A], createdAt: ++n, ...more });
const seed = (primitives: unknown[]) => rows.set("u1|FPT", { user_id: "u1", symbol: "FPT", primitives: primitives as Shape[], updated_at: "2026-01-01T00:00:00.000Z" });
const saved = () => (rows.get("u1|FPT")?.primitives ?? []).map((p) => p.id).sort();
beforeEach(() => { net.api = api; net.user = "u1"; net.full = false; net.store = new Map(); rows.clear(); puts.length = 0; clock = 0; });
afterEach(() => { vi.resetModules(); });

describe("hình kiểu mới gặp giao diện cũ", () => {
  const put = (primitives: unknown[], more: object = {}) => gateway.saveUserChartState(db, "u1", "FPT", { primitives, ...more }, new Date(1.9e12 + ++clock));
  it("tab cũ (không khai kiểu) lưu lại: hình kiểu mới còn, hình kiểu cũ đã xoá thì mất thật", async () => {
    seed([line("a"), line("b"), future("k")]);
    await put([line("a"), line("c")]);
    expect(saved()).toEqual(["a", "c", "k"]);
  });
  it("đường dọc (T-249) còn nguyên khi tab trước T-248 lưu lại", async () => {
    seed([line("a"), { id: "v", toolType: "shape", kind: "vline", points: [A], createdAt: 2 }]);
    await put([line("a")]);
    expect(saved()).toEqual(["a", "v"]);
  });
  it("tab cũ gửi lại nét cọ và hình có màu: giữ vị trí trong nến và kiểu dáng; đã dời thì theo bản mới gửi", async () => {
    const pts = Array.from({ length: 5 }, (_, i) => ({ ...A, price: 10 + i, f: 0.1 + i / 10 })), bare = pts.map(({ date, price }) => ({ date, price }));
    const brush = { id: "br", toolType: "shape", kind: "brush", points: pts, createdAt: 1, style: { color: "#ffffff" } };
    seed([brush]);
    await put([{ ...brush, points: bare, style: undefined }]);
    expect(rows.get("u1|FPT")!.primitives[0]).toEqual(brush);
    await put([{ ...brush, points: bare.map((p) => ({ ...p, price: p.price + 1 })), style: undefined }]);
    expect(rows.get("u1|FPT")!.primitives[0].points).toEqual(bare.map((p) => ({ ...p, price: p.price + 1 })));
  });
  it("giao diện khai đủ kiểu: xoá là xoá; kiểu chưa khai được giữ; danh sách khai hỏng không làm mất hình", async () => {
    seed([line("a"), future("k")]);
    await put([], { kinds: [...SHAPE_KINDS, "pitchfork"] });
    expect(saved()).toEqual([]);
    seed([line("a"), future("k")]);
    await put([], { kinds: SHAPE_KINDS });
    expect(saved()).toEqual(["k"]);
    await put([], { kinds: [null, {}, 5] });
    expect(saved()).toEqual(["k"]);
  });
  it("hình được giữ lại vẫn tính vào mức: quá mức thì từ chối, không cắt bớt", async () => {
    seed(Array.from({ length: 400 }, (_, i) => future(`k${i}`)));
    await expect(put(Array.from({ length: 101 }, (_, i) => line(`l${i}`)))).rejects.toMatchObject({ statusCode: 400 });
    expect(saved()).toHaveLength(400);
  });
  it("bản mới sửa rồi xoá hình kiểu mới: tab bản cũ hơn không đè lại, không làm sống lại", async () => {
    seed([line("a"), future("k", { name: "cũ" })]);
    const t = await tab(), list = await open(t);
    expect(list.map((p) => p.id)).toEqual(["a"]);
    rows.set("u1|FPT", { ...rows.get("u1|FPT")!, primitives: [line("a") as never, future("k", { name: "mới sửa" })], updated_at: "2026-01-02T00:00:00.000Z" });
    await t.syncDrawings("FPT", [...list, line("b")]);
    expect(rows.get("u1|FPT")!.primitives.find((p) => p.id === "k")!.name).toBe("mới sửa");
    rows.set("u1|FPT", { ...rows.get("u1|FPT")!, primitives: rows.get("u1|FPT")!.primitives.filter((p) => p.id !== "k"), updated_at: "2027-06-01T00:00:00.000Z" });
    await t.syncDrawings("FPT", [...list, line("c")]);
    expect(saved()).not.toContain("k");
  });
});

describe("máy chủ bản cũ", () => {
  it("bỏ mất hình kiểu lạ: báo rõ, không ghi là đã lưu", async () => {
    const t = await tab();
    await open(t);
    net.api = async (_p, init) => { const b = JSON.parse(init!.body!) as { primitives: Shape[] }; return { primitives: b.primitives.filter((p) => p.kind !== "brush"), updatedAt: "v9" }; };
    const brush = { id: "br", toolType: "shape", kind: "brush", points: [A, B], createdAt: 5 } as unknown as DrawnPrimitive;
    expect(await t.syncDrawings("FPT", [line("a"), brush])).toMatchObject({ state: "rejected", reason: expect.stringContaining("1 hình") });
    expect(t.loadLocal("FPT")).toMatchObject({ dirty: true, updatedAt: "v9" });
    expect(t.loadLocal("FPT").primitives.map((p) => p.id)).toEqual(["a", "br"]);
  });
});

describe("bản lưu trên máy sau khi đổi phiên bản giao diện", () => {
  it("kiểu trước đây lạ nay vẽ được -> hiện; kiểu lạ nằm lẫn trong danh sách -> giữ, không mất; không nhân đôi", async () => {
    const t = await tab(), ray = { id: "r", toolType: "shape", kind: "ray", points: [A, B], createdAt: 3 };
    net.store.set("gq.ta.drawings.v1:FPT@u1", JSON.stringify({ primitives: [line("a"), future("k")], opaque: [ray, line("a")], updatedAt: "v1", dirty: false }));
    const l = t.loadLocal("FPT");
    expect(l.primitives.map((p) => p.id)).toEqual(["a", "r"]);
    expect(l.opaque!.map((p) => p.id)).toEqual(["k"]);
  });
});

describe("nhiều tab và thiết bị cùng ghi", () => {
  it("hai tab cùng trình duyệt: hình của cả hai đều lên tài khoản", async () => {
    const t1 = await tab(), l1 = await open(t1), t2 = await tab(), l2 = await open(t2);
    await t1.syncDrawings("FPT", [...l1, line("tab1")]);
    const r = await t2.syncDrawings("FPT", [...l2, line("tab2")]);
    expect(r.merged).toBe(true);
    expect(saved()).toEqual(["tab1", "tab2"]);
  });
  it("mình xoá, thiết bị kia thêm: hình đã xoá không sống lại; thiết bị kia vừa sửa hình đó thì giữ bản sửa", async () => {
    seed([line("a"), line("b"), line("c")]);
    const t1 = await tab(), l1 = await open(t1), t2 = await tab(), other = new Map<string, string>();
    await onDevice(other, async () => { const l2 = await open(t2); await t2.syncDrawings("FPT", [...l2.map((p) => (p.id === "c" ? { ...p, name: "sửa" } : p)), line("d")]); });
    const r = await t1.syncDrawings("FPT", l1.filter((p) => p.id === "b"));
    expect(r.primitives.map((p) => p.id).sort()).toEqual(["b", "c", "d"]);
    expect(saved()).toEqual(["b", "c", "d"]);
  });
  it("thiết bị kia xoá, mình thêm: hình họ xoá không sống lại, trừ khi mình vừa sửa nó", async () => {
    seed([line("a"), line("b")]);
    const t1 = await tab(), l1 = await open(t1), t2 = await tab();
    await onDevice(new Map(), async () => { await open(t2); await t2.syncDrawings("FPT", []); });
    await t1.syncDrawings("FPT", [...l1.map((p) => (p.id === "b" ? { ...p, name: "giữ" } : p)), line("c")]);
    expect(saved()).toEqual(["b", "c"]);
  });
  it("mạng chậm: xoá hai hình liên tiếp khi lần lưu trước chưa xong, không hình nào sống lại, không báo gộp", async () => {
    const t = await tab(), a = line("a"), b = line("b");
    await open(t); await t.syncDrawings("FPT", [a, b]);
    let go = () => {}; const gate = new Promise<void>((r) => { go = r; }); let k = 0;
    net.api = async (p, i) => { if (k++ === 0) await gate; return api(p, i); };
    const p1 = t.syncDrawings("FPT", [b]), p2 = t.syncDrawings("FPT", []);
    go(); await p1;
    expect(await p2).toMatchObject({ state: "cloud", merged: false, primitives: [] });
    expect(saved()).toEqual([]);
    expect(t.loadLocal("FPT")).toMatchObject({ primitives: [], dirty: false });
  });
  it("lần lưu trước vừa gộp hình của thiết bị khác thì lần sau không coi là mình đã xoá hình đó", async () => {
    const t = await tab();
    await open(t); await t.syncDrawings("FPT", [line("a")]);
    seed([line("a"), line("khac")]);
    const mine = t.loadLocal("FPT").primitives;
    const p1 = t.syncDrawings("FPT", [...mine, line("b")]), p2 = t.syncDrawings("FPT", [...t.loadLocal("FPT").primitives, line("c")]);
    await p1;
    expect(t.loadLocal("FPT").primitives.map((p) => p.id)).toContain("c"); // kết quả lần trước không đè danh sách mới hơn trên máy
    await p2;
    expect(saved()).toEqual(["a", "b", "c", "khac"]);
  });
  it("vẽ trong lúc máy chủ chưa trả danh sách: giữ hình vừa vẽ, hình vừa xoá không sống lại", async () => {
    const t = await tab();
    const a = line("a"), b = line("b");
    seed([a, b]);
    await open(t);
    const local = t.loadLocal("FPT");
    seed([a, b, line("c")]);
    const cloud = await t.loadCloud("FPT"), best = t.resolveOnLoad(local, cloud, [...local.primitives.filter((p) => p.id !== "a"), line("moi")]);
    expect(best.primitives.map((p) => p.id).sort()).toEqual(["b", "c", "moi"]);
    expect(best.dirty).toBe(true);
  });
  it("xoá hình khi mất mạng (hoặc tải lại trang ngay): mở lại không thấy hình sống lại, kể cả khi thiết bị khác vừa lưu", async () => {
    const a = line("a"), b = line("b");
    seed([a, b]);
    const t = await tab(), l = await open(t);
    net.api = async () => { throw new TypeError("mất mạng"); };
    await t.syncDrawings("FPT", l.filter((p) => p.id === "b"));
    net.api = api;
    expect((await open(await tab())).map((p) => p.id)).toEqual(["b"]);
    expect(saved()).toEqual(["b"]);
    net.api = async () => { throw new TypeError("mất mạng"); };
    const t3 = await tab(); await open(t3); await t3.syncDrawings("FPT", []);
    net.api = api; seed([b, line("moi")]);
    expect((await open(await tab())).map((p) => p.id)).toEqual(["moi"]);
  });
  it("tab thứ hai mở lúc mạng hỏng: lưu sau vẫn gộp, không xoá hình tab thứ nhất vừa vẽ", async () => {
    seed([line("a")]);
    const t1 = await tab(), l1 = await open(t1), t2 = await tab();
    net.api = async () => { throw new TypeError("mất mạng"); };
    const l2 = await open(t2);
    net.api = api;
    await t1.syncDrawings("FPT", [...l1, line("x")]);
    await t2.syncDrawings("FPT", [...l2, line("y")]);
    expect(saved()).toEqual(["a", "x", "y"]);
  });
  it("lần đọc chậm về sau khi đã lưu: đọc lại, không lấy danh sách cũ", async () => {
    const t = await tab();
    let go = () => {}; const gate = new Promise<void>((r) => { go = r; }); let reads = 0;
    net.api = async (p, i) => { const r = await api(p, i); if (i?.method !== "PUT" && reads++ === 0) await gate; return r; };
    const local = t.loadLocal("FPT"), slow = t.loadCloud("FPT");
    await new Promise((r) => setTimeout(r, 5));
    await t.syncDrawings("FPT", [line("x")]); go();
    const doc = await slow;
    expect([reads, doc!.primitives.map((p) => p.id)]).toEqual([2, ["x"]]);
    expect(t.resolveOnLoad(local, doc, []).primitives).toEqual([]); // vừa xoá x trong lúc chờ
  });
  it("bộ nhớ trình duyệt đầy: lần sửa đã lên tài khoản không bị bản cũ trên máy đè lại", async () => {
    seed([line("a", { name: "cũ" })]);
    const t = await tab(), l = await open(t);
    net.full = true;
    expect(await t.syncDrawings("FPT", [{ ...l[0], name: "mới" }])).toMatchObject({ state: "cloud" });
    net.full = false;
    expect((await open(await tab()))[0].name).toBe("mới");
    expect(rows.get("u1|FPT")!.primitives[0].name).toBe("mới");
  });
  it("đổi tài khoản giữa lúc chờ mạng: hình của tài khoản cũ không ghi vào tài khoản mới", async () => {
    const t = await tab();
    await open(t);
    let go = () => {}; const gate = new Promise<void>((r) => { go = r; });
    net.api = async (p, i) => { const r = await api(p, i); await gate; return r; };
    const p1 = t.syncDrawings("FPT", [line("cuaU1")]);
    await new Promise((r) => setTimeout(r, 5));
    net.user = "u2"; go(); await p1;
    expect([...net.store.keys()].filter((k) => k.endsWith("@u2"))).toEqual([]);
  });
});

it("60 chuỗi thao tác ngẫu nhiên trên hai máy, có lúc mất mạng và tải lại trang: không mất hình nào, hình đã xoá không sống lại", async () => {
  const wrong: string[] = [], down = async () => { throw new TypeError("mất mạng"); };
  for (let seedNo = 1; seedNo <= 60; seedNo++) {
    let x = seedNo * 7919;
    const rnd = () => (x = (x * 48271) % 2147483647) / 2147483647, pick = (k: number) => Math.floor(rnd() * k);
    rows.clear(); clock = 0;
    const T = [0, 1].map(() => ({ s: null as unknown as Store, list: [] as DrawnPrimitive[], m: new Map<string, string>() })), alive = new Set<string>(), dead = new Set<string>();
    const reopen = (i: number, bad = 0) => onDevice(T[i].m, async () => { const s = await tab(); net.api = rnd() < bad ? down : api; T[i].list = await open(s); T[i].s = s; net.api = api; });
    await reopen(0); await reopen(1);
    for (let k = 0, id = 0; k < 14; k++) {
      const t = T[pick(2)], r = rnd();
      if (r < 0.2) { await reopen(T.indexOf(t), 0.25); continue; }
      let next = t.list;
      if (r < 0.6 || !next.length) { const p = line(`s${++id}`); alive.add(p.id); next = [...next, p]; } else { const gone = next[pick(next.length)].id; dead.add(gone); alive.delete(gone); next = next.filter((p) => p.id !== gone); }
      net.api = rnd() < 0.25 ? down : api;
      await onDevice(t.m, async () => { const o = await t.s.syncDrawings("FPT", next); t.list = o.merged ? o.primitives : next; });
      net.api = api;
    }
    for (const i of [0, 1, 0, 1]) await reopen(i);
    const now = saved();
    wrong.push(...[...alive].filter((v) => !now.includes(v)).map((v) => `#${seedNo} mất ${v}`), ...[...dead].filter((v) => now.includes(v)).map((v) => `#${seedNo} sống lại ${v}`));
  }
  expect(wrong).toEqual([]);
}, 60_000);
