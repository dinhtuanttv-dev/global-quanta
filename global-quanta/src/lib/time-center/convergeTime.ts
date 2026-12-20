
import {
  dayNumberToIso,
  toDayNumber,
} from "../quant-cotuc";
import {
  closeTimestamp,
  validDate,
} from "./timeContext";
import {
  field,
  na,
  type Field,
  type SourceFamily,
  type TimeContext,
  type TimeMark,
  type TimeSource,
} from "./types";
import type { StageTime } from "./stageTime";
import type { StructureTime } from "./structureTime";

const FAMILY: Readonly<Record<TimeSource, SourceFamily>> = {
  MTF3: "PRICE",
  WEINSTEIN: "PRICE",
  CONG0: "PRICE",
  WYCKOFF: "PRICE",
  ELLIOTT: "PRICE",
  CYCLE3D: "PRICE",
  SEASONALITY: "PRICE",
  GDKHQ: "CORPORATE",
  RECORD: "CORPORATE",
  PAY: "CORPORATE",
  KQKD: "EARNINGS",
};

export interface Overlap {
  readonly from: Field<string>;
  readonly to: Field<string>;
  readonly families: Field<readonly SourceFamily[]>;
  readonly components: Field<readonly TimeMark[]>;
  readonly label: Field<string>;
}

export interface ConvergeTime {
  readonly intervals: Field<readonly Overlap[]>;
  readonly acceptedMarks: Field<number>;
  readonly rejectedMarks: Field<number>;
}

export function sourceFamily(source: TimeSource): SourceFamily {
  return FAMILY[source];
}

function validMark(ctx: TimeContext, m: TimeMark): boolean {
  if (m.ticker.trim().toUpperCase() !== ctx.ticker) return false;
  if (m.quality === "na" || !m.originId || !m.label) return false;
  if (!Object.prototype.hasOwnProperty.call(FAMILY, m.source)) return false;

  if (!validDate(m.from) || !validDate(m.to) || m.from > m.to) {
    return false;
  }

  if (
    !Number.isFinite(m.knownAt) ||
    !Number.isFinite(m.asOf) ||
    m.knownAt > m.asOf ||
    m.asOf > ctx.observedAt
  ) return false;

  const family = FAMILY[m.source];

  // Không nhận khoảng dự phóng từ giá hoặc mùa vụ.
  if (family === "PRICE") {
    if (m.estimated || !ctx.dataThrough || m.to > ctx.dataThrough) {
      return false;
    }

    if (m.knownAt < closeTimestamp(m.from)) return false;
  }

  if (ctx.isIndex && family !== "PRICE") return false;

  // Chỉ cho phép khoảng dự kiến từ lịch KQKD đã biết.
  if (m.estimated && m.source !== "KQKD") return false;

  return true;
}

function compareMarks(a: TimeMark, b: TimeMark): number {
  return Number(a.estimated) - Number(b.estimated) ||
    Number(a.quality !== "ok") - Number(b.quality !== "ok") ||
    b.knownAt - a.knownAt ||
    a.originId.localeCompare(b.originId) ||
    a.source.localeCompare(b.source);
}

/**
 * Chọn tối đa một thành phần cho mỗi họ và mỗi nguồn gốc.
 * Họ nguồn là quy tắc chống đếm trùng, không phải bằng chứng độc lập thống kê.
 */
export function independentMarks(
  marks: readonly TimeMark[],
): TimeMark[] {
  const families = new Set<SourceFamily>();
  const origins = new Set<string>();
  const result: TimeMark[] = [];

  for (const m of [...marks].sort(compareMarks)) {
    const family = FAMILY[m.source];

    if (families.has(family) || origins.has(m.originId)) continue;

    families.add(family);
    origins.add(m.originId);
    result.push(m);
  }

  return result.sort((a, b) =>
    FAMILY[a.source].localeCompare(FAMILY[b.source]),
  );
}

interface RawOverlap {
  from: number;
  to: number;
  signature: string;
  components: TimeMark[];
}

export function convergeTime(
  ctx: TimeContext,
  marks: readonly TimeMark[],
): ConvergeTime {
  const unique = new Map<string, TimeMark>();

  for (const m of marks) {
    if (!validMark(ctx, m)) continue;

    const key = `${FAMILY[m.source]}|${m.originId}|${m.from}|${m.to}`;
    const previous = unique.get(key);

    if (!previous || compareMarks(m, previous) < 0) {
      unique.set(key, { ...m });
    }
  }

  const accepted = [...unique.values()];

  const points = new Set<number>();
  const starts = new Map<number, TimeMark[]>();
  const ends = new Map<number, TimeMark[]>();

  for (const m of accepted) {
    const start = toDayNumber(m.from)!;
    const endExclusive = toDayNumber(m.to)! + 1;

    points.add(start);
    points.add(endExclusive);

    const add = starts.get(start) ?? [];
    add.push(m);
    starts.set(start, add);

    const remove = ends.get(endExclusive) ?? [];
    remove.push(m);
    ends.set(endExclusive, remove);
  }

  const sorted = [...points].sort((a, b) => a - b);
  const active = new Set<TimeMark>();
  const raw: RawOverlap[] = [];

  for (let i = 0; i + 1 < sorted.length; i++) {
    const p = sorted[i];

    for (const m of ends.get(p) ?? []) active.delete(m);
    for (const m of starts.get(p) ?? []) active.add(m);

    const components = independentMarks([...active]);

    if (components.length < 2) continue;

    const signature = components
      .map(m => `${FAMILY[m.source]}:${m.originId}:${m.source}`)
      .join("|");

    const to = sorted[i + 1] - 1;
    const previous = raw[raw.length - 1];

    if (
      previous &&
      previous.signature === signature &&
      previous.to + 1 === p &&
      previous.components.every((m, j) =>
        m.from === components[j].from && m.to === components[j].to,
      )
    ) {
      previous.to = to;
    } else {
      raw.push({ from: p, to, signature, components });
    }
  }

  const today = toDayNumber(ctx.today)!;

  const distance = (r: RawOverlap): number =>
    r.from > today ? r.from - today :
    r.to < today ? today - r.to : 0;

  const intervals = raw
    .sort((a, b) => distance(a) - distance(b) || a.from - b.from)
    .slice(0, 3)
    .map((r): Overlap => {
      const estimated = r.components.some(m => m.estimated);
      const imperfect = r.components.some(m => m.quality !== "ok");

      const warnings = [
        estimated && "Có lịch công bố ước tính",
        imperfect && "Có thành phần chất lượng hạn chế",
      ];

      const families = r.components.map(m => FAMILY[m.source]);

      return {
        from: field(dayNumberToIso(r.from), "Ngày đầu khoảng giao", ...warnings),
        to: field(dayNumberToIso(r.to), "Ngày cuối khoảng giao", ...warnings),
        families: field(
          families,
          "Các họ nguồn khác nhau sau khi loại trùng",
          ...warnings,
        ),
        components: field(
          r.components,
          "Một đại diện cho mỗi họ nguồn và mỗi nguồn gốc",
          ...warnings,
        ),
        label: field(
          r.components.map(m => m.label).join(" · "),
          "Các mốc cùng thời gian, chưa kiểm định ý nghĩa dự báo",
          ...warnings,
        ),
      };
    });

  return {
    intervals: intervals.length
      ? field(
          intervals,
          "Tối đa ba khoảng giao gần ngày quan sát nhất",
          intervals.some(x => x.label.quality === "partial") &&
            "Có khoảng dùng thông tin ước tính hoặc hạn chế",
        )
      : na("Chưa có hai họ nguồn hợp lệ giao nhau"),
    acceptedMarks: field(accepted.length, "Số mốc hợp lệ sau khi loại bản trùng"),
    rejectedMarks: field(
      marks.length - accepted.length,
      "Mốc trùng, sai mã, chưa biết hoặc chưa được phép sử dụng",
    ),
  };
}

/**
 * Chỉ tạo mốc kỹ thuật tại ngày biết.
 * Không kéo dài trạng thái giá sang tương lai để tạo hội tụ.
 */
export function technicalMarks(
  ctx: TimeContext,
  structure: StructureTime,
  stage: StageTime,
): TimeMark[] {
  const result: TimeMark[] = [];

  function add(
    date: Field<string>,
    source: "MTF3" | "WEINSTEIN",
    id: string,
    label: string,
  ): void {
    if (!date.value || date.quality === "na") return;

    const knownAt = closeTimestamp(date.value);

    if (!Number.isFinite(knownAt) || knownAt > ctx.observedAt) return;

    result.push({
      ticker: ctx.ticker,
      source,
      originId: `${ctx.ticker}:price:${id}:${date.value}`,
      label,
      from: date.value,
      to: date.value,
      knownAt,
      asOf: ctx.observedAt,
      estimated: false,
      quality: date.quality,
      reason: date.reason,
    });
  }

  for (const tf of ["D", "W"] as const) {
    add(
      structure[tf].minor.confirmedDate,
      "MTF3",
      `minor-${tf}`,
      `Xác nhận nhịp ${tf}`,
    );

    add(
      structure[tf].major.confirmedDate,
      "MTF3",
      `major-${tf}`,
      `Xác nhận nhịp lớn ${tf}`,
    );
  }

  for (const tf of ["D", "W", "M"] as const) {
    add(
      stage[tf].knownAt,
      "MTF3",
      `stage-${tf}`,
      `Xác nhận Stage ${tf}`,
    );
  }

  add(
    stage.W30.knownAt,
    "WEINSTEIN",
    "stage-W30",
    "Xác nhận Weinstein MA30 tuần",
  );

  return result;
}
