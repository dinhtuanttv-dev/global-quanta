
import {
  useMemo,
  useState,
  type KeyboardEvent,
} from "react";

import type {
  Interval,
  SeasonBucket,
  SeasonObservation,
} from "../../../../lib/time-center";

import {
  NumField,
  SmallTable,
  dateVi,
  num,
  pct,
  type V2Model,
} from "./TimeV2Shared";

import { SIGNIFICANCE } from "./seasonLabels";
import SeasonLedgerView from "./SeasonLedgerView";

export interface MonthMatrix {
  years: number[];
  rows: (number | null)[][];
  maxAbs: number;
}

export function monthMatrix(
  observations: readonly SeasonObservation[],
): MonthMatrix {
  const map = new Map<number, (number | null)[]>();
  let maxAbs = 0;

  for (const item of observations) {
    if (
      !Number.isInteger(item.block) ||
      !Number.isInteger(item.g) ||
      item.g < 0 ||
      item.g >= 12 ||
      !Number.isFinite(item.x)
    ) continue;

    let row = map.get(item.block);

    if (!row) {
      row = Array<number | null>(12).fill(null);
      map.set(item.block, row);
    }

    row[item.g] = item.x;
    maxAbs = Math.max(maxAbs, Math.abs(item.x));
  }

  const years = [...map.keys()].sort((a, b) => a - b);

  return {
    years,
    rows: years.map(year => map.get(year)!),
    maxAbs: Math.max(maxAbs, 0.0001),
  };
}

function intervalText(interval?: Interval | null) {
  return interval
    ? `${pct(interval[0])} đến ${pct(interval[1])}`
    : "—";
}

function ErrorBar({
  interval,
  center,
  maxAbs,
  label,
}: {
  interval: Interval | null | undefined;
  center: number | null | undefined;
  maxAbs: number;
  label: string;
}) {
  if (!interval || center == null) {
    return <span className="tc-muted">—</span>;
  }

  const x = (value: number) =>
    68 + 60 * Math.max(-1, Math.min(1, value / maxAbs));

  const left = x(interval[0]);
  const right = x(interval[1]);

  return (
    <div className="tv2-errorbar">
      <svg
        viewBox="0 0 136 22"
        role="img"
        aria-label={`${label}. ${intervalText(interval)}`}
      >
        <line x1={8} x2={128} y1={11} y2={11} className="tv2-guide" />
        <line x1={68} x2={68} y1={2} y2={20} className="tv2-zero" />

        <line
          x1={left}
          x2={right}
          y1={11}
          y2={11}
          className="tv2-ci-line"
        />

        {[left, right].map((value, index) => (
          <line
            key={index}
            x1={value}
            x2={value}
            y1={6}
            y2={16}
            className="tv2-ci-line"
          />
        ))}

        <circle cx={x(center)} cy={11} r={3} className="tv2-ci-dot" />
      </svg>

      <span>{intervalText(interval)}</span>
    </div>
  );
}

function inferenceScale(buckets: readonly SeasonBucket[]): number {
  let maximum = 0.001;

  for (const bucket of buckets) {
    for (const interval of [
      bucket.inference?.medianCI95.value,
      bucket.inference?.effectCI95.value,
    ]) {
      if (!interval) continue;

      maximum = Math.max(
        maximum,
        Math.abs(interval[0]),
        Math.abs(interval[1]),
      );
    }
  }

  return maximum;
}

function SignificanceBadge({ bucket }: { bucket: SeasonBucket }) {
  const significance = bucket.significance ?? "chua-du-mau";

  return (
    <span
      className="tv2-significance"
      data-significance={significance}
      title={bucket.inference?.q.reason}
    >
      {SIGNIFICANCE[significance]}
    </span>
  );
}

function MonthCard({
  bucket,
  scale,
  current,
}: {
  bucket: SeasonBucket;
  scale: number;
  current: boolean;
}) {
  const d = bucket.distribution;
  const inference = bucket.inference;
  const n = bucket.n.value ?? 0;

  return (
    <article
      className="tv2-card tv2-month"
      data-current-month={current || undefined}
    >
      <header className="tv2-card-head">
        <h4>{bucket.label}</h4>
        <span className="tv2-count">n={n}</span>
      </header>

      <strong className="tv2-month-value">
        <NumField field={d.median} format={pct} />
      </strong>

      <small>Trung vị lợi suất tháng</small>

      {n >= 10 ? (
        <>
          <div className="tv2-meta">
            <span>Min {pct(d.min.value)}</span>
            <span>Max {pct(d.max.value)}</span>
          </div>

          <div>
            <small>KTC 95% trung vị</small>

            <ErrorBar
              interval={inference?.medianCI95.value}
              center={d.median.value}
              maxAbs={scale}
              label={`${bucket.label}, KTC trung vị`}
            />
          </div>
        </>
      ) : (
        <p className="tv2-missing">
          Cần thêm {10 - n} mẫu để hiện trung vị và min/max.
        </p>
      )}

      {n >= 20 ? (
        <div className="tv2-month-detail">
          <span>
            P25–P75 {pct(d.p25.value)} – {pct(d.p75.value)}
          </span>

          <span>Dương {pct(bucket.positiveShare.value)}</span>

          <span>
            Wilson 90% {intervalText(inference?.wilson90.value)}
          </span>
        </div>
      ) : (
        <p className="tv2-missing">
          Cần thêm {20 - n} mẫu để hiện phân vị và tỷ lệ dương.
        </p>
      )}

      <div>
        <small>Chênh lệch trung vị và KTC 95%</small>

        <ErrorBar
          interval={inference?.effectCI95.value}
          center={inference?.effect.value}
          maxAbs={scale}
          label={`${bucket.label}, KTC chênh lệch`}
        />
      </div>

      <div className="tv2-meta">
        <span>p {num(inference?.p.value, 4)}</span>
        <span>q (BH) {num(inference?.q.value, 4)}</span>
      </div>

      <SignificanceBadge bucket={bucket} />
    </article>
  );
}

function WeekdayTable({
  buckets,
}: {
  buckets: readonly SeasonBucket[];
}) {
  const scale = inferenceScale(buckets);

  return (
    <SmallTable
      caption="Lợi suất theo thứ trong tuần"
      headings={[
        "Thứ",
        "n",
        "Trung bình",
        "Trung vị",
        "Min",
        "Max",
        "P25",
        "P75",
        "Dương",
        "Wilson 90%",
        "KTC 95% trung vị",
        "Chênh lệch",
        "KTC 95% chênh lệch",
        "p",
        "q (BH)",
        "Đánh giá",
      ]}
    >
      {buckets.map(bucket => {
        const d = bucket.distribution;
        const inference = bucket.inference;
        const n = bucket.n.value ?? 0;

        return (
          <tr key={bucket.key}>
            <th scope="row">{bucket.label}</th>
            <td>{n}</td>
            <td><NumField field={bucket.mean} format={pct} /></td>
            <td><NumField field={d.median} format={pct} /></td>
            <td>{n >= 10 ? pct(d.min.value) : "—"}</td>
            <td>{n >= 10 ? pct(d.max.value) : "—"}</td>
            <td>{pct(d.p25.value)}</td>
            <td>{pct(d.p75.value)}</td>
            <td>{pct(bucket.positiveShare.value)}</td>
            <td>{intervalText(inference?.wilson90.value)}</td>

            <td>
              <ErrorBar
                interval={inference?.medianCI95.value}
                center={d.median.value}
                maxAbs={scale}
                label={`${bucket.label}, KTC trung vị`}
              />
            </td>

            <td>{pct(inference?.effect.value)}</td>

            <td>
              <ErrorBar
                interval={inference?.effectCI95.value}
                center={inference?.effect.value}
                maxAbs={scale}
                label={`${bucket.label}, KTC chênh lệch`}
              />
            </td>

            <td>{num(inference?.p.value, 4)}</td>
            <td title={inference?.q.reason}>{num(inference?.q.value, 4)}</td>
            <td><SignificanceBadge bucket={bucket} /></td>
          </tr>
        );
      })}
    </SmallTable>
  );
}

export function MonthNumberTable({
  matrix,
  caption = "Lợi suất tháng theo năm",
}: {
  matrix: MonthMatrix;
  caption?: string;
}) {
  return (
    <SmallTable
      caption={caption}
      headings={[
        "Năm",
        ...Array.from({ length: 12 }, (_, i) => `T${i + 1}`),
      ]}
      testId="time-v2-month-table"
    >
      {matrix.years.map((year, row) => (
        <tr key={year}>
          <th scope="row">{year}</th>

          {matrix.rows[row].map((value, column) => (
            <td key={column}>
              {pct(value, 2)}
            </td>
          ))}
        </tr>
      ))}
    </SmallTable>
  );
}

export function MonthHeatmap({
  observations,
}: {
  observations: readonly SeasonObservation[];
}) {
  const matrix = useMemo(
    () => monthMatrix(observations),
    [observations],
  );

  const [selected, setSelected] = useState({ row: 0, column: 0 });

  if (!matrix.years.length) {
    return (
      <p className="tc-empty">
        Chưa có hai tháng liên tiếp đạt điều kiện tính lợi suất.
      </p>
    );
  }

  const row = Math.min(selected.row, matrix.rows.length - 1);
  const column = selected.column;

  const cellWidth = 48;
  const cellHeight = 25;
  const left = 56;
  const top = 28;

  const describe = (r: number, c: number) => {
    const value = matrix.rows[r][c];

    return `Tháng ${c + 1}/${matrix.years[r]} · ${
      value === null ? "Không có quan sát hợp lệ" : pct(value, 2)
    }`;
  };

  const move = (event: KeyboardEvent<SVGSVGElement>) => {
    let r = row;
    let c = column;

    switch (event.key) {
      case "ArrowLeft":
        c--;
        break;

      case "ArrowRight":
        c++;
        break;

      case "ArrowUp":
        r--;
        break;

      case "ArrowDown":
        r++;
        break;

      case "Home":
        c = 0;
        break;

      case "End":
        c = 11;
        break;

      default:
        return;
    }

    event.preventDefault();

    setSelected({
      row: Math.max(0, Math.min(matrix.rows.length - 1, r)),
      column: Math.max(0, Math.min(11, c)),
    });
  };

  return (
    <figure className="tv2-heatmap">
      <figcaption>
        <strong>Lợi suất tháng × năm</strong>
        {" · "}Mỗi ô là một tháng đã hoàn tất.
      </figcaption>

      <div className="tv2-heat-scroll">
        <svg
          width={left + 12 * cellWidth + 8}
          height={top + matrix.years.length * cellHeight + 8}
          tabIndex={0}
          role="group"
          aria-label="Bản đồ lợi suất. Dùng bốn phím mũi tên để đọc từng ô."
          onKeyDown={move}
          data-testid="time-v2-heatmap"
        >
          {Array.from({ length: 12 }, (_, c) => (
            <text
              key={c}
              x={left + (c + 0.5) * cellWidth}
              y={17}
              textAnchor="middle"
            >
              T{c + 1}
            </text>
          ))}

          {matrix.years.map((year, r) => (
            <g key={year}>
              <text
                x={left - 8}
                y={top + r * cellHeight + 17}
                textAnchor="end"
              >
                {year}
              </text>

              {matrix.rows[r].map((value, c) => {
                const intensity = value === null
                  ? 0
                  : Math.min(1, Math.abs(value) / matrix.maxAbs);

                const active = row === r && column === c;

                const x = left + c * cellWidth;
                const y = top + r * cellHeight;

                return (
                  <g
                    key={c}
                    onMouseEnter={() => setSelected({ row: r, column: c })}
                    onClick={() => setSelected({ row: r, column: c })}
                  >
                    <title>{describe(r, c)}</title>

                    <rect
                      x={x + 1}
                      y={y + 1}
                      width={cellWidth - 2}
                      height={cellHeight - 2}
                      rx={3}
                      className={
                        value === null
                          ? "tv2-cell-missing"
                          : "tv2-cell"
                      }
                      fillOpacity={value === null ? 1 : 0.08 + intensity * 0.66}
                      stroke={active ? "var(--q-text)" : "none"}
                      strokeWidth={active ? 1.5 : 0}
                    />

                    <text
                      x={x + cellWidth / 2}
                      y={y + 17}
                      textAnchor="middle"
                      className="tv2-cell-text"
                    >
                      {value === null
                        ? "—"
                        : `${value > 0 ? "+" : ""}${num(value * 100, 1)}`}
                    </text>
                  </g>
                );
              })}
            </g>
          ))}
        </svg>
      </div>

      <output className="tv2-readout" aria-live="polite">
        {describe(row, column)}
      </output>

      <p className="tc-muted">
        Đơn vị %. Độ đậm biểu thị độ lớn tuyệt đối trên thang đối xứng
        từ −{pct(matrix.maxAbs)} đến +{pct(matrix.maxAbs)}.
        Dấu cộng và trừ biểu thị hướng. Dấu — biểu thị thiếu dữ liệu.
      </p>

      <details className="tc-details">
        <summary>Bảng số liệu tháng × năm</summary>
        <MonthNumberTable matrix={matrix} />
      </details>
    </figure>
  );
}

export default function SeasonV2({ model }: { model: V2Model }) {
  const { season, longHistory } = model.v2;

  const scale = inferenceScale(season.months);
  const month = Number(model.context.today.slice(5, 7));

  return (
    <section
      className="tc-section"
      data-testid="time-block-e"
      aria-label="E. Mùa vụ"
    >
      <header className="tv2-heading">
        <span className="tc-letter" aria-hidden="true">E</span>

        <div>
          <h3>Mùa vụ</h3>

          <p className="tc-muted">
            {season.completedMonths.value ?? 0} lợi suất tháng hoàn tất
            {" · "}{season.eligibleDailyReturns.value ?? 0} lợi suất ngày
            {" · "}Loại tháng {season.excludedMTD.value ?? "—"}
          </p>
        </div>
      </header>

      {model.v2.seasonLedger && (
        <>
          <SeasonLedgerView
            ledger={model.v2.seasonLedger}
            months={season.months}
          />
          <h4>Từng tháng dương lịch</h4>
        </>
      )}

      <div className="tv2-method">
        <strong>Khoảng tin cậy chứa 0 = chưa có ý nghĩa thống kê</strong>

        <p>
          Đọc quy tắc này với KTC 95% của chênh lệch trung vị so với
          toàn mẫu cùng kỳ đo. Wilson 90% mô tả tỷ lệ quan sát dương.
        </p>

        <p>
          BH điều chỉnh riêng họ 12 tháng và họ 5 thứ.
          Huy hiệu gợi ý cần q ≤ 0,10 và KTC chênh lệch nằm về một phía
          của 0. Đây là thống kê mô tả lịch sử.
        </p>

        <p>
          Các thanh lỗi trong cùng nhóm dùng chung thang đo.
          Vạch giữa là 0. Chấm tròn biểu thị ước lượng trung tâm.
        </p>
      </div>

      {season.inferenceMode !== "worker" && (
        <p className="tc-warning">
          Chưa chạy lấy mẫu trong worker. KTC bootstrap, p và q có thể để trống.
        </p>
      )}

      {season.excludedIncompleteMonths > 0 && (
        <p className="tc-warning">
          Đã loại {season.excludedIncompleteMonths} lợi suất do thiếu
          phiên cuối kỳ ở một trong hai đầu tháng.
          SEAS ghi nhận {season.seasCompletedMonths} quan sát trước bước này.
        </p>
      )}

      <div className="tv2-grid tv2-month-grid">
        {season.months.map(bucket => (
          <MonthCard
            key={bucket.key}
            bucket={bucket}
            scale={scale}
            current={bucket.key === month}
          />
        ))}
      </div>

      <WeekdayTable buckets={season.weekdays} />

      {longHistory.used ? (
        <MonthHeatmap observations={season.observations} />
      ) : (
        <p className="tv2-missing">
          Bản đồ tháng × năm sẽ hiện khi chuỗi D dài vượt bước đối chiếu
          cơ sở giá và ngày cuối.
        </p>
      )}

      {season.monthEndWarnings.length > 0 && (
        <details className="tc-details">
          <summary>
            Kiểm tra phiên cuối tháng · {season.monthEndWarnings.length} mốc
          </summary>

          <SmallTable
            caption="Các tháng thiếu phiên cuối kỳ"
            headings={[
              "Tháng",
              "Quan sát cuối",
              "Phiên dự kiến",
              "Thiếu",
              "Lịch",
            ]}
          >
            {season.monthEndWarnings.map(item => (
              <tr key={item.month}>
                <th scope="row">{item.month}</th>
                <td>{dateVi(item.observed)}</td>
                <td>{dateVi(item.expected)}</td>
                <td>{item.missingSessions}</td>
                <td>{item.verified ? "Gateway" : "Ước tính"}</td>
              </tr>
            ))}
          </SmallTable>
        </details>
      )}
    </section>
  );
}
