// @gq/quant-core · Cổng 0 v0.4 — lõi phân tích KHÔNG phụ thuộc zod (Gateway đóng gói tệp này; lược đồ zod nằm ở output.ts, xuất qua index.ts). Hàm phân tích tổng: chỉ báo → Granville v0.4 + sự kiện → pha W1 → đa khung → mức phù hợp → vùng, mẫu hình → JSON.
// Hàm thuần theo mảng nến, không nhìn trước: giá trị tại t chỉ dùng dữ liệu ≤ t (kiểm bằng phát lại tiền tố). Mọi ngưỡng đọc từ cấu hình.
import { CAU_HINH_V04, CONG0_RULE_VERSION, configHash, SWITCHES_CONG1, validateConfig, type Cong0Config, type Cong0Switches } from "./config";
import { granville04, type GranvilleSeries } from "./granville04";
import { sha256Hex } from "./hash";
import { buildFrames, type Frames } from "./indicators";
import { SUIT_VI, TUYEN_BO } from "./labels";
import { agreeSeries, type AgreeRow } from "./mtfAgree";
import { detectPatterns, patternFlagsAt, type PatternHit } from "./patterns";
import { buildWObs, runPhaseMachine, type PhaseRun, type WObs } from "./phase";
import { limitFlags, liquidityFlags, type Limits } from "./quality";
import { isPositiveSuit, nzFlags, suitability, type SuitResult } from "./suit";
import { fractalSwings, lastKnown } from "./swings";
import type { Cong0Bar, Exchange, Phase, Signal, Stage4, SwingPoint } from "./types";
import { phaLech, stageNumber, weinsteinStages } from "./weinstein";
import { zoneSeries, type ZoneState } from "./zone";
import type { Cong0Record, Cong0SummaryRow } from "./output";

export * from "./config";
export * from "./types";
export * from "./labels";
export { buildFrames, frameSeries } from "./indicators";
export { granville04, granvilleConditions } from "./granville04";
export { agreeLabel, agreeSeries, AGREE_SHORT } from "./mtfAgree";
export { runPhaseMachine, buildWObs, allowedRules, allowedCells, forbiddenCells, episodes, countChanges, barCharacter } from "./phase";
export { baseSuit, nzFlags, suitability, SUIT_TABLE, isPositiveSuit } from "./suit";
export { zoneSeries, zoneDepthClass } from "./zone";
export { detectPatterns, patternFlagsAt } from "./patterns";
export { sanitizeBars, limitFlags, liquidityFlags } from "./quality";
export { EXPECTED_STAGE, phaLech, weinsteinStages } from "./weinstein";
export { filterFits, joinLabel, waitingForPattern, lechRate, part1FromSummary, FILTER_KEYS, FILTER_VI, JOIN_VI, JOIN_TABLE } from "./join";
export type { FilterKey, JoinLabel, Part1Row } from "./join";
export type { Cong0Record, Cong0SummaryRow } from "./output";

export interface Cong0Options {
  ma?: string;
  exchange?: Exchange;
  cfg?: Cong0Config;
  sw?: Cong0Switches;
  /** Nhãn S1–S4 tính sẵn (vd. từ mtf3 của dịch vụ cấu trúc). Bỏ trống thì tính bằng mtf3 ribbon3 + stageSeries. */
  stages?: Stage4[];
  /** Mã băm tập dữ liệu (truy xuất). Bỏ trống thì băm chuỗi OHLCV. */
  dataHash?: string | null;
  /** Thời điểm chạy (ISO, giờ VN). */
  asOf?: string;
}

export interface Cong0Analysis {
  ma: string; cfg: Cong0Config; sw: Cong0Switches; cfgHash: string; dataHash: string | null;
  bars: Cong0Bar[]; frames: Frames;
  granville: GranvilleSeries; blocked: boolean[]; limits: Limits; lowLiq: boolean[];
  swingsW: SwingPoint[]; wobs: WObs[]; phaseRun: PhaseRun;
  /** Pha chính thức tại mỗi phiên D1 (tuần đã đóng trước tuần của phiên). */
  phaseD: Phase[];
  agree: AgreeRow[]; stages: Stage4[];
  suit: (SuitResult | null)[]; zones: (ZoneState | null)[]; patterns: PatternHit[];
  record(t: number): Cong0Record;
  latest(): Cong0Record | null;
  summary(): Cong0SummaryRow | null;
  /** Dòng tóm tắt TẠI phiên t (chỉ dùng dữ liệu ≤ t) — để ghép lịch sử tín hiệu phần 2 theo đúng ngày (H-JOIN). */
  summaryAt(t: number): Cong0SummaryRow | null;
}

export function dataHashOf(bars: readonly Cong0Bar[]): string {
  return `sha256:${sha256Hex(bars.map((b) => `${b.date.slice(0, 10)},${b.open},${b.high},${b.low},${b.close},${b.volume}`).join("\n"))}`;
}

const nn = (x: number) => (Number.isFinite(x) ? x : null);

export function analyzeCong0(input: readonly Cong0Bar[], opts: Cong0Options = {}): Cong0Analysis {
  const cfg = opts.cfg ?? CAU_HINH_V04, sw = opts.sw ?? SWITCHES_CONG1;
  const issues = validateConfig(cfg);
  if (issues.length) throw new Error(`Cấu hình Cổng 0 không hợp lệ: ${issues.map((i) => `${i.key} ${i.problem}`).join("; ")}`);
  const bars = input.slice();
  const ma = opts.ma ?? "?";
  const exchange = opts.exchange ?? sw.DEFAULT_EXCHANGE;
  const frames = buildFrames(bars, cfg);
  const limits = limitFlags(bars, exchange, sw);
  const blocked = bars.map((_, t) => limits.ketTran[t] || limits.ketSan[t]);
  const granville = granville04(frames.d1, cfg, blocked);
  const lowLiq = liquidityFlags(bars, cfg);
  const swingsW = fractalSwings(frames.w1.bars, cfg.SWING_K);
  const wobs = buildWObs(frames, cfg, blocked, swingsW);
  const phaseRun = runPhaseMachine(wobs, cfg, sw);
  const phaseD: Phase[] = frames.wIdx.map((w) => (w >= 0 ? phaseRun.steps[w].phase : "P0"));
  const agree = agreeSeries(frames);
  const stages = opts.stages && opts.stages.length === bars.length ? opts.stages : bars.length ? weinsteinStages(bars, sw) : [];
  const d1 = frames.d1, w1 = frames.w1;

  const suit = bars.map((b, t): SuitResult | null => {
    const ev = granville.event[t];
    if (!ev) return null;
    const w = frames.wIdx[t], wp = t > 0 ? frames.wIdx[t - 1] : -1;
    const hi = w >= 0 ? lastKnown(swingsW, w, "H") : null;
    const nz = ev[0] === "M" ? nzFlags({
      close: b.close, atrD: d1.atr[t], devD: d1.dev[t], swingHighW: hi ? hi.price : null,
      maD: d1.ma[t], maW: w >= 0 ? w1.ma[w] : NaN, maDPrev: t > 0 ? d1.ma[t - 1] : NaN, maWPrev: wp >= 0 ? w1.ma[wp] : NaN, atrDPrev: t > 0 ? d1.atr[t - 1] : NaN,
    }, cfg) : [];
    return suitability(phaseD[t], ev, stages[t] ?? "NA", nz, sw);
  });
  const zones = zoneSeries(frames, phaseD, granville.event, swingsW, cfg, sw.ZONE_OPEN_MIN);
  const patterns = detectPatterns(d1, cfg);
  const cfgHash = configHash(cfg, sw);
  const dataHash = opts.dataHash === undefined ? dataHashOf(bars) : opts.dataHash;

  const agreeAge: number[] = [];
  agree.forEach((a, t) => agreeAge.push(t > 0 && agree[t - 1].code === a.code ? agreeAge[t - 1] + 1 : 1));

  const frameOut = (s: typeof d1, i: number, tam: boolean) => ({
    huong: i >= 0 ? s.dir[i] : null, do_doc: i >= 0 ? nn(s.slope[i]) : null,
    tren_ma: i >= 0 && Number.isFinite(s.ma[i]) ? s.bars[i].close > s.ma[i] : null, tam,
  });

  function record(t: number): Cong0Record {
    const b = bars[t], w = frames.wIdx[t], m = frames.mIdx[t];
    const step = w >= 0 ? phaseRun.steps[w] : null;
    const past = phaseRun.transitions.filter((x) => x.wIndex <= w);
    const last = past.length ? past[past.length - 1] : null;
    const isLast = t === bars.length - 1;
    const runW = frames.wOfD[t];
    const phaTam = isLast && runW > w && runW < phaseRun.steps.length ? phaseRun.steps[runW].phase : null;
    const lab = granville.label[t];
    const s = suit[t];
    const z = zones[t];
    const lech = phaLech(phaseD[t], stages[t] ?? "NA");
    const rec: Cong0Record = {
      ma, ngay: b.date.slice(0, 10), as_of: opts.asOf ?? `${b.date.slice(0, 10)}T15:00:00+07:00`,
      phien_ban: { quy_tac: CONG0_RULE_VERSION, cau_hinh: cfgHash, du_lieu: dataHash },
      chi_bao: {
        d1: { ma: nn(d1.ma[t]), atr: nn(d1.atr[t]), do_doc: nn(d1.slope[t]), xu_huong: d1.trend[t], do_lech: nn(d1.dev[t]) },
        w1: { ma: w >= 0 ? nn(w1.ma[w]) : null, atr: w >= 0 ? nn(w1.atr[w]) : null, do_doc: w >= 0 ? nn(w1.slope[w]) : null, xu_huong: w >= 0 ? w1.trend[w] : null, do_lech: w >= 0 ? nn(w1.dev[w]) : null, tam: false },
      },
      tin_hieu: { nhan: lab === "XUNG_DOT" ? null : lab, thoa: granville.thoa[t], su_kien: !!granville.event[t], xung_dot: lab === "XUNG_DOT" },
      pha: {
        ma: phaseD[t], so_nen_o_pha: step ? step.soNen : 0,
        chuyen_gan_nhat: last ? { tu: last.from, kieu: last.kind, ngay: last.date.slice(0, 10) } : null,
        bat_thuong: !!step?.batThuong, tam: false, pha_tam: phaTam,
      },
      weinstein: { giai_doan: stageNumber(stages[t] ?? "NA"), pha_lech: lech },
      muc_phu_hop: s ? { goc: SUIT_VI[s.goc] as never, cuoi: SUIT_VI[s.cuoi] as never, ly_do_ha_bac: s.ly_do_ha_bac } : null,
      co: {
        ket_tran: limits.known[t] ? limits.ketTran[t] : null, ket_san: limits.known[t] ? limits.ketSan[t] : null, thanh_khoan_thap: lowLiq[t],
        mau_hinh: patternFlagsAt(patterns, t, cfg), nz: s?.co_nz ?? [], pha_lech_s4: !!s?.pha_lech_s4,
      },
      vung_dieu_chinh: z ? { muc: z.muc, do_sau: z.doSau, goc: z.goc, goc_ngay: z.gocNgay.slice(0, 10), tam: z.tam, tuoi: z.tuoi, bat_dau: z.batDau.slice(0, 10) } : null,
      khung: { thang: frameOut(frames.mn, m, false), tuan: frameOut(w1, w, false), ngay: frameOut(d1, t, false), dong_thuan: agree[t].code, tuoi_phien: agreeAge[t] },
      nhan_bang_chung: "MO_TA",
      tuyen_bo: TUYEN_BO,
    };
    return rec;
  }

  function summaryAt(t: number): Cong0SummaryRow | null {
    if (!bars.length || t < 0 || t >= bars.length) return null;
    const r = record(t);
    // sự kiện gần nhất trong HORIZON phiên (mua hoặc bán)
    let evT = -1;
    for (let j = t; j >= 0 && t - j < cfg.HORIZON; j--) if (granville.event[j]) { evT = j; break; }
    let buyRecent = false, buyPos = false;
    for (let j = t; j >= 0 && t - j < cfg.HORIZON; j--) {
      const e = granville.event[j];
      if (e && e[0] === "M") { buyRecent = true; if (isPositiveSuit(suit[j]?.goc)) buyPos = true; }
    }
    const z = zones[t];
    return {
      ma, asOf: r.ngay, pha: r.pha.ma, phaTam: r.pha.pha_tam, soNen: r.pha.so_nen_o_pha, batThuong: r.pha.bat_thuong,
      giaiDoan: stages[t] ?? "NA", phaLech: r.weinstein.pha_lech,
      vung: z ? { muc: z.muc, doSau: Math.round(z.doSau * 100) / 100, tuoi: z.tuoi, tam: z.tam } : null,
      suKien: evT >= 0 ? { nhan: granville.event[evT] as Signal, ngay: bars[evT].date.slice(0, 10), cachPhien: t - evT, goc: suit[evT] ? (SUIT_VI[suit[evT]!.goc] as never) : null, cuoi: suit[evT] ? (SUIT_VI[suit[evT]!.cuoi] as never) : null } : null,
      suKienMuaGanDay: buyRecent, suKienMuaPhuHop: buyPos,
      co: { nz: evT >= 0 ? suit[evT]?.co_nz ?? [] : [], mauHinh: r.co.mau_hinh, thanhKhoanThap: r.co.thanh_khoan_thap, ketGia: !!(r.co.ket_tran || r.co.ket_san) },
      khung: { m: r.khung.thang.huong, w: r.khung.tuan.huong, d: r.khung.ngay.huong, dongThuan: r.khung.dong_thuan },
    };
  }

  return {
    ma, cfg, sw, cfgHash, dataHash, bars, frames, granville, blocked, limits, lowLiq, swingsW, wobs, phaseRun, phaseD, agree, stages, suit, zones, patterns,
    record, latest: () => (bars.length ? record(bars.length - 1) : null), summary: () => summaryAt(bars.length - 1), summaryAt,
  };
}

/** Kiểm một bản ghi theo lược đồ (dùng trong CI và ở gateway trước khi ghi). */
