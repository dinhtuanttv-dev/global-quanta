// EW-65 (cờ elliottRead): dòng so phiên trước và hai đường của nêm / tam giác.
import { describe, expect, it } from "vitest";
import { parseMarketFeatures } from "../../../hooks/useMarketFeatures";
import { channelItems } from "../../ta-command-center/chart/elliottStdScene";
import type { OhlcvBar } from "../../ta-command-center/types";
import type { V4Model, V4Row } from "./v4/panelModel";
import type { ElliottMap, WaveCount } from "./v5";
import type { PinNote } from "./v52/map";
import { changeNote } from "./v52/panel";

const leg = (start: [string, number], end: [string, number], dir: 1 | -1, token: string) => ({ level: 1, degree: "Minor", kind: "leg", pattern: null, label: token, token, dir, start: { time: start[0], price: start[1] }, end: { time: end[0], price: end[1] }, complete: true, children: [] });
const count = (id: string, title: string, lv: number | null): WaveCount => ({ id, title, rank: 1, pinned: false, status: "developing", source: "engine", hardInvalidation: lv == null ? null : { price: lv, side: "below", text: "mốc" },
  structure: { level: 2, degree: "Intermediate", kind: "motive", pattern: "IM", label: "", token: null, dir: 1, start: { time: "2024-01-01", price: 900 }, end: { time: "2024-01-03", price: 1100 }, complete: false, children: [leg(["2024-01-01", 900], ["2024-01-02", 1000], 1, "1")] } }) as unknown as WaveCount;
const map = (counts: WaveCount[], activeId: string, pin?: PinNote) => ({ counts, activeId, ...(pin ? { pin } : {}) }) as unknown as ElliottMap & { pin?: PinNote };
const bar = (time: string, low: number) => ({ time, open: low + 5, high: low + 10, low, close: low + 5, volume: 1 });
const OLD = count("X|e52|IM|2024-01-01", "Xung lực ↑ · Primary", 950), NEW = count("X|e52|LD|2024-01-01", "Nêm mở đầu ↑ · Primary", 800);

describe("EW-65 · dòng so phiên trước", () => {
  const prev = map([OLD], OLD.id);
  it("nến cuối phá mốc của cả cách đếm cũ: nêu mốc", () => {
    expect(changeNote(prev, map([NEW], NEW.id), NEW, [bar("2024-01-03", 1000), bar("2024-01-04", 940)])).toBe("Đổi cách đếm vì giá thủng 950, mốc sai của cách cũ (Xung lực ↑).");
  });
  it("không phá mốc: giữ câu cũ", () => {
    expect(changeNote(prev, map([NEW], NEW.id), NEW, [bar("2024-01-03", 1000), bar("2024-01-04", 990)])).toMatch(/^Đổi cách đếm chính so với phiên trước:/);
  });
  it("đang ghim mà phiên trước không áp được ghim: so với đúng cách đếm đó, không báo đổi", () => {
    const pinned = { ...NEW, pinned: true } as WaveCount, ok = { ok: true, by: "engine", same: false, top: null } as const;
    const before = map([OLD, NEW], OLD.id, { ok: false, reason: "thiếu phiên" });
    expect(changeNote(before, map([pinned], pinned.id, ok), pinned, [bar("2024-01-03", 1000)])).toBe("Không đổi cách đếm chính so với phiên trước.");
    expect(changeNote(map([OLD], OLD.id), map([pinned], pinned.id, ok), pinned, [bar("2024-01-03", 1000)])).toBeNull();
  });
});

describe("EW-65 · đường nêm và tam giác", () => {
  const day = (i: number) => new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10);
  // Sóng 1..4 của nêm: đỉnh 1 và 3 tăng chậm, đáy 2 và 4 tăng nhanh hơn -> hai đường hội tụ.
  const P: [number, number][] = [[0, 100], [10, 130], [20, 110], [30, 140], [40, 128]];
  const bars = Array.from({ length: 50 }, (_, i) => { const k = P.findIndex(([x]) => x > i), [a, b] = k < 0 ? [P[4], [49, 100] as [number, number]] : [P[k - 1], P[k]]; const v = a[1] + ((b[1] - a[1]) * (i - a[0])) / (b[0] - a[0]); return { date: day(i), open: v, high: v + 1, low: v - 1, close: v, volume: 1 }; }) as unknown as OhlcvBar[];
  const row = (pattern: string) => ({ degree: "Minor", node: { kind: pattern === "TR" ? "corrective" : "motive", pattern, children: P.slice(1).map(([i, y], k) => leg([day(P[k][0]), P[k][1]], [day(i), y], k % 2 ? -1 : 1, String(k + 1))) } }) as unknown as V4Row;
  const model = { rows: [] } as unknown as V4Model, view = { px: 1, log: false, forming: false };
  const items = (pattern: string, read: boolean) => channelItems(model, bars, { ...view, read }, [row(pattern)]);

  it("công tắc tắt: y như cũ, không vẽ gì", () => { expect(items("LD", false)).toEqual([]); expect(items("TR", false)).toEqual([]); });
  it.each([["LD", "Nêm · 1–3 và 2–4"], ["TR", "Tam giác · A–C và B–D"]])("%s: hai đường đi qua đúng các điểm neo và có vòng ở chỗ thủng", (pattern, name) => {
    const out = items(pattern, true), seg = out.filter((x) => x.kind === "segment");
    expect(seg).toHaveLength(2);
    expect(seg[0]).toMatchObject({ a: { t: day(10), price: 130 } });
    expect(seg[1]).toMatchObject({ a: { t: day(20), price: 110 } });
    const text = out.find((x) => x.kind === "text"), ring = out.find((x) => x.kind === "ring");
    expect(text && "label" in text ? text.label?.text : "").toContain(name);
    expect(ring && "label" in ring ? ring.label?.text : "").toBe("đóng cửa thủng biên dưới");
  });
});

describe("EW-65 · công tắc", () => {
  const need = { elliottPanelV2: true, elliottMap: true, elliottV52: true, elliottV53: true, elliottOfficial: true, elliottStyle: true, elliottClear: true };
  it("chỉ bật khi đủ cờ nền", () => {
    expect(parseMarketFeatures({ ...need, elliottRead: true }).elliottRead).toBe(true);
    expect(parseMarketFeatures({ ...need, elliottClear: false, elliottRead: true }).elliottRead).toBe(false);
    expect(parseMarketFeatures(need).elliottRead).toBe(false);
  });
});
