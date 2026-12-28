
import { useEffect, useMemo, useRef, useState } from "react";
import useSWR from "swr";

import { getMarketGateway } from "../../../../config/marketGateway";
import { useCorpEventsTicker } from "../../../../hooks/useCorpEvents";
import { useKqkdCalendar } from "../../../../hooks/useKqkd";

import {
  useElliottHistory,
  type ElliottHistory,
} from "../../../../hooks/useElliottHistory";

import type {
  TaSeries,
  SeriesProvenance,
} from "../../../../hooks/useTaSeries";

import { fetchGatewayHolidays } from "../../../../lib/cotuc/vn-trading-calendar";
import { isIndexTicker } from "../../../../lib/price-action/market";

import {
  buildTimeCenter,
  closeTimestamp,
  liveEventSnapshots,
  refreshTimeCenter,
  validDate,
  suspendSpans,
  vnClock,
  type CalendarSnapshot,
  type EventSnapshot,
  type InputBar,
  type SourceSnapshot,
  type TimeCenterInput,
  type TimeCenterModel,
} from "../../../../lib/time-center";

export interface TimeCenterProps {
  active: boolean;
  ticker: string;
  seriesTicker: string;
  dailyBars: readonly InputBar[];
  priceBasis: TaSeries["priceBasis"] | null;
  provenance?: TaSeries["provenance"];
  warnings?: readonly string[];
  history?: ElliottHistory | null;
  isIndex?: boolean;
  exchange?: string | null;
  now: number;
  replayDate?: string | null;
  loading?: boolean;
  error?: string | null;
  flowPressure?: boolean;

  v2?: boolean;
  /** T-257: sổ kiểm mùa trong khối E, chỉ có tác dụng cùng v2. */
  seasonCheck?: boolean;
  /** T-291 (cờ timeCoreFix): lõi lịch đã sửa — ngày tạm ngừng, sự kiện trạng thái, KQKD quá hạn, lễ theo quy tắc. */
  coreFix?: boolean;
  benchmarkBars?: readonly InputBar[] | null;
  benchmarkProvenance?: SeriesProvenance | null;
  onJump?: (date: string) => void;
  canJump?: (date: string) => boolean;

  archive?: Pick<
    TimeCenterInput,
    | "calendar"
    | "eventSnapshots"
    | "sourceSnapshots"
    | "exchangeHistory"
    | "halts"
    | "haltCoverage"
    | "pointInTimePrices"
    | "longDaily"
    | "longProvenance"
    | "benchmarkDaily"
    | "benchmarkProvenance"
  >;
}

export interface TimeHistoryState {
  history: ElliottHistory | null;
  loading: boolean;
  warning: string | null;
}

export interface TimeCenterResult {
  model: TimeCenterModel | null;
  loading: boolean;
  error: string | null;
  calendarLoading: boolean;
  calendarWarning: string | null;
  eventsLoading: boolean;
  eventsWarning: string | null;
  history: ElliottHistory | null;

  longLoading?: boolean;
  longWarning?: string | null;
  corporateLoading?: boolean;
  earningsLoading?: boolean;
  corporateError?: boolean;
  earningsError?: boolean;
  retry?: () => void;
}

interface Calculation {
  job: TimeCenterInput;
  model?: TimeCenterModel;
  error?: string;
}

const CALENDAR_OPTIONS = {
  revalidateOnFocus: false,
  dedupingInterval: 60 * 60_000,
  shouldRetryOnError: false,
};

const CALCULATION_ERROR =
  "Không tính được dữ liệu thời gian. Có thể thử lại sau khi làm mới chuỗi giá.";

const WORKER_ERROR =
  "Không khởi động được bộ tính nền. Hãy thử lại hoặc kiểm tra quyền chạy worker của trình duyệt.";

function validHistory(
  history: ElliottHistory | null | undefined,
  ticker: string,
): history is ElliottHistory {
  return Boolean(
    history &&
    typeof history.symbol === "string" &&
    history.symbol.trim().toUpperCase() === ticker &&
    history.tf === "D" &&
    !history.stale &&
    Array.isArray(history.bars) &&
    history.bars.length,
  );
}

/**
 * Chỉ mount hook này từ nhánh V2ActiveTimeCenter.
 * Nhánh v1 không đăng ký thêm hook Elliott, kể cả với khóa null.
 */
export function useTimeHistory(props: TimeCenterProps): TimeHistoryState {
  const ticker = props.ticker.trim().toUpperCase();

  const enabled =
    props.v2 === true &&
    props.active &&
    !props.loading &&
    !props.error &&
    props.replayDate == null &&
    props.seriesTicker.trim().toUpperCase() === ticker &&
    /^[A-Z0-9]{2,12}$/.test(ticker) &&
    Number.isFinite(props.now) &&
    getMarketGateway().enabled;

  const supplied = validHistory(props.history, ticker)
    ? props.history
    : null;

  // Hook và URL giống hệt Wyckoff Pro.
  // Nếu đã có D hợp lệ thì sử dụng ngay, không đăng ký fetcher thứ hai.
  const query = useElliottHistory(
    enabled && !supplied ? ticker : null,
    "D",
  );

  if (!enabled) {
    return { history: null, loading: false, warning: null };
  }

  if (supplied) {
    return { history: supplied, loading: false, warning: null };
  }

  const history = validHistory(query.data, ticker) ? query.data : null;

  return {
    history,
    loading: !history && query.isLoading,
    warning: query.error
      ? "Không tải được lịch sử dài. Đang dùng chuỗi TA của biểu đồ."
      : query.data && !history
        ? "Lịch sử dài sai mã, sai khung, đã cũ hoặc không có nến."
        : null,
  };
}

export interface CalendarRange {
  from: string;
  to: string;
}

export function calendarRanges(
  startYear: number,
  endYear: number,
): CalendarRange[] {
  if (
    !Number.isInteger(startYear) ||
    !Number.isInteger(endYear) ||
    startYear < 1900 ||
    endYear > 2200 ||
    startYear > endYear
  ) return [];

  const result: CalendarRange[] = [];

  for (let end = endYear; end >= startYear; end -= 6) {
    result.push({
      from: `${Math.max(startYear, end - 5)}-01-01`,
      to: `${end}-12-31`,
    });
  }

  return result;
}

/**
 * Gateway chấp nhận tối đa sáu năm mỗi yêu cầu.
 * Các đoạn được lấy từ năm gần nhất trở về trước.
 * Chỉ công bố khoảng liên tục thực sự nhận đủ.
 */
export async function loadTimeCalendar(
  baseUrl: string,
  startYear: number,
  endYear: number,
): Promise<CalendarSnapshot> {
  const ranges = calendarRanges(startYear, endYear);

  if (!ranges.length) {
    throw new Error("Khoảng lịch giao dịch không hợp lệ.");
  }

  const results = await Promise.all(
    ranges.map(async range => {
      try {
        const data = await fetchGatewayHolidays(
          baseUrl,
          range.from,
          range.to,
        );

        if (
          !data ||
          data.from !== range.from ||
          data.to !== range.to ||
          !(data.holidays instanceof Set)
        ) return null;

        return data;
      } catch {
        return null;
      }
    }),
  );

  const holidays = new Set<string>();
  const rules = new Set<string>();
  let from = "";
  let to = "";

  for (const result of results) {
    if (!result) break;

    if (!to) to = result.to;

    from = result.from;

    for (const date of result.holidays) {
      if (validDate(date) && date >= result.from && date <= result.to) {
        holidays.add(date);
        if (result.rules?.has(date)) rules.add(date);
      }
    }
  }

  if (!from || !to) {
    throw new Error("Chưa nhận được lịch giao dịch Gateway.");
  }

  const knownAt = Date.now();

  return {
    from,
    to,
    holidays,
    ...(rules.size ? { rules } : {}),
    knownAt,
    version: `gateway-${from}-${to}-${knownAt}`,
  };
}

function closedAnchor(
  now: number,
  calendar: CalendarSnapshot | null | undefined,
): number {
  const clock = vnClock(now);

  const boundary = clock.minute >= 915
    ? closeTimestamp(clock.date)
    : Date.parse(`${clock.date}T00:00:00+07:00`);

  return Math.max(boundary, calendar?.knownAt ?? 0);
}

function markLastPartial(
  bars: readonly InputBar[],
  partial: boolean,
): readonly InputBar[] {
  if (!partial || !bars.length) return bars;

  return [
    ...bars.slice(0, -1),
    { ...bars[bars.length - 1], partial: true },
  ];
}

/**
 * Khóa theo nội dung, giữ cả sửa giá ở giữa chuỗi.
 * Không tuần tự hóa trường ngoài hợp đồng InputBar.
 * Giá đang chạy không làm đổi khóa trước mốc đóng nến.
 */
export function closedBarsKey(
  bars: readonly InputBar[],
  observedAt: number,
): string {
  const clock = vnClock(observedAt);
  const parts: string[] = [];

  for (const bar of bars) {
    if (
      bar.knownAt !== undefined &&
      (!Number.isFinite(bar.knownAt) || bar.knownAt > observedAt)
    ) continue;

    if (
      validDate(bar.date) &&
      (
        bar.date > clock.date ||
        (bar.date === clock.date && clock.minute < 915)
      )
    ) continue;

    if (bar.partial || bar.complete === false) {
      parts.push(JSON.stringify([bar.date, "incomplete"]));
      continue;
    }

    parts.push(JSON.stringify([
      bar.date,
      String(bar.open),
      String(bar.high),
      String(bar.low),
      String(bar.close),
      String(bar.volume),
      bar.exchange ?? null,
      bar.knownAt ?? null,
    ]));
  }

  return parts.join("\n");
}

/**
 * Giữ tham chiếu nếu nội dung đầu vào có ý nghĩa tính toán không đổi.
 * Lưu một phiên bản duy nhất cho mỗi hook.
 */
function useClosedBars(
  source: readonly InputBar[] | undefined,
  observedAt: number,
  stable: boolean,
): readonly InputBar[] | undefined {
  const key = useMemo(
    () => stable && source
      ? closedBarsKey(source, observedAt)
      : null,
    [source, observedAt, stable],
  );

  const memo = useRef<{
    key: string;
    bars: readonly InputBar[];
  } | null>(null);

  const previous = memo.current;

  const selected = stable && source && key !== null &&
    previous?.key === key
    ? previous.bars
    : source;

  useEffect(() => {
    memo.current = stable && selected && key !== null
      ? { key, bars: selected }
      : null;
  }, [key, selected, stable]);

  return selected;
}

function useCalculation(
  job: TimeCenterInput | null,
  attempt: number,
) {
  const [answer, setAnswer] = useState<Calculation | null>(null);

  useEffect(() => {
    if (!job) {
      setAnswer(null);
      return;
    }

    const request = job;
    let alive = true;
    let settled = false;
    let worker: Worker | undefined;
    let timer: number | undefined;

    function complete(
      model: TimeCenterModel | null,
      reason = CALCULATION_ERROR,
    ) {
      if (!alive || settled) return;

      settled = true;
      worker?.terminate();

      const matches = Boolean(
        model &&
        model.context.ticker === request.ticker &&
        model.context.observedAt === request.observedAt &&
        Boolean(model.v2) === (request.v2 === true),
      );

      setAnswer(
        model && matches
          ? { job: request, model }
          : { job: request, error: reason },
      );
    }

    function fallback() {
      worker?.terminate();

      if (!alive || settled || timer !== undefined) return;

      // V2 không chạy phân tích chuỗi dài trên main thread.
      if (request.v2) {
        complete(null, WORKER_ERROR);
        return;
      }

      timer = window.setTimeout(() => {
        if (!alive || settled) return;

        try {
          complete(buildTimeCenter(request));
        } catch {
          complete(null);
        }
      }, 0);
    }

    try {
      worker = new Worker(
        new URL("./timeCenter.worker.ts", import.meta.url),
        { type: "module" },
      );

      worker.onmessage = (event: MessageEvent<TimeCenterModel | null>) => {
        complete(event.data);
      };

      worker.onerror = event => {
        event.preventDefault();
        fallback();
      };

      worker.onmessageerror = fallback;
      worker.postMessage(request);
    } catch {
      fallback();
    }

    return () => {
      alive = false;
      worker?.terminate();

      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [job, attempt]);

  return answer?.job === job ? answer : null;
}

function firstYear(
  series: readonly InputBar[] | undefined,
  fallback: number,
): number {
  let year = fallback;

  for (const bar of series ?? []) {
    if (!validDate(bar.date)) continue;

    const y = Number(bar.date.slice(0, 4));

    if (y >= 1990 && y < year) year = y;
  }

  return year;
}

const EMPTY_SOURCES: readonly SourceSnapshot[] = [];

export function useTimeCenter(
  props: TimeCenterProps,
  purchaseDate: string,
  long?: TimeHistoryState,
): TimeCenterResult {
  const {
    active,
    dailyBars,
    seriesTicker,
    priceBasis,
    exchange,
    archive,
    replayDate,
    provenance,
    loading,
    error,
  } = props;

  const v2 = props.v2 === true;
  const seasonCheck = v2 && props.seasonCheck === true;
  const coreFix = v2 && props.coreFix === true;
  const ticker = props.ticker.trim().toUpperCase();

  const replay = replayDate != null;
  const replayValid = !replay || validDate(replayDate);

  const isIndex = props.isIndex === true || isIndexTicker(ticker);

  const validNow =
    Number.isFinite(props.now) &&
    Number.isFinite(new Date(props.now).getTime());

  const now = replay && replayValid
    ? closeTimestamp(replayDate)
    : validNow ? props.now : 0;

  const matches = seriesTicker.trim().toUpperCase() === ticker;

  const enabled = active &&
    !loading &&
    !error &&
    ticker.length > 0 &&
    matches &&
    replayValid &&
    validNow;

  const gateway = getMarketGateway();
  const remote = enabled && !replay && gateway.enabled;

  const company = remote &&
    !isIndex &&
    /^[A-Z0-9]{3,10}$/.test(ticker);

  const year = Number(vnClock(now).date.slice(0, 4));

  const historyCandidate = v2 ? long?.history : props.history;

  const historyForTicker =
    !replay && validHistory(historyCandidate, ticker)
      ? historyCandidate
      : null;

  const rawLong = !v2
    ? undefined
    : replay
      ? archive?.longDaily
      : historyForTicker?.bars;

  const rawBenchmark = !v2 || isIndex
    ? undefined
    : replay
      ? archive?.benchmarkDaily
      : props.benchmarkBars ?? undefined;

  const startYear = useMemo(
    () => v2
      ? firstYear(
          rawLong,
          firstYear(dailyBars, firstYear(rawBenchmark, year - 4)),
        )
      : year - 4,
    [v2, rawLong, dailyBars, rawBenchmark, year],
  );

  const waitingLong = v2 && remote && Boolean(long?.loading);

  const holidays = useSWR<CalendarSnapshot>(
    remote && !waitingLong
      ? v2
        ? ["time-center-calendar-v2", gateway.baseUrl, startYear, year + 1]
        : ["time-center-calendar-v1", gateway.baseUrl, year]
      : null,

    async () => loadTimeCalendar(
      gateway.baseUrl,
      startYear,
      year + 1,
    ),

    CALENDAR_OPTIONS,
  );

  const corp = useCorpEventsTicker(company ? ticker : null);

  const corpStatus = useSWR(
    company ? `corp-events:${ticker}` : null,
    null,
  );

  const kqkd = useKqkdCalendar(company);
  const earnings = kqkd.data;

  // Ép hai nguồn có thời điểm nhận riêng.
  const corporateSource = useMemo(() => {
    if (
      !v2 ||
      !company ||
      !corp ||
      corp.ticker.trim().toUpperCase() !== ticker ||
      !Array.isArray(corp.events)
    ) return EMPTY_SOURCES;

    return liveEventSnapshots({
      ticker,
      corporate: {
        ticker: corp.ticker,
        events: corp.events,
        receivedAt: Date.now(),
      },
    });
  }, [v2, company, corp, ticker]);

  const earningsSource = useMemo(() => {
    if (!v2 || !company || !earnings) return EMPTY_SOURCES;

    return liveEventSnapshots({
      ticker,
      earnings: {
        data: earnings,
        receivedAt: Date.now(),
      },
    });
  }, [v2, company, earnings, ticker]);

  const sources = useMemo<readonly SourceSnapshot[]>(
    () => replay
      ? archive?.sourceSnapshots ?? EMPTY_SOURCES
      : [...corporateSource, ...earningsSource],
    [replay, archive?.sourceSnapshots, corporateSource, earningsSource],
  );

  // Hợp đồng snapshot chung của v1 được giữ nguyên.
  const snapshot = useMemo<EventSnapshot | null>(() => {
    if (
      v2 ||
      !company ||
      corp?.ticker !== ticker ||
      !Array.isArray(corp.events) ||
      !earnings?.current?.quarter ||
      !earnings.next?.quarter ||
      !Array.isArray(earnings.current.rows) ||
      !Array.isArray(earnings.next.rows)
    ) return null;

    return {
      ticker,
      knownAt: Date.now(),
      archived: false,

      corporate: corp.events
        .filter(event => event.t === ticker)
        .map(event => ({
          id: event.id,
          t: event.t,
          ex: event.ex,
          record: event.record,
          pay: event.pay,
          disclosed: event.disclosed,
          changed: event.changed,
          check: event.check,
        })),

      earnings: [earnings.current, earnings.next].flatMap(season =>
        season.rows
          .filter(row => row.t === ticker)
          .map(row => ({
            t: row.t,
            status: row.status,
            date: row.date,
            source: row.source,
            expected: row.expected,
            band: row.band,
            ownN: row.ownN,
            fiscal: season.quarter.fiscal,
          })),
      ),
    };
  }, [v2, company, ticker, corp, earnings]);

  // T-291: ngày tạm ngừng lấy từ chính kho sự kiện của mã; hồi phát chỉ dùng bản lưu.
  const liveHalts = useMemo(
    () => coreFix && !replay && corp?.ticker === ticker && Array.isArray(corp.events)
      ? suspendSpans(corp.events, vnClock(now).date).map(span => ({
          ...span,
          knownAt: 0,
          reason: "Tạm ngừng giao dịch",
        }))
      : undefined,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [coreFix, replay, corp, ticker, vnClock(now).date],
  );
  const halts = liveHalts ?? archive?.halts;

  const calendar = replay ? archive?.calendar : holidays.data;

  const observedAt = replay
    ? now
    : Math.max(
        now,
        calendar?.knownAt ?? 0,
        snapshot?.knownAt ?? 0,
        ...sources.map(source => source.knownAt),
      );

  const anchor = replay
    ? observedAt
    : closedAnchor(observedAt, calendar);

  const partialToday = Boolean(provenance?.partialToday);

  const inputBars = useMemo(
    () => markLastPartial(dailyBars, partialToday),
    [dailyBars, partialToday],
  );

  const inputBenchmark = useMemo(() => {
    if (!rawBenchmark) return undefined;

    return markLastPartial(
      rawBenchmark,
      !replay && Boolean(props.benchmarkProvenance?.partialToday),
    );
  }, [rawBenchmark, replay, props.benchmarkProvenance?.partialToday]);

  const bars = useClosedBars(inputBars, anchor, v2);
  const longDaily = useClosedBars(rawLong, anchor, v2);
  const benchmarkDaily = useClosedBars(inputBenchmark, anchor, v2);

  const benchmarkStale =
    !replay && props.benchmarkProvenance?.isStale === true;

  const waitingCalendar = Boolean(
    v2 && remote && !calendar && holidays.isLoading,
  );

  const job = useMemo<TimeCenterInput | null>(() => {
    if (
      !enabled ||
      !bars ||
      waitingLong ||
      waitingCalendar
    ) return null;

    return {
      ticker,
      seriesTicker,
      bars,
      observedAt: anchor,
      priceBasis: priceBasis ?? "",
      replay,
      isIndex,
      exchange: replay ? null : exchange,
      calendar: calendar ?? null,
      exchangeHistory: archive?.exchangeHistory,
      halts,
      ...(coreFix ? { coreFix: true } : {}),
      pointInTimePrices: replay && archive?.pointInTimePrices === true,

      ...(v2 ? {
        v2: true,
        ...(seasonCheck ? { seasonCheck: true } : {}),

        longDaily,

        longProvenance: replay
          ? archive?.longProvenance
          : longDaily
            ? { ticker, tf: "D" as const, stale: false }
            : undefined,

        benchmarkDaily,

        benchmarkProvenance: replay
          ? archive?.benchmarkProvenance
          : benchmarkDaily
            ? {
                ticker: "VNINDEX" as const,
                stale: benchmarkStale,
              }
            : undefined,

        haltCoverage: archive?.haltCoverage,
      } : {}),
    };
  }, [
    enabled,
    bars,
    waitingLong,
    waitingCalendar,
    ticker,
    seriesTicker,
    anchor,
    priceBasis,
    replay,
    isIndex,
    exchange,
    calendar,
    archive?.exchangeHistory,
    halts,
    coreFix,
    archive?.pointInTimePrices,
    archive?.longProvenance,
    archive?.benchmarkProvenance,
    archive?.haltCoverage,
    v2,
    seasonCheck,
    longDaily,
    benchmarkDaily,
    benchmarkStale,
  ]);

  const [attempt, setAttempt] = useState(0);

  const calculation = useCalculation(job, attempt);
  const base = calculation?.model;

  const assembled = useMemo<{
    model: TimeCenterModel | null;
    error: string | null;
  }>(() => {
    if (!base || !enabled) return { model: null, error: null };

    try {
      return {
        model: refreshTimeCenter(base, {
          observedAt,
          purchaseDate: purchaseDate || null,

          eventSnapshots: replay
            ? archive?.eventSnapshots
            : snapshot ? [snapshot] : [],

          sourceSnapshots: v2 ? sources : undefined,
          halts,
          ...(coreFix ? { coreFix: true } : {}),
          haltCoverage: archive?.haltCoverage,
        }),
        error: null,
      };
    } catch {
      return {
        model: null,
        error: "Không ghép được lịch và ngữ cảnh thời gian.",
      };
    }
  }, [
    base,
    enabled,
    observedAt,
    purchaseDate,
    replay,
    archive?.eventSnapshots,
    halts,
    coreFix,
    archive?.haltCoverage,
    snapshot,
    sources,
    v2,
  ]);

  let inputError: string | null = null;

  if (active && !loading) {
    if (error) inputError = error;
    else if (!ticker) inputError = "Chưa chọn mã chứng khoán.";
    else if (!matches) inputError = "Chuỗi giá chưa khớp mã đang xem.";
    else if (!validNow || !replayValid) {
      inputError = "Thời điểm quan sát không hợp lệ.";
    }
  }

  const corporateLoading = Boolean(
    company &&
    !corporateSource.length &&
    !corpStatus.error &&
    corpStatus.isLoading,
  );

  const earningsLoading = Boolean(
    company &&
    !earningsSource.length &&
    !kqkd.error &&
    kqkd.isLoading,
  );

  const eventsLoading = v2
    ? corporateLoading || earningsLoading
    : Boolean(
        company &&
        !snapshot &&
        !corpStatus.error &&
        !kqkd.error &&
        (corpStatus.isLoading || kqkd.isLoading),
      );

  let eventsWarning: string | null = null;

  if (enabled && !isIndex) {
    if (
      replay &&
      !archive?.eventSnapshots?.length &&
      !(v2 && archive?.sourceSnapshots?.length)
    ) {
      eventsWarning = "Chưa có bản lưu sự kiện tại thời điểm hồi phát.";
    } else if (!replay && !gateway.enabled) {
      eventsWarning = "Gateway đang tắt. Chưa có lịch doanh nghiệp.";
    } else if (!v2 && company && (corpStatus.error || kqkd.error)) {
      eventsWarning = snapshot
        ? "Không làm mới được lịch. Đang hiển thị bản đã nhận."
        : "Chưa nhận đủ lịch quyền và lịch KQKD.";
    } else if (!v2 && company && !snapshot && !eventsLoading) {
      eventsWarning = "Chưa có bản lịch đầy đủ của mã.";
    }
  }

  let calendarWarning: string | null = null;

  if (enabled && !calendar && !holidays.isLoading && !waitingLong) {
    calendarWarning =
      "Đang dùng lịch theo quy tắc Việt Nam. Ngày nghỉ nối có thể chưa đầy đủ.";
  } else if (
    v2 &&
    calendar &&
    (calendar.from > `${startYear}-01-01` ||
      calendar.to < `${year}-12-31`)
  ) {
    calendarWarning =
      `Lịch Gateway chỉ phủ ${calendar.from} đến ${calendar.to}. ` +
      "Các khoảng ngoài phạm vi dùng quy tắc ước tính.";
  }

  return {
    model: assembled.model,

    loading: active && !inputError &&
      (Boolean(loading) || (enabled && !calculation)),

    error: inputError ??
      calculation?.error ??
      assembled.error ??
      null,

    calendarLoading: remote && holidays.isLoading,
    calendarWarning,

    eventsLoading,
    eventsWarning,

    history: historyForTicker,

    longLoading: waitingLong,
    longWarning: v2 ? long?.warning ?? null : null,

    corporateLoading,
    earningsLoading,

    corporateError: Boolean(company && corpStatus.error),
    earningsError: Boolean(company && kqkd.error),

    retry: () => {
      if (holidays.error) void holidays.mutate();

      setAttempt(value => value + 1);
    },
  };
}
