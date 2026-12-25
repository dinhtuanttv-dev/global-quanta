// T-235 PR 3 — dòng phụ Gateway của Bản tin (hàm thuần).
import { describe, expect, it } from "vitest";
import { gatewayLines, gatewayTexts, type SrcState } from "./gateway";
import type { Tier1 } from "./tier1";
import type { Structure3Doc } from "../../../hooks/useStructure3";
import type { VolumeAnalysis } from "../../../hooks/useVolumeAnalysis";
import type { ResearchSymbol } from "../../../hooks/useResearch";
import { BRIEF_BANNED_RE } from "./wording";

const tier1 = (o: Partial<Tier1> = {}): Tier1 => ({ asOf: "2026-12-24", bars: 750, dStage: "S2", close: 25_000, templateScore: 7, groups: [], up: 1, down: 0, neutral: 2, coverage: 3, dowLine: "Dow D ▲ · W ▲ · tháng: chưa đủ lịch sử", wyWeekLine: null, ...o });
const frame = (stage: string, dow: string, date: string | null = "2026-12-24") => ({ date, stage, dow }) as never;
const s3 = (D = frame("S2", "UP"), W = frame("S2", "UP_WEAK"), M = frame("S1", "RANGE"), asOf = "2026-12-24"): SrcState<Structure3Doc> =>
  ({ state: "ok", data: { symbol: "VRE", asOf, structure: { context: { D, W, M } } } as unknown as Structure3Doc });
const vol = (o: Record<string, unknown> = {}): SrcState<VolumeAnalysis> => ({ state: "ok", data: {
  asOf: "2026-12-24", partialToday: false, coverage: { detail: "summary", lastClosedSession: "2026-12-24", expectedClosedSession: null },
  today: { rvolMode: "daily", rvol20: 1.37, rvolTimeAdjusted: null }, trend: { cmf20: 0.124, obvDirection: "up" }, foreign: { net5Val: -12_300_000_000 }, ...o,
} as unknown as VolumeAnalysis });
const res = (profile: ResearchSymbol["profile"] = { date: "2026-12-24", poc: 24_500, vaLow: 23_800, vaHigh: 25_400, vwap: 24_600 }): SrcState<ResearchSymbol> =>
  ({ state: "ok", data: { symbol: "VRE", profile } as unknown as ResearchSymbol });
const off = { state: "off" } as const;

describe("T-235 PR 3 gatewayLines", () => {
  it("cờ tắt (cả 3 nguồn off): không dòng nào, không cảnh báo", () => {
    expect(gatewayLines(tier1(), off, off, off)).toEqual({ structure: null, dow: null, flow: null, profile: null, warnings: [] });
  });
  it("giai đoạn D khớp cục bộ", () => {
    const g = gatewayLines(tier1(), s3(), off, off);
    expect(g.structure).toBe("Gateway MTF: D GĐ 2 (khớp cục bộ) · W GĐ 2 · M GĐ 1");
    expect(g.dow).toBe("Dow (Gateway) D ▲ · W tăng yếu · tháng đi ngang");
  });
  it("lệch cùng hướng chỉ ghi giai đoạn cục bộ; lệch hướng ghi thêm 'khác hướng'", () => {
    expect(gatewayLines(tier1({ dStage: "S3" }), s3(frame("S1", "RANGE")), off, off).structure).toContain("(cục bộ: GĐ 3)");
    expect(gatewayLines(tier1({ dStage: "S4" }), s3(), off, off).structure).toContain("(cục bộ: GĐ 4, khác hướng)");
  });
  it("khung tháng chưa có ngày -> 'chưa đủ lịch sử'", () => {
    expect(gatewayLines(tier1(), s3(frame("S2", "UP"), frame("S2", "UP"), frame("NA", "RANGE", null)), off, off).dow).toBe("Dow (Gateway) D ▲ · W ▲ · tháng chưa đủ lịch sử");
  });
  it("Gateway tính cả phiên chưa đóng / cũ hơn -> cảnh báo đúng chiều", () => {
    expect(gatewayLines(tier1(), s3(frame("S2", "UP", "2026-12-25")), off, off).warnings).toEqual(["MTF (Gateway) tính đến 25/12/2026 — tầng 1 dừng ở nến đã đóng 24/12/2026"]);
    expect(gatewayLines(tier1(), s3(frame("S2", "UP", "2026-12-20")), off, off).warnings).toEqual(["MTF (Gateway) mới đến 20/12/2026, cũ hơn nến D 24/12/2026"]);
  });
  it("dòng tiền: CMF20, KL so TB20, OBV, khối ngoại; trong phiên dùng KL so cùng giờ", () => {
    expect(gatewayLines(tier1(), off, vol(), off).flow).toBe("Dòng tiền (Gateway): CMF20 0,12 · KL so TB20 1,37× · OBV đi lên · khối ngoại 5 phiên -12,3 tỷ");
    const g = gatewayLines(tier1(), off, vol({ partialToday: true, coverage: { lastClosedSession: "2026-12-24" }, today: { rvolMode: "intraday", rvol20: 0.4, rvolTimeAdjusted: 1.1 } }), off);
    expect(g.flow).toContain("KL so cùng giờ 1,10×");
    expect(g.flow).not.toContain("0,40");
  });
  it("hồ sơ giá: POC + vùng giá trị + vị trí giá đóng", () => {
    expect(gatewayLines(tier1(), off, off, res()).profile).toBe("Hồ sơ giá (Gateway, 24/12/2026): POC 24.500 · vùng giá trị 23.800–25.400 · giá đóng trong vùng giá trị");
    expect(gatewayLines(tier1({ close: 26_000 }), off, off, res()).profile).toContain("giá đóng trên vùng giá trị");
    expect(gatewayLines(tier1(), off, off, res(null)).profile).toBeNull();
  });
  it("lỗi nguồn -> cảnh báo, không chặn nguồn khác", () => {
    const e = { state: "error", message: "HTTP 502" } as const;
    const g = gatewayLines(tier1(), e, vol(), e);
    expect(g.warnings).toEqual(["MTF (Gateway) chưa tải được", "Hồ sơ giá (Gateway) chưa tải được"]);
    expect(g.flow).not.toBeNull();
    expect(g.structure).toBeNull();
  });
  it("mọi chuỗi không dính cụm cấm", () => {
    const all = [
      gatewayLines(tier1(), s3(), vol(), res()), gatewayLines(tier1({ dStage: "S4" }), s3(frame("S2", "UP", "2026-12-25")), vol(), res()),
      gatewayLines(tier1(), { state: "error", message: "x" }, { state: "error", message: "x" }, { state: "error", message: "x" }),
    ].flatMap(gatewayTexts);
    expect(all.length).toBeGreaterThan(8);
    for (const t of all) expect(BRIEF_BANNED_RE.test(t), t).toBe(false);
  });
});
