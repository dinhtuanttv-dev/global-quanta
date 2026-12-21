import { describe, expect, it } from "vitest";
import { buildFlowAnswers, FLOW_VALIDATION_LINES, type FlowAnswerInput } from "../../src/lib/flow-center/answers";
import { SURFACE_LIMIT_NOTE } from "../../src/lib/flow-center/realizedVol";

const surface = (rv20: number | null, slope: number | null, chg5: number | null) => ({ date: "2026-12-18", items: [
  { id: "rv20", label: "", value: rv20, unit: "", hint: "" }, { id: "slope", label: "", value: slope, unit: "", hint: "" }, { id: "chg5", label: "", value: chg5, unit: "", hint: "" }] });
const full = (o: Partial<FlowAnswerInput> = {}): FlowAnswerInput => ({
  isIndex: false, asOf: "2026-12-18",
  pv: { dir: 1, valid: 3 },
  liquidity: { rvol: 1.4, rvolMode: "daily", avgValue20: 25e9, p10Value20: 9e9, amihud: 3.2e-3, sessions: 20, pairs: 19 },
  state: { enabled: true, label: "Kéo", bias: 1, streak: 3, flipDate: "2026-12-10", days: 20 },
  structure: { position: "above", pocDistAtr: 1.25, bars: 60, avwapDistAtr: -0.5 },
  aggressor: { requested: true, loading: false, sessions: 25, latestRatio: 0.08, method: "LEE_READY" },
  surface: surface(24, 120, 3.5), rvObs: 120, ...o,
});
const text = (a: ReturnType<typeof buildFlowAnswers>) => a.map((x) => `${x.title} ${x.text} ${x.basis} ${x.details.join(" ")} ${x.quality.dataReason} ${x.quality.sampleReason} ${x.quality.validationReason}`).join(" ");

describe("buildFlowAnswers", () => {
  it("luôn đúng 6 thẻ theo thứ tự, mỗi thẻ 3 trục; kiểm định không bao giờ 'ok'", () => {
    for (const inp of [full(), full({ isIndex: true }), full({ pv: null, liquidity: null, state: null, structure: null, aggressor: null, surface: null, rvObs: 0 })]) {
      const a = buildFlowAnswers(inp);
      expect(a.map((x) => x.id)).toEqual(["pv", "liquidity", "state", "volprice", "aggressor", "vol"]);
      for (const x of a) { expect(x.title.endsWith("?")).toBe(true); expect(x.quality.validation).not.toBe("ok"); expect(["ok", "partial", "na"]).toContain(x.quality.data); expect(["ok", "partial", "na"]).toContain(x.quality.sample); }
    }
  });
  it("không có từ khuyến nghị / IV / NaN / undefined", () => {
    for (const inp of [full(), full({ isIndex: true }), full({ surface: surface(null, null, null) }), full({ aggressor: { requested: true, loading: false, sessions: 0, latestRatio: null, method: null } })]) {
      const t = text(buildFlowAnswers(inp));
      expect(t).not.toMatch(/\b(MUA|BÁN)\b|TÍN HIỆU/); expect(t).not.toMatch(/NaN|undefined|Infinity/);
      expect(t).not.toMatch(/\bIV\b|implied/i);
    }
  });
  it("nguồn thiếu -> chip 'na' nhưng vẫn đủ 6 thẻ; chỉ số -> không áp dụng cho A2, A3, A5", () => {
    const a = buildFlowAnswers(full({ pv: null, structure: null }));
    expect(a[0].quality.data).toBe("na"); expect(a[3].quality.data).toBe("na"); expect(a.length).toBe(6);
    const idx = buildFlowAnswers(full({ isIndex: true }));
    for (const k of [1, 2, 4]) expect(idx[k].text).toMatch(/Không áp dụng cho chỉ số/);
    expect(idx[0].quality.data).toBe("ok"); expect(idx[5].text).toMatch(/RV20/);
  });
  it("A1 đọc đúng hướng; A3 nêu chuỗi phiên và đổi chiều; cờ FS-v1 tắt thì nói chưa bật", () => {
    expect(buildFlowAnswers(full({ pv: { dir: -1, valid: 2 } }))[0].text).toMatch(/phía giảm/);
    expect(buildFlowAnswers(full({ pv: { dir: 0, valid: 1 } }))[0].quality.sample).toBe("partial");
    const s = buildFlowAnswers(full())[2];
    expect(s.text).toMatch(/Kéo · 3 phiên liên tiếp/); expect(s.text).toMatch(/10\/12\/2026/);
    expect(buildFlowAnswers(full({ state: { enabled: false, label: null, bias: null, streak: 0, flipDate: null, days: 0 } }))[2].text).toMatch(/chưa bật/);
  });
  it("A5: chưa yêu cầu nguồn thì không tự tải; BVC chỉ 'partial', Lee–Ready đủ mẫu mới 'ok'", () => {
    expect(buildFlowAnswers(full({ aggressor: { requested: false, loading: false, sessions: 0, latestRatio: null, method: null } }))[4].text).toMatch(/không tự tải/);
    expect(buildFlowAnswers(full({ aggressor: { requested: true, loading: false, sessions: 30, latestRatio: -0.1, method: "BVC" } }))[4].quality.data).toBe("partial");
    expect(buildFlowAnswers(full())[4].quality.data).toBe("ok"); expect(buildFlowAnswers(full())[4].text).toMatch(/mua chủ động/);
  });
  it("A6 dùng đúng số từ bề mặt và nêu giới hạn: dốc dương lớn = ngắn hạn thấp hơn; thiếu RV20 -> 'na'", () => {
    const v = buildFlowAnswers(full())[5];
    expect(v.text).toMatch(/RV20 24,0%\/năm/); expect(v.text).toMatch(/ngắn hạn THẤP hơn dài hạn/); expect(v.text).toMatch(/\+3,5 điểm %/);
    expect(v.details.join(" ")).toMatch(/không có độ biến động ngụ ý/);
    expect(buildFlowAnswers(full({ surface: surface(10, -80, -1) }))[5].text).toMatch(/ngắn hạn CAO hơn dài hạn/);
    expect(buildFlowAnswers(full({ surface: surface(null, null, null), rvObs: 0 }))[5].quality.data).toBe("na");
  });
  it("các dòng kiểm định nêu MF-r1 KHÔNG ĐẠT và FS-v1; câu giới hạn bề mặt có sẵn nguyên văn", () => {
    expect(FLOW_VALIDATION_LINES.join(" ")).toMatch(/KHÔNG ĐẠT/); expect(FLOW_VALIDATION_LINES.join(" ")).toMatch(/FS-v1/);
    expect(SURFACE_LIMIT_NOTE).toMatch(/Không cho biết giá sắp tăng hay giảm/);
  });
});
