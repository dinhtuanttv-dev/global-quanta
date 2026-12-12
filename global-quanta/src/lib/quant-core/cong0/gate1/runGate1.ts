// Cổng 1 · điều phối: chạy Cổng 0 trên rổ mã, dựng sự kiện, mô phỏng thực thi VN, giả dược, TC-1 (tập khóa), TC-2, MDE (tập phát triển),
// độ nhạy phí 0,2 / 0,35 / 0,6%, giả thuyết phụ với BH q = 0,10. Mọi kết quả trước khi chạy tập khóa mang nhãn MÔ TẢ.
import { analyzeCong0, type Cong0Analysis } from "../analyze";
import type { Cong0Config, Cong0Switches } from "../config";
import { CAU_HINH_V04, SWITCHES_CONG1 } from "../config";
import { isPositiveSuit } from "../suit";
import type { Cong0Bar, Exchange, Stage4 } from "../types";
import { exitByRules, indexMap, indexReturn, simulateTrade } from "./execution";
import { regimeByDate, type Regime } from "./regime";
import { fractalSwings, lastKnown } from "../swings";
import { TC1 } from "./tc1";
import { placeboMean } from "./placebo";
import { benjaminiHochberg, bootstrapCi, bootstrapP, mde, type Obs } from "./stats";
import { runTc1, type Tc1Result } from "./tc1";
import { runTc2, type HandLabel, type Tc2Result } from "./tc2";
import { hJoinObs, type Part2Signal } from "./hjoin";
import { lechRate, type JoinLabel } from "../join";

export interface Gate1Symbol { ma: string; bars: Cong0Bar[]; exchange?: Exchange; stages?: Stage4[] }
export interface EventObs extends Obs {
  ma: string; t: number; signal: string; phase: string; suit: string | null; nz: boolean; phaLech: boolean; agree: string; thang: string | null;
  excess: number; placebo: number | null; stageS2Entry: boolean;
  /** Giả dược phụ: cùng mã, cùng năm, CÙNG PHA W1 (sự kiện thêm gì so với pha; không dùng cho H11 — PB-05). */
  placeboPhase: number | null;
  /** Thoát theo quy tắc mục 8.3 (mô tả), lợi nhuận ròng; null nếu không mô phỏng được. */
  ruleNet: number | null; ruleReason: string | null;
}

export interface Gate1Report {
  nhan_bang_chung: "MO_TA" | "DA_KIEM_DINH";
  canh_bao: string[];
  so_ma: number; so_su_kien: { tong: number; phat_trien: number; khoa: number; khong_khop_tran: number };
  mde_phat_trien: number | null;
  tc1: Tc1Result; tc1_do_nhay_phi: Record<string, Tc1Result>;
  tc2: Tc2Result;
  /** Mô tả trên cùng nhóm sự kiện của điểm đo chính (tập khóa nếu đã chạy, nếu không thì tập phát triển). */
  mo_ta: {
    gia_duoc_phu_cung_pha: { n: number; diem: number | null };
    theo_che_do: Record<Regime, { n: number; diem: number | null }>;
    thoat_theo_quy_tac: { n: number; tb_rong: number | null; ly_do: Record<string, number> };
    /** Bảng M1–M4 × P1–P6 (lợi nhuận vượt trừ giả dược); ô dưới 30 sự kiện chỉ có số đếm. */
    bang_o_mua: Record<string, { n: number; diem: number | null }>;
    /** H-JOIN: lịch sử tín hiệu phần 2 đã ghép (mô tả). null khi không truyền part2History. */
    h_join: {
      so_tin_hieu: number; khong_ghep_duoc: number; lap_trong_cooldown: number; tu_ngay: string | null; den_ngay: string | null;
      theo_nhan: Record<"HOP_LUU" | "THUAN_PHA" | "LECH", { n: number; diem: number | null }>;
      ty_le_lech_theo_bo_loc: Record<string, { n: number; lech: number; rate: number | null }>;
    } | null;
  };
  gia_thuyet_phu: { ma: string; n: number; diem: number | null; p: number | null; q: number | null; bac_bo: boolean; ghi_chu?: string }[];
  bat_thuong: { ty_le: number; so: number; so_nen_w1: number };
}

export interface Gate1Options {
  cfg?: Cong0Config; sw?: Cong0Switches; index: Cong0Bar[]; handLabels?: HandLabel[]; draws?: number; reps?: number; seed?: number; runLock?: boolean; minN?: number;
  /** Lịch sử tín hiệu phía mua của các bộ lọc phần 2 (part2FromLedger trên sổ market_signal_ledger) — cho H-JOIN-a/b. */
  part2History?: Part2Signal[];
}

function eventsOf(a: Cong0Analysis, idx: Map<string, Cong0Bar>, cfg: Cong0Config, cost: number, draws: number, seed: number): { ev: EventObs[]; skipped: number } {
  const dates = a.bars.map((b) => b.date.slice(0, 10));
  const valueAt = (j: number): number | null => {
    const r = simulateTrade(a.bars, a.limits, j, cfg, cost);
    if (!r.ok) return null;
    const ir = indexReturn(idx, dates[r.trade.entry], dates[r.trade.exit]);
    return ir === null ? null : r.trade.net - ir;
  };
  const out: EventObs[] = [];
  let skipped = 0;
  const swD = fractalSwings(a.frames.d1.bars, cfg.SWING_K);
  a.granville.event.forEach((e, t) => {
    if (!e || e[0] !== "M") return;
    if (a.lowLiq[t]) return; // vũ trụ tại thời điểm sự kiện (QA-08)
    const r = simulateTrade(a.bars, a.limits, t, cfg, cost);
    if (!r.ok) { if (r.reason === "tran_t1") skipped++; return; }
    const ex = valueAt(t);
    if (ex === null) return;
    const pl = placeboMean(t, dates, valueAt, { draws, seed });
    const plPhase = placeboMean(t, dates, valueAt, { draws, seed: seed + 1, matchPhase: true, phase: a.phaseD });
    const lo = lastKnown(swD, t, "L");
    const rx = exitByRules(a.bars, a.limits, t, cfg, { label: a.granville.label, phase: a.phaseD, atr: a.frames.d1.atr, swingLowBefore: lo ? lo.price : null }, cost);
    const s = a.suit[t];
    out.push({
      ma: a.ma, t, date: dates[t], signal: e, phase: a.phaseD[t], suit: s?.goc ?? null, nz: !!s?.co_nz.length, phaLech: !!s?.pha_lech,
      agree: a.agree[t].code, thang: a.agree[t].m, excess: ex, placebo: pl, value: pl === null ? NaN : ex - pl,
      stageS2Entry: a.stages[t] === "S2" && (t === 0 || a.stages[t - 1] !== "S2"),
      placeboPhase: plPhase === null ? null : ex - plPhase, ruleNet: rx ? rx.net : null, ruleReason: rx ? rx.reason : null,
    });
  });
  return { ev: out.filter((o) => Number.isFinite(o.value)), skipped };
}

const diffObs = (a: readonly Obs[], b: readonly Obs[]): Obs[] => {
  // khác biệt trung bình hai nhóm, quan sát dạng (ngày, giá trị đã trừ trung bình nhóm kia) để bootstrap theo khối
  const mb = b.reduce((s, x) => s + x.value, 0) / Math.max(1, b.length);
  return a.map((x) => ({ date: x.date, value: x.value - mb }));
};

export function runGate1(universe: readonly Gate1Symbol[], o: Gate1Options): Gate1Report {
  const cfg = o.cfg ?? CAU_HINH_V04, sw = o.sw ?? SWITCHES_CONG1, draws = o.draws ?? 1000, reps = o.reps ?? 2000, seed = o.seed ?? 20261211;
  const idx = indexMap(o.index);
  const calendar = o.index.map((b) => b.date.slice(0, 10));
  const analyses = universe.map((u) => analyzeCong0(u.bars, { ma: u.ma, exchange: u.exchange, cfg, sw, stages: u.stages }));
  const byCost = (cost: number) => {
    let skipped = 0;
    const ev = analyses.flatMap((a) => { const r = eventsOf(a, idx, cfg, cost, draws, seed); skipped += r.skipped; return r.ev; });
    return { ev, skipped };
  };
  const main = byCost(cfg.COST_RT);
  const primary = (xs: EventObs[]) => xs.filter((x) => isPositiveSuit(x.suit as never));
  const dev = primary(main.ev).filter((x) => x.date < cfg.LOCK_START);
  const lock = primary(main.ev).filter((x) => x.date >= cfg.LOCK_START);
  const runLock = o.runLock ?? false;
  const tc1 = runLock ? runTc1(lock, calendar, { lockStart: cfg.LOCK_START, seed, reps, minN: o.minN }) : { n: lock.length, ci: null, halves: null, sameSign: null, verdict: "KHONG_KET_LUAN" as const, reasons: ["chưa chạy tập khóa (runLock = false): chỉ đo trên tập phát triển"] };
  const sens: Record<string, Tc1Result> = {};
  for (const c of [0.002, 0.0035, 0.006]) {
    const ev = primary(byCost(c).ev);
    sens[c.toString()] = runLock ? runTc1(ev, calendar, { lockStart: cfg.LOCK_START, seed, reps, minN: o.minN }) : runTc1(ev.filter((x) => x.date < cfg.LOCK_START), calendar, { lockStart: "0000-00-00", seed, reps, minN: o.minN });
  }
  const devCi = dev.length >= 2 ? bootstrapCi(dev, calendar, 0.9, { seed, reps }) : null;

  // giả thuyết phụ (BH chung) — tính trên tập khóa nếu đã chạy, nếu không thì trên tập phát triển (MÔ TẢ)
  const pool = runLock ? main.ev.filter((x) => x.date >= cfg.LOCK_START) : main.ev.filter((x) => x.date < cfg.LOCK_START);
  const cell = (sig: string, ph: string) => pool.filter((x) => x.signal === sig && x.phase === ph);
  const posPool = primary(pool);
  // H-JOIN (Q-22): tín hiệu phần 2 ghép trạng thái Cổng 0 tại ngày tín hiệu; giá trị = lợi nhuận vượt 20 phiên − giả dược cùng mã, cùng năm
  const valueOf = (a: Cong0Analysis, t: number): number | null => {
    const dates = a.bars.map((b) => b.date.slice(0, 10));
    const valueAt = (j: number): number | null => {
      const r = simulateTrade(a.bars, a.limits, j, cfg, cfg.COST_RT);
      if (!r.ok) return null;
      const ir = indexReturn(idx, dates[r.trade.entry], dates[r.trade.exit]);
      return ir === null ? null : r.trade.net - ir;
    };
    const ex = valueAt(t);
    if (ex === null) return null;
    const pl = placeboMean(t, dates, valueAt, { draws, seed });
    return pl === null ? null : ex - pl;
  };
  const hist = o.part2History ?? [];
  const hj = hist.length ? hJoinObs(new Map(analyses.map((a) => [a.ma, a])), hist, cfg, valueOf) : null;
  const joinPool = (hj?.obs ?? []).filter((x) => (runLock ? x.date >= cfg.LOCK_START : x.date < cfg.LOCK_START));
  const byJoin = (l: JoinLabel) => joinPool.filter((x) => x.label === l);
  const hyps: { ma: string; obs: Obs[]; n: number; note?: string }[] = [
    { ma: "O-M2-P2", obs: cell("M2", "P2"), n: cell("M2", "P2").length },
    { ma: "O-M3-P2", obs: cell("M3", "P2"), n: cell("M3", "P2").length },
    { ma: "O-M1-P3", obs: cell("M1", "P3"), n: cell("M1", "P3").length },
    { ma: "H10", obs: diffObs(posPool.filter((x) => !x.nz), posPool.filter((x) => x.nz)), n: posPool.length, note: "không cờ NZ trừ có cờ NZ" },
    { ma: "H11", obs: diffObs(posPool, pool.filter((x) => x.stageS2Entry)), n: posPool.length, note: "P1–P6 + Granville trừ chỉ dùng vào S2 (Weinstein)" },
    { ma: "H-MTF1", obs: diffObs(pool.filter((x) => x.agree === "DIEU_CHINH_TRONG_XU_HUONG_TANG"), pool.filter((x) => x.agree === "DONG_THUAN_TANG")), n: pool.filter((x) => x.agree === "DIEU_CHINH_TRONG_XU_HUONG_TANG").length },
    { ma: "H-MTF2", obs: diffObs(pool.filter((x) => x.thang === "TANG"), pool.filter((x) => x.thang === "GIAM" || x.agree.startsWith("NGUOC"))), n: pool.filter((x) => x.thang === "TANG").length },
    { ma: "H-JOIN-a", obs: byJoin("THUAN_PHA").length ? diffObs(byJoin("HOP_LUU"), byJoin("THUAN_PHA")) : [], n: byJoin("HOP_LUU").length, note: "Hợp lưu trừ Thuận pha (giá trị của sự kiện Granville)" },
    { ma: "H-JOIN-b", obs: byJoin("LECH").length ? diffObs(byJoin("THUAN_PHA"), byJoin("LECH")) : [], n: byJoin("THUAN_PHA").length, note: "Thuận pha trừ Lệch (giá trị của pha)" },
  ];
  const ps = hyps.map((h) => (h.obs.length >= 30 ? bootstrapP(h.obs, calendar, { seed, reps }) : null));
  const valid = ps.map((p, i) => [p, i] as const).filter(([p]) => p !== null) as [number, number][];
  const bh = benjaminiHochberg(valid.map(([p]) => p), 0.1);
  const qOf = new Map(valid.map(([, i], k) => [i, { q: bh.adjusted[k], r: bh.reject[k] }]));
  const gia_thuyet_phu = hyps.map((h, i) => ({
    ma: h.ma, n: h.n, diem: h.obs.length ? h.obs.reduce((s, x) => s + x.value, 0) / h.obs.length : null, p: ps[i], q: qOf.get(i)?.q ?? null, bac_bo: qOf.get(i)?.r ?? false,
    ghi_chu: h.ma.startsWith("H-JOIN") && !hist.length ? "chưa truyền lịch sử phần 2 (part2History từ market_signal_ledger)" : h.obs.length < 30 ? "dưới 30 sự kiện: chỉ báo cáo số đếm" : h.note,
  }));

  // mô tả thêm (mục 2, 8.3, 10): giả dược phụ cùng pha, tách theo chế độ thị trường, thoát theo quy tắc, bảng ô M × P
  const descPool = primary(pool);
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const reg = regimeByDate(o.index);
  const theo_che_do = Object.fromEntries((["UPTREND", "DOWNTREND", "SIDEWAY"] as Regime[]).map((r) => {
    const xs = descPool.filter((x) => reg.get(x.date) === r).map((x) => x.value);
    return [r, { n: xs.length, diem: xs.length >= 30 ? mean(xs) : null }];
  })) as Record<Regime, { n: number; diem: number | null }>;
  const pp = descPool.map((x) => x.placeboPhase).filter((v): v is number => v !== null);
  const rules = descPool.filter((x) => x.ruleNet !== null);
  const ly_do: Record<string, number> = {};
  for (const x of rules) ly_do[x.ruleReason!] = (ly_do[x.ruleReason!] ?? 0) + 1;
  const bang_o_mua: Record<string, { n: number; diem: number | null }> = {};
  for (const sig of ["M1", "M2", "M3", "M4"]) for (const ph of ["P1", "P2", "P3", "P4", "P5", "P6"]) {
    const xs = pool.filter((x) => x.signal === sig && x.phase === ph).map((x) => x.value);
    bang_o_mua[`${sig}-${ph}`] = { n: xs.length, diem: xs.length >= 30 ? mean(xs) : null };
  }
  const h_join = hj ? {
    so_tin_hieu: hist.length, khong_ghep_duoc: hj.unmatched, lap_trong_cooldown: hj.repeats,
    tu_ngay: hist.length ? hist.reduce((m, x) => (x.date < m ? x.date : m), hist[0].date) : null,
    den_ngay: hist.length ? hist.reduce((m, x) => (x.date > m ? x.date : m), hist[0].date) : null,
    theo_nhan: Object.fromEntries((["HOP_LUU", "THUAN_PHA", "LECH"] as const).map((l) => {
      const xs = byJoin(l).map((x) => x.value);
      return [l, { n: xs.length, diem: xs.length >= 30 ? mean(xs) : null }];
    })) as Record<"HOP_LUU" | "THUAN_PHA" | "LECH", { n: number; diem: number | null }>,
    ty_le_lech_theo_bo_loc: Object.fromEntries([...new Set(joinPool.map((x) => x.filter))].map((f) => [f, lechRate(joinPool.filter((x) => x.filter === f).map((x) => x.label))])),
  } : null;
  const mo_ta = {
    gia_duoc_phu_cung_pha: { n: pp.length, diem: pp.length >= 30 ? mean(pp) : null },
    theo_che_do, thoat_theo_quy_tac: { n: rules.length, tb_rong: rules.length >= 30 ? mean(rules.map((x) => x.ruleNet!)) : null, ly_do }, bang_o_mua, h_join,
  };
  const mdeDev = devCi ? mde(devCi.se) : null;

  const tc2 = runTc2(analyses.map((a) => ({ ma: a.ma, run: a.phaseRun, weekDates: a.frames.w1.bars.map((b) => b.date) })), cfg, o.handLabels ?? []);
  const anom = analyses.reduce((s, a) => s + a.phaseRun.anomalies.length, 0), wbars = analyses.reduce((s, a) => s + a.frames.w1.bars.length, 0);
  const canh_bao = [
    "Mọi thống kê là MÔ TẢ cho tới khi chạy tập khóa một lần theo tệp đăng ký trước.",
    ...(anom / Math.max(1, wbars) > 0.05 ? ["Tỷ lệ BẤT THƯỜNG vượt 5% số nến W1: cần xem lại ma trận chuyển pha (Q-13)."] : []),
    ...(o.handLabels?.length ? [] : ["Chưa có nhãn tay Q-07: TC-2 chưa đo được độ trễ phát hiện."]),
    ...(hist.length && !runLock && hist.every((x) => x.date >= cfg.LOCK_START) ? [`Lịch sử phần 2 chỉ có từ ${h_join!.tu_ngay} (nằm trong tập khóa từ ${cfg.LOCK_START}): H-JOIN không có mẫu trên tập phát triển, chỉ đo được ở lần chạy tập khóa.`] : []),
    ...(mdeDev !== null && mdeDev > TC1.minEffect ? [`MDE trên tập phát triển ${(mdeDev * 100).toFixed(2)}% lớn hơn mức tối thiểu +0,5%: ghi vào tệp đăng ký rằng Cổng 1 khó kết luận (mục 10).`] : []),
  ];
  return {
    nhan_bang_chung: runLock ? "DA_KIEM_DINH" : "MO_TA", canh_bao, so_ma: universe.length,
    so_su_kien: { tong: main.ev.length, phat_trien: dev.length, khoa: lock.length, khong_khop_tran: main.skipped },
    mde_phat_trien: mdeDev, tc1, tc1_do_nhay_phi: sens, tc2, mo_ta, gia_thuyet_phu,
    bat_thuong: { ty_le: anom / Math.max(1, wbars), so: anom, so_nen_w1: wbars },
  };
}
