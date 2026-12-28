
import type { CorpEvent } from "../events/calendar";
import type {
  CorpRow,
  EarningsRow,
  EventSnapshot,
  Field,
  InputBar,
  Quality,
} from "./types";

export type ValidationStatus = "mo-ta";

export interface QualityDetail {
  readonly dataQuality: Quality;
  readonly sampleQuality: Quality;
  readonly validationStatus: ValidationStatus;
}

export type CorporateRowV2 = CorpRow & Partial<Pick<
  CorpEvent,
  "meeting" | "end" | "type" | "cat" | "group" | "label" |
  "title" | "period" | "year" | "cash" | "ratio" | "date"
>>;

interface SnapshotBaseV2 {
  readonly ticker: string;
  readonly knownAt: number;
  readonly archived: boolean;
}

export type SourceSnapshot =
  | (SnapshotBaseV2 & {
      readonly source: "corporate";
      readonly rows: readonly CorporateRowV2[];
    })
  | (SnapshotBaseV2 & {
      readonly source: "earnings";
      readonly rows: readonly EarningsRow[];
    });

export interface HaltCoverage {
  readonly from: string;
  readonly to: string;
  readonly knownAt: number;
  readonly archived: boolean;
}

export interface LongProvenance {
  readonly ticker: string;
  readonly tf: "D";
  readonly stale?: boolean;
  readonly knownAt?: number;
  readonly pointInTime?: boolean;
}

export interface BenchmarkProvenance {
  readonly ticker: "VNINDEX";
  readonly stale?: boolean;
  readonly knownAt?: number;
}

export type Interval = readonly [number, number];

export type Significance =
  | "chua-co-y-nghia"
  | "goi-y"
  | "chua-du-mau";

export interface SeasonInference {
  readonly wilson90: Field<Interval>;
  readonly medianCI95: Field<Interval>;
  readonly effect: Field<number>;
  readonly effectCI95: Field<Interval>;
  readonly p: Field<number>;
  readonly q: Field<number>;
  readonly significance: Significance;
  readonly clusters: number;
  readonly bootstrapN: number;
  readonly permutations: number;
}

declare module "./types" {
  interface Field<T> {
    readonly detail?: QualityDetail;
  }

  interface TimeCenterInput {
    readonly v2?: boolean;
    /** T-257: tính thêm sổ kiểm mùa cho khối E. */
    readonly seasonCheck?: boolean;
    readonly longDaily?: readonly InputBar[];
    readonly longProvenance?: LongProvenance;
    readonly benchmarkDaily?: readonly InputBar[];
    readonly benchmarkProvenance?: BenchmarkProvenance;
    readonly sourceSnapshots?: readonly SourceSnapshot[];
    readonly haltCoverage?: HaltCoverage;
  }
}

declare module "./seasonTime" {
  interface SeasonBucket {
    readonly inference?: SeasonInference;
    readonly q?: Field<number>;
    readonly significance?: Significance;
  }
}

/**
 * Chuyển bản lưu v1 đầy đủ thành hai bản độc lập.
 * Mảng rỗng trong bản lưu hợp lệ có nghĩa nguồn đã trả về rỗng.
 * Không dùng mảng rỗng để đại diện cho lỗi tải nguồn.
 */
export function splitSnapshot(
  snapshot: EventSnapshot,
): readonly SourceSnapshot[] {
  const common = {
    ticker: snapshot.ticker,
    knownAt: snapshot.knownAt,
    archived: snapshot.archived,
  };

  return [
    {
      ...common,
      source: "corporate",
      rows: snapshot.corporate,
    },
    {
      ...common,
      source: "earnings",
      rows: snapshot.earnings,
    },
  ];
}
