
import type { Bar } from "../quant-core/math";
import { ribbonSeries } from "../quant-core/mtf3/ribbon";
import {
  stageSeries,
  type Stage4,
} from "../quant-core/mtf3/structure";
import { CYCLE3D_CONFIG } from "../quant-core/cycle3d/core/config";
import { timeCycleLast } from "../quant-core/cycle3d/schools/timeCycleCore";
import { toDayNumber } from "../quant-cotuc";
import { calendarOf, covered } from "./timeContext";
import { normalizeDaily } from "./longSeries";
import { metric } from "./qualityV2";
import {
  last,
  type Field,
  type InputBar,
  type Quality,
  type TimeContext,
} from "./types";
import type { BenchmarkProvenance } from "./v2Types";

export interface BenchmarkStage {
  readonly stage: Field<Exclude<Stage4, "NA">>;
  readonly age: Field<number>;
}

export interface RollingCorrelation {
  readonly date: string;
  readonly value: number;
}

export interface BenchmarkResult {
  readonly through: string | null;
  readonly commonDates: number;
  readonly stockOnly: number;
  readonly indexOnly: number;
  readonly stock: BenchmarkStage;
  readonly index: BenchmarkStage;
  readonly correlation60: Field<number>;
  readonly rolling60: readonly RollingCorrelation[];
  readonly stockPeriod: Field<number>;
  readonly indexPeriod: Field<number>;
  readonly phaseDifferenceDeg: Field<number>;
  readonly warnings: readonly string[];
}

function stageAt(
  bars: readonly Readonly<Bar>[],
  quality: Quality,
): BenchmarkStage {
  if (bars.length < 220) {
    const reason = `Cần 220 nến D, hiện ${bars.length}`;

    return {
      stage: metric<Exclude<Stage4, "NA">>(null, reason, quality, "na"),
      age: metric<number>(null, reason, quality, "na"),
    };
  }

  const r = ribbonSeries(bars.map(b => ({ ...b })), "D");
  const s = stageSeries(r);
  const stage = last(s.stage);
  const age = last(s.stageAge);
  const valid = stage !== undefined &&
    stage !== "NA" &&
    age !== undefined &&
    age > 0;

  return {
    stage: metric<Exclude<Stage4, "NA">>(
      valid ? stage : null,
      "Stage MTF3 tại ngày đóng chung",
      quality,
    ),
    age: metric<number>(
      valid ? age : null,
      "Tuổi Stage theo số nến riêng của chuỗi",
      quality,
    ),
  };
}

export function circularPhaseDifference(
  stock: number,
  index: number,
): number {
  const x = (stock - index) * Math.PI / 180;
  return Math.atan2(Math.sin(x), Math.cos(x)) * 180 / Math.PI;
}

export function benchmark(
  ctx: TimeContext,
  input: readonly InputBar[],
  provenance?: BenchmarkProvenance,
): BenchmarkResult {
  const valid = !provenance || (
    provenance.ticker === "VNINDEX" &&
    !provenance.stale &&
    (provenance.knownAt === undefined || (
      Number.isFinite(provenance.knownAt) &&
      provenance.knownAt <= ctx.observedAt
    ))
  );

  const indexInput = normalizeDaily(
    valid ? input : [],
    ctx,
    { ignoreHalts: true },
  );

  const stockBars = ctx.closedDaily;
  const indexBars = indexInput.bars;

  const indexMap = new Map(indexBars.map(b => [b.date, b] as const));
  const stockMap = new Map(stockBars.map(b => [b.date, b] as const));

  const common = stockBars.filter(b => indexMap.has(b.date));
  const through = last(common)?.date ?? null;

  const stockOnly = stockBars.filter(b => !indexMap.has(b.date)).length;
  const indexOnly = indexBars.filter(b => !stockMap.has(b.date)).length;

  const warnings: string[] = [];

  if (!valid) warnings.push("Nguồn VN-Index không hợp lệ hoặc đã quá hạn");

  if (stockOnly || indexOnly) {
    warnings.push(
      `Lệch ngày giao dịch, ${stockOnly} ngày chỉ có mã và ${indexOnly} ngày chỉ có VN-Index`,
    );
  }

  if (through && (
    through !== ctx.dataThrough ||
    through !== last(indexBars)?.date
  )) {
    warnings.push(`Hai chuỗi được chốt tại ngày chung ${through}`);
  }

  if (indexInput.rejected.total) {
    warnings.push(`Loại ${indexInput.rejected.total} nến VN-Index`);
  }

  if (ctx.replay) {
    warnings.push("Chưa xác minh đồng thời hai cơ sở giá tại thời điểm hồi phát");
  }

  const quality: Quality = !through
    ? "na"
    : warnings.length || ctx.quality !== "ok" ? "partial" : "ok";

  const stock = through
    ? stockBars.filter(b => b.date <= through)
    : [];

  const market = through
    ? indexBars.filter(b => b.date <= through)
    : [];

  const cal = calendarOf(ctx);
  const rolling60: RollingCorrelation[] = [];

  const xs = new Float64Array(60);
  const ys = new Float64Array(60);

  let n = 0;
  let sx = 0;
  let sy = 0;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  let consecutiveBars = common.length ? 1 : 0;

  for (let i = 1; i < common.length; i++) {
    const a = common[i - 1];
    const b = common[i];

    const start = toDayNumber(a.date)!;
    const end = toDayNumber(b.date)!;

    let gap = false;

    for (let d = start + 1; d < end; d++) {
      if (cal.isTradingDay(d)) {
        gap = true;
        break;
      }
    }

    if (gap) {
      n = 0;
      sx = sy = sxx = syy = sxy = 0;
      consecutiveBars = 1;
      continue;
    }

    consecutiveBars++;

    const ma = indexMap.get(a.date)!;
    const mb = indexMap.get(b.date)!;

    const x = b.close / a.close - 1;
    const y = mb.close / ma.close - 1;

    const slot = n % 60;

    if (n >= 60) {
      const oldX = xs[slot];
      const oldY = ys[slot];

      sx -= oldX;
      sy -= oldY;
      sxx -= oldX * oldX;
      syy -= oldY * oldY;
      sxy -= oldX * oldY;
    }

    xs[slot] = x;
    ys[slot] = y;

    sx += x;
    sy += y;
    sxx += x * x;
    syy += y * y;
    sxy += x * y;
    n++;

    if (n < 60) continue;

    const xx = sxx - sx * sx / 60;
    const yy = syy - sy * sy / 60;
    const xy = sxy - sx * sy / 60;

    if (xx <= 1e-16 || yy <= 1e-16) continue;

    const value = Math.max(-1, Math.min(1, xy / Math.sqrt(xx * yy)));

    if (Number.isFinite(value)) {
      rolling60.push({ date: b.date, value });
    }
  }

  const latest = last(rolling60);
  const currentCorrelation = latest?.date === through
    ? latest.value
    : null;

  const params = CYCLE3D_CONFIG.timeCycle.D;
  const required = Math.round(params.windowMult * params.maxPeriod) +
    params.maxPeriod + 1;

  // Chỉ đo pha trên đoạn cuối đồng bộ và liên tiếp.
  const tail = common.slice(-consecutiveBars);

  const a = consecutiveBars >= required
    ? timeCycleLast(tail.map(b => b.close), params)
    : null;

  const b = consecutiveBars >= required
    ? timeCycleLast(tail.map(x => indexMap.get(x.date)!.close), params)
    : null;

  const p1 = a?.period ?? null;
  const p2 = b?.period ?? null;

  const compatible = p1 !== null &&
    p2 !== null &&
    p1 > 0 &&
    p2 > 0 &&
    Math.max(p1, p2) / Math.min(p1, p2) <= 1.25;

  const phasesValid = compatible &&
    a?.phaseDeg != null &&
    b?.phaseDeg != null &&
    Number.isFinite(a.phaseDeg) &&
    Number.isFinite(b.phaseDeg) &&
    a.state !== "KHONG_RO" &&
    b.state !== "KHONG_RO";

  const phaseDifferenceDeg = phasesValid
    ? circularPhaseDifference(a!.phaseDeg!, b!.phaseDeg!)
    : null;

  if (through && common.length &&
    !covered(ctx, common[0].date, through)
  ) {
    warnings.push("Một phần khoảng cách phiên dùng lịch ước tính");
  }

  const finalQuality: Quality = quality === "na"
    ? "na"
    : warnings.length ? "partial" : quality;

  return {
    through,
    commonDates: common.length,
    stockOnly,
    indexOnly,
    stock: stageAt(stock, finalQuality),
    index: stageAt(market, finalQuality),
    correlation60: metric<number>(
      currentCorrelation,
      currentCorrelation === null
        ? "Cần 60 cặp lợi suất liên tiếp có phương sai dương"
        : "Tương quan Pearson 60 lợi suất cùng ngày, độ trễ bằng 0",
      finalQuality,
      currentCorrelation === null ? "na" : "ok",
    ),
    rolling60,
    stockPeriod: metric<number>(
      p1,
      `Chu kỳ D của mã trên đoạn đồng bộ, cần ${required} nến`,
      finalQuality,
      p1 === null ? "na" : "ok",
    ),
    indexPeriod: metric<number>(
      p2,
      `Chu kỳ D của VN-Index trên đoạn đồng bộ, cần ${required} nến`,
      finalQuality,
      p2 === null ? "na" : "ok",
    ),
    phaseDifferenceDeg: metric<number>(
      phaseDifferenceDeg,
      phasesValid
        ? "Góc pha mã trừ VN-Index, quy về khoảng ±180 độ"
        : `Cần ${required} nến đồng bộ, hai pha rõ và tỷ lệ P không vượt 1,25`,
      finalQuality,
      phasesValid ? "ok" : "na",
    ),
    warnings,
  };
}
