
import {
  useEffect,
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
import TimeCenterV2 from "./TimeCenterV2";
import { hasV2 } from "./TimeV2Shared";
import {
  useTimeCenter,
  useTimeHistory,
  type TimeCenterProps,
  type TimeCenterResult,
  type TimeHistoryState,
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
  OVERDUE: "Quá khoảng dự kiến",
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

/** dd/mm/yyyy -> yyyy-mm-dd (chỉ ngày lịch có thật); sai định dạng hoặc ngày không tồn tại -> null. */
function parseVnDate(text: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text.trim());
  if (!m) return null;
  const d = Number(m[1]), mo = Number(m[2]), y = Number(m[3]);
  const t = new Date(Date.UTC(y, mo - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
const toVnDate = (iso: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");

function SessionBlock({
  model,
  purchaseDate,
  onPurchaseDate,
  flowPressure,
  coreFix,
}: {
  model: TimeCenterModel;
  coreFix: boolean;
  purchaseDate: string;
  onPurchaseDate: (date: string) => void;
  flowPressure: boolean;
}) {
  const [profileOpen, setProfileOpen] = useState(false);
  // Ô nhập ngày kiểu Việt Nam (dd/mm/yyyy), không phụ thuộc ngôn ngữ trình duyệt; đồng bộ khi nút "Dùng phiên cuối" / "Xóa ngày" đổi ngày.
  const [dateText, setDateText] = useState(() => toVnDate(purchaseDate));
  useEffect(() => {
    setDateText(prev => (parseVnDate(prev) === purchaseDate || (purchaseDate === "" && prev !== "" && parseVnDate(prev) === null) ? prev : toVnDate(purchaseDate)));
  }, [purchaseDate]);

  const { context, session } = model;

  const settlement = useMemo(
    () => settlementTime(context, purchaseDate || null, coreFix),
    [context, purchaseDate, coreFix],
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
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="dd/mm/yyyy"
                  maxLength={10}
                  value={dateText}
                  aria-invalid={dateText !== "" && !purchaseDate}
                  onChange={event => {
                    const text = event.target.value;
                    setDateText(text);
                    const iso = parseVnDate(text);
                    onPurchaseDate(iso && (coreFix || iso <= context.today) ? iso : "");
                  }}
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
                {settlement.sellableDate && (
                  <div>
                    <dt>Bán được từ</dt>
                    <dd><Value field={settlement.sellableDate} chip /></dd>
                  </div>
                )}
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

/** T-077: nhánh v2 mới đăng ký hook lịch sử dài (Elliott D); nhánh v1 không thêm hook/yêu cầu nào. */
function ActiveTimeCenter(props: TimeCenterProps) {
  return props.v2 ? <V2ActiveTimeCenter {...props} /> : <ActiveTimeCenterBody {...props} />;
}

function V2ActiveTimeCenter(props: TimeCenterProps) {
  const long = useTimeHistory(props);

  return <ActiveTimeCenterBody {...props} long={long} />;
}

function ActiveTimeCenterBody(props: TimeCenterProps & { long?: TimeHistoryState }) {
  const [purchaseDate, setPurchaseDate] = useState("");

  const data = useTimeCenter(props, purchaseDate, props.long);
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

  // T-077: giao diện nâng cấp (cờ FEATURE_TIME_CENTER_V2). Cờ tắt: không đi vào nhánh này, DOM y như T-075.
  if (props.v2 && hasV2(model)) {
    return (
      <TimeCenterV2
        model={model}
        data={data}
        props={props}
        cycle={<CycleBlock model={model} />}
        session={
          <SessionBlock
            model={model}
            purchaseDate={purchaseDate}
            onPurchaseDate={setPurchaseDate}
            flowPressure={props.flowPressure === true}
            coreFix={props.v2 === true && props.coreFix === true}
          />
        }
        convergence={<ConvergenceBlock model={model} data={data} />}
      />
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
        coreFix={props.v2 === true && props.coreFix === true}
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
