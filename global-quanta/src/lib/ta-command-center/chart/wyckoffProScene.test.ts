// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { ProResult, ProStructure } from "../../quant-core/wyckoffPro/engine";
import type { OhlcvBar } from "../types";
import { WYCKOFF_PRO_MAX_STRUCTURES, wyckoffProItems } from "./wyckoffProScene";
import { buildScene } from "./buildScene";

const bar = (date: string, close: number): OhlcvBar => ({ date, open: close, high: close, low: close, close, volume: 1 });
// Chart Tuần gắn nến vào Thứ Hai; lịch sử dài gắn vào phiên cuối tuần (Thứ Sáu).
const chart = ["2026-01-05", "2026-01-12", "2026-01-19", "2026-01-26", "2026-02-02"].map((d) => bar(d, 20));
const hist = ["2026-01-09", "2026-01-16", "2026-01-23", "2026-01-30", "2026-02-06"].map((date) => ({ date, close: 10 })); // chart = 2× lịch sử

const st = (o: Partial<ProStructure>): ProStructure => ({
  id: "x", stopped: "down", climax: true, kind: "accumulation", side: "long", schematic: null, startIndex: 0, start: "2026-01-09", createdIndex: 1,
  endIndex: null, end: null, status: "active", support: 8, resistance: 12, phase: "B",
  phases: [{ phase: "A", fromIndex: 0, from: "2026-01-09" }, { phase: "B", fromIndex: 2, from: "2026-01-23" }],
  events: [{ type: "SC", index: 0, date: "2026-01-09", price: 8, confirmedIndex: 1, confirmedDate: "2026-01-16" }, { type: "AR", index: 1, date: "2026-01-16", price: 12, confirmedIndex: 2, confirmedDate: "2026-01-23" }],
  ...o,
});
const res = (structures: ProStructure[], current: ProStructure | null): ProResult => ({ version: "wy-pro-1.0", tf: "W", params: {} as ProResult["params"], structures, current });

describe("Lớp chart Wyckoff Pro", () => {
  it("ngày lịch sử dài (Thứ Sáu) → nến chart Thứ Hai cùng tuần; giá nhân hệ số chart / lịch sử", () => {
    const s = st({});
    const items = wyckoffProItems({ result: res([s], s), hist }, chart);
    const zone = items.find((i) => i.kind === "zone" && i.label?.text.startsWith("Wyckoff Pro"));
    expect(zone).toMatchObject({ kind: "zone", t1: "2026-01-05", t2: null, top: 24, bottom: 16 });
    expect(zone && "label" in zone && zone.label?.text).toContain("thử nghiệm");
    const sc = items.find((i) => i.kind === "text" && i.label?.text === "SC");
    expect(sc).toMatchObject({ t: "2026-01-05", price: 16 });
    // Dải pha: A (đóng) + B (đang chạy, kéo tới nến cuối).
    const phases = items.filter((i) => i.kind === "zone" && i.label?.text.startsWith("Phase"));
    expect(phases.map((p) => (p.kind === "zone" ? [p.t1, p.t2] : null))).toEqual([["2026-01-05", "2026-01-19"], ["2026-01-19", null]]);
  });

  it("cấu trúc bắt đầu trước nến đầu tiên của chart vẫn quy đổi giá (không rơi về hệ số 1)", () => {
    const s = st({ start: "2025-12-05", phases: [{ phase: "B", fromIndex: 0, from: "2025-12-05" }] });
    const items = wyckoffProItems({ result: res([s], s), hist: [{ date: "2025-12-05", close: 10 }, ...hist] }, chart);
    expect(items.find((i) => i.kind === "zone" && i.label?.text.startsWith("Wyckoff Pro"))).toMatchObject({ t1: "2026-01-05", top: 24, bottom: 16 });
  });

  it("chỉ vẽ tối đa vài cấu trúc gần nhất; cấu trúc cũ mờ, có ngày kết thúc; không dải pha", () => {
    const old = Array.from({ length: 5 }, (_, i) => st({ id: `o${i}`, status: "done", end: "2026-01-23", phase: "E" }));
    const items = wyckoffProItems({ result: res(old, null), hist }, chart);
    const zones = items.filter((i) => i.kind === "zone" && i.label?.text.startsWith("Wyckoff Pro"));
    expect(zones).toHaveLength(WYCKOFF_PRO_MAX_STRUCTURES);
    expect(zones[0]).toMatchObject({ t2: "2026-01-19" });
    expect(items.some((i) => i.kind === "zone" && i.label?.text.startsWith("Phase"))).toBe(false);
  });

  it("buildScene chỉ vẽ khi bật lớp wyckoffPro (mặc định tắt)", () => {
    const s = st({});
    const base = { bars: chart, smc: { obs: [], fvgs: [], bos: [], choch: [], liquidity: [], sweeps: [], totals: {} } as never, wyckoff: null, primitives: [], draft: null, elliottDraft: [], fibExtension: false, highlight: null, wyckoffPro: { result: res([s], s), hist } };
    const off = buildScene({ ...base, layers: { wyckoffPro: false } as never } as never);
    const on = buildScene({ ...base, layers: { wyckoffPro: true } as never } as never);
    const has = (sc: ReturnType<typeof buildScene>) => sc.items.some((i) => "label" in i && !!i.label?.text.startsWith("Wyckoff Pro"));
    expect(has(off)).toBe(false);
    expect(has(on)).toBe(true);
  });
});
