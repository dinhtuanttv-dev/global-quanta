
import { useMemo } from "react";

import type {
  BenchmarkResult,
  DrawdownTime,
} from "../../../../lib/time-center";

import { DurationHistogram } from "./DurationCharts";

import {
  EmptyRow,
  NumField,
  SmallTable,
  Stat,
  dateVi,
  num,
  pct,
  type V2Model,
} from "./TimeV2Shared";

function CorrelationChart({
  benchmark,
}: {
  benchmark: BenchmarkResult;
}) {
  const points = benchmark.rolling60;
  const visible = points.slice(-180);

  if (!visible.length) {
    return (
      <p className="tv2-missing">
        {benchmark.correlation60.reason}
      </p>
    );
  }

  const x = (i: number) =>
    34 + 298 * i / Math.max(1, visible.length - 1);

  const y = (value: number) =>
    64 - Math.max(-1, Math.min(1, value)) * 48;

  return (
    <figure className="tv2-correlation">
      <figcaption>Tương quan trượt · 60 phiên</figcaption>

      <svg
        viewBox="0 0 360 144"
        role="img"
        aria-label={
          `Tương quan 60 phiên từ ${visible[0].date} ` +
          `đến ${visible[visible.length - 1].date}. ` +
          `Giá trị cuối ${num(benchmark.correlation60.value, 3)}.`
        }
      >
        {[-1, 0, 1].map(value => (
          <g key={value}>
            <line
              x1={34}
              x2={332}
              y1={y(value)}
              y2={y(value)}
              className={value === 0 ? "tv2-zero" : "tv2-guide"}
            />

            <text x={25} y={y(value) + 4} textAnchor="end">
              {value}
            </text>
          </g>
        ))}

        <polyline
          points={visible.map((point, i) =>
            `${x(i)},${y(point.value)}`,
          ).join(" ")}
          className="tv2-correlation-line"
          fill="none"
          strokeWidth={2}
        />

        <circle
          cx={x(visible.length - 1)}
          cy={y(visible[visible.length - 1].value)}
          r={3}
          className="tv2-current-point"
        />

        <text x={34} y={134}>{dateVi(visible[0].date)}</text>

        <text x={332} y={134} textAnchor="end">
          {dateVi(visible[visible.length - 1].date)}
        </text>
      </svg>

      <details className="tc-details">
        <summary>Bảng tương quan trượt</summary>

        <SmallTable
          caption="Tương quan 60 phiên theo ngày"
          headings={["Ngày", "Tương quan"]}
        >
          {[...points].reverse().map(point => (
            <tr key={point.date}>
              <th scope="row">{dateVi(point.date)}</th>
              <td>{num(point.value, 4)}</td>
            </tr>
          ))}
        </SmallTable>
      </details>
    </figure>
  );
}

function BenchmarkCard({ model }: { model: V2Model }) {
  const benchmark = model.v2.benchmark;

  return (
    <article className="tv2-card" data-testid="time-v2-benchmark">
      <h4>So với VN-Index</h4>

      {!benchmark ? (
        <p className="tc-empty">
          {model.context.isIndex
            ? "Chế độ chỉ số chưa có chuỗi đối chiếu riêng."
            : model.context.replay
              ? "Chưa có bản lưu VN-Index đúng thời điểm hồi phát."
              : "Chưa nhận được chuỗi ngày VN-Index từ biểu đồ."}
        </p>
      ) : (
        <>
          <p className="tc-muted">
            {benchmark.commonDates} ngày chung
            {" · "}Đến {dateVi(benchmark.through)}
          </p>

          <div className="tv2-grid tv2-comparison">
            <Stat
              label={model.context.ticker}
              value={benchmark.stock.stage.value ?? "—"}
              note={
                <NumField field={benchmark.stock.age} suffix=" phiên" />
              }
            />

            <Stat
              label="VN-Index"
              value={benchmark.index.stage.value ?? "—"}
              note={
                <NumField field={benchmark.index.age} suffix=" phiên" />
              }
            />
          </div>

          <div className="tv2-source-line">
            <strong>Tương quan 60 phiên</strong>

            <NumField
              field={benchmark.correlation60}
              format={value => num(value, 3)}
            />
          </div>

          <CorrelationChart benchmark={benchmark} />

          {benchmark.phaseDifferenceDeg.value !== null ? (
            <div className="tv2-method">
              <strong>
                Lệch pha chu kỳ{" "}
                <NumField field={benchmark.phaseDifferenceDeg} suffix="°" />
              </strong>

              <p>
                Chu kỳ mã {num(benchmark.stockPeriod.value)} phiên
                {" · "}VN-Index {num(benchmark.indexPeriod.value)} phiên.
              </p>

              <p>{benchmark.phaseDifferenceDeg.reason}</p>
            </div>
          ) : (
            <p className="tv2-missing">
              Pha chu kỳ · {benchmark.phaseDifferenceDeg.reason}
            </p>
          )}

          {benchmark.warnings.map(warning => (
            <p key={warning} className="tc-warning">{warning}</p>
          ))}
        </>
      )}
    </article>
  );
}

function DrawdownCard({ drawdown }: { drawdown: DrawdownTime }) {
  const values = useMemo(
    () => drawdown.completed.map(item => item.underwaterSessions),
    [drawdown.completed],
  );

  const current = drawdown.current;

  return (
    <article className="tv2-card" data-testid="time-v2-drawdown">
      <h4>Thời lượng dưới đỉnh</h4>

      <p className="tc-muted">{drawdown.label} · Chuỗi TA gần đây</p>

      <div className="tv2-grid tv2-comparison">
        <Stat
          label="Đợt hiện tại"
          value={
            <NumField field={drawdown.currentUnderwater} suffix=" phiên" />
          }
          note={current
            ? `Đỉnh ${dateVi(current.peakDate)}`
            : "Chưa có đợt đang chạy"}
        />

        <Stat
          label="So với đỉnh"
          value={<NumField field={drawdown.currentDepth} format={pct} />}
          note={current
            ? `Sâu nhất ${pct(current.depth)}`
            : "Theo giá đóng cửa"}
        />
      </div>

      <DurationHistogram
        values={values}
        current={current?.underwaterSessions ?? null}
        distribution={drawdown.underwaterHistory}
        label="Số phiên dưới đỉnh của các đợt đã hoàn tất"
        unit="phiên"
      />

      <p>
        Trung vị từ đỉnh đến phục hồi{" "}
        <NumField field={drawdown.recoveryHistory.median} suffix=" phiên" />
        {" · "}n={drawdown.n}
      </p>

      {current && (
        <p className="tc-muted">
          Đợt hiện tại chưa phục hồi và được loại khỏi mẫu lịch sử.
        </p>
      )}

      <SmallTable
        caption="Các đợt dưới đỉnh đã hoàn tất"
        headings={["Đỉnh", "Đáy", "Phục hồi", "Dưới đỉnh", "Độ sâu"]}
      >
        {[...drawdown.completed].reverse().map(item => (
          <tr key={`${item.peakDate}-${item.recoveryDate}`}>
            <th scope="row">{dateVi(item.peakDate)}</th>
            <td>{dateVi(item.troughDate)}</td>
            <td>{dateVi(item.recoveryDate)}</td>
            <td>{item.underwaterSessions} phiên</td>
            <td>{pct(item.depth)}</td>
          </tr>
        ))}

        {!drawdown.completed.length && (
          <EmptyRow columns={5}>
            Chưa có đợt phục hồi hoàn tất.
          </EmptyRow>
        )}
      </SmallTable>

      <p className="tc-muted">{drawdown.reason}</p>
    </article>
  );
}

export default function MarketTimeBlock({ model }: { model: V2Model }) {
  return (
    <div className="tv2-grid tv2-market">
      <BenchmarkCard model={model} />
      <DrawdownCard drawdown={model.v2.drawdown} />
    </div>
  );
}
