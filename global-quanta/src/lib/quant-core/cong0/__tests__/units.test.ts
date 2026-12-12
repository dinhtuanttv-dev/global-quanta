// Kiểm thử đơn vị: mức phù hợp 8.1, cờ NZ, vùng điều chỉnh, mẫu hình, nhãn kết nối, kẹt trần / sàn, mô hình thực thi VN (AC-26).
import { describe, expect, it } from "vitest";
import { CAU_HINH_V04 as cfg, SWITCHES_CONG1 as sw, validateConfig, withProfile } from "../config";
import { baseSuit, nzFlags, suitability, SUIT_TABLE } from "../suit";
import { zoneDepthClass, zoneSeries } from "../zone";
import { detectPatterns } from "../patterns";
import { filterFits, joinLabel, lechRate, waitingForPattern, type Part1Row } from "../join";
import { limitFlags, sanitizeBars } from "../quality";
import { cannotBuy, simulateTrade } from "../gate1/execution";
import { buildFrames } from "../indicators";
import { fractalSwings } from "../swings";
import type { Cong0Bar, Phase, Signal } from "../types";
import { phaLech } from "../weinstein";

describe("mức phù hợp (mục 8)", () => {
  it("bảng 8.1 đúng từng ô", () => {
    expect(SUIT_TABLE.P2).toEqual(["PHU_HOP", "RAT_PHU_HOP", "RAT_PHU_HOP", "CO_DIEU_KIEN"]);
    expect(SUIT_TABLE.P3).toEqual(["RAT_PHU_HOP", "PHU_HOP", "PHU_HOP", "CO_DIEU_KIEN"]);
    expect(SUIT_TABLE.P1).toEqual(["CO_DIEU_KIEN", "CO_DIEU_KIEN", "CO_DIEU_KIEN", "KHONG_PHU_HOP"]);
    expect(SUIT_TABLE.P6[3]).toBe("CO_DIEU_KIEN");
    for (const p of ["P1", "P2", "P3", "P4", "P5", "P6"] as Phase[]) for (const b of ["B1", "B2", "B3", "B4"] as Signal[]) expect(baseSuit(p, b)).toBe("CHI_DE_THOAT");
    expect(baseSuit("P0", "M2")).toBeNull();
  });
  it("PHA-LECH theo ánh xạ P→S; quy tắc 3 (S4 với P2/P3) chỉ áp khi bật hạ bậc", () => {
    expect(phaLech("P2", "S2")).toBe(false);
    expect(phaLech("P2", "S4")).toBe(true);
    expect(phaLech("P0", "S4")).toBe(false);
    const flag = suitability("P2", "M2", "S4", [], sw)!;
    expect(flag.cuoi).toBe("RAT_PHU_HOP");
    expect(flag.pha_lech && flag.pha_lech_s4).toBe(true);
    const dg = suitability("P2", "M2", "S4", [], { NZ_MODE: "flag", PHA_LECH_MODE: "downgrade" })!;
    expect(dg.cuoi).toBe("CO_DIEU_KIEN");
    expect(dg.ly_do_ha_bac).toEqual(["PHA-LECH", "PHA-LECH-S4"]);
    const nz = suitability("P2", "M2", "S2", ["NZ-3"], { NZ_MODE: "downgrade", PHA_LECH_MODE: "flag" })!;
    expect(nz.cuoi).toBe("KHONG_PHU_HOP");
  });
  it("cờ NZ-1 / NZ-2 / NZ-3", () => {
    const base = { close: 100, atrD: 2, devD: 0, swingHighW: null, maD: 100, maW: 100, maDPrev: 100, maWPrev: 100, atrDPrev: 2 };
    expect(nzFlags({ ...base, swingHighW: 102 }, cfg)).toEqual(["NZ-1"]);
    expect(nzFlags({ ...base, swingHighW: 110 }, cfg)).toEqual([]);
    expect(nzFlags({ ...base, maD: 110, maW: 100, maDPrev: 108 }, cfg)).toEqual(["NZ-2"]);
    expect(nzFlags({ ...base, maD: 110, maW: 100, maDPrev: 112 }, cfg)).toEqual([]); // đang hẹp lại
    expect(nzFlags({ ...base, devD: 2.5 }, cfg)).toEqual(["NZ-3"]);
  });
});

describe("cấu hình và hồ sơ mã", () => {
  it("mặc định hợp lệ; ngoài miền bị bắt; hồ sơ chỉ nhận 3 tham số", () => {
    expect(validateConfig(cfg)).toEqual([]);
    expect(validateConfig({ ...cfg, ZONE_SHALLOW: 3.5 }).length).toBeGreaterThan(0);
    expect(withProfile(cfg, { SLOPE_EPS: 0.06 }).SLOPE_EPS).toBe(0.06);
    expect(() => withProfile(cfg, { MA_N: 30 } as never)).toThrow();
  });
});

describe("vùng điều chỉnh (Q-16, Q-19)", () => {
  it("mức Nông / Vừa / Sâu", () => {
    expect(zoneDepthClass(1.2, false, cfg)).toBe("NONG");
    expect(zoneDepthClass(2, false, cfg)).toBe("VUA");
    expect(zoneDepthClass(3.2, false, cfg)).toBe("SAU");
    expect(zoneDepthClass(0.5, true, cfg)).toBe("SAU");
  });
  it("vùng chỉ có ở P2/P3, gốc tạm trước khi có đỉnh xác nhận, kết thúc khi có M2/M3", () => {
    const n = 140;
    const bars: Cong0Bar[] = Array.from({ length: n }, (_, i) => {
      const c = i < 100 ? 100 + i : i < 115 ? 200 - (i - 100) * 2 : 170 + (i - 115);
      return { date: new Date(Date.UTC(2024, 0, 1) + i * 86400000).toISOString().slice(0, 10), open: c, high: c + 1, low: c - 1, close: c, volume: 1 };
    });
    const f = buildFrames(bars, cfg);
    const phase = bars.map((): Phase => "P2");
    const ev = bars.map((): Signal | null => null);
    ev[120] = "M3";
    const z = zoneSeries(f, phase, ev, fractalSwings(f.w1.bars, cfg.SWING_K), cfg);
    expect(z[100]).toBeNull(); // phiên lập đỉnh (đỉnh cao 201)
    expect(z[101]).not.toBeNull();
    expect(z[101]!.goc).toBe(201);
    expect(z[101]!.tam).toBe(true);
    expect(z[110]!.tuoi).toBe(10);
    expect(z[120]).toBeNull(); // M3 kết thúc vùng
    expect(z[125]).toBeNull();
    const none = zoneSeries(f, bars.map((): Phase => "P4"), ev, [], cfg);
    expect(none.every((x) => x === null)).toBe(true);
  });
});

describe("mẫu hình (mục 9)", () => {
  const mk = (path: number[]): Cong0Bar[] => path.map((c, i) => ({ date: new Date(Date.UTC(2024, 0, 1) + i * 86400000).toISOString().slice(0, 10), open: c, high: c + 0.5, low: c - 0.5, close: c, volume: 1 }));
  const seg = (a: number, b: number, k: number) => Array.from({ length: k }, (_, i) => a + ((b - a) * (i + 1)) / k);
  it("vai đầu vai đỉnh được xác nhận khi phá đường cổ", () => {
    const path = [...seg(90, 100, 20), ...seg(100, 104, 6), ...seg(104, 98, 6), ...seg(98, 112, 6), ...seg(112, 98, 6), ...seg(98, 104, 6), ...seg(104, 90, 10)];
    const f = buildFrames(mk(path), cfg);
    const hits = detectPatterns(f.d1, cfg);
    expect(hits.some((h) => h.flag === "MH-VDV-DINH")).toBe(true);
  });
  it("ba đỉnh bằng nhau là MH-3D", () => {
    const path = [...seg(90, 100, 20), ...seg(100, 105, 6), ...seg(105, 99, 6), ...seg(99, 105, 6), ...seg(105, 99, 6), ...seg(99, 105, 6), ...seg(105, 90, 10)];
    const hits = detectPatterns(buildFrames(mk(path), cfg).d1, cfg);
    expect(hits.some((h) => h.flag === "MH-3D-DINH")).toBe(true);
    expect(hits.some((h) => h.flag === "MH-VDV-DINH")).toBe(false);
  });
});

describe("nhãn kết nối hai phần của Bộ Lọc (Q-15)", () => {
  const row = (p: Partial<Part1Row> = {}): Part1Row => ({ ma: "AAA", asOf: "2026-12-11", pha: "P2", vung: null, suKienMuaGanDay: true, suKienMuaPhuHop: true, co: { nz: [], phaLech: false }, ...p });
  it("bảng ghép pha × bộ lọc", () => {
    expect(filterFits("sepa", "P2", false)).toBe(true);
    expect(filterFits("convergence", "P2", false)).toBe(false);
    expect(filterFits("convergence", "P2", true)).toBe(true);
    expect(filterFits("camslim", "P3", false)).toBe(true);
    expect(filterFits("base-breakout", "P1", false)).toBe(true);
    expect(filterFits("sepa", "P5", false)).toBe(false);
    expect(filterFits("aichart", "P2", false)).toBeNull();
  });
  it("Hợp lưu / Thuận pha / Lệch / khác ngày / Chờ mô hình", () => {
    expect(joinLabel("sepa", row(), true, "2026-12-11").label).toBe("HOP_LUU");
    expect(joinLabel("sepa", row({ suKienMuaGanDay: false }), true).label).toBe("THUAN_PHA");
    expect(joinLabel("sepa", row({ co: { nz: ["NZ-3"], phaLech: false } }), true).label).toBe("THUAN_PHA");
    expect(joinLabel("sepa", row({ pha: "P5" }), true).label).toBe("LECH");
    expect(joinLabel("sepa", row({ co: { nz: [], phaLech: true } }), true).label).toBe("LECH");
    expect(joinLabel("sepa", row(), true, "2026-12-10").label).toBe("KHAC_NGAY");
    expect(joinLabel("sepa", row(), false).label).toBeNull();
    expect(joinLabel("aichart", row(), true).label).toBeNull();
    expect(joinLabel("sepa", null, true).label).toBeNull();
    expect(waitingForPattern(row(), false)).toBe(true);
    expect(waitingForPattern(row(), true)).toBe(false);
    expect(lechRate(["LECH", "HOP_LUU", null, "KHAC_NGAY"]).rate).toBe(0.5);
  });
});

describe("dữ liệu và thực thi VN (mục 4, mục 10, AC-26)", () => {
  const b = (date: string, ref: number, c: number, o = c, h = Math.max(o, c), l = Math.min(o, c)): Cong0Bar =>
    ({ date, open: o, high: h, low: l, close: c, volume: 1e6, closeNominal: c, highNominal: h, lowNominal: l, refPrice: ref });
  it("nhận kẹt trần / sàn theo giá danh nghĩa và LIMIT_PCT; thiếu dữ liệu thì không kết luận", () => {
    const xs = [b("2026-01-05", 10000, 10700, 10700), b("2026-01-06", 10700, 9950, 10500, 10500, 9950), b("2026-01-07", 9950, 10000), { date: "2026-01-08", open: 1, high: 1, low: 1, close: 1, volume: 1 }];
    const l = limitFlags(xs, "HOSE", sw);
    expect(l.ketTran).toEqual([true, false, false, false]);
    expect(l.ketSan).toEqual([false, true, false, false]);
    expect(l.known[3]).toBe(false);
    expect(limitFlags([b("2026-01-05", 10000, 10700)], "HNX", sw).ketTran[0]).toBe(false); // HNX biên độ 10%
  });
  it("bỏ sự kiện khi t+1 mở và đóng ở trần; T+3; dời phiên thoát khi kẹt sàn; trừ COST_RT", () => {
    const days = Array.from({ length: 40 }, (_, i) => new Date(Date.UTC(2026, 0, 5) + i * 86400000).toISOString().slice(0, 10));
    let px = 10000;
    const xs = days.map((d, i) => { const ref = px; px = i === 1 ? Math.round(ref * 1.07) : ref; return i === 1 ? b(d, ref, px, px) : b(d, ref, px); });
    const lim = limitFlags(xs, "HOSE", sw);
    expect(cannotBuy(xs[1], lim, 1)).toBe(true);
    expect(simulateTrade(xs, lim, 0, cfg)).toEqual({ ok: false, reason: "tran_t1" });
    const r = simulateTrade(xs, lim, 2, cfg);
    expect(r.ok && r.trade.exit - r.trade.entry).toBe(cfg.HORIZON - 1);
    expect(r.ok && Math.abs(r.trade.net - (r.trade.gross - cfg.COST_RT))).toBeLessThan(1e-12);
    // phiên thoát kẹt sàn biên độ 0 -> dời
    const ys = xs.map((x) => ({ ...x }));
    const ex = 3 + cfg.HORIZON - 1;
    const ref = ys[ex - 1].close, floor = Math.round(ref * 0.93);
    ys[ex] = b(ys[ex].date, ref, floor, floor, floor, floor);
    const r2 = simulateTrade(ys, limitFlags(ys, "HOSE", sw), 2, cfg);
    expect(r2.ok && r2.trade.exit).toBe(ex + 1);
  });
  it("QA: loại nến sai OHLC và ngày trùng; cảnh báo độ dài < 5 năm", () => {
    const xs: Cong0Bar[] = [b("2026-01-05", 1, 10000), b("2026-01-05", 1, 10000), { date: "2026-01-06", open: 10, high: 5, low: 4, close: 6, volume: 1 }, b("2026-01-07", 1, 10100)];
    const r = sanitizeBars(xs, cfg, sw);
    expect(r.bars.length).toBe(2);
    expect(r.issues.map((i) => i.code)).toEqual(expect.arrayContaining(["QA-01", "QA-02", "QA-06"]));
  });
});
