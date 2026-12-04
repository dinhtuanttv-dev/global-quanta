// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { ProResult, ProStructure } from "../../quant-core/wyckoffPro/engine";
import type { OhlcvBar } from "../types";
import { WYCKOFF_PRO_MAX_STRUCTURES, schematicPhases, wyckoffProItems } from "./wyckoffProScene";
import { buildScene } from "./buildScene";

const bar = (date: string, close: number): OhlcvBar => ({ date, open: close, high: close, low: close, close, volume: 1 });
// Chart Tuần gắn nến vào Thứ Hai; lịch sử dài gắn vào phiên cuối tuần (Thứ Sáu).
const chart = ["2026-01-05", "2026-01-12", "2026-01-19", "2026-01-26", "2026-02-02"].map((d) => bar(d, 20));
const hist = ["2026-01-09", "2026-01-16", "2026-01-23", "2026-01-30", "2026-02-06"].map((date) => ({ date, close: 10 })); // chart = 2× lịch sử

const st = (o: Partial<ProStructure>): ProStructure => ({
  id: "x", stopped: "down", climax: true, kind: "accumulation", side: "long", schematic: null, startIndex: 0, start: "2026-01-09", createdIndex: 1,
  endIndex: null, end: null, closedIndex: null, status: "active", support: 8, resistance: 12, phase: "B",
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
    // G1: điểm đánh dấu tại sự kiện; nhãn pha A + B (hiện tại); 1 đường dọc ranh giới A|B tại nến 19/01; Kháng cự / Hỗ trợ.
    expect(items.some((i) => i.kind === "ring" && i.t === "2026-01-05" && i.price === 16)).toBe(true);
    const phases = items.filter((i) => i.kind === "text" && i.label.text.startsWith("Phase")).map((i) => (i.kind === "text" ? i.label.text : ""));
    expect(phases).toEqual(["Phase A", "Phase B (hiện tại)"]);
    const bounds = items.filter((i) => i.kind === "segment");
    expect(bounds).toHaveLength(1);
    expect(bounds[0]).toMatchObject({ a: { t: "2026-01-19" }, b: { t: "2026-01-19" } });
    expect(items.filter((i) => i.kind === "hline").map((i) => (i.kind === "hline" ? [i.label?.text, i.price] : null))).toEqual([["Kháng cự", 24], ["Hỗ trợ", 16]]);
  });

  it("cấu trúc bắt đầu trước nến đầu tiên của chart vẫn quy đổi giá (không rơi về hệ số 1)", () => {
    const s = st({ start: "2025-12-05", phases: [{ phase: "B", fromIndex: 0, from: "2025-12-05" }] });
    const items = wyckoffProItems({ result: res([s], s), hist: [{ date: "2025-12-05", close: 10 }, ...hist] }, chart);
    expect(items.find((i) => i.kind === "zone" && i.label?.text.startsWith("Wyckoff Pro"))).toMatchObject({ t1: "2026-01-05", top: 24, bottom: 16 });
  });

  it("biên mở rộng: ST trong B thủng hỗ trợ → đường nét đứt thứ hai; nhãn sơ đồ #1/#2 + mẫu gần nhất", () => {
    const s = st({ side: "long", kind: "accumulation", schematic: 2, phase: "D",
      events: [...st({}).events, { type: "ST", index: 2, date: "2026-01-23", price: 8.5, confirmedIndex: 2, confirmedDate: "2026-01-23" },
        { type: "ST-B", index: 3, date: "2026-01-30", price: 7, confirmedIndex: 3, confirmedDate: "2026-01-30" },
        { type: "SOS", index: 4, date: "2026-02-06", price: 13, confirmedIndex: 4, confirmedDate: "2026-02-06" }] });
    const items = wyckoffProItems({ result: res([s], s), hist }, chart);
    expect(items.find((i) => i.kind === "hline" && i.label?.text.startsWith("biên mở rộng"))).toMatchObject({ price: 14, dash: [3, 3] });
    const zone = items.find((i) => i.kind === "zone" && i.label?.text.startsWith("Wyckoff Pro"));
    expect(zone && "label" in zone && zone.label?.text).toMatch(/Tích luỹ #2 · Phase D · gần mẫu Tích luỹ #2 \d\/\d/);
  });

  it("cấu trúc thất bại ẩn mặc định, hiện khi bật showFailed", () => {
    const failed = st({ id: "f", status: "failed", end: "2026-01-23" });
    const ok = st({ id: "d", status: "done", end: "2026-01-30" });
    const count = (o?: { showFailed?: boolean }) => wyckoffProItems({ result: res([failed, ok], null), hist }, chart, o).filter((i) => i.kind === "zone").length;
    expect(count()).toBe(1);
    expect(count({ showFailed: true })).toBe(2);
  });

  it("chỉ vẽ tối đa vài cấu trúc gần nhất; cấu trúc cũ mờ, có ngày kết thúc; không dải pha", () => {
    const old = Array.from({ length: 5 }, (_, i) => st({ id: `o${i}`, status: "done", end: "2026-01-23", phase: "E" }));
    const items = wyckoffProItems({ result: res(old, null), hist }, chart);
    const zones = items.filter((i) => i.kind === "zone" && i.label?.text.startsWith("Wyckoff Pro"));
    expect(zones).toHaveLength(WYCKOFF_PRO_MAX_STRUCTURES);
    expect(zones[0]).toMatchObject({ t2: "2026-01-19" });
    expect(items.some((i) => (i.kind === "text" || i.kind === "zone") && i.label?.text.startsWith("Phase"))).toBe(false);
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

  it("ranh giới pha kiểu sơ đồ: không lùi; pha hiện tại quay lại sau phá vỡ thất bại được đánh dấu", () => {
    const ph = (x: string, from: string) => ({ phase: x as "A", fromIndex: 0, from });
    const marks = schematicPhases({ phase: "B", phases: [ph("A", "a"), ph("B", "b"), ph("D", "d1"), ph("B", "b2"), ph("D", "d2"), ph("B", "b3")] });
    expect(marks).toEqual([{ phase: "A", from: "a" }, { phase: "B", from: "b" }, { phase: "D", from: "d1" }, { phase: "B", from: "b3", back: true }]);
    expect(schematicPhases({ phase: "C", phases: [ph("A", "a"), ph("B", "b"), ph("C", "c")] })).toHaveLength(3);
  });

  it("sự kiện cùng loại liền nhau gộp thành một nhãn ×n tại điểm cực trị", () => {
    const ua = (i: number, price: number) => ({ type: "UA" as const, index: 10 + i, date: chart[i].date, price, confirmedIndex: 10 + i, confirmedDate: chart[i].date });
    const s = st({ events: [...st({}).events, ua(2, 12.5), ua(3, 13), ua(4, 12.2)] });
    const texts = wyckoffProItems({ result: res([s], s), hist }, chart).filter((i) => i.kind === "text" && i.label.text.startsWith("UA"));
    expect(texts).toHaveLength(1);
    expect(texts[0]).toMatchObject({ t: "2026-01-26", price: 26, label: { text: "UA ×3" } });
  });

  it("G2: vẽ Creek + JAC/LPS của cấu trúc hiện tại (nhạt, có dấu ·); không vẽ PS/Test", () => {
    const s = st({ side: "long" });
    const ann = {
      levels: [{ structureId: "x", kind: "creek" as const, price: 11, fromIndex: 2, from: "2026-01-23", points: [] }],
      events: [
        { structureId: "x", type: "JAC" as const, index: 3, date: "2026-01-30", price: 11.5, confirmedIndex: 3, confirmedDate: "2026-01-30" },
        { structureId: "x", type: "PS" as const, index: 0, date: "2026-01-09", price: 9, confirmedIndex: 1, confirmedDate: "2026-01-16" },
      ],
    };
    const items = wyckoffProItems({ result: res([s], s), hist, ann }, chart);
    expect(items.find((i) => i.kind === "hline" && i.label?.text === "Creek (chú thích)")).toMatchObject({ price: 22, t1: "2026-01-19" });
    expect(items.some((i) => i.kind === "text" && i.label.text === "JAC·")).toBe(true);
    expect(items.some((i) => i.kind === "text" && i.label.text === "PS·")).toBe(false);
  });

  it("Ngày ↔ Tuần: vẽ mờ range Tuần chứa cấu trúc hiện tại + ghi quan hệ phía trong nhãn", () => {
    const s = st({ side: "long" });
    const links = [{ dayId: "x", relation: "opposite" as const, knownFrom: "2026-01-09",
      week: { id: "W1", kind: "distribution" as const, side: "short" as const, phaseAtStart: "B" as const, phaseNow: "D" as const, status: "active" as const, support: 9, resistance: 13, start: "2026-01-09", end: null } }];
    const items = wyckoffProItems({ result: res([s], s), hist, links }, chart);
    expect(items.find((i) => i.kind === "zone" && i.label?.text.startsWith("Tuần:"))).toMatchObject({ top: 26, bottom: 18, label: { text: "Tuần: Phân phối · Phase D" } });
    const z = items.find((i) => i.kind === "zone" && i.label?.text.startsWith("Wyckoff Pro"));
    expect(z && "label" in z && z.label?.text).toContain("Tuần NGƯỢC phía");
  });
});
