
import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import { getMarketGateway } from "../../../../config/marketGateway";
import { useCorpEventsTicker } from "../../../../hooks/useCorpEvents";
import { useKqkdCalendar } from "../../../../hooks/useKqkd";
import type { ElliottHistory } from "../../../../hooks/useElliottHistory";
import type { TaSeries } from "../../../../hooks/useTaSeries";
import { fetchGatewayHolidays } from "../../../../lib/cotuc/vn-trading-calendar";
import { isIndexTicker } from "../../../../lib/price-action/market";
import {
  buildTimeCenter,
  calendarTime,
  closeTimestamp,
  convergeTime,
  sessionTime,
  summary,
  technicalMarks,
  validDate,
  vnClock,
  type CalendarSnapshot,
  type EventSnapshot,
  type InputBar,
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

  /**
   * Chỉ cấp khi có bản lưu đúng thời điểm hoặc lịch sử sàn được xác minh.
   * Không lấy dữ liệu hiện tại để giả lập một bản lưu quá khứ.
   */
  archive?: Pick<
    TimeCenterInput,
    | "calendar"
    | "eventSnapshots"
    | "exchangeHistory"
    | "halts"
    | "pointInTimePrices"
  >;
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

function useCalculation(job: TimeCenterInput | null) {
  const [answer, setAnswer] = useState<Calculation | null>(null);

  useEffect(() => {
    if (!job) {
      setAnswer(null);
      return;
    }

    const request = job;
    let alive = true;
    let worker: Worker | undefined;
    let timer: number | undefined;
    let settled = false;

    function complete(model: TimeCenterModel | null) {
      if (!alive || settled) return;
      settled = true;
      worker?.terminate();

      setAnswer(
        model
          ? { job: request, model }
          : { job: request, error: CALCULATION_ERROR },
      );
    }

    function fallback() {
      worker?.terminate();

      if (!alive || settled || timer !== undefined) return;

      // Dự phòng khi trình duyệt không hỗ trợ module worker.
      // Chờ một lượt để trạng thái tải có thể được hiển thị.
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

      if (timer !== undefined) {
        window.clearTimeout(timer);
      }
    };
  }, [job]);

  // Không hiển thị kết quả của mã hoặc mốc hồi phát vừa rời đi.
  return answer?.job === job ? answer : null;
}

function closedAnchor(
  now: number,
  calendar: CalendarSnapshot | null | undefined,
): number {
  const clock = vnClock(now);

  // Phần nặng chỉ cần thay đổi khi đổi ngày hoặc qua giờ đóng nến.
  const boundary = clock.minute >= 915
    ? closeTimestamp(clock.date)
    : Date.parse(`${clock.date}T00:00:00+07:00`);

  return Math.max(boundary, calendar?.knownAt ?? 0);
}

export function useTimeCenter(
  props: TimeCenterProps,
  purchaseDate: string,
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
    history,
    loading,
    error,
  } = props;

  const ticker = props.ticker.trim().toUpperCase();

  const replay = replayDate != null;
  const replayValid = !replay || validDate(replayDate);

  const isIndex = props.isIndex === true || isIndexTicker(ticker);

  const validNow = Number.isFinite(props.now) &&
    Number.isFinite(new Date(props.now).getTime());

  const now = replay && replayValid
    ? closeTimestamp(replayDate)
    : validNow
      ? props.now
      : 0;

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

  const holidays = useSWR<CalendarSnapshot>(
    remote
      ? ["time-center-calendar-v1", gateway.baseUrl, year]
      : null,
    async () => {
      // Gateway cho phép tối đa 6 năm.
      const calendar = await fetchGatewayHolidays(
        gateway.baseUrl,
        `${year - 4}-01-01`,
        `${year + 1}-12-31`,
      );

      if (!calendar) {
        throw new Error("Chưa nhận được lịch giao dịch Gateway.");
      }

      const knownAt = Date.now();

      return {
        ...calendar,
        knownAt,
        version: `gateway-${calendar.from}-${calendar.to}-${knownAt}`,
      };
    },
    CALENDAR_OPTIONS,
  );

  const corp = useCorpEventsTicker(company ? ticker : null);

  // Hook hiện tại chỉ trả data. Đọc trạng thái từ chính khóa SWR
  // đã có, không đăng ký thêm fetcher.
  const corpStatus = useSWR(
    company ? `corp-events:${ticker}` : null,
    null,
  );

  const kqkd = useKqkdCalendar(company);
  const earnings = kqkd.data;

  const snapshot = useMemo<EventSnapshot | null>(() => {
    if (
      !company ||
      corp?.ticker !== ticker ||
      !Array.isArray(corp.events) ||
      !earnings?.current?.quarter ||
      !earnings.next?.quarter ||
      !Array.isArray(earnings.current.rows) ||
      !Array.isArray(earnings.next.rows)
    ) {
      return null;
    }

    // CLAUDE-KIỂM: Hai API chưa có mã phiên bản snapshot chung.
    // knownAt là lúc giao diện đã nhận đủ hai nguồn.
    // Không đánh dấu snapshot này là archived.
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
  }, [company, ticker, corp, earnings]);

  const calendar = replay ? archive?.calendar : holidays.data;

  const observedAt = replay
    ? now
    : Math.max(
        now,
        calendar?.knownAt ?? 0,
        snapshot?.knownAt ?? 0,
      );

  const anchor = replay
    ? observedAt
    : closedAnchor(observedAt, calendar);

  const partialToday = Boolean(provenance?.partialToday);

  const bars = useMemo<readonly InputBar[]>(() => {
    if (!enabled) return [];

    if (!partialToday || dailyBars.length === 0) {
      return dailyBars;
    }

    // Gateway thêm nến partial ở cuối chuỗi.
    // Không thay đổi đối tượng mà SWR và chart đang dùng chung.
    const last = dailyBars[dailyBars.length - 1];

    return [
      ...dailyBars.slice(0, -1),
      { ...last, partial: true },
    ];
  }, [enabled, dailyBars, partialToday]);

  const job = useMemo<TimeCenterInput | null>(() => {
    if (!enabled) return null;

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
      halts: archive?.halts,
      pointInTimePrices: replay &&
        archive?.pointInTimePrices === true,

      // Không đưa snapshot sự kiện và ngày mua vào worker.
      // Hai phần này được ghép độc lập bên dưới.
    };
  }, [
    enabled,
    ticker,
    seriesTicker,
    bars,
    anchor,
    priceBasis,
    replay,
    isIndex,
    exchange,
    calendar,
    archive?.exchangeHistory,
    archive?.halts,
    archive?.pointInTimePrices,
  ]);

  const calculation = useCalculation(job);
  const base = calculation?.model;

  const assembled = useMemo<{
    model: TimeCenterModel | null;
    error: string | null;
  }>(() => {
    if (!base || !enabled) {
      return { model: null, error: null };
    }

    try {
      const clock = vnClock(observedAt);

      const context = {
        ...base.context,
        observedAt,
        observedAtVN: clock.iso,
        minuteVN: clock.minute,
      };

      // Chỉ tính lại các khối nhẹ khi đồng hồ, sự kiện hoặc ngày mua đổi.
      const session = sessionTime(context);

      const calendarResult = calendarTime(context, {
        purchaseDate: purchaseDate || null,
        eventSnapshots: replay
          ? archive?.eventSnapshots
          : snapshot
            ? [snapshot]
            : [],
      });

      const convergence = convergeTime(context, [
        ...technicalMarks(context, base.structure, base.stage),
        ...calendarResult.marks,
      ]);

      const next = {
        ...base,
        context,
        calendar: calendarResult,
        session,
        convergence,
      };

      return {
        model: { ...next, summary: summary(next) },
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
    snapshot,
  ]);

  const historyForTicker =
    !replay &&
    history?.symbol?.toUpperCase() === ticker &&
    history.tf === "D" &&
    !history.stale &&
    Array.isArray(history.bars)
      ? history
      : null;

  let inputError: string | null = null;

  if (active && !loading) {
    if (error) inputError = error;
    else if (!ticker) inputError = "Chưa chọn mã chứng khoán.";
    else if (!matches) inputError = "Chuỗi giá chưa khớp mã đang xem.";
    else if (!validNow || !replayValid) {
      inputError = "Thời điểm quan sát không hợp lệ.";
    }
  }

  const eventsLoading = Boolean(
    company &&
    !snapshot &&
    !corpStatus.error &&
    !kqkd.error &&
    (corpStatus.isLoading || kqkd.isLoading),
  );

  let eventsWarning: string | null = null;

  if (enabled && !isIndex) {
    if (replay && !archive?.eventSnapshots?.length) {
      eventsWarning = "Chưa có bản lưu sự kiện tại thời điểm hồi phát.";
    } else if (!replay && !gateway.enabled) {
      eventsWarning = "Gateway đang tắt. Chưa có lịch doanh nghiệp.";
    } else if (company && (corpStatus.error || kqkd.error)) {
      eventsWarning = snapshot
        ? "Không làm mới được lịch. Đang hiển thị bản đã nhận."
        : "Chưa nhận đủ lịch quyền và lịch KQKD.";
    } else if (company && !snapshot && !eventsLoading) {
      eventsWarning = "Chưa có bản lịch đầy đủ của mã.";
    }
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
    calendarWarning: enabled && !calendar && !holidays.isLoading
      ? "Đang dùng lịch theo quy tắc Việt Nam. Ngày nghỉ nối có thể chưa đầy đủ."
      : null,
    eventsLoading,
    eventsWarning,
    history: historyForTicker,
  };
}
