// EW-55 — bộ đếm chính thức: luật thống nhất, không phụ thuộc đơn vị giá, một kết quả cho mọi nơi, và công tắc tắt = y như v5.3.
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildElliottMap52, auditTree, engineCounts52 } from "../../src/lib/quant-core/elliott/v52/map";
import { levels52 } from "../../src/lib/quant-core/elliott/v52/levels";
import { broken55, invalidation55, MAX_B_55, past55, token55 } from "../../src/lib/quant-core/elliott/v52/official";
import { changeOf, officialCount } from "../../src/lib/quant-core/elliott/v52/panel";
import { closedLegal, parse52 } from "../../src/lib/quant-core/elliott/v52/parser";
import { countStatus, isStructNode, type StructNode } from "../../src/lib/quant-core/elliott/v5";
import { buildOfficialAnswers } from "../../src/lib/elliott-ui/answers";
import { elliottBriefText, officialBriefParts } from "../../src/lib/ta-command-center/brief/elliott";
import { PRESETS, matchPreset, presetLayers, presetsFor } from "../../src/components/MainTabs/TaVnIndex/workspace/workspaceModel";
import { DEFAULT_LAYER_STATE } from "../../src/lib/ta-command-center/LayerManager";

const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const dayAt = (i: number) => new Date(Date.UTC(2015, 0, 1 + i)).toISOString().slice(0, 10);
const candle = (i: number, o: number, c: number, w: number) => ({ time: dayAt(i), date: dayAt(i), open: o, close: c, high: Math.max(o, c) * (1 + w), low: Math.min(o, c) * (1 - w), volume: 1000 });
const walk = (seed: number, n = 1000) => { const r = rng(seed); let p = 20; return Array.from({ length: n }, (_, i) => { const o = p; p *= Math.exp((r() + r() + r() - 1.5) * 0.045); return candle(i, o, p, 0.004); }); };
type C = ReturnType<typeof walk>;
const seeds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const nodes = (s: StructNode): StructNode[] => (isStructNode(s) ? [s, ...s.children.flatMap(nodes)] : []);
const sha = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex").slice(0, 16);

describe("công tắc tắt", () => {
  it("cách đếm v5.3 giữ nguyên từng byte so với bản trước EW-55", () => {
    expect(sha(seeds.map((s) => engineCounts52(walk(s), "T", true)))).toBe("7115e0d236acfdae");
  });
  it("preset Elliott giữ hai lớp cũ; bật cờ thì chỉ một bộ đếm trên biểu đồ", () => {
    expect(presetsFor(false)).toBe(PRESETS);
    const p = presetsFor(true).find((x) => x.id === "elliott")!;
    expect(p.layers).toEqual(["elliottV4", "elliottMine"]);
    const on = { ...DEFAULT_LAYER_STATE, ...presetLayers(p, DEFAULT_LAYER_STATE) };
    expect(matchPreset(on, null, presetsFor(true))).toBe("elliott");
    expect(matchPreset(on)).toBe("custom");
  });
});

describe("luật thống nhất", () => {
  it("mọi cách đếm: đạt bộ kiểm luật, còn hiệu lực, không nằm sai phía mốc của chính nó", () => {
    let n = 0, oldWrong = 0;
    for (const s of seeds) {
      const d = walk(s);
      for (const x of engineCounts52(d, "T", true, [], true)) {
        n++;
        expect(auditTree(x.structure, d)).toEqual([]);
        expect(broken55(x.structure, d)).toBe(false);
        expect(countStatus(x, d).status).not.toBe("invalidated");
        if (x.hardInvalidation) expect(past55(d[d.length - 1].close, x.hardInvalidation)).toBe(false);
      }
      for (const x of engineCounts52(d, "T", true)) if (broken55(x.structure, d)) oldWrong++;
    }
    expect(n).toBeGreaterThan(15);
    expect(oldWrong).toBeGreaterThan(0); // bộ v5.3 có lỗi này
  });
  it("flat mở rộng đã xong: sóng B dài quá 1,382 lần A không còn được nhận", () => {
    const f = (b: number) => [100, 90, 90 + 10 * b, 85].map((price, i) => ({ i: i * 10, x: i * 10, price }));
    expect(closedLegal("EX-FL", f(1.3), true)).toBe(true);
    expect(closedLegal("EX-FL", f(MAX_B_55 + 0.05), true)).toBe(false);
    expect(closedLegal("EX-FL", f(MAX_B_55 + 0.05))).toBe(true);
  });
  it("đổi đơn vị giá (nghìn đồng ↔ đồng) không đổi cách đếm", () => {
    let old = 0;
    const key = (c: C, o: boolean) => engineCounts52(c, "T", true, [], o).map((x) => [x.id, nodes(x.structure).map((k) => `${k.pattern}${k.start.time}`)]);
    for (const s of seeds) {
      const r2 = (v: number) => Math.round(v * 20) / 20, d = walk(s, 1600).map((b) => ({ ...b, open: r2(b.open), high: r2(b.high), low: r2(b.low), close: r2(b.close) })), u = (v: number) => Math.round(v * 1000), k = d.map((b) => ({ ...b, open: u(b.open), high: u(b.high), low: u(b.low), close: u(b.close) }));
      expect(key(k, true)).toEqual(key(d, true));
      if (JSON.stringify(key(k, false)) !== JSON.stringify(key(d, false))) old++;
    }
    expect(old).toBeGreaterThan(0); // làm tròn 8 số lẻ của bộ v5.3
  }, 30_000);
  it("mốc theo bậc: mốc 'được phép vượt' chỉ còn ở W-X-Y", () => {
    let seen = 0;
    for (const s of seeds) { const d = walk(s); for (const x of engineCounts52(d, "T", true, [], true)) for (const l of levels52(x.structure, d, true)) { seen++; if (l.passed) expect(l.text).toMatch(/sóng [WXY](?![a-z])/); } }
    expect(seen).toBeGreaterThan(20);
  });
  it("chuỗi suy biến (răng cưa 1 nến) không làm nổ số phương án", () => {
    const d = Array.from({ length: 200 }, (_, i) => candle(i, i % 2 ? 100 : 108, i % 2 ? 108 : 100, 0));
    const t = performance.now();
    expect(() => parse52(d, { capY: true, official: true })).not.toThrow();
    expect(performance.now() - t).toBeLessThan(5000);
  });
  it("dữ liệu hỏng báo lỗi thay vì ra một cách đếm sai", () => {
    const d = walk(1); d[500] = { ...d[500], low: -1 };
    const m = buildElliottMap52(d, { symbol: "T", capY: true, official: true });
    expect(m.counts).toEqual([]); expect(m.error).toMatch(/Dữ liệu giá lỗi/);
    expect(officialCount(d, { symbol: "T" }).model).toBeNull();
    expect(officialCount(d.slice(0, 50), { symbol: "T" }).model).toBeNull();
  });
  it("W-X-Y gọi đúng tên sóng", () => { expect(["A", "B", "C"].map((x) => token55("D3", x))).toEqual(["W", "X", "Y"]); expect(token55("ZZ", "B")).toBe("B"); });
});

describe("một kết quả cho mọi nơi", () => {
  it("bảng, lớp biểu đồ, câu trả lời và Bản tin nói cùng cách đếm và cùng mốc sai", () => {
    let checked = 0, targets = 0, running = 0;
    for (const s of seeds) {
      const d = walk(s), o = officialCount(d, { symbol: "T" });
      if (!o.model) continue;
      const main = o.map.counts.find((x) => x.id === o.map.activeId)!, r = o.model.rows[0], close = d[d.length - 1].close;
      expect(r.invalidation?.price).toBe(main.hardInvalidation?.price);
      expect(r.invalidation).toMatchObject({ side: invalidation55(main.structure)!.side });
      const done = nodes(main.structure).flatMap((x) => x.children).filter((x) => x.complete), run = nodes(main.structure).flatMap((x) => x.children).filter((x) => !x.complete);
      expect(o.model.labels.map((x) => x.time).sort()).toEqual(done.filter((x) => x.token).map((x) => x.end.time).sort());
      running += run.length;
      for (const x of o.model.rows) for (const t of x.targets) {
        targets++;
        expect((t.price - close) * x.current!.dir).toBeGreaterThan(0);
        for (const y of o.model.rows.filter((y) => y.level >= x.level)) if (y.invalidation) expect(past55(t.price, y.invalidation), `${s}`).toBe(false);
      }
      const a = buildOfficialAnswers({ model: o.model, startDate: null, closeOnlyUntil: null, close, intraday: false, change: o.change, none: "" });
      expect(a).toHaveLength(5);
      expect(a.map((x) => x.text + x.basis + x.details.join()).join(" ")).not.toMatch(/tỉ trọng|EW-r1|v4\.2|NaN|undefined/);
      const line = elliottBriefText(officialBriefParts(o.model), "D");
      expect(line).toMatch(/^Elliott v5\.3 \(chưa kiểm định, khung D\): /);
      if (r.current) expect(line).toContain(`Sóng ${r.current.token} của`);
      checked++;
    }
    expect(checked).toBeGreaterThan(8); expect(targets).toBeGreaterThan(3); expect(running).toBeGreaterThan(5);
  });
  it("dòng thay đổi: cùng cách đếm thì nói không đổi, khác thì nêu cả hai", () => {
    const [a, b] = engineCounts52(walk(1), "T", true, [], true);
    expect(changeOf(a, a)).toMatch(/^Không đổi/);
    expect(changeOf(a, b)).toContain(b.title);
  });
  it("không có cách đếm: trả lời nói rõ lý do, không để trống", () => {
    const a = buildOfficialAnswers({ model: null, startDate: null, closeOnlyUntil: null, close: null, intraday: false, change: null, none: "Dữ liệu giá lỗi" });
    expect(a[0].text).toBe("Dữ liệu giá lỗi");
    expect(elliottBriefText(officialBriefParts(null), "D")).toBeNull();
  });
});
