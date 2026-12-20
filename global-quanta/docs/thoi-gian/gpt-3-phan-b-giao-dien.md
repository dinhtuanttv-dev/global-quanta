<!-- T-075 · GPT (Codex CLI) · 2026-12-20 00:09 UTC -->

# T-075 · Phần B — Giao diện Trung tâm Thời gian và bảng mô phỏng 3D

| Tệp đề xuất | Chức năng |
|---|---|
| `timeCenter/useTimeCenter.ts` | Nhận chuỗi D đã có, ghép lịch và sự kiện, quản lý tính toán, hồi phát |
| `timeCenter/timeCenter.worker.ts` | Chạy logic phần A ngoài luồng giao diện |
| `timeCenter/TimeSpace3D.tsx` | Canvas 2D chiếu phối cảnh, tương tác và bảng số liệu |
| `timeCenter/TimeCenterPanel.tsx` | Trang cuộn A–H, tóm tắt, chất lượng dữ liệu, mô phỏng thanh toán |
| `timeCenter/timeCenter.css` | QUANTA UI, kính có hàng rào, responsive và accessibility |
| `tests/time-center/TimeCenterPanel.test.tsx` | Kiểm thử giao diện, trạng thái dữ liệu, 3D và tải lười |

## B.1. Hợp đồng tích hợp đã đối chiếu

| Nguồn thực tế | Cách sử dụng |
|---|---|
| `src/components/MainTabs/TaVnIndex/TaCommandCenterTab.tsx:35–54,72–74` | `useTaSeries(ticker)` trả chuỗi D gốc. Truyền thêm `timeDailyBars={bars}` vì `chartBars` đã gộp giá trực tiếp |
| `src/components/MainTabs/TaVnIndex/TVChartPanel.tsx:150–177,231` | Dùng `ticker`, `dataContext`, `paneVisible`, bổ sung prop chuỗi gốc tùy chọn |
| `TVChartPanel.tsx:384–394` | Lấy ngày hồi phát từ nến D tại `replayIdxDeferred`, tránh dùng ngày thứ Hai quy đổi của khung W |
| `TVChartPanel.tsx:652–654` | Dùng lại `nowTick`, chu kỳ cập nhật một phút |
| `TVChartPanel.tsx:873–875` | Nhận `wyProHist.data` nếu đã có lịch sử Elliott D đúng mã. Chỉ dùng để mô tả độ phủ nguồn |
| `TVChartPanel.tsx:1042` | Dùng `paLayer.venue` đã được `usePriceAction` xác định |
| `src/hooks/useTaSeries.ts:23–30,65–89` | Dùng `TaSeries`, `priceBasis`, `provenance.partialToday`, `warnings`. Không gọi lại hook giá |
| `src/hooks/useElliottHistory.ts:9–22,40–43` | Dùng `ElliottHistory` khi đã được tải. Không tự mở yêu cầu lịch sử dài |
| `src/hooks/useCorpEvents.ts:14–18` | Dùng `useCorpEventsTicker` |
| `src/hooks/useKqkd.ts:14–19` | Dùng `useKqkdCalendar`, đọc `current.rows`, `next.rows` và `quarter.fiscal` |
| `src/lib/cotuc/vn-trading-calendar.ts:198,226–234` | Dùng `fetchGatewayHolidays` để tạo `CalendarSnapshot` |
| `src/lib/kqkd/canvas3d.ts:4–95` | Dùng trực tiếp `Rot`, `DEFAULT_ROT`, `Scene`, `Drawable`, `Hit`, `renderScene`, `clamp` |
| `src/components/MainTabs/TaVnIndex/flowCenter/PressureViews.tsx:13–16` | Dùng `usePressure` khi người dùng mở chi tiết hồ sơ phiên |
| `src/components/MainTabs/TaVnIndex/flowCenter/CycleChart.tsx:9` | Dùng `CycleChart` với `PressureDetail` thật |
| `src/styles/quanta-ui.css:14–53`, `src/styles/q-glass.css:11–16` | Chữ từ 11px, số mono, màu có ngữ nghĩa, kính cấp thẻ, không blur từng ô |

**Điều kiện tiên quyết:** tích hợp đủ các mô-đun phần A vào `src/lib/time-center/`, kể cả `repo.d.ts`.

Các dòng `// FILE:` bên dưới là chỉ dấu tách tệp. Khi trích xuất, bỏ dòng chỉ dấu trước khi lưu, đặc biệt đối với CSS. Dùng CRLF theo quy ước repo.

## B.2. Hook dữ liệu và điều phối

```ts
// FILE: global-quanta/src/components/MainTabs/TaVnIndex/timeCenter/useTimeCenter.ts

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
```

## B.3. Web Worker cho logic phần A

```ts
// FILE: global-quanta/src/components/MainTabs/TaVnIndex/timeCenter/timeCenter.worker.ts

import {
  buildTimeCenter,
  type TimeCenterInput,
  type TimeCenterModel,
} from "../../../../lib/time-center";

interface TimeWorkerPort {
  onmessage: ((event: MessageEvent<TimeCenterInput>) => void) | null;
  postMessage(value: TimeCenterModel | null): void;
}

// tsconfig hiện dùng DOM, không khai báo WebWorker toàn cục.
// Giới hạn kiểu trong phạm vi riêng của module worker.
const port = self as unknown as TimeWorkerPort;

port.onmessage = ({ data }) => {
  try {
    port.postMessage(buildTimeCenter(data));
  } catch {
    port.postMessage(null);
  }
};

export {};
```

## B.4. Bảng mô phỏng 3D

Quy ước hiển thị:

- X là ngày lịch, các nến nằm đúng ngày tương ứng.
- Y là giá đóng cửa chuẩn hóa với phiên D đầu cửa sổ bằng 100.
- Z là ba lớp D, W, M.
- Băng màu dưới mỗi lớp biểu diễn lịch sử Stage.
- Dải trắng biểu diễn tuổi nhịp nhỏ D/W kể từ cực trị.
- Cột vàng biểu diễn mốc lịch doanh nghiệp. Nét đứt dành cho mốc dự kiến.
- Điểm T là hôm nay, R là ngày quan sát khi hồi phát.
- Phần tương lai chỉ chứa mốc lịch đã biết. Đường giá dừng tại nến đóng cuối cùng.

```tsx
// FILE: global-quanta/src/components/MainTabs/TaVnIndex/timeCenter/TimeSpace3D.tsx

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import {
  DEFAULT_ROT,
  clamp,
  renderScene,
  type Drawable,
  type Hit,
  type P3,
  type Rot,
  type Scene,
} from "../../../../lib/kqkd/canvas3d";
import {
  frameBars,
  type TimeCenterModel,
} from "../../../../lib/time-center";

interface Props {
  model: TimeCenterModel;
}

const FRAMES = ["D", "W", "M"] as const;

const FRAME_COLOR = {
  D: "#79a8ff",
  W: "#57d8c3",
  M: "#c4a7ff",
};

const STAGE_COLOR = {
  S1: "#94a3b8",
  S2: "#34d399",
  S3: "#fbbf24",
  S4: "#fb7185",
};

const RANGE_OPTIONS = [63, 126, 252, 750] as const;

const day = (date: string) =>
  Date.parse(`${date}T00:00:00Z`) / 86_400_000;

const iso = (value: number) =>
  new Date(Math.round(value) * 86_400_000)
    .toISOString()
    .slice(0, 10);

const number = (value: number | null | undefined) =>
  value == null || !Number.isFinite(value)
    ? "—"
    : value.toLocaleString("vi-VN", {
        maximumFractionDigits: 2,
      });

export function makeTimeSpace(model: TimeCenterModel, range: number) {
  const context = model.context;
  const first = context.closedDaily.slice(-range)[0];

  if (!first || first.close <= 0) return null;

  const lo = day(first.date);
  const now = day(context.today);

  const events = (model.calendar.events.value ?? []).filter(event =>
    event.from.value &&
    event.to.value &&
    day(event.to.value) >= lo &&
    day(event.from.value) <= now + 90,
  );

  // Chừa tối đa 90 ngày lịch ở phía trước để các mốc xa
  // không làm mất độ phân giải của phần lịch sử giá.
  const hi = Math.max(
    lo + 1,
    now,
    ...events.map(event =>
      Math.min(now + 90, day(event.to.value!)),
    ),
  );

  const x = (value: number) => -1 + 2 * (value - lo) / (hi - lo);

  const rows = FRAMES.map((frame, index) => {
    const bars = frameBars(context, frame)
      .filter(bar => bar.date >= first.date);

    return {
      frame,
      z: (index - 1) * 0.78,
      bars,
      values: bars.map(bar => 100 * bar.close / first.close),
    };
  });

  const values = rows.flatMap(row => row.values);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = Math.max(0.1, (max - min) * 0.07);

  const y = (value: number) =>
    -0.69 + 1.56 * (value - min + pad) / (max - min + 2 * pad);

  const items: Drawable[] = [];

  function band(
    from: string,
    to: string,
    z: number,
    height: number,
    color: string,
  ) {
    if (day(to) < lo || day(from) > hi) return;

    const left = x(Math.max(lo, day(from) - 0.5));
    const right = x(Math.min(hi, day(to) + 0.5));

    items.push({
      kind: "poly",
      pts: [
        { x: left, y: height, z: z - 0.09 },
        { x: right, y: height, z: z - 0.09 },
        { x: right, y: height, z: z + 0.09 },
        { x: left, y: height, z: z + 0.09 },
      ],
      fill: `${color}99`,
      stroke: color,
    });
  }

  for (const row of rows) {
    const { frame, z, bars, values: normalized } = row;
    let previous: P3 | undefined;

    bars.forEach((bar, index) => {
      const point: P3 = {
        x: x(day(bar.date)),
        y: y(normalized[index]),
        z,
      };

      if (previous) {
        items.push({
          kind: "line",
          pts: [previous, point],
          color: FRAME_COLOR[frame],
          width: frame === "D" ? 1.8 : 2.2,
        });
      }

      const last = index === bars.length - 1;

      items.push({
        kind: "dot",
        p: point,
        r: last ? 4 : 2,
        fill: FRAME_COLOR[frame],
        hidden: !last,
        id: `${frame}-${bar.date}`,
        tip: [
          `${frame} · ${bar.date}`,
          `Giá đóng cửa ${number(bar.close)}`,
          `Chỉ số ${number(normalized[index])}`,
        ].join("\n"),
      });

      previous = point;
    });

    for (const segment of model.stage[frame].segments.value ?? []) {
      band(
        segment.from,
        segment.to,
        z,
        -0.97,
        STAGE_COLOR[segment.stage],
      );
    }

    if (frame !== "M") {
      const swing = model.structure[frame].minor;
      const end = bars[bars.length - 1]?.date;

      if (
        end &&
        swing.pivotDate.value &&
        swing.age.value !== null
      ) {
        band(
          swing.pivotDate.value,
          end,
          z,
          -0.79,
          "#f8fafc",
        );

        const confirmed = swing.confirmedDate.value;

        if (confirmed && day(confirmed) >= lo && day(confirmed) <= hi) {
          items.push({
            kind: "dot",
            p: {
              x: x(day(confirmed)),
              y: -0.79,
              z,
            },
            r: 3,
            fill: "#f8fafc",
            tip: `Xác nhận nhịp ${frame} · ${confirmed}`,
          });
        }
      }
    }
  }

  events.forEach((event, index) => {
    const from = event.from.value!;
    const to = event.to.value!;

    const left = x(Math.max(lo, day(from)));
    const right = x(Math.min(hi, day(to)));

    const point: P3 = {
      x: left,
      y: 0.45 + 0.15 * (index % 3),
      z: -0.99,
    };

    items.push({
      kind: "line",
      pts: [
        { ...point, y: -1 },
        point,
        { ...point, x: right },
      ],
      color: "#fbbf24",
      width: 1.3,
      dash: event.estimated ? [3, 3] : [],
    });

    items.push({
      kind: "dot",
      p: point,
      r: 3.5,
      fill: "#fbbf24",
      id: event.id,
      tip: [
        event.label.value ?? event.kind,
        from === to ? from : `${from} → ${to}`,
        event.estimated ? "Dự kiến" : "Mốc đã biết",
        event.reason,
      ].join("\n"),
    });
  });

  const todayPoint: P3 = {
    x: x(now),
    y: -0.93,
    z: -0.99,
  };

  items.push({
    kind: "line",
    pts: [todayPoint, { ...todayPoint, z: 1 }],
    color: "#f8fafc",
    width: 1.5,
    dash: [4, 4],
  });

  items.push({
    kind: "dot",
    p: todayPoint,
    r: 4.5,
    fill: "#f8fafc",
    label: context.replay ? "R" : "T",
    tip: `${context.replay ? "Hồi phát" : "Hôm nay"} · ${context.today}`,
  });

  const xTicks = hi - lo > 120
    ? [lo, (lo + hi) / 2, hi]
    : [lo, hi];

  const scene: Scene = {
    items,
    floorY: -1,
    axes: {
      x: {
        label: "Thời gian",
        ticks: xTicks.map(value => ({
          v: x(value),
          text: iso(value).slice(2).replaceAll("-", "/"),
        })),
      },
      y: {
        label: "Giá = 100",
        ticks: (
          min === max
            ? [min]
            : [min, (min + max) / 2, max]
        ).map(value => ({
          v: y(value),
          text: value.toFixed(1),
        })),
      },
      z: {
        label: "Khung",
        ticks: rows.map(row => ({
          v: row.z,
          text: row.frame,
        })),
      },
    },
  };

  return {
    rows,
    scene,
    events,
    first,
    end: iso(hi),
  };
}

interface DragState {
  pointerId: number;
  x: number;
  y: number;
  rotation: Rot;
}

interface Tooltip {
  x: number;
  y: number;
  text: string;
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(() =>
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;

    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);

    update();
    query.addEventListener?.("change", update);

    return () => query.removeEventListener?.("change", update);
  }, []);

  return reduced;
}

export default function TimeSpace3D({ model }: Props) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const drag = useRef<DragState | null>(null);
  const hits = useRef<Hit[]>([]);
  const helpId = useId();
  const tableId = useId();

  const [rotation, setRotation] = useState<Rot>(() => ({
    ...DEFAULT_ROT,
  }));

  const [range, setRange] = useState<number>(252);
  const [tip, setTip] = useState<Tooltip | null>(null);
  const [available, setAvailable] = useState(true);
  const [size, setSize] = useState({ width: 640, height: 360 });

  const reduced = useReducedMotion();

  const space = useMemo(
    () => makeTimeSpace(model, range),
    [model, range],
  );

  function reset() {
    drag.current = null;
    setTip(null);
    setRotation({ ...DEFAULT_ROT });
  }

  function zoom(factor: number) {
    setTip(null);
    setRotation(current => ({
      ...current,
      zoom: clamp(current.zoom * factor, 0.6, 2.4),
    }));
  }

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;

    function measure() {
      if (!element) return;

      const rect = element.getBoundingClientRect();

      if (rect.width <= 0 || rect.height <= 0) return;

      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));

      setSize(previous =>
        previous.width === width && previous.height === height
          ? previous
          : { width, height },
      );
    }

    measure();

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(measure);
      observer.observe(element);

      return () => observer.disconnect();
    }

    window.addEventListener("resize", measure);

    return () => window.removeEventListener("resize", measure);
  }, [Boolean(space)]);

  useEffect(() => {
    const element = canvas.current;
    if (!element || !space) return;

    let context: CanvasRenderingContext2D | null = null;

    try {
      context = element.getContext("2d");
    } catch {
      context = null;
    }

    if (!context) {
      hits.current = [];
      setAvailable(false);
      return;
    }

    setAvailable(true);

    const ctx = context;
    const ratio = clamp(window.devicePixelRatio || 1, 1, 2);

    const draw = () => {
      const width = Math.round(size.width * ratio);
      const height = Math.round(size.height * ratio);

      if (element.width !== width) element.width = width;
      if (element.height !== height) element.height = height;

      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

      hits.current = renderScene(
        ctx,
        space.scene,
        rotation,
        size.width,
        size.height,
        {
          muted: "#b4c0ce",
          grid: "rgba(148,163,184,0.19)",
          text: "#f8fafc",
          font: "Inter, system-ui, sans-serif",
        },
      );
    };

    // Không tự xoay và không tạo vòng lặp animation thường trực.
    if (reduced || typeof requestAnimationFrame !== "function") {
      draw();
      return;
    }

    const frame = requestAnimationFrame(draw);

    return () => cancelAnimationFrame(frame);
  }, [space, rotation, size, reduced]);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;

    function wheel(event: WheelEvent) {
      if (!element || event.ctrlKey || event.metaKey) return;

      // Trang vẫn cuộn bình thường khi canvas chưa được chọn.
      if (document.activeElement !== element && !event.shiftKey) return;

      event.preventDefault();

      if (event.deltaY !== 0) {
        zoom(event.deltaY > 0 ? 0.92 : 1.08);
      }
    }

    element.addEventListener("wheel", wheel, { passive: false });

    return () => element.removeEventListener("wheel", wheel);
  }, [Boolean(space)]);

  function pointerDown(event: PointerEvent<HTMLCanvasElement>) {
    if (!event.isPrimary || event.button !== 0) return;

    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture?.(event.pointerId);

    drag.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      rotation,
    };

    setTip(null);
  }

  function pointerMove(event: PointerEvent<HTMLCanvasElement>) {
    const current = drag.current;

    if (current && current.pointerId === event.pointerId) {
      const dx = event.clientX - current.x;
      const dy = event.clientY - current.y;
      const sensitivity = reduced ? 0.7 : 1;

      setRotation({
        ...current.rotation,
        yaw: current.rotation.yaw + dx * 0.008 * sensitivity,
        pitch: clamp(
          current.rotation.pitch + dy * 0.006 * sensitivity,
          -1.35,
          0.35,
        ),
      });

      return;
    }

    if (event.pointerType === "touch") return;

    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const x = (event.clientX - rect.left) * size.width / rect.width;
    const y = (event.clientY - rect.top) * size.height / rect.height;

    let best: Hit | undefined;
    let distance = 12;

    for (const hit of hits.current) {
      const d = Math.hypot(hit.x - x, hit.y - y);

      if (d < distance && hit.tip) {
        best = hit;
        distance = d;
      }
    }

    setTip(
      best?.tip
        ? {
            x: clamp(x + 12, 4, Math.max(4, size.width - 230)),
            y: clamp(y + 12, 4, Math.max(4, size.height - 108)),
            text: best.tip,
          }
        : null,
    );
  }

  function pointerUp(event: PointerEvent<HTMLCanvasElement>) {
    if (drag.current?.pointerId !== event.pointerId) return;

    drag.current = null;

    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function keyboard(event: KeyboardEvent<HTMLCanvasElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;

    const step = event.shiftKey ? 0.25 : 0.1;

    switch (event.key) {
      case "ArrowLeft":
      case "ArrowRight":
        setRotation(current => ({
          ...current,
          yaw: current.yaw + (
            event.key === "ArrowLeft" ? -step : step
          ),
        }));
        break;

      case "ArrowUp":
      case "ArrowDown":
        setRotation(current => ({
          ...current,
          pitch: clamp(
            current.pitch + (
              event.key === "ArrowUp" ? -step : step
            ),
            -1.35,
            0.35,
          ),
        }));
        break;

      case "+":
      case "=":
        zoom(1.1);
        break;

      case "-":
      case "_":
        zoom(1 / 1.1);
        break;

      case "Home":
      case "0":
        reset();
        break;

      case "Escape":
        event.currentTarget.blur();
        break;

      default:
        return;
    }

    event.preventDefault();
    event.stopPropagation();
    setTip(null);
  }

  const context = model.context;

  if (!space) {
    return (
      <div className="tc-empty" data-testid="time-space-empty">
        Chưa có nến ngày hoàn tất để dựng bảng mô phỏng 3D.
      </div>
    );
  }

  return (
    <figure
      className="tc-space"
      data-testid="time-space-3d"
      aria-label={`Không gian thời gian của ${context.ticker}`}
    >
      <div className="tc-toolbar">
        <h4>Bảng mô phỏng 3D</h4>

        <div
          className="q-seg"
          role="group"
          aria-label="Phạm vi lịch sử"
        >
          {RANGE_OPTIONS.map(value => (
            <button
              type="button"
              key={value}
              aria-pressed={range === value}
              onClick={() => {
                setRange(value);
                reset();
              }}
            >
              {value} phiên
            </button>
          ))}
        </div>

        <div className="tc-controls">
          <button
            type="button"
            aria-label="Thu nhỏ"
            onClick={() => zoom(1 / 1.1)}
            disabled={rotation.zoom <= 0.6}
          >
            −
          </button>

          <output
            className="num"
            aria-label="Mức thu phóng"
            data-testid="time-space-zoom"
          >
            {Math.round(rotation.zoom * 100)}%
          </output>

          <button
            type="button"
            aria-label="Phóng to"
            onClick={() => zoom(1.1)}
            disabled={rotation.zoom >= 2.4}
          >
            +
          </button>

          <button type="button" onClick={reset}>
            Đặt lại
          </button>
        </div>
      </div>

      <div className="tc-space-layout">
        <div className="tc-canvas-wrap">
          <canvas
            ref={canvas}
            role="img"
            tabIndex={0}
            aria-label={
              `Mô phỏng 3D ${context.ticker}. ` +
              "Trục X thời gian, Y giá chuẩn hóa, Z khung D W M."
            }
            aria-describedby={`${helpId} ${tableId}`}
            data-testid="time-space-canvas"
            data-reduced-motion={reduced ? "true" : "false"}
            onPointerDown={pointerDown}
            onPointerMove={pointerMove}
            onPointerUp={pointerUp}
            onPointerCancel={pointerUp}
            onLostPointerCapture={() => {
              drag.current = null;
            }}
            onPointerLeave={() => setTip(null)}
            onDoubleClick={reset}
            onKeyDown={keyboard}
            onBlur={() => {
              drag.current = null;
              setTip(null);
            }}
          >
            Xem bảng số liệu D, W, M bên cạnh.
          </canvas>

          {tip && (
            <div
              className="tc-canvas-tip"
              style={{ left: tip.x, top: tip.y }}
              aria-hidden="true"
            >
              {tip.text}
            </div>
          )}

          {!available && (
            <p className="tc-canvas-fallback" role="status">
              Trình duyệt chưa hỗ trợ Canvas 2D. Bảng số liệu vẫn sử dụng được.
            </p>
          )}
        </div>

        <div className="tc-space-data">
          <div className="tc-table-wrap">
            <table id={tableId} data-testid="time-space-table">
              <caption>Bảng số liệu mô phỏng 3D</caption>

              <thead>
                <tr>
                  <th scope="col">Khung</th>
                  <th scope="col">Nến</th>
                  <th scope="col">Giá</th>
                  <th scope="col">Chỉ số</th>
                  <th scope="col">Stage</th>
                  <th scope="col">Tuổi</th>
                </tr>
              </thead>

              <tbody>
                {space.rows.map(row => {
                  const last = row.bars[row.bars.length - 1];
                  const stage = model.stage[row.frame];

                  return (
                    <tr key={row.frame}>
                      <th scope="row">
                        <span
                          className="tc-swatch"
                          style={{ background: FRAME_COLOR[row.frame] }}
                          aria-hidden="true"
                        />
                        {row.frame}
                      </th>

                      <td>{row.bars.length}</td>
                      <td title={last?.date}>{number(last?.close)}</td>
                      <td>{number(row.values[row.values.length - 1])}</td>
                      <td title={stage.stage.reason}>
                        {stage.stage.value ?? "—"}
                      </td>
                      <td title={stage.age.reason}>
                        {number(stage.age.value)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <dl className="tc-compact-list">
            <div>
              <dt>Giá gốc bằng 100</dt>
              <dd>{space.first.date}</dd>
            </div>
            <div>
              <dt>{context.replay ? "Ngày hồi phát" : "Hôm nay"}</dt>
              <dd>{context.today}</dd>
            </div>
            <div>
              <dt>Nến đóng cuối</dt>
              <dd>{context.dataThrough ?? "—"}</dd>
            </div>
            <div>
              <dt>Nhịp D</dt>
              <dd>{number(model.structure.D.minor.age.value)} phiên</dd>
            </div>
            <div>
              <dt>Nhịp W</dt>
              <dd>{number(model.structure.W.minor.age.value)} tuần</dd>
            </div>
            <div>
              <dt>Mốc lịch trong cảnh</dt>
              <dd>{space.events.length}</dd>
            </div>
          </dl>

          <div className="tc-legend" aria-label="Chú giải Stage">
            {(Object.keys(STAGE_COLOR) as Array<keyof typeof STAGE_COLOR>)
              .map(stage => (
                <span key={stage}>
                  <i
                    className="tc-swatch"
                    style={{ background: STAGE_COLOR[stage] }}
                    aria-hidden="true"
                  />
                  {stage}
                </span>
              ))}
          </div>

          <p className="tc-muted">
            Dải trắng là tuổi nhịp. Cột vàng là sự kiện.
            Nét đứt ở cột vàng là ngày dự kiến.
          </p>
        </div>
      </div>

      <figcaption id={helpId} className="tc-muted">
        Kéo để xoay. Chọn hình rồi cuộn để thu phóng.
        Dùng phím mũi tên, +, − và Home để điều khiển.
        Escape trả cuộn cho trang. X tính theo ngày lịch.
        Y dùng chung giá gốc của khung D. Z tách D/W/M.
        Đường giá chỉ nối các nến đã hoàn tất.
        {reduced && " Đã giảm chuyển động."}
      </figcaption>
    </figure>
  );
}
```

**Điều chỉnh tương thích ES2020:** trong `makeTimeSpace`, thay biểu thức `iso(value).slice(2).replaceAll("-", "/")` bằng `iso(value).slice(2).replace(/-/g, "/")` khi trích xuất. `tsconfig.json` của repo dùng `lib: ["ES2020", "DOM", "DOM.Iterable"]`.

## B.5. Trang giao diện A–H

```tsx
// FILE: global-quanta/src/components/MainTabs/TaVnIndex/timeCenter/TimeCenterPanel.tsx

import {
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  DESCRIPTION,
  frameUnit,
  settlementTime,
  type CalendarEvent,
  type CycleReading,
  type Distribution,
  type Field,
  type Quality,
  type SeasonBucket,
  type StageReading,
  type SwingTime,
  type TimeCenterModel,
} from "../../../../lib/time-center";
import { PRICE_BASIS_LABEL } from "../../../../hooks/useTaSeries";
import { usePressure } from "../flowCenter/PressureViews";
import { CycleChart } from "../flowCenter/CycleChart";
import TimeSpace3D from "./TimeSpace3D";
import {
  useTimeCenter,
  type TimeCenterProps,
  type TimeCenterResult,
} from "./useTimeCenter";
import "./timeCenter.css";

const QUALITY_LABEL: Record<Quality, string> = {
  ok: "Đủ dữ liệu",
  partial: "Một phần",
  na: "Chưa có",
};

const EVENT_STATUS = {
  UPCOMING: "Sắp tới",
  TODAY: "Hôm nay",
  IN_RANGE: "Trong khoảng",
  PAST: "Đã qua",
} as const;

const number = (value: number, digits = 2) =>
  Number.isFinite(value)
    ? value.toLocaleString("vi-VN", {
        maximumFractionDigits: digits,
      })
    : "—";

const pct = (value: number) => `${number(value * 100, 1)}%`;
const degrees = (value: number) => `${number(value, 1)}°`;
const ratio = (value: number) => `${number(value)}×`;

const direction = (value: "UP" | "DOWN") =>
  value === "UP" ? "Tăng" : "Giảm";

const yesNo = (value: boolean) => value ? "Có" : "Không";

function qualityOf(fields: readonly Field<unknown>[]): Quality {
  if (!fields.length || fields.every(field => field.quality === "na")) {
    return "na";
  }

  return fields.every(field => field.quality === "ok")
    ? "ok"
    : "partial";
}

function QualityChip({
  quality,
  reason,
}: {
  quality: Quality;
  reason?: string;
}) {
  return (
    <span
      className="tc-quality"
      data-quality={quality}
      title={reason ?? QUALITY_LABEL[quality]}
      aria-label={`${quality} · ${QUALITY_LABEL[quality]}`}
    >
      <i aria-hidden="true" />
      {quality}
    </span>
  );
}

function Value<T>({
  field,
  format,
  unit,
  chip = false,
  detail,
}: {
  field: Field<T>;
  format?: (value: T) => string;
  unit?: string;
  chip?: boolean;
  detail?: string;
}) {
  const value = field.value;

  const text = value == null
    ? "—"
    : format
      ? format(value)
      : typeof value === "number"
        ? number(value)
        : String(value);

  const title = [
    field.reason,
    detail,
    unit ? `Đơn vị ${unit}` : null,
    DESCRIPTION,
  ].filter(Boolean).join(" · ");

  return (
    <span
      className="tc-value"
      data-quality={field.quality}
      title={title}
      aria-label={`${text}${value != null && unit ? ` ${unit}` : ""}. ${title}`}
    >
      <span>
        {text}
        {value != null && unit ? ` ${unit}` : ""}
      </span>

      {chip && (
        <QualityChip quality={field.quality} reason={field.reason} />
      )}
    </span>
  );
}

function Section({
  id,
  title,
  note,
  quality,
  children,
}: {
  id: string;
  title: string;
  note?: string;
  quality: Quality;
  children: ReactNode;
}) {
  return (
    <section
      className="tc-section"
      aria-label={`${id}. ${title}`}
      data-testid={`time-block-${id.toLowerCase()}`}
    >
      <header className="tc-heading">
        <span className="tc-letter" aria-hidden="true">{id}</span>

        <div>
          <h3>{title}</h3>
          {note && <p className="tc-muted">{note}</p>}
        </div>

        <QualityChip quality={quality} />
      </header>

      {children}
    </section>
  );
}

function Metric({
  label,
  children,
  note,
}: {
  label: string;
  children: ReactNode;
  note?: ReactNode;
}) {
  return (
    <div className="tc-metric">
      <div className="tc-metric-name">{label}</div>
      <div className="tc-metric-value num">{children}</div>
      {note && <div className="tc-muted">{note}</div>}
    </div>
  );
}

function DataTable({
  caption,
  headings,
  children,
}: {
  caption: string;
  headings: readonly string[];
  children: ReactNode;
}) {
  return (
    <div
      className="tc-table-wrap"
      tabIndex={0}
      role="region"
      aria-label={caption}
    >
      <table>
        <caption>{caption}</caption>

        <thead>
          <tr>
            {headings.map(heading => (
              <th key={heading} scope="col">{heading}</th>
            ))}
          </tr>
        </thead>

        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function DistributionCells({
  distribution,
  percent = false,
}: {
  distribution: Distribution;
  percent?: boolean;
}) {
  const format = percent ? pct : undefined;

  return (
    <>
      <td><Value field={distribution.n} /></td>
      <td><Value field={distribution.median} format={format} /></td>
      <td><Value field={distribution.p25} format={format} /></td>
      <td><Value field={distribution.p75} format={format} /></td>
    </>
  );
}

function SummaryBlock({
  model,
  data,
  props,
}: {
  model: TimeCenterModel;
  data: TimeCenterResult;
  props: TimeCenterProps;
}) {
  const { context, structure, summary, calendar } = model;
  const nearest = calendar.nearest.value;

  const line = summary.line.value
    ?.replace(` · ${DESCRIPTION}`, "");

  return (
    <section
      className="tc-summary"
      aria-label="A. Tóm tắt"
      data-testid="time-block-a"
    >
      <div className="tc-summary-top">
        <div className="tc-title-group">
          <span className="tc-letter" aria-hidden="true">A</span>
          <h2>Thời gian · {context.ticker}</h2>

          <QualityChip
            quality={context.quality}
            reason={context.reason}
          />

          {context.replay && (
            <span className="tc-badge">Hồi phát · {context.today}</span>
          )}
        </div>

        <span className="tc-evidence">{DESCRIPTION}</span>
      </div>

      <p className="tc-summary-line" title={summary.line.reason}>
        {line ?? summary.line.reason}
      </p>

      <div className="tc-inline tc-muted">
        <span>
          Dữ liệu đến <Value field={summary.asOf} />
        </span>

        <span>
          Phiên thị trường {context.asOfSession}
        </span>

        <Value field={summary.coverage} />

        <span>
          {props.priceBasis
            ? PRICE_BASIS_LABEL[props.priceBasis]
            : "Chưa rõ cơ sở giá"}
        </span>
      </div>

      <div className="tc-metrics">
        <Metric
          label="Tuổi xu hướng D"
          note={<Value field={structure.D.dow.label} />}
        >
          <Value field={structure.D.dow.age} unit="phiên" />
        </Metric>

        <Metric
          label="Tuổi nhịp D"
          note={
            <Value
              field={structure.D.minor.direction}
              format={direction}
            />
          }
        >
          <Value field={structure.D.minor.age} unit="phiên" />
        </Metric>

        <Metric
          label="Độ dài nền D"
          note={<Value field={structure.D.base.pattern} />}
        >
          <Value field={structure.D.base.bars} unit="phiên" />
        </Metric>

        <Metric
          label="Mốc gần nhất"
          note={nearest?.label.value ?? calendar.nearest.reason}
        >
          {nearest
            ? <Value field={nearest.sessions} unit="phiên" />
            : "—"}
        </Metric>
      </div>

      {!context.closedDaily.length && (
        <p
          className="tc-empty"
          role="status"
          data-testid="time-center-empty"
        >
          Chưa có nến ngày hoàn tất. Các khối phụ thuộc giá sẽ hiện dấu —.
        </p>
      )}

      {props.provenance?.isStale && (
        <p className="tc-warning">
          Chuỗi giá đang cũ. Kiểm tra phiên dữ liệu cuối trước khi đọc kết quả.
        </p>
      )}

      {(context.warnings.length > 0 ||
        Boolean(props.warnings?.length) ||
        data.calendarWarning) && (
        <details className="tc-details">
          <summary>Giới hạn và chất lượng dữ liệu</summary>

          <ul>
            {[...new Set([
              ...context.warnings,
              ...(props.warnings ?? []),
              ...(data.calendarWarning ? [data.calendarWarning] : []),
            ])].map(warning => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function SwingRow({
  label,
  swing,
}: {
  label: string;
  swing: SwingTime;
}) {
  return (
    <tr>
      <th scope="row">{label}</th>
      <td><Value field={swing.direction} format={direction} /></td>
      <td><Value field={swing.pivotDate} /></td>
      <td><Value field={swing.confirmedDate} /></td>
      <td><Value field={swing.age} /></td>
      <td><Value field={swing.knownAge} /></td>
      <td><Value field={swing.previousDuration} /></td>
      <td><Value field={swing.durationRatio} format={ratio} /></td>
      <td>
        <Value
          field={swing.history.percentile}
          format={value => `${number(value, 1)}%`}
        />
      </td>
      <td><QualityChip quality={swing.age.quality} reason={swing.age.reason} /></td>
    </tr>
  );
}

function StructureBlock({ model }: { model: TimeCenterModel }) {
  const structure = model.structure;

  const swings = [
    { label: "D · nhỏ", value: structure.D.minor },
    { label: "D · lớn", value: structure.D.major },
    { label: "W · nhỏ", value: structure.W.minor },
    { label: "W · lớn", value: structure.W.major },
  ];

  return (
    <Section
      id="B"
      title="Cấu trúc thời gian"
      note="Tuổi tính từ cực trị và tuổi tính từ lúc xác nhận được trình bày riêng."
      quality={qualityOf(swings.map(row => row.value.age))}
    >
      <TimeSpace3D model={model} />

      <DataTable
        caption="Nhịp hiện tại · D tính bằng phiên, W tính bằng tuần"
        headings={[
          "Khung",
          "Hướng",
          "Cực trị",
          "Xác nhận",
          "Tuổi",
          "Đã biết",
          "Nhịp trước",
          "Tỷ lệ",
          "Phân vị",
          "Chất lượng",
        ]}
      >
        {swings.map(row => (
          <SwingRow
            key={row.label}
            label={row.label}
            swing={row.value}
          />
        ))}
      </DataTable>

      <p className="tc-muted">
        Phân vị đo vị trí tuổi nhịp trong lịch sử của chính mã.
        Chỉ số này không xác định xác suất kết thúc nhịp.
      </p>

      <details className="tc-details">
        <summary>Phân bố và tám nhịp D gần nhất</summary>

        <DataTable
          caption="Thời lượng nhịp đã hoàn tất"
          headings={["Nhóm", "Mẫu", "Trung vị", "P25", "P75", "Min", "Max"]}
        >
          {swings.map(row => (
            <tr key={row.label}>
              <th scope="row">{row.label}</th>
              <DistributionCells distribution={row.value.history} />
              <td><Value field={row.value.history.min} /></td>
              <td><Value field={row.value.history.max} /></td>
            </tr>
          ))}
        </DataTable>

        <DataTable
          caption="Nhịp nhỏ D đã hoàn tất"
          headings={["Hướng", "Từ", "Đến", "Ngày biết", "Số phiên"]}
        >
          {(structure.D.minor.completed.value ?? [])
            .slice(-8)
            .reverse()
            .map((leg, index) => (
              <tr key={`${leg.from}-${leg.to}-${index}`}>
                <th scope="row">{direction(leg.direction)}</th>
                <td>{leg.from}</td>
                <td>{leg.to}</td>
                <td>{leg.knownAt}</td>
                <td>{leg.duration}</td>
              </tr>
            ))}

          {!structure.D.minor.completed.value?.length && (
            <tr>
              <td colSpan={5}>{structure.D.minor.completed.reason}</td>
            </tr>
          )}
        </DataTable>
      </details>

      <details className="tc-details">
        <summary>Xu hướng Dow và thời gian tích lũy nền</summary>

        <DataTable
          caption="Cấu trúc Dow và nền"
          headings={[
            "Khung",
            "Dow",
            "Từ",
            "Tuổi Dow",
            "Mẫu nền",
            "Đầu nền",
            "Cuối nền",
            "Số nến",
            "Tuần lịch",
            "Đang tạo",
            "Vượt nền",
          ]}
        >
          {(["D", "W"] as const).map(frame => {
            const { base, dow } = structure[frame];

            return (
              <tr key={frame}>
                <th scope="row">{frame}</th>
                <td><Value field={dow.label} /></td>
                <td><Value field={dow.since} /></td>
                <td><Value field={dow.age} /></td>
                <td><Value field={base.pattern} /></td>
                <td><Value field={base.start} /></td>
                <td><Value field={base.end} /></td>
                <td><Value field={base.bars} /></td>
                <td><Value field={base.calendarWeeks} /></td>
                <td><Value field={base.ongoing} format={yesNo} /></td>
                <td><Value field={base.breakout} /></td>
              </tr>
            );
          })}
        </DataTable>
      </details>
    </Section>
  );
}

function StageRow({
  label,
  reading,
}: {
  label: string;
  reading: StageReading;
}) {
  return (
    <tr>
      <th scope="row">{label}</th>

      <td>
        <span
          className="tc-stage"
          data-stage={reading.stage.value ?? "NA"}
        >
          <Value field={reading.stage} />
        </span>
      </td>

      <td><Value field={reading.label} /></td>
      <td><Value field={reading.start} /></td>
      <td><Value field={reading.knownAt} /></td>

      <td>
        <Value
          field={reading.age}
          unit={frameUnit(reading.frame)}
        />
      </td>

      <td><Value field={reading.knownAge} /></td>
      <td><Value field={reading.history.median} /></td>

      <td>
        <Value field={reading.availableBars} />
        {" / "}
        <Value field={reading.requiredBars} />
      </td>

      <td>
        <QualityChip
          quality={reading.stage.quality}
          reason={reading.stage.reason}
        />
      </td>
    </tr>
  );
}

function StageBlock({ model }: { model: TimeCenterModel }) {
  const readings = [
    { label: "MTF3 · D", reading: model.stage.D },
    { label: "MTF3 · W", reading: model.stage.W },
    { label: "MTF3 · M", reading: model.stage.M },
    { label: "Weinstein · W30", reading: model.stage.W30 },
  ];

  return (
    <Section
      id="C"
      title="Giai đoạn thị trường"
      note="MTF3 MA200 và Weinstein MA30 tuần có ngưỡng dữ liệu riêng."
      quality={qualityOf(readings.map(row => row.reading.stage))}
    >
      <DataTable
        caption="Ma trận Stage theo khung thời gian"
        headings={[
          "Phương pháp",
          "Stage",
          "Trạng thái",
          "Bắt đầu",
          "Ngày biết",
          "Tuổi",
          "Tuổi đã biết",
          "Trung vị",
          "Có / cần",
          "Chất lượng",
        ]}
      >
        {readings.map(row => (
          <StageRow key={row.label} {...row} />
        ))}
      </DataTable>

      <details className="tc-details">
        <summary>Lịch sử chuyển giai đoạn</summary>

        <DataTable
          caption="Các giai đoạn gần nhất, tối đa 12 hàng"
          headings={[
            "Phương pháp",
            "Stage",
            "Từ",
            "Đến",
            "Ngày biết",
            "Độ dài",
            "Trạng thái",
          ]}
        >
          {readings.flatMap(({ label, reading }) =>
            (reading.segments.value ?? [])
              .slice(-3)
              .reverse()
              .map((segment, index) => (
                <tr key={`${label}-${segment.from}-${index}`}>
                  <th scope="row">{label}</th>
                  <td>{segment.stage}</td>
                  <td>{segment.from}</td>
                  <td>{segment.to}</td>
                  <td>{segment.knownAt}</td>
                  <td>{segment.duration} {frameUnit(reading.frame)}</td>
                  <td>
                    {segment.current ? "Đang diễn ra" : "Đã kết thúc"}
                    {segment.clipped && " · Thiếu đầu kỳ"}
                  </td>
                </tr>
              )),
          )}

          {readings.every(row => !row.reading.segments.value?.length) && (
            <tr>
              <td colSpan={7}>Chưa đủ lịch sử chuyển giai đoạn.</td>
            </tr>
          )}
        </DataTable>
      </details>
    </Section>
  );
}

function CycleCard({ cycle }: { cycle: CycleReading }) {
  return (
    <article className="tc-cycle">
      <div className="tc-toolbar">
        <h4>Chu kỳ {cycle.frame}</h4>

        <QualityChip
          quality={cycle.period.quality}
          reason={cycle.period.reason}
        />
      </div>

      <div className="tc-cycle-period num">
        <Value field={cycle.period} unit={frameUnit(cycle.frame)} />
      </div>

      <p><Value field={cycle.label} /></p>

      <dl className="tc-compact-list">
        <div>
          <dt>Góc pha</dt>
          <dd><Value field={cycle.phaseDeg} format={degrees} /></dd>
        </div>
        <div>
          <dt>Sức mạnh</dt>
          <dd><Value field={cycle.strength} format={pct} /></dd>
        </div>
        <div>
          <dt>Độ ổn định</dt>
          <dd><Value field={cycle.stability} format={pct} /></dd>
        </div>
        <div>
          <dt>Trung vị lịch sử</dt>
          <dd><Value field={cycle.periodHistory.median} /></dd>
        </div>
        <div>
          <dt>Số ước lượng trước</dt>
          <dd><Value field={cycle.periodHistory.n} /></dd>
        </div>
        <div>
          <dt>Số nến có / cần</dt>
          <dd>
            <Value field={cycle.availableBars} />
            {" / "}
            <Value field={cycle.requiredBars} />
          </dd>
        </div>
      </dl>

      {cycle.strength.value !== null && (
        <div className="tc-meter">
          <label>
            Sức mạnh phổ
            <meter
              min={0}
              max={1}
              value={Math.max(0, Math.min(1, cycle.strength.value))}
              aria-label={`Sức mạnh chu kỳ ${cycle.frame}`}
            />
          </label>
        </div>
      )}

      {cycle.period.value === null && (
        <p className="tc-muted">{cycle.period.reason}</p>
      )}

      <p className="tc-muted">{cycle.window.reason}</p>
      <p className="tc-muted">Phiên bản {cycle.version}</p>
    </article>
  );
}

function CycleBlock({ model }: { model: TimeCenterModel }) {
  return (
    <Section
      id="D"
      title="Chu kỳ trội"
      note="Độ ổn định đo tỷ lệ ước lượng P nằm trong ±20% trung vị lịch sử."
      quality={qualityOf([model.cycle.D.period, model.cycle.W.period])}
    >
      <div className="tc-two">
        <CycleCard cycle={model.cycle.D} />
        <CycleCard cycle={model.cycle.W} />
      </div>

      <p className="tc-muted">
        Các cửa sổ ước lượng có thể chồng lấn.
        Không suy ngày đảo chiều từ góc pha.
      </p>
    </Section>
  );
}

function SeasonTable({
  caption,
  buckets,
}: {
  caption: string;
  buckets: readonly SeasonBucket[];
}) {
  return (
    <DataTable
      caption={caption}
      headings={[
        "Kỳ",
        "Mẫu",
        "Trung vị",
        "P25",
        "P75",
        "Trung bình",
        "Tỷ lệ dương",
        "Chất lượng",
      ]}
    >
      {buckets.map(bucket => {
        const median = bucket.distribution.median.value;

        return (
          <tr
            key={bucket.key}
            data-return={
              median == null || median === 0
                ? "neutral"
                : median > 0
                  ? "up"
                  : "down"
            }
          >
            <th scope="row">{bucket.label}</th>
            <DistributionCells
              distribution={bucket.distribution}
              percent
            />
            <td><Value field={bucket.mean} format={pct} /></td>
            <td><Value field={bucket.positiveShare} format={pct} /></td>
            <td>
              <QualityChip
                quality={bucket.distribution.median.quality}
                reason={bucket.distribution.median.reason}
              />
            </td>
          </tr>
        );
      })}
    </DataTable>
  );
}

function SeasonBlock({ model }: { model: TimeCenterModel }) {
  const { season } = model;

  return (
    <Section
      id="E"
      title="Mùa vụ"
      note="Lợi suất lịch sử theo tháng và thứ. Loại tháng đang diễn ra khỏi mẫu."
      quality={qualityOf([
        ...season.months.map(bucket => bucket.distribution.median),
        ...season.weekdays.map(bucket => bucket.distribution.median),
      ])}
    >
      <div className="tc-inline">
        <span>
          Tháng hoàn tất <Value field={season.completedMonths} />
        </span>
        <span>
          Lợi suất ngày hợp lệ <Value field={season.eligibleDailyReturns} />
        </span>
        <span>
          Tháng loại khỏi mẫu <Value field={season.excludedMTD} />
        </span>
      </div>

      <div className="tc-heatmap" aria-label="Trung vị lợi suất theo tháng">
        {season.months.map(bucket => {
          const median = bucket.distribution.median;

          return (
            <div
              key={bucket.key}
              className="tc-heat-cell"
              data-tone={
                median.value == null || median.value === 0
                  ? "neutral"
                  : median.value > 0
                    ? "up"
                    : "down"
              }
              title={median.reason}
            >
              <span>{bucket.label}</span>
              <strong className="num">
                <Value field={median} format={pct} />
              </strong>
              <small>n = {bucket.n.value ?? "—"}</small>
            </div>
          );
        })}
      </div>

      <SeasonTable
        caption="Lợi suất theo thứ trong tuần"
        buckets={season.weekdays}
      />

      <details className="tc-details">
        <summary>Chi tiết 12 tháng và cỡ mẫu</summary>
        <SeasonTable
          caption="Lợi suất theo tháng"
          buckets={season.months}
        />
      </details>

      <p className="tc-muted">
        Dưới 10 quan sát chỉ hiện số mẫu.
        Từ 10 đến 19 quan sát hiện trung vị và khoảng.
        Từ 20 quan sát mới hiện trung bình và tỷ lệ dương.
      </p>
    </Section>
  );
}

function EventRow({ event }: { event: CalendarEvent }) {
  const status = event.status.value;

  return (
    <tr>
      <th scope="row"><Value field={event.label} /></th>
      <td><Value field={event.from} /></td>
      <td><Value field={event.to} /></td>
      <td>{status ? EVENT_STATUS[status] : "—"}</td>
      <td><Value field={event.sessions} /></td>
      <td><Value field={event.sessionsToEnd} /></td>
      <td>{event.estimated ? "Dự kiến" : "Đã biết"}</td>

      <td>
        <QualityChip quality={event.quality} reason={event.reason} />
      </td>
    </tr>
  );
}

function CalendarBlock({
  model,
  data,
}: {
  model: TimeCenterModel;
  data: TimeCenterResult;
}) {
  const [expanded, setExpanded] = useState(false);
  const [past, setPast] = useState(false);

  const events = model.calendar.events.value ?? [];

  const filtered = past
    ? events.filter(event => event.status.value === "PAST").reverse()
    : events.filter(event => event.status.value !== "PAST");

  const visible = filtered.slice(0, expanded ? 20 : 5);

  return (
    <Section
      id="F"
      title="Lịch doanh nghiệp"
      note="Đếm theo phiên giao dịch. Ngày dự kiến được đánh dấu riêng."
      quality={model.calendar.events.quality}
    >
      <div className="tc-toolbar">
        <div className="q-seg" role="group" aria-label="Phạm vi sự kiện">
          <button
            type="button"
            aria-pressed={!past}
            onClick={() => {
              setPast(false);
              setExpanded(false);
            }}
          >
            Hiện tại và sắp tới
          </button>

          <button
            type="button"
            aria-pressed={past}
            onClick={() => {
              setPast(true);
              setExpanded(false);
            }}
          >
            Đã qua
          </button>
        </div>

        {filtered.length > 5 && (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded(value => !value)}
          >
            {expanded ? "Thu gọn" : "Xem tối đa 20 mốc"}
          </button>
        )}
      </div>

      {data.eventsLoading && (
        <p role="status" className="tc-muted">
          Đang tải lịch quyền và KQKD…
        </p>
      )}

      {data.eventsWarning && (
        <p className="tc-warning">{data.eventsWarning}</p>
      )}

      {visible.length > 0 ? (
        <DataTable
          caption={past ? "Sự kiện đã qua" : "Sự kiện gần nhất"}
          headings={[
            "Sự kiện",
            "Từ",
            "Đến",
            "Trạng thái",
            "Phiên tới đầu",
            "Phiên tới cuối",
            "Loại ngày",
            "Chất lượng",
          ]}
        >
          {visible.map(event => (
            <EventRow
              key={`${event.id}-${event.from.value}-${event.to.value}`}
              event={event}
            />
          ))}
        </DataTable>
      ) : !data.eventsLoading ? (
        <p className="tc-empty">
          {model.calendar.events.value === null
            ? model.calendar.events.reason
            : past
              ? "Chưa có sự kiện đã qua trong bản lịch."
              : "Chưa có mốc sắp tới trong bản lịch."}
        </p>
      ) : null}

      {visible.length > 0 && (
        <details className="tc-details">
          <summary>Nguồn và thời điểm biết sự kiện</summary>

          <ul>
            {visible.map(event => (
              <li key={`${event.id}-${event.from.value}-source`}>
                <strong>{event.label.value ?? event.kind}</strong>
                {" · "}
                {event.knownAt.value != null
                  ? new Date(event.knownAt.value).toLocaleString("vi-VN", {
                      timeZone: "Asia/Ho_Chi_Minh",
                    })
                  : "Chưa rõ thời điểm biết"}
                {" · "}
                {event.reason}
              </li>
            ))}
          </ul>
        </details>
      )}
    </Section>
  );
}

function SessionProfile({
  ticker,
  today,
}: {
  ticker: string;
  today: string;
}) {
  const result = usePressure(ticker, true, null);

  if (result.isLoading) {
    return <p role="status">Đang tải hồ sơ khối lượng trong phiên…</p>;
  }

  if (result.error || result.data?.symbol !== ticker) {
    return <p className="tc-empty">Chưa lấy được hồ sơ dòng tiền.</p>;
  }

  const detail = result.data.detail;

  if (!detail || detail.date > today) {
    return <p className="tc-empty">Chưa có chi tiết phiên phù hợp.</p>;
  }

  return (
    <div className="tc-profile">
      <p className="tc-muted">
        Hồ sơ phiên {detail.date} · {detail.exchange}
      </p>

      <CycleChart detail={detail} />
    </div>
  );
}

function SessionBlock({
  model,
  purchaseDate,
  onPurchaseDate,
  flowPressure,
}: {
  model: TimeCenterModel;
  purchaseDate: string;
  onPurchaseDate: (date: string) => void;
  flowPressure: boolean;
}) {
  const [profileOpen, setProfileOpen] = useState(false);

  const { context, session } = model;

  const settlement = useMemo(
    () => settlementTime(context, purchaseDate || null),
    [context, purchaseDate],
  );

  const mayShowProfile = flowPressure &&
    !context.replay &&
    !context.isIndex;

  return (
    <Section
      id="G"
      title="Phiên giao dịch và thanh toán"
      note="Đồng hồ Việt Nam. Trạng thái phiên phụ thuộc sàn và lịch giao dịch."
      quality={qualityOf([
        session.time,
        session.exchange,
        session.label,
      ])}
    >
      <div className="tc-two">
        <article className="tc-cycle">
          <div className="tc-toolbar">
            <h4>{context.replay ? "Đồng hồ hồi phát" : "Đồng hồ phiên"}</h4>
            <Value field={session.exchange} chip />
          </div>

          <div className="tc-cycle-period num">
            <Value field={session.time} />
          </div>

          <p><Value field={session.label} chip /></p>

          <dl className="tc-compact-list">
            <div>
              <dt>Ngày Việt Nam</dt>
              <dd><Value field={session.date} /></dd>
            </div>
            <div>
              <dt>Ngày có giao dịch</dt>
              <dd><Value field={session.marketOpenDay} format={yesNo} /></dd>
            </div>
            <div>
              <dt>Khớp định kỳ</dt>
              <dd><Value field={session.auction} format={yesNo} /></dd>
            </div>
            <div>
              <dt>Phân loại chiều khối lượng</dt>
              <dd><Value field={session.directionalVolume} format={yesNo} /></dd>
            </div>
            <div>
              <dt>Đủ giờ đóng nến D</dt>
              <dd><Value field={session.dailyCloseEligible} format={yesNo} /></dd>
            </div>
            <div>
              <dt>Đã có nến ngày</dt>
              <dd><Value field={session.dailyBarAvailable} format={yesNo} /></dd>
            </div>
          </dl>

          {session.label.quality !== "ok" && (
            <p className="tc-muted">{session.label.reason}</p>
          )}
        </article>

        <article className="tc-cycle">
          <h4>Mô phỏng ngày thanh toán T+n</h4>

          {context.isIndex ? (
            <p className="tc-empty">
              Chỉ số không áp dụng thanh toán cổ phiếu.
            </p>
          ) : (
            <>
              <label className="tc-date">
                Ngày mua giả định
                <input
                  type="date"
                  value={purchaseDate}
                  max={context.today}
                  onChange={event => onPurchaseDate(event.target.value)}
                />
              </label>

              <div className="tc-controls">
                <button
                  type="button"
                  disabled={!context.dataThrough}
                  onClick={() => onPurchaseDate(context.dataThrough ?? "")}
                >
                  Dùng phiên cuối
                </button>

                <button
                  type="button"
                  disabled={!purchaseDate}
                  onClick={() => onPurchaseDate("")}
                >
                  Xóa ngày
                </button>
              </div>

              <dl className="tc-compact-list">
                <div>
                  <dt>Chu kỳ thanh toán</dt>
                  <dd>
                    <Value
                      field={settlement.lag}
                      format={value => `T+${value}`}
                    />
                  </dd>
                </div>
                <div>
                  <dt>Ngày thanh toán</dt>
                  <dd><Value field={settlement.settlementDate} chip /></dd>
                </div>
                <div>
                  <dt>Thời điểm</dt>
                  <dd>
                    <Value
                      field={settlement.partOfDay}
                      format={value =>
                        value === "AFTERNOON" ? "Buổi chiều" : "Đầu phiên"
                      }
                    />
                  </dd>
                </div>
                <div>
                  <dt>Số phiên còn lại</dt>
                  <dd><Value field={settlement.remaining} /></dd>
                </div>
                <div>
                  <dt>Tạm ngừng tại ngày về</dt>
                  <dd>
                    <Value field={settlement.haltedAtSettlement} format={yesNo} />
                  </dd>
                </div>
              </dl>

              <p className="tc-muted">{settlement.settlementDate.reason}</p>
            </>
          )}
        </article>
      </div>

      {mayShowProfile && (
        <details
          className="tc-details"
          onToggle={event => setProfileOpen(event.currentTarget.open)}
        >
          <summary>Hồ sơ khối lượng và chu kỳ dòng tiền trong phiên</summary>

          {profileOpen && (
            <SessionProfile ticker={context.ticker} today={context.today} />
          )}
        </details>
      )}
    </Section>
  );
}

function ConvergenceBlock({
  model,
  data,
}: {
  model: TimeCenterModel;
  data: TimeCenterResult;
}) {
  const { convergence, context } = model;
  const intervals = convergence.intervals.value ?? [];

  return (
    <Section
      id="H"
      title="Hội tụ thời gian"
      note="Chỉ ghép những mốc đủ điều kiện và thuộc các họ nguồn độc lập."
      quality={convergence.intervals.quality}
    >
      <div className="tc-inline">
        <span>
          Mốc được giữ <Value field={convergence.acceptedMarks} />
        </span>

        <span>
          Mốc bị loại <Value field={convergence.rejectedMarks} />
        </span>
      </div>

      {intervals.length > 0 ? (
        <div className="tc-overlaps">
          {intervals.slice(0, 3).map((interval, index) => (
            <article
              key={`${interval.from.value}-${interval.to.value}-${index}`}
              className="tc-cycle"
            >
              <div className="tc-toolbar">
                <h4><Value field={interval.label} /></h4>
                <QualityChip
                  quality={interval.label.quality}
                  reason={interval.label.reason}
                />
              </div>

              <p className="num">
                <Value field={interval.from} />
                {" → "}
                <Value field={interval.to} />
              </p>

              <p className="tc-muted">
                <Value
                  field={interval.families}
                  format={families => families.map(family =>
                    family === "PRICE"
                      ? "Giá"
                      : family === "CORPORATE"
                        ? "Doanh nghiệp"
                        : "KQKD",
                  ).join(" · ")}
                />
              </p>

              <ul>
                {(interval.components.value ?? []).map(component => (
                  <li key={`${component.originId}-${component.source}`}>
                    {component.label}
                    {" · "}
                    {component.source}
                    {" · "}
                    {component.from}
                    {component.from !== component.to && ` → ${component.to}`}
                    {component.estimated && " · Dự kiến"}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      ) : (
        <p className="tc-empty">
          {convergence.intervals.value === null
            ? convergence.intervals.reason
            : "Chưa có khoảng giao giữa những nguồn độc lập đủ điều kiện."}
        </p>
      )}

      <details className="tc-details">
        <summary>Nguồn, độ phủ và phiên bản phương pháp</summary>

        <dl className="tc-compact-list">
          <div>
            <dt>Phương pháp</dt>
            <dd>{model.version}</dd>
          </div>
          <div>
            <dt>Thời điểm quan sát</dt>
            <dd>{context.observedAtVN}</dd>
          </div>
          <div>
            <dt>Phiên đầu có dữ liệu</dt>
            <dd>{context.closedDaily[0]?.date ?? "—"}</dd>
          </div>
          <div>
            <dt>Phiên cuối có dữ liệu</dt>
            <dd>{context.dataThrough ?? "—"}</dd>
          </div>
          <div>
            <dt>Số phiên thị trường đã qua</dt>
            <dd><Value field={context.elapsedSessions} /></dd>
          </div>
          <div>
            <dt>Phiên thiếu nến</dt>
            <dd><Value field={context.missingSessions} /></dd>
          </div>
          <div>
            <dt>Phiên tạm ngừng đã biết</dt>
            <dd><Value field={context.haltedSessions} /></dd>
          </div>
          <div>
            <dt>Lịch giao dịch</dt>
            <dd>{context.calendarVersion}</dd>
          </div>
          <div>
            <dt>Cơ sở giá</dt>
            <dd>{context.priceBasis || "Chưa xác định"}</dd>
          </div>

          {data.history && (
            <div>
              <dt>Lịch sử Elliott D đã có</dt>
              <dd>
                {data.history.bars.length} nến · đến {data.history.asOf}
              </dd>
            </div>
          )}
        </dl>

        {data.history && (
          <p className="tc-muted">
            Lịch sử Elliott được ghi nhận riêng.
            Phép tính chính sử dụng chuỗi TA của biểu đồ để giữ cùng cơ sở giá.
          </p>
        )}

        <p className="tc-muted">
          Nhiều phương pháp cùng xuất phát từ một chuỗi giá vẫn thuộc một họ nguồn.
          Hội tụ chỉ mô tả khoảng giao thời gian.
        </p>

        <p className="tc-muted">{DESCRIPTION}</p>
      </details>
    </Section>
  );
}

function ActiveTimeCenter(props: TimeCenterProps) {
  const [purchaseDate, setPurchaseDate] = useState("");

  const data = useTimeCenter(props, purchaseDate);
  const model = data.model;

  if (data.error) {
    return (
      <div className="q-ui tc-root" data-testid="time-center-panel">
        <div className="tc-empty" role="alert">
          {data.error}
        </div>
      </div>
    );
  }

  if (data.loading || !model) {
    return (
      <div
        className="q-ui tc-root"
        data-testid="time-center-panel"
        aria-busy="true"
      >
        <div
          className="tc-loading"
          role="status"
          data-testid="time-center-loading"
        >
          <strong>Thời gian · {props.ticker}</strong>
          <p>Đang tổng hợp nến đã đóng và lịch giao dịch…</p>
          <div className="tc-skeleton" aria-hidden="true" />
          <span className="tc-muted">{DESCRIPTION}</span>
        </div>
      </div>
    );
  }

  return (
    <div
      className="q-ui tc-root"
      data-testid="time-center-panel"
      aria-label={`Trung tâm Thời gian ${model.context.ticker}`}
    >
      <SummaryBlock model={model} data={data} props={props} />

      {data.calendarLoading && (
        <p className="tc-muted" role="status">
          Đang cập nhật lịch nghỉ giao dịch…
        </p>
      )}

      <StructureBlock model={model} />
      <StageBlock model={model} />
      <CycleBlock model={model} />
      <SeasonBlock model={model} />
      <CalendarBlock model={model} data={data} />

      <SessionBlock
        model={model}
        purchaseDate={purchaseDate}
        onPurchaseDate={setPurchaseDate}
        flowPressure={props.flowPressure === true}
      />

      <ConvergenceBlock model={model} data={data} />

      <footer className="tc-footer">
        <span>{DESCRIPTION}</span>

        <div className="tc-inline">
          {(["ok", "partial", "na"] as const).map(quality => (
            <span key={quality} className="tc-inline">
              <QualityChip quality={quality} />
              {QUALITY_LABEL[quality]}
            </span>
          ))}
        </div>
      </footer>
    </div>
  );
}

export default function TimeCenterPanel(props: TimeCenterProps) {
  // Không mount hook, SWR, worker và canvas khi dock bị ẩn.
  if (!props.active) return null;

  return (
    <ActiveTimeCenter
      key={`${props.ticker}|${props.replayDate ?? "live"}|${props.priceBasis ?? ""}`}
      {...props}
    />
  );
}
```

## B.6. CSS

```css
// FILE: global-quanta/src/components/MainTabs/TaVnIndex/timeCenter/timeCenter.css

.q-ui.tc-root {
  --tc-accent: #4f8ef7;
  --tc-accent-soft: rgba(79, 142, 247, 0.14);
  --tc-accent-line: rgba(79, 142, 247, 0.46);
  --tc-panel: var(--ta-glass-2, var(--q-surface-2));
  --tc-edge: var(--q-line-2);
  --tc-radius: 14px;

  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  width: 100%;
  color: var(--q-text-2);
  font-family: var(--q-font-sans);
  font-size: 12px;
  line-height: 1.55;
  container-type: inline-size;
}

.tc-root *,
.tc-root *::before,
.tc-root *::after {
  box-sizing: border-box;
}

.tc-root :where(h2, h3, h4, p, dl, dd, figure, ul) {
  margin: 0;
}

.tc-root :where(h2, h3, h4) {
  color: var(--q-text);
  font-weight: 600;
  line-height: 1.35;
}

.tc-root h2 {
  font-size: 18px;
}

.tc-root h3 {
  font-size: 15px;
}

.tc-root h4 {
  font-size: 13px;
}

.tc-root :where(small, caption, figcaption) {
  font-size: 11px;
}

.tc-root :where(button, input, summary) {
  font-family: inherit;
  font-size: 12px;
}

.tc-root button {
  min-height: 32px;
  padding: 5px 11px;
  border: 1px solid var(--tc-edge);
  border-radius: 8px;
  color: var(--q-text-2);
  background: var(--q-surface-2);
  cursor: pointer;
}

.tc-root button:hover:not(:disabled) {
  color: var(--q-text);
  background: var(--q-surface-3);
}

.tc-root button:disabled {
  opacity: 0.5;
  cursor: default;
}

.tc-root button[aria-pressed="true"] {
  background: var(--tc-accent-soft);
  border-color: var(--tc-accent-line);
  color: var(--q-text);
  box-shadow: inset 0 -2px 0 var(--tc-accent);
}

.q-ui.tc-root :where(button, canvas, input, summary, [tabindex]):focus-visible {
  outline: 2px solid var(--tc-accent);
  outline-offset: 3px;
}

.tc-root .q-seg {
  max-width: 100%;
  border-radius: 10px;
  border-color: var(--tc-edge);
}

.tc-root .q-seg > button {
  min-height: 30px;
  height: auto;
  padding: 4px 10px;
  font-size: 12px;
}

.tc-root .q-seg > button[aria-pressed="true"] {
  background: var(--tc-accent-soft);
  color: var(--q-text);
  box-shadow: inset 0 -2px 0 var(--tc-accent);
}

.tc-summary,
.tc-section,
.tc-loading {
  min-width: 0;
  padding: 15px;
  border: 1px solid var(--tc-edge);
  border-radius: var(--tc-radius);
  background: var(--tc-panel);
  box-shadow: var(--ta-specular, inset 0 1px 0 rgba(255, 255, 255, 0.06));
}

.tc-summary {
  display: grid;
  gap: 9px;
  border-top: 2px solid var(--tc-accent);
}

.tc-summary-top,
.tc-toolbar,
.tc-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 14px;
  min-width: 0;
}

.tc-title-group,
.tc-inline,
.tc-controls,
.tc-legend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 12px;
  min-width: 0;
}

.tc-title-group {
  gap: 9px;
}

.tc-summary-line {
  font-size: 14px;
  font-weight: 500;
  color: var(--q-text);
  overflow-wrap: anywhere;
}

.tc-evidence,
.tc-badge {
  display: inline-flex;
  align-items: center;
  width: fit-content;
  max-width: 100%;
  border: 1px solid var(--q-line-3);
  padding: 4px 9px;
  border-radius: 999px;
  background: var(--q-surface-2);
  color: var(--q-text-2);
  font-size: 11px;
  font-weight: 500;
}

.tc-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.tc-heading {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: start;
  gap: 10px;
  min-width: 0;
}

.tc-heading h3 + p {
  margin-top: 3px;
}

.tc-letter {
  display: inline-grid;
  flex-shrink: 0;
  place-items: center;
  width: 27px;
  height: 27px;
  border: 1px solid var(--tc-accent-line);
  border-radius: 8px;
  color: var(--q-text);
  background: var(--tc-accent-soft);
  font-size: 12px;
  font-weight: 600;
}

.tc-muted,
.tc-root figcaption {
  color: var(--q-text-3);
  font-size: 11.5px;
  overflow-wrap: anywhere;
}

.tc-warning,
.tc-empty,
.tc-loading {
  color: var(--q-text-2);
  overflow-wrap: anywhere;
}

.tc-warning {
  border-left: 2px solid var(--q-warn, #fbbf24);
  padding: 7px 10px;
  background: rgba(251, 191, 36, 0.055);
  border-radius: 0 7px 7px 0;
}

.tc-empty {
  padding: 12px;
  border: 1px dashed var(--q-line-3);
  border-radius: 10px;
  font-size: 12px;
}

.tc-loading {
  display: grid;
  gap: 10px;
}

.tc-skeleton {
  height: 65px;
  border: 1px solid var(--q-line);
  border-radius: 10px;
  background: var(--q-surface-3);
}

.tc-quality {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  width: fit-content;
  padding: 2px 7px;
  border: 1px solid var(--q-line-2);
  border-radius: 999px;
  background: var(--q-surface-2);
  color: var(--q-text-2);
  font-family: var(--q-font-mono);
  font-size: 11px;
  font-weight: 500;
  white-space: nowrap;
  vertical-align: middle;
}

.tc-quality i,
.tc-swatch {
  display: inline-block;
  flex-shrink: 0;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--q-text-3);
}

.tc-quality[data-quality="ok"] i {
  background: var(--q-up, #34d399);
}

.tc-quality[data-quality="partial"] i {
  background: var(--q-warn, #fbbf24);
}

.tc-quality[data-quality="na"] i {
  background: var(--q-text-4);
}

.tc-value {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  max-width: 100%;
  vertical-align: baseline;
}

.tc-value[data-quality="na"] {
  color: var(--q-text-3);
}

.tc-value[data-quality="partial"] > span:first-child {
  text-decoration: underline dotted var(--q-line-3);
  text-underline-offset: 3px;
}

.tc-metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 9px;
}

.tc-metric,
.tc-cycle {
  min-width: 0;
  padding: 12px;
  border: 1px solid var(--q-line-2);
  border-radius: 11px;
  background: var(--q-surface-2);
}

.tc-metric {
  display: grid;
  align-content: start;
  gap: 4px;
}

.tc-metric-name {
  color: var(--q-text-3);
  font-size: 11.5px;
}

.tc-metric-value,
.tc-cycle-period {
  color: var(--q-text);
  font-size: 21px;
  font-weight: 500;
  line-height: 1.3;
  overflow-wrap: anywhere;
}

.tc-cycle {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.tc-cycle-period {
  font-size: 25px;
}

.tc-two,
.tc-overlaps {
  display: grid;
  gap: 10px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.tc-overlaps {
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
}

.tc-table-wrap {
  min-width: 0;
  max-width: 100%;
  overflow-x: auto;
  border: 1px solid var(--q-line-2);
  border-radius: 10px;
  scrollbar-width: thin;
}

.tc-root table {
  border-collapse: collapse;
  width: 100%;
  color: var(--q-text-2);
  font-variant-numeric: tabular-nums;
  font-size: 11.5px;
  text-align: left;
}

.tc-root caption {
  padding: 9px 11px;
  text-align: left;
  font-weight: 500;
  color: var(--q-text-2);
}

.tc-root :where(th, td) {
  padding: 8px 10px;
  border-top: 1px solid var(--q-line);
  white-space: nowrap;
  vertical-align: middle;
}

.tc-root thead th {
  background: var(--q-surface-2);
  color: var(--q-text-3);
  font-weight: 500;
  font-size: 11px;
}

.tc-root tbody th {
  color: var(--q-text);
  font-weight: 500;
}

.tc-root tbody td,
.tc-root .num,
.tc-root .tc-compact-list dd {
  font-family: var(--q-font-mono);
  font-variant-numeric: tabular-nums;
}

.tc-root tbody tr:hover {
  background: rgba(255, 255, 255, 0.035);
}

.tc-root tr[data-return="up"] > td:nth-child(3) {
  color: var(--q-up, #34d399);
}

.tc-root tr[data-return="down"] > td:nth-child(3) {
  color: var(--q-down, #fb7185);
}

.tc-stage {
  display: inline-flex;
  gap: 5px;
  align-items: center;
}

.tc-stage::before {
  content: "";
  width: 7px;
  height: 7px;
  border-radius: 2px;
  background: var(--q-text-4);
}

.tc-stage[data-stage="S2"]::before {
  background: var(--q-up, #34d399);
}

.tc-stage[data-stage="S3"]::before {
  background: var(--q-warn, #fbbf24);
}

.tc-stage[data-stage="S4"]::before {
  background: var(--q-down, #fb7185);
}

.tc-details {
  min-width: 0;
  padding: 8px 0 0;
  border-top: 1px solid var(--q-line);
}

.tc-details summary {
  padding: 5px 0;
  cursor: pointer;
  color: var(--q-text-2);
  font-weight: 500;
}

.tc-details summary::marker {
  color: var(--q-text-3);
}

.tc-details[open] > :not(summary) {
  margin-top: 10px;
}

.tc-root ul {
  padding-left: 19px;
  overflow-wrap: anywhere;
}

.tc-root li + li {
  margin-top: 4px;
}

.tc-compact-list {
  display: grid;
  gap: 0;
  min-width: 0;
}

.tc-compact-list > div {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 5px 12px;
  padding: 6px 0;
  border-bottom: 1px solid var(--q-line);
}

.tc-compact-list > div:last-child {
  border-bottom: 0;
}

.tc-compact-list dt {
  color: var(--q-text-3);
}

.tc-compact-list dd {
  margin-left: auto;
  color: var(--q-text);
  text-align: right;
  overflow-wrap: anywhere;
  max-width: 100%;
}

.tc-space {
  display: grid;
  gap: 10px;
  min-width: 0;
}

.tc-space-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.75fr) minmax(300px, 1fr);
  gap: 12px;
  min-width: 0;
}

.tc-canvas-wrap {
  position: relative;
  min-width: 0;
  border: 1px solid var(--q-line-2);
  border-radius: 12px;
  background: var(--q-bg);
}

.tc-canvas-wrap canvas {
  display: block;
  width: 100%;
  height: clamp(310px, 38cqw, 480px);
  border-radius: 12px;
  touch-action: none;
  cursor: grab;
  user-select: none;
}

.tc-canvas-wrap canvas:active {
  cursor: grabbing;
}

.tc-canvas-tip {
  position: absolute;
  z-index: 2;
  max-width: min(220px, calc(100% - 8px));
  padding: 8px 10px;
  border: 1px solid var(--q-line-3);
  border-radius: 8px;
  background: #111827;
  color: var(--q-text);
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.25);
  font-size: 11px;
  white-space: pre-line;
  overflow-wrap: anywhere;
  pointer-events: none;
}

.tc-canvas-fallback {
  position: absolute;
  inset: 12px;
  display: grid;
  align-content: center;
  text-align: center;
  pointer-events: none;
  color: var(--q-text-3);
}

.tc-space-data {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.tc-space-data :where(th, td) {
  padding: 7px 8px;
}

.tc-swatch {
  margin-right: 5px;
  vertical-align: middle;
}

.tc-legend {
  color: var(--q-text-2);
  font-family: var(--q-font-mono);
  font-size: 11px;
}

.tc-controls output {
  min-width: 48px;
  text-align: center;
  font-size: 12px;
}

.tc-meter label {
  display: grid;
  gap: 5px;
  color: var(--q-text-3);
  font-size: 11px;
}

.tc-meter meter {
  width: 100%;
  height: 10px;
  accent-color: var(--tc-accent);
}

.tc-heatmap {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 6px;
}

.tc-heat-cell {
  display: grid;
  gap: 4px;
  min-width: 0;
  padding: 9px;
  border: 1px solid var(--q-line-2);
  border-radius: 9px;
  background: var(--q-surface-2);
  color: var(--q-text-3);
  font-size: 11px;
}

.tc-heat-cell strong {
  color: var(--q-text);
  font-size: 14px;
  font-weight: 500;
}

.tc-heat-cell[data-tone="up"] {
  background: rgba(52, 211, 153, 0.07);
}

.tc-heat-cell[data-tone="up"] strong {
  color: var(--q-up, #34d399);
}

.tc-heat-cell[data-tone="down"] {
  background: rgba(251, 113, 133, 0.07);
}

.tc-heat-cell[data-tone="down"] strong {
  color: var(--q-down, #fb7185);
}

.tc-date {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  color: var(--q-text-2);
}

.tc-date input {
  min-height: 35px;
  max-width: 100%;
  padding: 6px 9px;
  border: 1px solid var(--q-line-3);
  border-radius: 8px;
  color: var(--q-text);
  background: var(--q-bg);
  font-family: var(--q-font-mono);
  color-scheme: dark;
}

.tc-footer {
  padding: 8px 3px 12px;
  color: var(--q-text-3);
  font-size: 11px;
}

.tc-profile {
  min-width: 0;
}

@container (max-width: 900px) {
  .tc-space-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .tc-space-data {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 10px;
  }

  .tc-space-data > .tc-table-wrap,
  .tc-space-data > .tc-muted {
    grid-column: 1 / -1;
  }
}

@container (max-width: 680px) {
  .tc-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .tc-two,
  .tc-space-data {
    grid-template-columns: minmax(0, 1fr);
  }

  .tc-heatmap {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .tc-section,
  .tc-summary {
    padding: 11px;
  }

  .tc-metric-value {
    font-size: 18px;
  }

  .tc-canvas-wrap canvas {
    height: 310px;
  }
}

@container (max-width: 390px) {
  .tc-root h2 {
    font-size: 16px;
  }

  .tc-heatmap {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .tc-heading {
    gap: 7px;
  }

  .tc-metric {
    padding: 9px;
  }

  .tc-root .q-seg {
    border-radius: 8px;
  }

  .tc-controls {
    gap: 6px;
  }
}

@media (max-width: 760px) {
  .tc-root button {
    min-height: 36px;
  }

  .tc-root :where(.tc-section, .tc-summary, .tc-cycle, .tc-metric) {
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .tc-root *,
  .tc-root *::before,
  .tc-root *::after {
    animation: none !important;
    transition: none !important;
    scroll-behavior: auto !important;
  }
}

@media (forced-colors: active) {
  .tc-root :where(button, input, .tc-quality, .tc-metric, .tc-section) {
    border: 1px solid CanvasText;
  }

  .tc-root button[aria-pressed="true"] {
    outline: 2px solid Highlight;
  }
}
```

## B.7. Kiểm thử React Testing Library và Vitest

```tsx
// FILE: global-quanta/tests/time-center/TimeCenterPanel.test.tsx

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { SWRConfig } from "swr";
import type { ReactNode } from "react";
import {
  buildTimeCenter,
  closeTimestamp,
  DESCRIPTION,
  type TimeCenterInput,
} from "../../src/lib/time-center";
import { pathBars } from "../../src/lib/quant-core/cycle3d/structure/__fixtures__/synth";
import TimeCenterPanel from "../../src/components/MainTabs/TaVnIndex/timeCenter/TimeCenterPanel";
import TimeSpace3D, {
  makeTimeSpace,
} from "../../src/components/MainTabs/TaVnIndex/timeCenter/TimeSpace3D";
import type { TimeCenterProps } from "../../src/components/MainTabs/TaVnIndex/timeCenter/useTimeCenter";

const calls = vi.hoisted(() => ({
  corp: vi.fn(),
  earnings: vi.fn(),
  pressure: vi.fn(),
  holidays: vi.fn(),
  taSeries: vi.fn(),
  elliott: vi.fn(),
}));

vi.mock("../../src/config/marketGateway", () => ({
  getMarketGateway: () => ({
    enabled: false,
    baseUrl: "https://gateway.test",
    scannerSource: "projectA",
  }),
}));

vi.mock("../../src/hooks/useCorpEvents", () => ({
  useCorpEventsTicker: (ticker: string | null) => {
    calls.corp(ticker);
    return null;
  },
}));

vi.mock("../../src/hooks/useKqkd", () => ({
  useKqkdCalendar: (enabled: boolean) => {
    calls.earnings(enabled);

    return {
      data: null,
      error: null,
      isLoading: false,
    };
  },
}));

vi.mock("../../src/hooks/useTaSeries", async importOriginal => {
  const actual = await importOriginal<
    typeof import("../../src/hooks/useTaSeries")
  >();

  return {
    ...actual,
    useTaSeries: calls.taSeries,
  };
});

vi.mock("../../src/hooks/useElliottHistory", () => ({
  useElliottHistory: calls.elliott,
}));

vi.mock(
  "../../src/components/MainTabs/TaVnIndex/flowCenter/PressureViews",
  () => ({
    usePressure: calls.pressure,
  }),
);

vi.mock(
  "../../src/lib/cotuc/vn-trading-calendar",
  async importOriginal => {
    const actual = await importOriginal<
      typeof import("../../src/lib/cotuc/vn-trading-calendar")
    >();

    return {
      ...actual,
      fetchGatewayHolidays: calls.holidays,
    };
  },
);

const bars = pathBars([[750, 0.001, 0.015, 1]]);
const lastDate = bars[bars.length - 1].date;
const observedAt = closeTimestamp(lastDate);

function input(n = 750): TimeCenterInput {
  const selected = bars.slice(0, n);
  const date = selected[selected.length - 1]?.date ?? lastDate;

  return {
    ticker: "TEST",
    seriesTicker: "TEST",
    bars: selected,
    observedAt: closeTimestamp(date),
    priceBasis: "ADJUSTED_CUMULATIVE",
    replay: true,
    pointInTimePrices: true,
    exchangeHistory: [{
      from: "2015-01-01",
      exchange: "HOSE",
      knownAt: 0,
    }],
    calendar: {
      version: "fixture",
      from: "2015-01-01",
      to: "2030-12-31",
      holidays: new Set<string>(),
      knownAt: 0,
    },
  };
}

function props(
  overrides: Partial<TimeCenterProps> = {},
): TimeCenterProps {
  const fixture = input();

  return {
    active: true,
    ticker: "TEST",
    seriesTicker: "TEST",
    dailyBars: bars,
    priceBasis: "ADJUSTED_CUMULATIVE",
    now: observedAt,
    exchange: "HOSE",
    replayDate: lastDate,
    archive: {
      calendar: fixture.calendar,
      exchangeHistory: fixture.exchangeHistory,
      pointInTimePrices: true,
    },
    ...overrides,
  };
}

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <SWRConfig
      value={{
        provider: () => new Map(),
        revalidateOnFocus: false,
        shouldRetryOnError: false,
      }}
    >
      {children}
    </SWRConfig>
  );
}

function renderPanel(overrides: Partial<TimeCenterProps> = {}) {
  return render(
    <TimeCenterPanel {...props(overrides)} />,
    { wrapper: Wrapper },
  );
}

beforeEach(() => {
  vi.clearAllMocks();

  // Dùng nhánh dự phòng để chạy logic thật trong happy-dom.
  vi.stubGlobal("Worker", undefined);

  vi.spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockImplementation(() => null);

  calls.pressure.mockReturnValue({
    data: null,
    error: null,
    isLoading: false,
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("T-075 · Trung tâm Thời gian", () => {
  it("hiển thị đủ tám khối A–H và nhãn mô tả", async () => {
    renderPanel();

    await screen.findByTestId("time-block-a");

    for (const id of "abcdefgh") {
      expect(screen.getByTestId(`time-block-${id}`)).toBeTruthy();
    }

    expect(screen.getAllByText(DESCRIPTION).length)
      .toBeGreaterThan(0);

    expect(screen.getByRole("heading", {
      name: /Thời gian · TEST/i,
    })).toBeTruthy();

    const root = screen.getByTestId("time-center-panel");

    expect(root.querySelector('[data-quality="ok"]')).toBeTruthy();
    expect(root.querySelector('[data-quality="na"]')).toBeTruthy();
  });

  it("không có nút hoặc nội dung Backtest", async () => {
    renderPanel();

    await screen.findByTestId("time-block-h");

    const root = screen.getByTestId("time-center-panel");

    expect(root.textContent).not.toMatch(/backtest/i);

    expect(
      within(root).queryByRole("button", { name: /backtest/i }),
    ).toBeNull();

    expect(root.querySelector('[data-testid*="backtest"]')).toBeNull();
  });

  it("có trạng thái tải độc lập", () => {
    renderPanel({ loading: true });

    expect(screen.getByTestId("time-center-loading")).toBeTruthy();

    expect(
      screen.getByTestId("time-center-panel")
        .getAttribute("aria-busy"),
    ).toBe("true");

    expect(screen.queryByTestId("time-space-canvas")).toBeNull();
  });

  it("không có giá vẫn giữ giao diện và lý do thiếu dữ liệu", async () => {
    renderPanel({ dailyBars: [] });

    const empty = await screen.findByTestId("time-center-empty");

    expect(empty.textContent).toMatch(/Chưa có nến ngày hoàn tất/i);
    expect(screen.getByTestId("time-block-g")).toBeTruthy();
    expect(screen.getByTestId("time-space-empty")).toBeTruthy();
    expect(screen.queryByTestId("time-space-canvas")).toBeNull();

    const root = screen.getByTestId("time-center-panel");

    expect(root.textContent).not.toMatch(/\bNaN\b|Infinity|undefined/);
  });

  it("mã có ít lịch sử không tự sinh Stage hoặc chu kỳ", async () => {
    renderPanel({
      dailyBars: bars.slice(0, 10),
      replayDate: bars[9].date,
      now: closeTimestamp(bars[9].date),
    });

    const stage = await screen.findByTestId("time-block-c");
    const cycle = screen.getByTestId("time-block-d");

    expect(stage.querySelector('[data-quality="na"]')).toBeTruthy();
    expect(cycle.querySelector('[data-quality="na"]')).toBeTruthy();
    expect(cycle.textContent).not.toMatch(/NaN|Infinity/);
  });

  it("thể hiện lỗi chuỗi giá sai mã", async () => {
    renderPanel({ seriesTicker: "OTHER" });

    const alert = await screen.findByRole("alert");

    expect(alert.textContent).toMatch(/chưa khớp mã/i);
    expect(screen.queryByTestId("time-space-canvas")).toBeNull();
  });

  it("chuyển sang mã mới không giữ bảng cũ", async () => {
    const view = renderPanel();

    await screen.findByTestId("time-block-a");

    view.rerender(
      <TimeCenterPanel
        {...props({
          ticker: "NEW",
          seriesTicker: "NEW",
          dailyBars: [],
        })}
      />,
    );

    await screen.findByTestId("time-center-empty");

    expect(screen.queryByText("Thời gian · TEST")).toBeNull();
    expect(screen.getByText("Thời gian · NEW")).toBeTruthy();
  });

  it("dock ẩn không khởi động hook dữ liệu và worker", () => {
    const worker = vi.fn();
    vi.stubGlobal("Worker", worker);

    const { container } = renderPanel({ active: false });

    expect(container.textContent).toBe("");
    expect(worker).not.toHaveBeenCalled();
    expect(calls.corp).not.toHaveBeenCalled();
    expect(calls.earnings).not.toHaveBeenCalled();
    expect(calls.pressure).not.toHaveBeenCalled();
    expect(calls.holidays).not.toHaveBeenCalled();
    expect(calls.taSeries).not.toHaveBeenCalled();
    expect(calls.elliott).not.toHaveBeenCalled();
  });

  it("không gọi lại hook chuỗi TA và lịch sử Elliott", async () => {
    renderPanel();

    await screen.findByTestId("time-block-h");

    expect(calls.taSeries).not.toHaveBeenCalled();
    expect(calls.elliott).not.toHaveBeenCalled();
  });

  it("hồi phát khóa các nguồn sự kiện hiện tại", async () => {
    renderPanel({ flowPressure: true });

    await screen.findByTestId("time-block-f");

    expect(calls.corp.mock.calls.every(call => call[0] === null))
      .toBe(true);

    expect(calls.earnings.mock.calls.every(call => call[0] === false))
      .toBe(true);

    expect(calls.holidays).not.toHaveBeenCalled();
    expect(calls.pressure).not.toHaveBeenCalled();

    expect(
      screen.getByText(/Chưa có bản lưu sự kiện tại thời điểm hồi phát/i),
    ).toBeTruthy();
  });

  it("không đưa nến tương lai vào kết quả hồi phát", async () => {
    const date = bars[149].date;

    renderPanel({
      now: observedAt,
      replayDate: date,
    });

    await screen.findByTestId("time-block-a");

    const summary = screen.getByTestId("time-block-a");

    expect(summary.textContent).toContain(date);
    expect(summary.textContent).toContain("150 D");
    expect(summary.textContent).not.toContain(lastDate);
  });

  it("loại nến cuối đang được Gateway đánh dấu partial", async () => {
    renderPanel({
      provenance: {
        source: "fixture",
        asOf: bars[748].date,
        fetchedAt: null,
        isStale: false,
        fallbackReason: null,
        partialToday: true,
      },
    });

    const summary = await screen.findByTestId("time-block-a");

    expect(summary.textContent).toContain("749 D");
    expect(summary.textContent).toContain(bars[748].date);
    expect(bars[749]).not.toHaveProperty("partial");
  });

  it("cho phép mô phỏng ngày thanh toán", async () => {
    renderPanel();

    const session = await screen.findByTestId("time-block-g");

    const date = within(session).getByLabelText("Ngày mua giả định");

    fireEvent.change(date, {
      target: { value: "2017-11-13" },
    });

    await waitFor(() => {
      expect(session.textContent).toContain("T+3");
      expect(session.textContent).toContain("2017-11-16");
    });

    fireEvent.click(
      within(session).getByRole("button", { name: "Xóa ngày" }),
    );

    expect((date as HTMLInputElement).value).toBe("");
  });

  it("chỉ số không hiện điều khiển mua giả định", async () => {
    renderPanel({
      ticker: "VNINDEX",
      seriesTicker: "VNINDEX",
      isIndex: true,
      priceBasis: "INDEX_POINTS",
    });

    const session = await screen.findByTestId("time-block-g");

    expect(
      within(session).queryByLabelText("Ngày mua giả định"),
    ).toBeNull();

    expect(session.textContent).toMatch(/không áp dụng thanh toán/i);
  });
});

describe("T-075 · Bảng mô phỏng 3D", () => {
  it("có canvas mang tên truy cập và bảng số liệu tương đương", () => {
    const model = buildTimeCenter(input());

    render(<TimeSpace3D model={model} />);

    const canvas = screen.getByRole("img", {
      name: /Mô phỏng 3D TEST/i,
    });

    expect(canvas.getAttribute("tabindex")).toBe("0");
    expect(canvas.getAttribute("aria-describedby")).toBeTruthy();

    const table = screen.getByRole("table", {
      name: "Bảng số liệu mô phỏng 3D",
    });

    for (const frame of ["D", "W", "M"]) {
      expect(
        within(table).getByRole("rowheader", { name: frame }),
      ).toBeTruthy();
    }
  });

  it("vẫn đọc được số liệu nếu Canvas 2D không khả dụng", () => {
    render(<TimeSpace3D model={buildTimeCenter(input())} />);

    expect(screen.getByTestId("time-space-table")).toBeTruthy();
    expect(screen.getByText(/chưa hỗ trợ Canvas 2D/i)).toBeTruthy();
  });

  it("zoom và đặt lại được bằng bàn phím", () => {
    render(<TimeSpace3D model={buildTimeCenter(input())} />);

    const canvas = screen.getByTestId("time-space-canvas");
    const output = screen.getByTestId("time-space-zoom");

    expect(output.textContent).toBe("100%");

    fireEvent.keyDown(canvas, { key: "+" });
    expect(output.textContent).toBe("110%");

    fireEvent.keyDown(canvas, { key: "ArrowLeft" });
    fireEvent.keyDown(canvas, { key: "ArrowUp" });
    fireEvent.keyDown(canvas, { key: "Home" });

    expect(output.textContent).toBe("100%");
  });

  it("các nút zoom bị giới hạn và có thể đặt lại", () => {
    render(<TimeSpace3D model={buildTimeCenter(input())} />);

    const bigger = screen.getByRole("button", { name: "Phóng to" });
    const smaller = screen.getByRole("button", { name: "Thu nhỏ" });

    const output = screen.getByTestId("time-space-zoom");

    for (let i = 0; i < 30; i++) fireEvent.click(bigger);
    expect(output.textContent).toBe("240%");

    for (let i = 0; i < 40; i++) fireEvent.click(smaller);
    expect(output.textContent).toBe("60%");

    fireEvent.click(screen.getByRole("button", { name: "Đặt lại" }));

    expect(output.textContent).toBe("100%");
  });

  it("tôn trọng tùy chọn giảm chuyển động", () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({
      matches: true,
      media: "(prefers-reduced-motion: reduce)",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));

    render(<TimeSpace3D model={buildTimeCenter(input())} />);

    expect(
      screen.getByTestId("time-space-canvas")
        .getAttribute("data-reduced-motion"),
    ).toBe("true");
  });

  it.each([1, 10, 150, 750])(
    "hình học hữu hạn với %i nến",
    n => {
      const model = buildTimeCenter(input(n));
      const space = makeTimeSpace(model, 252);

      expect(space).not.toBeNull();

      for (const item of space!.scene.items) {
        const points = item.kind === "line" || item.kind === "poly"
          ? item.pts
          : [item.p];

        for (const point of points) {
          expect(Number.isFinite(point.x)).toBe(true);
          expect(Number.isFinite(point.y)).toBe(true);
          expect(Number.isFinite(point.z)).toBe(true);
        }
      }

      expect(space!.rows[0].values[0]).toBeCloseTo(100, 8);
    },
  );

  it("vẽ băng giai đoạn, dải nhịp và ngày quan sát", () => {
    const model = buildTimeCenter(input());
    const space = makeTimeSpace(model, 252)!;

    const polygons = space.scene.items.filter(item =>
      item.kind === "poly",
    );

    expect(polygons.length).toBeGreaterThan(0);

    expect(space.scene.items.some(item =>
      item.kind === "dot" && item.label === "R",
    )).toBe(true);
  });

  it("chuỗi giá dừng tại ngày có dữ liệu dù lịch có sự kiện tương lai", () => {
    const fixture = input();

    const model = buildTimeCenter({
      ...fixture,
      eventSnapshots: [{
        ticker: "TEST",
        knownAt: fixture.observedAt,
        archived: true,
        corporate: [{
          id: "event-1",
          t: "TEST",
          ex: "2017-11-24",
          record: "2017-11-27",
          pay: "2017-12-15",
          disclosed: "2017-11-10",
          changed: null,
        }],
        earnings: [],
      }],
    });

    const space = makeTimeSpace(model, 252)!;

    expect(space.events.length).toBeGreaterThan(0);

    expect(space.scene.items.some(item =>
      item.kind === "dot" &&
      item.id === "event-1:GDKHQ",
    )).toBe(true);

    for (const row of space.rows) {
      expect(row.bars.every(bar => bar.date <= lastDate)).toBe(true);
    }
  });

  it("không sinh hình học khi không có nến", () => {
    const model = buildTimeCenter(input(0));

    expect(makeTimeSpace(model, 252)).toBeNull();

    render(<TimeSpace3D model={model} />);

    expect(screen.getByTestId("time-space-empty")).toBeTruthy();
  });
});
```

## B.8. Các giới hạn dữ liệu cần giữ khi tích hợp

| Nội dung | Xử lý trong phần B |
|---|---|
| `Structure3Doc` của Gateway | `src/lib/quant-core/mtf3/doc.ts:11–24` trả tài liệu rút gọn. Không ép kiểu thành `Analysis3` của phần A |
| Chuỗi Elliott dài | Có thông tin nguồn riêng, ngày nến riêng và có thể khác cơ sở giá. Không tự nối vào chuỗi TA |
| Wyckoff Pro, Pring và Elliott | Phần A chưa cung cấp `Field` tuổi pha cho ba phương pháp này. Không tự suy diễn tuổi từ hình học trên chart |
| Mùa vụ tuần trong tháng và tuần trong năm | `SeasonTime` hiện gồm `months` và `weekdays`. Chờ mở rộng hợp đồng phần A trước khi thêm bảng tuần |
| Snapshot sự kiện | Chỉ tạo khi đã nhận cả lịch quyền và lịch KQKD. Không dùng snapshot trực tiếp trong hồi phát |
| Lịch sử chuyển sàn và tạm ngừng | // CLAUDE-KIỂM: Chưa thấy `TVChartPanel` nhận lịch sử chuyển sàn hoặc danh sách tạm ngừng đầy đủ. Để `archive` tùy chọn, không giả định sàn hiện tại cho quá khứ |
| Lịch giao dịch | Gateway xác nhận tối đa sáu năm cho một yêu cầu. Ngoài khoảng này phần A áp dụng lịch quy tắc và báo giới hạn |
| Hồ sơ dòng tiền | Chỉ tải sau khi người dùng mở chi tiết và cờ `flowPressure` bật |
| T+n | // CLAUDE-KIỂM: Giữ quy ước chuyển tiếp 29/08/2022 của phần A. Cần xác minh riêng trước khi dùng cho nghiệp vụ khớp lệnh |
| Bảng mô phỏng | Mô tả không gian lịch sử và các sự kiện. Không ngoại suy giá, không sinh đường dự báo |

---

# Phần C — Diff mô tả tích hợp

Quy ước đường dẫn trong bảng:

- `TA` = `global-quanta/src/components/MainTabs/TaVnIndex`
- `H` = `global-quanta/src/hooks`
- `M` = `global-quanta/backend/src/market`
- `BT` = `global-quanta/backend/test`

## C.1. Cờ tính năng và nguồn dữ liệu

| Tệp | Đoạn cũ | Đoạn mới |
|---|---|---|
| `M/featureFlags.js:52` | `FEATURE_ENV` kết thúc bằng `flowBand: "FEATURE_FLOW_BAND"` | Thêm `timeCenter: "FEATURE_TIME_CENTER"` |
| `M/featureFlags.js:54,60–62` | `FEATURE_DEFAULTS` và kiểu trả về chưa có `timeCenter` | Thêm `timeCenter: false` và JSDoc `timeCenter: boolean`. Giữ vòng đọc `Object.entries(FEATURE_ENV)` hiện tại |
| `backend/src/routes/market.js:639–642` | `/features` trả `getMarketRuntime().features` | Giữ route. Bổ sung `timeCenter: false` vào object fallback để nhất quán |
| `H/useMarketFeatures.ts:18` | `MarketFeatures` chưa có `timeCenter` | Thêm `timeCenter: boolean` |
| `H/useMarketFeatures.ts:19` | `FEATURES_DEFAULT` chưa có `timeCenter` | Thêm `timeCenter: false` |
| `H/useMarketFeatures.ts:25–26` | `fetchFeatures` trả các cờ đã chuẩn hóa | Thêm `timeCenter: body.timeCenter === true` |
| `TA/TaCommandCenterTab.tsx:35,54,72–74` | `<TVChartPanel bars={chartBars} ... />` | `<TVChartPanel bars={chartBars} timeDailyBars={bars} timeSeriesTicker={ticker} ... />`. Giữ toàn bộ props hiện có |
| `TA/TVChartPanel.tsx:150–177` | `Props` có `bars: OhlcvBar[]` | Thêm `timeDailyBars?: readonly OhlcvBar[]` và `timeSeriesTicker?: string` |
| `TA/TVChartPanel.tsx:231` | Destructure `bars, ticker, ...` | Thêm `timeDailyBars`, `timeSeriesTicker`. Không thay `bars` đang dùng cho các engine khác |
| `TA/TVChartPanel.tsx:246` | `const { pringInsightV2 } = useMarketFeatures()` | `const { pringInsightV2, timeCenter } = useMarketFeatures()` và `const timeEnabled = timeCenter === true` |

## C.2. Dock, alias và lưu workspace

| Tệp | Đoạn cũ | Đoạn mới |
|---|---|---|
| `TA/workspace/workspaceModel.ts:11` | `DockTab` gồm `"backtest"` và các ID cũ | Thêm `"time"`, giữ `"backtest"` và `"indicators"` |
| `TA/workspace/workspaceModel.ts:18–20` | `resolveDockTab(tab: DockTab)` chỉ chuyển `indicators` | Đổi thành `resolveDockTab(tab: DockTab, timeEnabled = false)`. Nếu `indicators` trả `priceaction`. Nếu `backtest` hoặc `time` trả `timeEnabled ? "time" : "backtest"`. Các ID khác giữ nguyên |
| `TA/workspace/workspaceModel.ts:21–24` | `DOCK_TABS` cố định | Giữ `DOCK_TABS` làm mặc định tắt. Thêm `DOCK_TABS_TIME` bằng cách thay đúng phần tử `backtest` thành `{ id: "time", label: "Thời gian" }`. Thêm `dockTabsFor(timeEnabled: boolean)` trả một trong hai mảng ổn định |
| `TA/workspace/workspaceModel.ts:49,57,78` | `ENUM.dockTab` chưa có `"time"` | Thêm `"time"` vào whitelist. `sanitizeWorkspace` giữ ID gốc hợp lệ. Giữ `WORKSPACE_SCHEMA = 1`, mặc định và chiều cao |
| `TA/workspace/workspaceModel.ts:84–91` | Preset tham chiếu `DockTab` | Giữ ID preset đã có. Resolve khi áp dụng |
| `TA/workspace/workspaceStore.ts:23–28,51,115,139` | Đọc local, BroadcastChannel, cloud thông qua `sanitizeWorkspace` | Tiếp tục sanitize ID gốc trên mọi đường đọc. Không đổi ID lưu chỉ vì cờ vừa tải xong |
| `TA/workspace/workspaceStore.ts:77–82` | `update` nhận partial hoặc callback | Giữ API và phép so sánh hiện có. Nếu bổ sung hàm cập nhật dock theo chế độ, chỉ resolve `dockTab` khi patch thực sự chứa trường này |
| `TA/workspace/workspaceStore.ts:152–155` | `useWorkspace()` trả snapshot và update | Giữ API hiện có. Resolve tại `TVChartPanel` hoặc thêm selector `useResolvedDockTab(timeEnabled)` dùng snapshot thô |
| `M/watchlists/userWorkspace.js:13` | `dockTab: new Set(["structure", "elliott", "methods", "flow", "indicators", "backtest", "log"])` | `dockTab: new Set(["structure", "elliott", "methods", "flow", "indicators", "priceaction", "backtest", "time", "log"])` |
| `M/watchlists/userWorkspace.js:79–82,104–113` | Lưu và đọc qua sanitizer hiện hành | Giữ cả hai ID xuyên suốt. Không cần migration bảng hoặc đổi schema lưu |

### Ma trận migration bắt buộc

| Giá trị lưu | `FEATURE_TIME_CENTER` tắt | `FEATURE_TIME_CENTER` bật |
|---|---|---|
| `backtest` | `backtest` | `time` |
| `time` | `backtest` | `time` |
| `indicators` | `priceaction` | `priceaction` |
| `priceaction` | `priceaction` | `priceaction` |
| `structure` | `structure` | `structure` |
| ID không hợp lệ | Fallback hiện hành | Fallback hiện hành |

Không ghi lại hàng loạt localStorage hoặc cloud khi đổi cờ. Giữ nguyên `gq.ta.workspace.v1`, scope tài khoản, `dirty`, `updatedAt`, preset, lớp chỉ báo và chiều cao dock.

## C.3. Thay nội dung giao diện trong TVChartPanel

| Tệp | Đoạn cũ | Đoạn mới |
|---|---|---|
| `TA/TVChartPanel.tsx:10` | Import các hook React | Thêm `lazy`, `Suspense` |
| `TA/TVChartPanel.tsx:17` | Import `DOCK_TABS` và `resolveDockTab` | Import thêm `dockTabsFor` |
| `TA/TVChartPanel.tsx:43,53,120` | `ChochBacktest`, `BacktestPanel`, `ChartSignalsValidation` | Giữ nhánh cũ để rollback. Thêm khai báo cấp module `const TimeCenterPanel = lazy(() => import("./timeCenter/TimeCenterPanel"))` |
| `TA/TVChartPanel.tsx:286` | State `chochBacktest` | Giữ hook không điều kiện để bảo toàn thứ tự hook. Khi `timeEnabled` bật, xóa state cũ bằng effect và không cập nhật lại từ getter |
| `TA/TVChartPanel.tsx:303–305` | `const dockTab = resolveDockTab(ws.dockTab)` | `const dockTabs = dockTabsFor(timeEnabled)` và `const dockTab = resolveDockTab(ws.dockTab, timeEnabled)` |
| `TA/TVChartPanel.tsx:453` | `setChochBacktest(controller.getChochBacktest())` trong `onSmcUpdated` | `if (!timeEnabled) setChochBacktest(controller.getChochBacktest())`. Giữ nguyên `setSmc`, `getAnalysis`, `setVolumeExtras` |
| `TA/TVChartPanel.tsx:484` | `setChochBacktest(controller.getChochBacktest())` khi đồng bộ ban đầu | `if (!timeEnabled) setChochBacktest(controller.getChochBacktest())` |
| `TA/TVChartPanel.tsx:490` | Effect khởi tạo có dependencies `[bars, ticker]` | // CLAUDE-KIỂM: Tránh chạy lại toàn bộ khởi tạo chart khi cờ thay đổi. Dùng ref chứa chế độ hiện hành cho hai vị trí getter và effect riêng khôi phục getter khi cờ đổi từ bật sang tắt. Nếu dùng closure trực tiếp, bắt buộc bổ sung dependency `timeEnabled` |
| `TA/TVChartPanel.tsx:687` | `DOCK_TABS.find(...)` tạo mô tả ARIA | Dùng `dockTabs.find(...)`, cập nhật dependency tương ứng |
| `TA/TVChartPanel.tsx:1362` | `setWs({ dockTab: p.dockTab, ... })` | `setWs({ dockTab: resolveDockTab(p.dockTab, timeEnabled), ... })` |
| `TA/TVChartPanel.tsx:1372–1375` | `const t = resolveDockTab(tab)` | `const t = resolveDockTab(tab, timeEnabled)` |
| `TA/TVChartPanel.tsx:1465,1482` | Bảng lệnh duyệt `DOCK_TABS` | Duyệt `dockTabs`, thêm `dockTabs` và chế độ vào dependencies của `commands` |
| `TA/TVChartPanel.tsx:1513–1514` | `dockShown`, `fcActive` | Thêm `const timeActive = timeEnabled && paneVisible && (classic \|\| (dockShown && dockTab === "time"))` |
| `TA/TVChartPanel.tsx:1797` | `dockPanels: Record<DockTab, ReactNode>` | Bổ sung khóa `time`. Giữ đủ khóa cũ của `Record` |
| `TA/TVChartPanel.tsx:1876–1885` | `backtest: (<> … </>)` chứa R6, CHoCH và ghi chú intraday | `backtest: timeEnabled ? null : (<> …nội dung cũ nguyên vẹn… </>)`. Thêm `time: timeActive ? <Suspense ...><TimeCenterPanel ... /></Suspense> : null` |
| `TA/TVChartPanel.tsx:1887` | `["structure", "methods", "elliott", "backtest", "flow", "priceaction", "log"]` | `["structure", "methods", "elliott", timeEnabled ? "time" : "backtest", "flow", "priceaction", "log"]` |
| `TA/TVChartPanel.tsx:2178–2185` | `DOCK_TABS.map(...)` tạo nút desktop và mobile | `dockTabs.map(...)`. Giữ `role="tab"`, `aria-selected`, `aria-controls`, `data-dock-tab` và thao tác đóng/mở |
| `TA/TVChartPanel.tsx:2193` | `classic ? CLASSIC_ORDER : DOCK_TABS.map(...)` | `classic ? CLASSIC_ORDER : dockTabs.map(...)` |
| `TA/TVChartPanel.tsx:2194–2195` | `hidden`, `PanelBoundary`, `DOCK_TABS.find` | Dùng `dockTabs.find` để lấy nhãn. Khi bảng thời gian ẩn, `dockPanels.time` phải bằng `null`. Không chỉ dùng thuộc tính `hidden` |

### Props cụ thể cho nhánh `time`

| Prop | Giá trị truyền từ TVChartPanel |
|---|---|
| `active` | `timeActive` |
| `ticker` | `ticker` |
| `seriesTicker` | `timeSeriesTicker ?? ticker` |
| `dailyBars` | `timeDailyBars ?? bars` |
| `priceBasis` | `dataContext?.priceBasis ?? null` |
| `provenance` | `dataContext?.provenance ?? null` |
| `warnings` | `dataContext?.warnings` |
| `history` | `wyProHist.data` |
| `exchange` | `paLayer.venue ?? null` |
| `isIndex` | `TA_INDICES.some(x => x.symbol === ticker)` |
| `now` | `nowTick` |
| `replayDate` | `replayOn && replayIdxDeferred != null ? bars[replayIdxDeferred]?.date ?? "" : null` |
| `flowPressure` | `flowPressure === true` |
| Suspense fallback | `<p role="status" className="text-[11px]">Đang tải Trung tâm Thời gian…</p>` |

**Lưu ý hồi phát:** chuỗi rỗng khi chỉ số hồi phát không hợp lệ sẽ kích hoạt lỗi ngày trong hook. Không tự rơi về chế độ trực tiếp trong tình huống này.

**Lưu ý hai getter:** cách dùng ref cần bảo đảm đọc đúng giá trị cờ trước khi callback thực thi. Khi bật, đặt state về `null`. Khi tắt trở lại, đọc `controllerRef.current?.getChochBacktest()` để khôi phục giao diện cũ. Nếu cần giữ đúng hai vị trí getter duy nhất, tách phần đồng bộ CHoCH ban đầu thành effect riêng phụ thuộc cờ và dữ liệu.

## C.4. Parity và kiểm thử hồi quy

| Tệp | Đoạn cũ | Đoạn mới |
|---|---|---|
| `TA/workspace/parityManifest.ts:28,54` | `REVEAL` chỉ có `/backtest-panel\|backtest-intraday/` mở `DOCK("backtest")` | Thêm `/time-center-panel\|time-space-3d\|time-space-canvas\|time-space-table/` mở `DOCK("time")`. Giữ selector cũ |
| `TA/workspace/parityManifest.ts:65,113,158` | `PARITY_MANIFEST` chỉ có item `backtest`, `PARITY_IDS` lấy từ mảng cố định | Giữ export mặc định cho cờ tắt. Thêm `parityManifestFor(timeEnabled: boolean): readonly ParityItem[]` thay item `backtest` bằng item `time` khi bật |
| `TA/workspace/parityManifest.ts:113` | Item `backtest` kiểm `[data-testid=backtest-panel]` | Item mới có `id: "time"`, `group: "analysis"`, `feature: "Trung tâm Thời gian"`, `now: "Dock"`, `target: "Dock"`, `check: { kind: "visible", sel: "[data-testid=time-center-panel]" }` |
| `TA/workspace/parityManifest.test.ts:19–46` | Kiểm manifest cố định và ID bắt buộc `"backtest"` | Chạy cùng bộ kiểm với cả hai chế độ. Kỳ vọng đúng một ID `time` hoặc `backtest`. Kiểm tất cả selector và đường mở |
| `TA/workspace/paDockTab.test.ts:8–19` | Thứ tự cố định có `backtest` | Giữ kỳ vọng cũ cho `false`. Bổ sung `true` với `time` sau `priceaction`, kiểm alias `time ↔ backtest` và `indicators → priceaction` |
| `TA/workspace/workspace.test.ts:139–144` | Kiểm lưu dock Elliott và giới hạn chiều cao | Bổ sung vòng lưu/đọc `time`, `backtest`, `priceaction`, kiểm không tạo thay đổi khi chỉ resolve cờ. Kiểm BroadcastChannel và đổi tài khoản |
| `BT/userWorkspace.test.js:6–11` | Sanitizer kiểm whitelist hiện tại | Thêm round-trip `time`, `backtest`, `priceaction`, `indicators`, ID lạ và kiểu dữ liệu sai |
| `BT/featureFlags.test.js:8–9,18,25` | So sánh sâu toàn bộ `FEATURE_DEFAULTS`, `FEATURE_ENV`, `readFeatureFlags` | Thêm `timeCenter: false` vào các object kỳ vọng, `timeCenter: "FEATURE_TIME_CENTER"` vào mapping, thêm kiểm đầu vào bật/tắt |
| `global-quanta/backend/e2e/ta-parity.ts:11,48,321–364` | Import và lặp trực tiếp `PARITY_MANIFEST` | Chọn `parityManifestFor(...)` theo chế độ UI thực tế sau khi cờ tải xong. Dùng cùng mảng cho vòng lặp, tổng số item và báo cáo. Kiểm desktop, drawer, mobile và classic |
| `TA/ChartSignalsValidation.test.tsx` | Kiểm R6 hiện tại | Giữ nguyên trong giai đoạn còn rollback. Kiểm mới xác nhận R6 không mount khi bật Thời gian |
| `TA/flowCenter/FlowCenter.test.tsx` | Kiểm nguồn `paneVisible` và giới hạn request | Giữ nguyên. Bổ sung kiểm không mở yêu cầu flow-pressure khi chưa mở chi tiết phiên của Thời gian |

## C.5. Phạm vi giữ lại khi chuyển đổi

| Tệp | Đoạn cũ | Đoạn mới |
|---|---|---|
| `TA/BacktestPanel.tsx` | Bảng CHoCH | Giữ tệp cho cờ tắt |
| `TA/ChartSignalsValidation.tsx` | Bảng R6 | Giữ tệp cho cờ tắt |
| `src/lib/ta-command-center/AnalysisController.ts:145,248,269,278` | Cache và getter CHoCH | Giữ trong đợt chuyển đổi. Nhánh giao diện bật không đọc getter |
| `src/lib/quant-core/index.ts:126–127` | Engine tính `chochBull/Bear` | Giữ |
| `src/lib/ta-command-center/engineBaseline.test.ts:73` | Kiểm kết quả CHoCH | Giữ |
| `TA/a5Validation.test.tsx` | Kiểm `eventStudy` | Giữ |
| `TA/flowCenter/flowEvidence.ts` | Dẫn nguồn chứng cứ từ `chartSignalsReport.json` | Giữ |
| `backend/scripts/chart-signals-validate.mjs` | Công cụ kiểm định | Giữ |
| `backend/test/chartSignals.test.js` | Kiểm bộ kiểm định | Giữ |
| `backend/src/market/chartSignals/CHART-SIGNALS-prereg.md` | Đặc tả nghiên cứu | Giữ |
| `docs/ta-super-chart/SC1_SC5_WORKSPACE.md` | Sơ đồ dock cũ | Bổ sung hai chế độ theo cờ sau tích hợp |

---

# D. Kiểm chứng trước khi áp dụng

## D.1. Đã kiểm tra trong phiên tư vấn chỉ đọc

| Phép kiểm | Kết quả |
|---|---|
| Đọc `docs/thoi-gian/gpt-2-phan-a-logic.md` và bảng 3.1 của `gpt-1-giai-phap.md` | Đã đối chiếu |
| Kiểm chữ ký thật của `useTaSeries`, `useElliottHistory`, `useCorpEventsTicker`, `useKqkdCalendar`, `usePressure` | Đã đối chiếu |
| Kiểm `canvas3d.ts`, `TimingSpace3D.tsx`, `Kqkd3D.tsx` | Đã đối chiếu |
| TypeScript 5.9.3 với 12 mô-đun phần A trích xuất trong bộ nhớ, theo compiler options của repo | Không có chẩn đoán tại 12 mô-đun |
| Kiểm kiểu bản thử phần điều phối và hình học 3D trong bộ nhớ | Không có chẩn đoán tại các mô-đun thử |
| Chạy `buildTimeCenter` với 0, 1, 29 và 750 nến giả lập | Hoàn thành, không phát sinh ngoại lệ |
| Chạy 750 nến giả lập với lịch fixture | Stage D `S2`, chu kỳ D `50`, tuổi nhịp D `22` trong fixture |
| Kiểm thời gian thực thi lõi 750 nến | Khoảng 44,9 ms lần đầu, 25,2 ms và 23,9 ms ở hai lần sau trên môi trường thử |
| Chạy dựng cảnh thử qua `renderScene` thật với ngữ cảnh Canvas giả lập | Cửa sổ 252 phiên có 252 D, 50 W, 11 M, 314 điểm tương tác và 7 đa giác trong fixture |
| Kiểm tọa độ hữu hạn ở cảnh thử 1 nến và 750 nến | Đạt |
| Kiểm không có dữ liệu và lọc snapshot chưa lưu khi hồi phát bằng logic phần A | Đạt |

Các số đo trên dùng dữ liệu giả lập, chưa phải benchmark production.

**Chưa chạy toàn bộ:** `tsc`, Vitest của các tệp giao diện hoàn chỉnh, Vite production build, E2E hai chế độ cờ và kiểm trực quan trên trình duyệt. Workspace vẫn nguyên trạng theo nhiệm vụ chỉ đọc.

## D.2. Lệnh Claude chạy sau khi trích xuất và tích hợp

Từ `global-quanta/`:

```text
npx tsc --noEmit
npx vitest run src/lib/time-center
npx vitest run tests/time-center/TimeCenterPanel.test.tsx
npx vitest run src/components/MainTabs/TaVnIndex/workspace/paDockTab.test.ts
npx vitest run src/components/MainTabs/TaVnIndex/workspace/workspace.test.ts
npx vitest run src/components/MainTabs/TaVnIndex/workspace/parityManifest.test.ts
npx vitest run src/components/MainTabs/TaVnIndex/flowCenter/FlowCenter.test.tsx
npx vitest run src/components/MainTabs/TaVnIndex/ChartSignalsValidation.test.tsx
npx vitest run src/lib/ta-command-center/engineBaseline.test.ts
node --test backend/test/userWorkspace.test.js
node --test backend/test/featureFlags.test.js
node --test backend/test/chartSignals.test.js
npm run build
```

## D.3. Tiêu chí nghiệm thu

| Tình huống | Kết quả bắt buộc |
|---|---|
| Cờ tắt | Dock và nội dung cũ hoạt động như main |
| Cờ bật | Thời gian thay đúng vị trí cũ trong desktop, mobile, classic và bảng lệnh |
| Cờ bật, dock ẩn | Không mount `TimeCenterPanel`, không worker, không request riêng |
| Mở Thời gian | Không phát sinh request OHLCV, Elliott hoặc Cycle3D riêng |
| Chuỗi giá đang tải | Có trạng thái tải rõ ràng |
| Mã không có nến | Có lý do thiếu dữ liệu, không hiển thị `NaN`, không dựng giá giả |
| Đổi mã nhanh | Hủy worker cũ và không hiển thị nhầm mã |
| Đồng hồ cập nhật trong cùng phiên | Không chạy lại khối nặng chỉ vì `nowTick` đổi |
| Nến có `partialToday` | Không đưa nến đang hình thành vào phép đo nến đóng |
| Hồi phát | Không dùng sự kiện live, áp lực live hoặc giá sau ngày quan sát |
| 3D | Kéo xoay, zoom, đặt lại, bàn phím, giảm chuyển động và bảng số liệu hoạt động |
| Canvas không khả dụng | Bảng số liệu D/W/M vẫn đọc được |
| Mốc tương lai | Chỉ có sự kiện lịch, không có đường ngoại suy giá |
| Thiếu lịch doanh nghiệp | Không hiểu nhầm thiếu nguồn thành không có sự kiện |
| Thiếu năm lịch sử | Phân vị và mùa vụ tuân thủ ngưỡng mẫu phần A |
| Chỉ số | Không áp dụng mô phỏng thanh toán cổ phiếu |
| Workspace cũ | Đọc được cả `backtest`, `time`, `indicators` và `priceaction` |
| Rollback | ID `time` mở lại giao diện cũ khi cờ tắt |
| Chế độ bật | Không còn nút, tiêu đề, nội dung hoặc selector hiển thị Backtest |
| Bằng chứng nghiên cứu | Giữ nhãn **Mô tả, chưa kiểm định** và các báo cáo kiểm định độc lập |
