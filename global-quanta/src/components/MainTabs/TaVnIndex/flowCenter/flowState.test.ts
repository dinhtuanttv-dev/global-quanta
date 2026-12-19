import { describe, expect, it } from "vitest";
import { classifyFlowDay, closeLocation, flowReasons, flowStateView, LOW_RVOL_LOG } from "./flowState";
import type { FlowSeriesDay } from "../../../../hooks/useResearch";

const day = (date: string, o: Partial<FlowSeriesDay>): FlowSeriesDay => ({
  date, ret: 0, volume: 1e6, continuousVolume: 1e6, delta: 0, largeDelta: 0, smallDelta: 0, zEffort: 0, zResult: 0, zLarge: 0, logRvol: 0, netIntent: 0, ...o,
});
const id = (o: Parameters<typeof classifyFlowDay>[0]) => classifyFlowDay(o)?.id ?? null;
const z = (zEffort: number | null, zResult: number | null, zLarge: number | null, logRvol: number | null = 0) => ({ zEffort, zResult, zLarge, logRvol });

describe("FS-v1 classifyFlowDay", () => {
  it("ca MBB 18/12/2026 (E −3,22, R −1,73, L −4) -> Đè", () => {
    expect(id(z(-3.2201, -1.734, -4, 0.4366))).toBe("DE");
  });
  it("đủ 8 trạng thái, đúng thứ tự ưu tiên", () => {
    expect(id(z(1.2, 1.1, 0))).toBe("KEO");
    expect(id(z(0, 1.1, 1))).toBe("KEO");
    expect(id(z(-1, -1, 0))).toBe("DE");
    expect(id(z(-1.5, -0.25, 0))).toBe("HAP_THU_BAN");
    expect(id(z(-1.5, 1.4, 0))).toBe("HAP_THU_BAN"); // giá tăng dù bán chủ động mạnh: bên mua thụ động hấp thụ
    expect(id(z(0, -0.5, 1))).toBe("HAP_THU_BAN");
    expect(id(z(1.5, 0.25, 0))).toBe("CHAN_MUA");
    expect(id(z(0, 0.5, -1))).toBe("CHAN_MUA");
    expect(id(z(0, 0.2, 1.3))).toBe("GOM");
    expect(id(z(0, 0.2, -1.3))).toBe("XA");
    expect(id(z(0.5, 0.1, 0.2, LOW_RVOL_LOG))).toBe("CAN_KL");
    expect(id(z(0.5, 0.1, 0.2, LOW_RVOL_LOG + 0.01))).toBe("LAN_LON");
  });
  it("biên: R 0,99 không phải Kéo; E −1 với R −0,26 không phải Hấp thụ; L 0,99 không phải Gom", () => {
    expect(id(z(2, 0.99, 0))).toBe("LAN_LON"); // E ≥ 1 nhưng R 0,99 > 0,25 -> không Chặn mua; không đủ R cho Kéo
    expect(id(z(-1, -0.26, 0))).toBe("LAN_LON");
    expect(id(z(0, 0, 0.99))).toBe("LAN_LON");
    expect(id(z(0, -0.99, -1))).toBe("XA");
    expect(id(z(0, -1, -1))).toBe("DE");
  });
  it("thiếu dữ liệu: không R -> null; không cả E lẫn L -> null; chỉ có L vẫn xếp được", () => {
    expect(classifyFlowDay(z(1, null, 1))).toBeNull();
    expect(classifyFlowDay(z(null, 1, null))).toBeNull();
    expect(id(z(null, 0.1, 1.2))).toBe("GOM");
    expect(id(z(Number.NaN, 0.1, -1.2))).toBe("XA");
  });
  it("lý do bằng số, ghi mức cực đoan khi chạm ±4", () => {
    const r = flowReasons(z(-3.2201, -1.734, -4, Math.log(1.55)));
    expect(r).toEqual(["giá giảm (z lợi suất -1,73)", "bán chủ động ròng z -3,22", "lệnh lớn bán ròng z -4 (mức cực đoan)", "KL 1,55× TB20"]);
  });
});

describe("flowStateView", () => {
  it("độ bền + lần nghiêng ngược gần nhất (bỏ qua phiên nghiêng 0)", () => {
    const s = [
      day("2026-12-10", { zResult: 1.2, zEffort: 1.2 }),   // Kéo (+)
      day("2026-12-11", { zResult: 0.1 }),                 // Lẫn lộn (0)
      day("2026-12-12", { zResult: -1.2, zLarge: -1.5 }),  // Đè (−)
      day("2026-12-15", { zResult: 0.1, zLarge: -1.2 }),   // Xả (−)
      day("2026-12-16", { zResult: -1.1, zEffort: -2 }),   // Đè (−)
    ];
    const v = flowStateView([...s].reverse())!; // thứ tự đầu vào bất kỳ
    expect(v.latest!.state!.id).toBe("DE");
    expect(v.latestInputs.date).toBe("2026-12-16");
    expect(v.streak).toBe(3);
    expect(v.lastFlipDate).toBe("2026-12-10");
    expect(v.days.map((d) => d.state?.id)).toEqual(["KEO", "LAN_LON", "DE", "XA", "DE"]);
  });
  it("phiên mới nhất nghiêng 0 -> streak 0, không tìm đổi chiều", () => {
    const v = flowStateView([day("2026-12-15", { zResult: -1.2, zLarge: -2 }), day("2026-12-16", { zResult: 0 })])!;
    expect(v.streak).toBe(0);
    expect(v.lastFlipDate).toBeNull();
  });
  it("lũy kế lớn / nhỏ theo % KL khớp liên tục; ngược dấu ≥ 1% -> bigSmallSplit; < 5 phiên đủ dữ liệu -> null", () => {
    const s = Array.from({ length: 6 }, (_, i) => day(`2026-12-0${i + 1}`, { continuousVolume: 1000, largeDelta: -50, smallDelta: 30 }));
    const v = flowStateView(s)!;
    expect(v.large20Pct).toBeCloseTo(-0.05, 12);
    expect(v.small20Pct).toBeCloseTo(0.03, 12);
    expect(v.bigSmallSplit).toBe(true);
    expect(flowStateView(s.slice(0, 4))!.large20Pct).toBeNull();
    expect(flowStateView(s.map((d) => ({ ...d, smallDelta: -1 })))!.bigSmallSplit).toBe(false);
  });
  it("HMM: ≥ 0,5 tích luỹ, ≤ −0,5 phân phối, giữa -> null; rỗng -> null", () => {
    expect(flowStateView([day("2026-12-16", { netIntent: -0.9981 })])!.hmm).toBe("DIST");
    expect(flowStateView([day("2026-12-16", { netIntent: 0.5 })])!.hmm).toBe("ACC");
    expect(flowStateView([day("2026-12-16", { netIntent: 0.49 })])!.hmm).toBeNull();
    expect(flowStateView([])).toBeNull();
    expect(flowStateView(undefined)).toBeNull();
  });
  it("closeLocation: đáy −1, đỉnh +1, giữa 0, nến không biên độ -> null", () => {
    expect(closeLocation({ high: 10, low: 8, close: 8 })).toBe(-1);
    expect(closeLocation({ high: 10, low: 8, close: 10 })).toBe(1);
    expect(closeLocation({ high: 10, low: 8, close: 9 })).toBe(0);
    expect(closeLocation({ high: 9, low: 9, close: 9 })).toBeNull();
    expect(closeLocation(null)).toBeNull();
  });
});
