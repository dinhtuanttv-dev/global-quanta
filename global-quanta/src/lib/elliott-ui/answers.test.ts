// T-095 — khối "Câu trả lời" Elliott Pro: hàm thuần trên kết quả engine có sẵn. Fixture tự sinh, không mạng.
import { describe, expect, it } from "vitest";
import { buildV4Model } from "../quant-core/elliott/v4/panelModel";
import { buildWaveTree } from "../quant-core/elliott/v3/waveTree";
import { evaluateLifecycle, scenariosFromTree } from "../quant-core/elliott/v3/scenarios";
import { buildV3Answers, buildV4Answers, distPct, V3_VALIDATION_REASON, V4_VALIDATION_REASON } from "./answers";

function candles(n: number, seed = 7) {
  let x = 100, s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: n }, (_, i) => { x *= 1 + (rnd() - 0.48) * 0.04; return { time: new Date(Date.UTC(2015, 0, 5 + i)).toISOString().slice(0, 10), open: x, high: x * 1.01, low: x * 0.99, close: x, volume: 1 }; });
}
const c = candles(1500);
const model = buildV4Model(c);
const close = c[c.length - 1].close;
const IDS = ["position", "scenario", "invalidation", "target", "evidence", "missing"];

describe("distPct", () => {
  it("khoảng cách theo % với dấu trừ Unicode; giá hiện tại không hợp lệ -> —", () => {
    expect(distPct(110, 100)).toBe("+10,0%");
    expect(distPct(95, 100)).toBe("−5,0%");
    expect(distPct(100, 0)).toBe("—");
  });
});

describe("buildV4Answers", () => {
  it("có model: đủ 6 câu theo thứ tự, mỗi câu có n và 3 trục; kiểm định luôn 'partial' kèm EW-r1 KHÔNG ĐẠT", () => {
    expect(model).not.toBeNull();
    const a = buildV4Answers({ model, startDate: "2015-01-05", closeOnlyUntil: null, close });
    expect(a.map((x) => x.id)).toEqual(IDS);
    for (const x of a) {
      expect(Number.isInteger(x.n)).toBe(true);
      expect(x.quality.validation).toBe("partial");
      expect(x.quality.validationReason).toBe(V4_VALIDATION_REASON);
      expect(x.quality.dataReason.length).toBeGreaterThan(3);
    }
    expect(V4_VALIDATION_REASON).toMatch(/KHÔNG ĐẠT/);
    expect(a[1].text).toMatch(/Chính \d+,\d%/);
    expect(a[1].basis).toMatch(/không phải xác suất|chưa hiệu chỉnh/);
  });
  it("mức vô hiệu và mục tiêu khớp model và khoảng cách % so với giá", () => {
    const a = buildV4Answers({ model, startDate: "2015-01-05", closeOnlyUntil: null, close });
    const near = [...model!.rows].reverse().find((r) => r.invalidation && r.level >= 2) ?? model!.rows[0];
    const inv = a.find((x) => x.id === "invalidation")!;
    if (near.invalidation) {
      expect(inv.text).toContain(Math.round(near.invalidation.price).toLocaleString("vi-VN"));
      expect(inv.text).toContain(distPct(near.invalidation.price, close));
    } else expect(inv.n).toBe(0);
  });
  it("dữ liệu ngắn (từ 2018): chip dữ liệu 'partial' + lời cảnh báo bậc Cycle/Primary; cờ closeOnly cũng hạ", () => {
    const short = buildV4Answers({ model, startDate: "2018-04-02", closeOnlyUntil: null, close });
    expect(short[0].quality.data).toBe("partial");
    expect(short[0].quality.dataReason).toMatch(/2018/);
    expect(short[5].details.join(" ")).toMatch(/Cycle \/ Primary/);
    expect(buildV4Answers({ model, startDate: "2005-01-05", closeOnlyUntil: "2010-01-01", close })[0].quality.data).toBe("partial");
    expect(buildV4Answers({ model, startDate: "2005-01-05", closeOnlyUntil: null, close })[0].quality.data).toBe("ok");
  });
  it("không có model (thiếu nến / khung trong ngày): vẫn 6 câu, không throw, nói rõ lý do", () => {
    const none = buildV4Answers({ model: null, startDate: null, closeOnlyUntil: null, close: null });
    expect(none.map((x) => x.id)).toEqual(IDS);
    expect(none[0].quality.data).toBe("na");
    const intra = buildV4Answers({ model: null, startDate: null, closeOnlyUntil: null, close: null, intraday: true });
    expect(intra[0].text).toMatch(/chỉ có khung Tuần và Ngày/);
    expect(intra[5].details.join(" ")).toMatch(/Khung trong ngày/);
  });
  it("không có chữ MUA / BÁN / TÍN HIỆU", () => {
    expect(JSON.stringify(buildV4Answers({ model, startDate: "2015-01-05", closeOnlyUntil: null, close }))).not.toMatch(/\b(MUA|BÁN)\b|TÍN HIỆU/);
  });
});

describe("buildV3Answers", () => {
  const tree = buildWaveTree(c.slice(-750));
  const scenarios = scenariosFromTree(buildWaveTree(c.slice(-750), { confirmedOnly: true }), c.slice(-750), "SIM").map((sc) => ({ sc, lc: evaluateLifecycle(sc, c.slice(-750)) }));
  it("đủ 6 câu; sổ v3 nêu 'lợi thế nhỏ' và số liệu EP5; kiểm định 'partial' (không tô điểm thành đạt)", () => {
    const a = buildV3Answers({ tree, scenarios, close, dailyBars: 750 });
    expect(a.map((x) => x.id)).toEqual(IDS);
    expect(a[4].text).toMatch(/lợi thế nhỏ/i);
    expect(a[4].text).toMatch(/72,1%/);
    for (const x of a) { expect(x.quality.validation).toBe("partial"); expect(x.quality.validationReason).toBe(V3_VALIDATION_REASON); }
    if (scenarios.length) { expect(a[1].n).toBe(scenarios.length); expect(a[2].text).toMatch(/Vô hiệu/); }
  });
  it("thiếu nến / không kịch bản: không throw; dữ liệu hạ chip", () => {
    const a = buildV3Answers({ tree: null, scenarios: [], close: null, dailyBars: 40 });
    expect(a.map((x) => x.id)).toEqual(IDS);
    expect(a[0].quality.data).toBe("na");
    expect(a[1].text).toBe("Chưa có kịch bản.");
    expect(buildV3Answers({ tree, scenarios: [], close, dailyBars: 200 })[0].quality.data).toBe("partial");
  });
});
