// Công cụ Cổng 1 trên DỮ LIỆU TỔNG HỢP: chỉ kiểm logic (bootstrap, BH, kappa, TC-1, TC-2, tập khóa), không nói gì về giá trị tín hiệu.
import { describe, expect, it } from "vitest";
import { CAU_HINH_V04 as cfg, SWITCHES_CONG1 as sw } from "../config";
import { benjaminiHochberg, bootstrapCi, mde } from "../gate1/stats";
import { cohenKappa } from "../gate1/kappa";
import { runTc1 } from "../gate1/tc1";
import { detectionLag, runTc2 } from "../gate1/tc2";
import { placeboMean } from "../gate1/placebo";
import { assertLockRunnable, createLock, markLockRun } from "../gate1/lock";
import { stratifiedDevSet } from "../gate1/universe";
import { runGate1 } from "../gate1/runGate1";
import { gaussian, mulberry32, sessions, synthBars } from "../synthetic";
import { analyzeCong0 } from "../index";
import { exitByRules } from "../gate1/execution";
import { regimeByDate } from "../gate1/regime";
import { limitFlags } from "../quality";
import { filterOfSignal, hJoinObs, joinLabelAt, part2FromLedger } from "../gate1/hjoin";

const cal = sessions("2025-01-02", 400);
const obsWith = (effect: number, n: number, seed = 1) => { const r = mulberry32(seed); return Array.from({ length: n }, () => ({ date: cal[Math.floor(r() * cal.length)], value: effect + 0.05 * gaussian(r) })); };

describe("Cổng 1 · thống kê", () => {
  it("BH khớp ví dụ tính tay", () => {
    const { reject, adjusted } = benjaminiHochberg([0.01, 0.04, 0.03, 0.2], 0.1);
    expect(adjusted.map((x) => +x.toFixed(4))).toEqual([0.04, 0.0533, 0.0533, 0.2]);
    expect(reject).toEqual([true, true, true, false]);
  });
  it("kappa Cohen", () => {
    expect(cohenKappa(["a", "a", "b", "b"], ["a", "a", "b", "b"])).toBe(1);
    expect(cohenKappa(["a", "b", "a", "b"], ["a", "a", "b", "b"])).toBeCloseTo(0, 10);
  });
  it("bootstrap theo khối tái lập với cùng hạt giống; MDE dương", () => {
    const o = obsWith(0.01, 300);
    const a = bootstrapCi(o, cal, 0.9, { seed: 5, reps: 300 }), b = bootstrapCi(o, cal, 0.9, { seed: 5, reps: 300 });
    expect(a).toEqual(b);
    expect(a.lo).toBeLessThan(a.point);
    expect(mde(a.se)).toBeGreaterThan(0);
  });
  it("TC-1: ít hơn 200 sự kiện thì không kết luận; hiệu ứng lớn thì đạt; hiệu ứng 0 thì không đạt", () => {
    expect(runTc1(obsWith(0.02, 150), cal, { lockStart: cfg.LOCK_START }).verdict).toBe("KHONG_KET_LUAN");
    expect(runTc1(obsWith(0.02, 600), cal, { lockStart: cfg.LOCK_START, reps: 400 }).verdict).toBe("DAT");
    const z = runTc1(obsWith(0, 600, 3), cal, { lockStart: cfg.LOCK_START, reps: 400 });
    expect(z.verdict).toBe("KHONG_DAT");
    expect(z.reasons.length).toBeGreaterThan(0);
  });
  it("giả dược cùng mã, cùng năm, không trùng ngày sự kiện", () => {
    const dates = sessions("2024-01-02", 300);
    const seen = new Set<number>();
    const m = placeboMean(10, dates, (j) => { seen.add(j); return j; }, { draws: 200 });
    expect(m).not.toBeNull();
    for (const j of seen) { expect(j).not.toBe(10); expect(dates[j].slice(0, 4)).toBe("2024"); }
  });
});

describe("Cổng 1 · TC-2, tập khóa, rổ mã", () => {
  const a = analyzeCong0(synthBars({ seed: 11, repeat: 3 }), { ma: "TH" });
  it("TC-2 chưa có nhãn tay thì không kết luận phần độ trễ; có nhãn thì đo được", () => {
    const items = [{ ma: "TH", run: a.phaseRun, weekDates: a.frames.w1.bars.map((b) => b.date) }];
    const r = runTc2(items, cfg);
    expect(r.verdict === "KHONG_KET_LUAN" || r.verdict === "KHONG_DAT").toBe(true);
    expect(r.changesPerYear.median).toBeGreaterThan(0);
    const firstUp = a.phaseRun.transitions.find((t) => t.to === "P2" && t.kind !== "INIT")!;
    const lbl = { ma: "TH", date: a.frames.w1.bars[firstUp.wIndex - 2].date, phase: "P2" as const };
    expect(detectionLag(lbl, a.phaseRun, items[0].weekDates)).toBe(2);
    expect(runTc2(items, cfg, [lbl]).lag!.median).toBe(2);
  });
  it("tập khóa chỉ chạy một lần; đổi cấu hình hoặc dữ liệu sau đóng băng bị chặn", () => {
    const lock = createLock(cfg, sw, "2026-12-11", "sha256:abc", "2026-12-11T00:00:00+07:00");
    expect(() => assertLockRunnable(lock, cfg, sw, "sha256:abc")).not.toThrow();
    expect(() => assertLockRunnable(lock, { ...cfg, COST_RT: 0.006 }, sw, "sha256:abc")).toThrow();
    expect(() => assertLockRunnable(lock, cfg, sw, "sha256:khac")).toThrow();
    expect(() => assertLockRunnable(markLockRun(lock, "x"), cfg, sw, "sha256:abc")).toThrow();
  });
  it("tập phát triển phân tầng, tái lập", () => {
    const meta = Array.from({ length: 90 }, (_, i) => ({ ma: `M${i}`, exchange: (["HOSE", "HNX", "UPCOM"] as const)[i % 3], nganh: `N${i % 5}`, adv: i }));
    const s = stratifiedDevSet(meta, 30);
    expect(s.length).toBe(30);
    expect(stratifiedDevSet(meta, 30)).toEqual(s);
    expect(new Set(s.map((m) => meta.find((x) => x.ma === m)!.exchange)).size).toBe(3);
  });
  it("chạy thử toàn bộ Cổng 1 trên rổ tổng hợp: báo cáo có nhãn MÔ TẢ và đủ các phần", () => {
    const uni = [1, 2, 3].map((s) => ({ ma: `T${s}`, bars: synthBars({ seed: s, repeat: 2, start: "2022-01-03" }) }));
    const index = synthBars({ seed: 99, repeat: 2, start: "2022-01-03", vol: 0.008 });
    const rep = runGate1(uni, { index, draws: 50, reps: 100 });
    expect(rep.nhan_bang_chung).toBe("MO_TA");
    expect(rep.tc1.verdict).toBe("KHONG_KET_LUAN");
    expect(Object.keys(rep.tc1_do_nhay_phi)).toEqual(["0.002", "0.0035", "0.006"]);
    expect(rep.gia_thuyet_phu.map((h) => h.ma)).toEqual(expect.arrayContaining(["H-JOIN-a", "H-JOIN-b"]));
    expect(rep.gia_thuyet_phu.find((h) => h.ma === "H-JOIN-a")!.ghi_chu).toMatch(/chưa truyền lịch sử phần 2/);
    expect(rep.mo_ta.h_join).toBeNull();
    expect(rep.canh_bao[0]).toMatch(/MÔ TẢ/);
    expect(Object.keys(rep.mo_ta.bang_o_mua).length).toBe(24);
    expect(Object.keys(rep.mo_ta.theo_che_do).sort()).toEqual(["DOWNTREND", "SIDEWAY", "UPTREND"]);
    expect(rep.mo_ta.thoat_theo_quy_tac.n).toBeGreaterThan(0);
  });
});

describe("Cổng 1 · thoát theo quy tắc mục 8.3 và chế độ thị trường", () => {
  const bars = sessions("2025-01-02", 40).map((date, i) => ({ date, open: 100 + i, high: 101 + i, low: 99 + i, close: 100 + i, volume: 1 }));
  const lim = limitFlags(bars, "HOSE", { LIMIT_PCT: { HOSE: 0.07, HNX: 0.1, UPCOM: 0.15 }, LIMIT_ROUND_TOL: 0.002 } as never);
  const base = { label: bars.map(() => null as string | null), phase: bars.map(() => "P2"), atr: bars.map(() => 2), swingLowBefore: 95 };
  it("thoát ở nhãn B1–B3 đầu tiên nhưng không trước phiên T+3", () => {
    const label = base.label.slice(); label[2] = "B1"; label[10] = "B2";
    const r = exitByRules(bars, lim, 0, cfg, { ...base, label })!;
    expect(r.exit).toBe(10); expect(r.reason).toBe("B1_B3");
  });
  it("thoát khi pha chuyển sang P4/P5, hoặc thủng đáy swing − BREAK_BUF × ATR; không gặp gì thì vị thế còn mở", () => {
    const phase = base.phase.slice(); for (let i = 15; i < 40; i++) phase[i] = "P4";
    expect(exitByRules(bars, lim, 0, cfg, { ...base, phase })!.exit).toBe(15);
    const down = bars.map((b, i) => (i >= 20 ? { ...b, close: 90, low: 89, open: 90 } : b));
    expect(exitByRules(down, lim, 0, cfg, base)!.reason).toBe("THUNG_DAY");
    const r = exitByRules(bars, lim, 0, cfg, base)!;
    expect(r.mo).toBe(true); expect(r.exit).toBe(39);
  });
  it("chế độ: chuỗi tăng đều là UPTREND sau 60 phiên, 50 phiên đầu là SIDEWAY", () => {
    const up = sessions("2024-01-02", 80).map((date, i) => ({ date, open: 100 + i, high: 101 + i, low: 99 + i, close: 100 + i, volume: 1 }));
    const m = regimeByDate(up);
    expect(m.get(up[30].date)).toBe("SIDEWAY");
    expect(m.get(up[79].date)).toBe("UPTREND");
  });
});

describe("Cổng 1 · H-JOIN nối lịch sử phần 2 (market_signal_ledger)", () => {
  const a = analyzeCong0(synthBars({ seed: 4, repeat: 2, start: "2022-01-03" }), { ma: "T4" });
  const dates = a.bars.map((b) => b.date.slice(0, 10));
  it("mã tín hiệu sổ -> bộ lọc; phía bán và mã lạ bị bỏ", () => {
    expect(filterOfSignal("SCR_CS_BO")).toBe("camslim");
    expect(filterOfSignal("SCR_BB_SETUP")).toBe("base-breakout");
    expect(filterOfSignal("SCR_CV_BUY_READY")).toBe("convergence");
    expect(filterOfSignal("SCR_CV_SELL_READY")).toBeNull();
    expect(filterOfSignal("SCR_SEPA_S2")).toBe("sepa");
    expect(filterOfSignal("SCR_PAT_W_BUY")).toBe("pattern");
    expect(filterOfSignal("SCR_PAT_SELL", -1)).toBeNull();
    expect(filterOfSignal("SQ_BUY")).toBeNull();
    const h = part2FromLedger([
      { symbol: "fpt", signal_date: "2026-10-12", signal: "SCR_SEPA_READY", direction: 1 },
      { symbol: "HPG", signal_date: "2026-10-09", signal: "SCR_CV_SELL_WATCH", direction: -1 },
      { symbol: "VNM", signal_date: "2026-10-10", signal: "SCR_BB_BO", direction: 1 },
    ]);
    expect(h.map((x) => `${x.ma}:${x.filter}`)).toEqual(["VNM:base-breakout", "FPT:sepa"]);
  });
  it("nhãn tại ngày tín hiệu = nhãn tính từ tiền tố dữ liệu tới ngày đó (không nhìn trước)", () => {
    for (const t of [300, 420, 610]) {
      const pre = analyzeCong0(a.bars.slice(0, t + 1), { ma: "T4" });
      for (const f of ["pattern", "sepa", "camslim"] as const) expect(joinLabelAt(a, t, f)).toBe(joinLabelAt(pre, t, f));
    }
  });
  it("bỏ tín hiệu lặp cùng mã · cùng bộ lọc trong COOLDOWN phiên; mã không có nến thì đếm không ghép được", () => {
    const hist = [300, 301, 303, 340].map((t) => ({ ma: "T4", date: dates[t], filter: "pattern" as const, signal: "SCR_PAT_BUY" }))
      .concat([{ ma: "XXX", date: dates[300], filter: "pattern" as const, signal: "SCR_PAT_BUY" }]);
    const r = hJoinObs(new Map([["T4", a]]), hist, cfg, () => 0.01);
    expect(r.unmatched).toBe(1);
    expect(r.repeats).toBe(2);
    expect(r.obs.every((o) => ["HOP_LUU", "THUAN_PHA", "LECH"].includes(o.label))).toBe(true);
  });
  it("runGate1 nhận part2History: có bảng mô tả H-JOIN, hai giả thuyết vào BH, cảnh báo khi lịch sử chỉ nằm trong tập khóa", () => {
    const uni = [1, 2].map((s) => ({ ma: `T${s}`, bars: synthBars({ seed: s, repeat: 2, start: "2022-01-03" }) }));
    const index = synthBars({ seed: 99, repeat: 2, start: "2022-01-03", vol: 0.008 });
    const d = uni[0].bars.map((b) => b.date.slice(0, 10));
    const late = d.filter((x) => x >= cfg.LOCK_START).slice(0, 200).filter((_, i) => i % 7 === 0);
    const part2History = late.map((date) => ({ ma: "T1", date, filter: "pattern" as const, signal: "SCR_PAT_BUY" }));
    const rep = runGate1(uni, { index, draws: 30, reps: 60, part2History });
    expect(rep.mo_ta.h_join).not.toBeNull();
    expect(rep.mo_ta.h_join!.so_tin_hieu).toBe(part2History.length);
    expect(rep.mo_ta.h_join!.tu_ngay! >= cfg.LOCK_START).toBe(true);
    expect(rep.canh_bao.some((c) => /H-JOIN không có mẫu trên tập phát triển/.test(c))).toBe(true);
    // chưa chạy tập khóa -> pool H-JOIN rỗng, hai giả thuyết chỉ có số đếm 0
    expect(rep.gia_thuyet_phu.find((h) => h.ma === "H-JOIN-b")!.n).toBe(0);
    expect(rep.nhan_bang_chung).toBe("MO_TA");
  });
});
