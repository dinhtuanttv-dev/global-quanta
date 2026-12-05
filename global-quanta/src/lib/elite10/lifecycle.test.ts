// HL-C1 PR2 (06/12/2026, docs/hl-state-cycle/01): sơ đồ chu trình trên DỮ LIỆU THẬT Gateway phiên 04/12/2026 (rút gọn trường).
import { describe, expect, it } from "vitest";
import fx from "./__fixtures__/lifecycle-2026-12-04.json";
import type { EliteDecision } from "./decisionTypes";
import { transitionsFrom, type HistSessionLite, type WatchLogEntry } from "./cockpit";
import { businessDaysBetween, LC_NODES, lifecycleEdges, resolveLifecycle, tradableWhy, transitionTone, type LcNode } from "./lifecycle";

const d04 = fx.d04 as unknown as EliteDecision;
const log = fx.log as WatchLogEntry[], hist = fx.history.sessions as unknown as HistSessionLite[];
const nodeOf = (lc: ReturnType<typeof resolveLifecycle>, t: string) => lc.items.get(t)?.node;

describe("resolveLifecycle — phiên 04/12 (TC1, TC2)", () => {
  const lc = resolveLifecycle(d04);
  it("LLM, TMB, HDA (GTGD < 5 tỷ) không còn ở Chờ nền -> Chưa giao dịch được, ghi giá trị", () => {
    for (const t of ["LLM", "TMB", "HDA"]) expect(nodeOf(lc, t)).toBe("ILLIQUID");
    expect(lc.items.get("LLM")!.reason).toMatch(/GTGD TB20 1,7 tỷ < 5 tỷ/);
    expect(lc.items.get("LLM")!.flags.join(" ")).toMatch(/Tụt hậu/);
    expect(lc.liquiditySource).toBe("scores");
  });
  it("BFC, BWE, KLB, VAB (ngành −2) ở Ngành Tụt hậu, không ở Chờ nền; nhãn phụ Tăng nóng", () => {
    for (const t of ["BFC", "BWE", "KLB", "VAB"]) expect(nodeOf(lc, t)).toBe("SECTOR_LAG");
    expect(lc.items.get("BFC")!.flags).toContain("Tăng nóng");
  });
  it("ABB (rớt tầng 1, hạng 133) và CTP (vắng bảng) ở Rời Hợp lưu", () => {
    expect(nodeOf(lc, "ABB")).toBe("OFF_HL"); expect(lc.items.get("ABB")!.reason).toMatch(/Rớt tầng 1/);
    expect(nodeOf(lc, "CTP")).toBe("OFF_HL"); expect(lc.items.get("CTP")!.reason).toMatch(/Vắng bảng/);
  });
  it("VPL còn ở danh mục (Lõi) với cảnh báo ngành −1 — không lẫn với nhóm ngành chặn; VCP chạy lãi; VIC vừa ra", () => {
    expect(nodeOf(lc, "VPL")).toBe("HELD_CORE");
    expect(lc.items.get("VPL")!.flags).toContain("Cảnh báo: ngành Suy yếu (−1)");
    expect(nodeOf(lc, "VCP")).toBe("HELD_RUNNER");
    expect(nodeOf(lc, "VIC")).toBe("EXITED");
    expect(nodeOf(lc, "MSR")).toBe("SECTOR_WEAK"); expect(nodeOf(lc, "MSB")).toBe("SECTOR_LAG");
  });
  it("PET ở Hàng chờ; VSF chưa giao dịch được; Chờ nền chỉ còn mã Hợp lưu ∩ giao dịch được (ở 04/12: không mã nào)", () => {
    expect(nodeOf(lc, "PET")).toBe("QUEUE"); expect(nodeOf(lc, "VSF")).toBe("ILLIQUID");
    expect(lc.items.get("VSF")!.reason).toBe("GTGD TB20 1,26 tỷ < 5 tỷ");
    expect([...lc.byNode.WAIT_EXT, ...lc.byNode.WAIT_COOL, ...lc.byNode.WAIT_REBASE]).toEqual([]);
  });
  it("mỗi mã đúng một nút; tổng các nút = số mã; Gateway cũ chưa gửi tổng trước cắt -> hidden null", () => {
    const all = LC_NODES.flatMap((n) => lc.byNode[n.id].map((x) => x.ticker));
    expect(new Set(all).size).toBe(all.length);
    expect(all.length).toBe(lc.items.size);
    expect(lc.hidden).toBeNull();
    expect(lc.ended.map((e) => e.ticker)).toEqual(["BFC", "CAR"]);
  });
});

describe("resolveLifecycle — trường Gateway HL-C1 (PR1)", () => {
  const hl = d04.hl!;
  const withC1 = {
    ...d04,
    hl: {
      ...hl,
      watch: hl.watch!.map((w) => (w.held ? w : { ...w, tradableWhy: w.ticker === "TMB" ? "GTGD TB20 < 5 tỷ" : null, advBn: 9, rrg: w.ticker === "TMB" ? -1 : -2, offT1: w.ticker === "ABB" ? 3 : 0, inPanel: w.ticker !== "CTP", episodeSince: "2026-10-01" })),
      candidates: [{ ticker: "ZZZ", hlRank: 30, cls: "CONFLUENCE", rrg: 1, sectorKey: "8300", advBn: 20 }],
      countsRaw: { queue: 3, queueIlliquid: 4, against: 20, sectorNa: 2, candidates: 5 },
      pz: { ...hl.pz!, gaps: ["QQQ"] },
    },
  } as unknown as EliteDecision;
  const lc = resolveLifecycle(withC1);
  it("ưu tiên tradableWhy của Gateway; số phiên rớt tầng 1; theo dõi lâu ≥ 30 phiên; ứng viên ngoài hàng chờ", () => {
    expect(lc.liquiditySource).toBe("gateway");
    expect(nodeOf(lc, "TMB")).toBe("ILLIQUID");
    expect(nodeOf(lc, "LLM")).toBe("SECTOR_LAG");
    expect(lc.items.get("ABB")!.reason).toBe("Rớt tầng 1 (3/10 phiên liên tiếp)");
    expect(lc.items.get("BFC")!.flags.some((f) => /Theo dõi lâu ~4\d phiên/.test(f))).toBe(true);
    expect(nodeOf(lc, "ZZZ")).toBe("CANDIDATE");
  });
  it("tổng bị cắt = tổng trước cắt − số đã có trên sơ đồ (E8); gián đoạn dữ liệu tách riêng", () => {
    expect(lc.hidden).toEqual({ queue: 2, illiquid: 3, against: 20 - new Set([...hl.against.map((a) => a.ticker), ...hl.watch!.filter((w) => w.cls === "T1_SECTOR_AGAINST").map((w) => w.ticker)]).size, sectorNa: 2, candidates: 4 });
    expect(lc.gaps).toEqual(["QQQ"]);
  });
  it("mã đang giữ thiếu vị trí giá -> PZ chưa xác định (không xếp vào Lõi)", () => {
    const d = { ...d04, portfolio: d04.portfolio.map((p, i) => (i ? p : { ...p, hl: { ...(p as { hl: object }).hl, pz: { state: "UNKNOWN", lane: "CORE" } } })) } as unknown as EliteDecision;
    expect(nodeOf(resolveLifecycle(d), d04.portfolio[0].ticker)).toBe("HELD_NOPZ");
  });
});

describe("không nhìn trước (G1, TC4) và loại cạnh (E9)", () => {
  it("transitionsFrom(asOf) bỏ mọi sự kiện sau phiên đang xem, chặn trước khi cắt", () => {
    const future: WatchLogEntry[] = [...log, { ticker: "BFC", date: "2026-12-09", from: "BUY_ZONE", to: "EXTENDED", reasonVi: "tương lai" }];
    const tr = transitionsFrom("BFC", hist, future, 3, "2026-12-04");
    expect(tr.every((x) => x.date <= "2026-12-04")).toBe(true);
    expect(tr.length).toBeGreaterThan(0);
    expect(transitionsFrom("BFC", hist, future, 3).some((x) => x.date === "2026-12-09")).toBe(true);
  });
  it("lifecycleEdges: cửa sổ đến hết D, đếm lượt thật, không có cạnh từ phiên sau D", () => {
    const future: WatchLogEntry[] = [...log, { ticker: "XXX", date: "2026-12-09", from: "COOLING", to: "FAILED", reasonVi: null }];
    const e = lifecycleEdges(hist, future, "2026-12-04", 20);
    expect(e.edges.every((x) => !x.tickers.includes("XXX"))).toBe(true);
    const sum = e.edges.reduce((a, x) => a + x.n, 0);
    expect(sum).toBeGreaterThan(0);
    expect(e.edges.find((x) => x.from === "WAIT_EXT" && x.to === "WAIT_COOL")?.tone).toBe("cool");
    const exit = e.edges.find((x) => x.to === "EXITED");
    expect(exit?.tone).toBe("exit");
  });
  it("transitionTone phân loại vào / ra / về nền / hỏng / nóng / hạ nhiệt", () => {
    expect(transitionTone({ date: "", kind: "ENTER", label: "Vào danh mục", reason: null })).toBe("enter");
    expect(transitionTone({ date: "", kind: "EXIT", label: "Ra", reason: null })).toBe("exit");
    expect(transitionTone({ date: "", kind: "PZ", label: "Hạ nhiệt → Hỏng nền", reason: null })).toBe("bad");
    expect(transitionTone({ date: "", kind: "PZ", label: "Vùng mua → Tăng nóng", reason: null })).toBe("hot");
    expect(transitionTone({ date: "", kind: "PZ", label: "Tăng nóng → Hạ nhiệt", reason: null })).toBe("cool");
    expect(transitionTone({ date: "", kind: "PZ", label: "Hạ nhiệt → Trong nền", reason: null })).toBe("good");
  });
});

describe("tiện ích", () => {
  it("tradableWhy cùng ngưỡng Gateway hlTradable", () => {
    expect(tradableWhy({ close: 20000, advBn: 6, sigma20: 0.02 })).toBeNull();
    expect(tradableWhy({ close: 20000, advBn: 3.27, sigma20: 0.02 })).toBe("GTGD TB20 3,27 tỷ < 5 tỷ");
    expect(tradableWhy({ close: 4000, advBn: 9, sigma20: 0.02 })).toMatch(/giá < 5\.000đ/);
    expect(tradableWhy({ close: 9000, advBn: 9, sigma20: 0.001 })).toMatch(/neo/);
    expect(tradableWhy(null)).toBe("không có giá");
  });
  it("businessDaysBetween bỏ thứ Bảy / Chủ nhật", () => {
    expect(businessDaysBetween("2026-12-04", "2026-12-07")).toBe(1);
    expect(businessDaysBetween("2026-11-30", "2026-12-04")).toBe(4);
  });
  it("mọi nút có nhãn, giai đoạn và gợi ý điều kiện", () => {
    for (const n of LC_NODES) { expect(n.vi.length).toBeGreaterThan(3); expect(n.hint.length).toBeGreaterThan(10); }
    expect(LC_NODES.map((n) => n.id) as LcNode[]).toHaveLength(14);
  });
});
