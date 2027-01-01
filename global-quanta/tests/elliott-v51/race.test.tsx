// EW-51 — T09, T29, T60: đổi mã khi phản hồi cũ chưa về, mở lại bản cũ, phát lại, tắt công cụ. Chạy ElliottMapPanel thật với mạng giả.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { SWRConfig } from "swr";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ElliottMapPanel from "../../src/components/MainTabs/TaVnIndex/ElliottMapPanel";
import { buildElliottMap } from "../../src/lib/quant-core/elliott/v5";
import { branches } from "../../src/lib/quant-core/elliott/v51/geometry";
import type { Bar } from "../../src/lib/quant-core/elliott/v51/series";

let root: Root | null = null, host: HTMLElement;
const show = (ui: React.ReactElement) => act(async () => root!.render(ui));
const id = (v: string) => host.querySelector<HTMLElement>(`[data-testid="${v}"]`)!;
const label = <T extends HTMLElement>(v: string) => Array.from(host.querySelectorAll<HTMLElement>(".w51 [aria-label], .w51 label")).map((e) => (e.tagName === "LABEL" ? (e.textContent!.trim().startsWith(v) ? e.querySelector("input") : null) : e.getAttribute("aria-label") === v ? e : null)).find((e) => !!e) as T;
const button = (v: string) => Array.from(host.querySelectorAll<HTMLButtonElement>(".w51 button")).find((b) => b.textContent!.trim() === v)!;
const click = (e: HTMLElement) => act(async () => e.click());
const set = (e: HTMLInputElement | HTMLSelectElement, v: string) => act(async () => {
  Object.getOwnPropertyDescriptor(e instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype, "value")!.set!.call(e, v);
  e.dispatchEvent(new Event(e instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
});

const series = (seed: number, scale = 1) => {
  let x = 100;
  return Array.from({ length: 4200 }, (_, i): Bar | null => {
    const d = new Date(Date.UTC(2010, 0, 1 + i));
    if (d.getUTCDay() % 6 === 0) return null;
    const open = x;
    seed = (seed * 16807) % 2147483647;
    x *= 1 + (seed / 2147483647 - 0.48) * 0.05;
    return { date: d.toISOString().slice(0, 10), open: open * scale, close: x * scale, low: Math.min(x, open) * 0.99 * scale, high: Math.max(x, open) * 1.01 * scale, volume: 5000 };
  }).filter((b): b is Bar => !!b);
};
const A = series(7), B = series(33);
const OLD = "2020-01-02T10:00:00.000Z";
const waiting: { url: string; send: (body: unknown) => void }[] = [];
beforeEach(() => {
  localStorage.clear();
  waiting.length = 0;
  vi.stubEnv("VITE_MARKET_GATEWAY_ENABLED", "true");
  vi.stubGlobal("fetch", (input: RequestInfo | URL) => {
    const url = String(input);
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    if (url.includes("/study/snapshots")) {
      const symbol = new URL(url, "http://x").searchParams.get("symbol");
      return Promise.resolve(json({ symbol, exchange: "HOSE", versions: symbol === "AAA" ? [{ id: "AAA@1", seq: 1, reason: "first", receivedAt: OLD, asOf: "2020-01-02", hash: "h", changed: null }] : [] }));
    }
    if (url.includes("/study/snapshot?")) return new Promise<Response>((ok) => waiting.push({ url, send: (body) => ok(json(body)) }));
    return Promise.resolve(json({}, 404));
  });
});
afterEach(async () => { await act(async () => root?.unmount()); root = null; host?.remove(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
let cache = new Map();
const view = (ticker: string, bars: Bar[]) => <SWRConfig value={{ provider: () => cache, dedupingInterval: 0 }}><ElliottMapPanel study ticker={ticker} bars={bars} /></SWRConfig>;
const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 30)); });
async function open(ticker: string, bars: Bar[]) {
  await import("../../src/components/MainTabs/TaVnIndex/WaveStudy");
  cache = new Map();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await show(view(ticker, bars));
  await click(id("ew5-tab-study"));
  await tick();
}
const text = () => id("ew51-study").textContent!;

it("T29 · bản dữ liệu cũ của mã A về muộn không lọt vào mã B; quay lại A mở đúng bản đó", async () => {
  await open("AAA", A);
  await set(label("Bản dữ liệu"), OLD);
  await tick();
  expect(waiting).toHaveLength(1);
  expect(waiting[0].url).toContain("AAA");
  await show(view("BBB", B));
  await tick();
  const before = text();
  expect(before).toContain("BBB");
  const old = series(7, 9).filter((b) => b.date <= "2020-01-02");
  await act(async () => waiting[0].send({ rows: old.map((b) => [b.date, b.open, b.high, b.low, b.close, b.volume]) }));
  await tick();
  expect(text()).toBe(before);
  await show(view("AAA", A));
  await tick();
  expect(text()).not.toContain("2020-01-02 ·"); // mặc định luôn là dữ liệu hiện tại
  await set(label("Bản dữ liệu"), OLD);
  await tick();
  expect(text()).toContain("AAA");
  expect(text()).toContain("2020-01-02");
}, 60_000);

it("T60 · lưu, phát lại hai lần, tắt rồi mở lại: sổ có đúng một dòng, v5 còn nguyên, mã khác không thấy", async () => {
  await open("AAA", A);
  await click(button("Nhật ký"));
  const fill = async () => {
    await set(label("Ngưỡng"), "4000");
    await set(label("Lý do"), "Bản thử T60");
  };
  await fill();
  const lock = () => button("Khóa bản mới");
  const address = label<HTMLSelectElement>("Địa chỉ sóng");
  for (const v of Array.from(address.options, (o) => o.value)) { if (!lock().disabled) break; await set(address, v); }
  expect(lock().disabled).toBe(false);
  await fill();
  await click(lock());
  await tick();
  const count = () => (text().match(/Bản thử T60/g) ?? []).length;
  expect(count()).toBe(1);
  const saved = JSON.stringify({ ...localStorage });
  for (let n = 0; n < 2; n++) { await click(label("Lùi kỳ")); await click(label("Tiến kỳ")); }
  await tick();
  expect(count()).toBe(1);
  await click(id("ew5-tab-lib"));
  expect(id("ew5-tree")).toBeTruthy();
  await click(id("ew5-tab-study"));
  expect(count()).toBe(1);
  expect(JSON.stringify({ ...localStorage })).toBe(saved);
  await show(view("BBB", B));
  await tick();
  expect(count()).toBe(0);
}, 60_000);

it("T09 · địa chỉ sóng đọc được không cần ký tự khoanh tròn, giữ đường cha con và không đổi khi vẽ lại", () => {
  const make = () => branches(buildElliottMap(A.map((b) => ({ ...b, time: b.date, volume: 1 })), { symbol: "AAA" }).counts[0].structure).map((b) => [b.key, b.address]);
  const list = make();
  expect(list.length).toBeGreaterThan(3);
  for (const [, address] of list) expect(address).toMatch(/^[\x20-\x7e›·À-ỹ]+$/);
  for (const [key, address] of list.slice(1)) expect(address.startsWith(list.find(([k]) => k === key.replace(/\.[^.]+$/, ""))![1])).toBe(true);
  expect(new Set(list.map(([k]) => k)).size).toBe(list.length);
  expect(make()).toEqual(list);
});
