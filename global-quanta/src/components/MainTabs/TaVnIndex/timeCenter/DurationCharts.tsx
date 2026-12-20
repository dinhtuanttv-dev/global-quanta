
import { useMemo, useState } from "react";

import {
  frameUnit,
  type Distribution,
} from "../../../../lib/time-center";

import TimeSpace3D from "./TimeSpace3D";

import {
  EmptyRow,
  MissingSample,
  NumField,
  SmallTable,
  Stat,
  dateVi,
  num,
  rank,
  type V2Model,
} from "./TimeV2Shared";

interface Bin {
  from: number;
  to: number;
  count: number;
}

export function histogramBins(
  values: readonly number[],
  current: number | null,
): Bin[] {
  const clean = values.filter(value =>
    Number.isFinite(value) && value >= 0,
  );

  if (!clean.length) return [];

  const max = Math.max(1, current ?? 0, ...clean);
  const width = Math.max(1, Math.ceil((max + 1) / 12));

  const bins = Array.from(
    { length: Math.ceil((max + 1) / width) },
    (_, i) => ({
      from: i * width,
      to: (i + 1) * width - 1,
      count: 0,
    }),
  );

  for (const value of clean) {
    const index = Math.min(bins.length - 1, Math.floor(value / width));

    bins[index].count++;
  }

  return bins;
}

export function DurationHistogram({
  values,
  current,
  distribution,
  label,
  unit,
}: {
  values: readonly number[];
  current: number | null;
  distribution: Distribution;
  label: string;
  unit: string;
}) {
  const bins = useMemo(
    () => histogramBins(values, current),
    [values, current],
  );

  const n = distribution.n.value ?? 0;

  if (!bins.length || n < 10) {
    return (
      <div className="tv2-chart-empty">
        <strong>{label}</strong>

        <MissingSample
          n={n}
          minimum={10}
          purpose="mô tả phân bố"
        />
      </div>
    );
  }

  const maxCount = Math.max(1, ...bins.map(bin => bin.count));
  const upper = bins[bins.length - 1].to + 1;

  const left = 30;
  const width = 304;
  const floor = 108;
  const top = 22;

  const x = (value: number) => left + width * value / upper;

  const p25 = distribution.p25.value;
  const p75 = distribution.p75.value;
  const median = distribution.median.value;

  const summary = bins.map(bin =>
    `${bin.from}–${bin.to} ${unit}, ${bin.count} mẫu`,
  ).join(". ");

  return (
    <figure className="tv2-histogram">
      <figcaption>
        <strong>{label}</strong>
        <span>n={n}</span>
      </figcaption>

      <svg
        viewBox="0 0 360 144"
        role="img"
        aria-label={`${label}. ${summary}. Hiện tại ${num(current)} ${unit}.`}
      >
        {p25 !== null && p75 !== null && (
          <rect
            x={x(p25)}
            y={top}
            width={Math.max(1, x(p75) - x(p25))}
            height={floor - top}
            className="tv2-band"
          />
        )}

        {[0, 0.5, 1].map(fraction => {
          const y = floor - fraction * (floor - top);

          return (
            <g key={fraction}>
              <line
                className="tv2-guide"
                x1={left}
                x2={left + width}
                y1={y}
                y2={y}
              />

              <text x={left - 5} y={y + 4} textAnchor="end">
                {num(maxCount * fraction, 0)}
              </text>
            </g>
          );
        })}

        {bins.map(bin => {
          const height = (floor - top) * bin.count / maxCount;

          return (
            <rect
              key={bin.from}
              x={x(bin.from) + 1}
              y={floor - height}
              width={Math.max(1, x(bin.to + 1) - x(bin.from) - 2)}
              height={height}
              rx={2}
              className="tv2-bar"
            >
              <title>
                {bin.from}–{bin.to} {unit} · {bin.count} mẫu
              </title>
            </rect>
          );
        })}

        {median !== null && (
          <line
            className="tv2-median"
            x1={x(median)}
            x2={x(median)}
            y1={top}
            y2={floor}
          />
        )}

        {current !== null && (
          <g>
            <line
              className="tv2-current"
              x1={x(current)}
              x2={x(current)}
              y1={top - 3}
              y2={floor}
            />

            <circle
              className="tv2-current-point"
              cx={x(current)}
              cy={top - 3}
              r={3}
            />

            <text
              x={Math.min(308, Math.max(52, x(current)))}
              y={13}
              textAnchor="middle"
            >
              {num(current)}
            </text>
          </g>
        )}

        <text x={left} y={126}>0</text>

        <text x={left + width / 2} y={126} textAnchor="middle">
          {num(upper / 2, 0)}
        </text>

        <text x={left + width} y={126} textAnchor="end">
          {num(upper, 0)}
        </text>

        <text x={left + width / 2} y={141} textAnchor="middle">
          {unit}
        </text>
      </svg>

      <div className="tv2-legend">
        <span><i className="tv2-key-current" />Hiện tại {num(current)}</span>
        <span><i className="tv2-key-median" />Trung vị {num(median)}</span>

        {p25 !== null && p75 !== null && (
          <span>
            <i className="tv2-key-band" />
            P25–P75 {num(p25)}–{num(p75)}
          </span>
        )}
      </div>

      <MissingSample n={n} minimum={20} purpose="hiện phân vị" />

      <details className="tc-details">
        <summary>Bảng tần số</summary>

        <SmallTable
          caption={`Tần số · ${label}`}
          headings={["Từ", "Đến", "Số mẫu"]}
        >
          {bins.map(bin => (
            <tr key={bin.from}>
              <th scope="row">{bin.from}</th>
              <td>{bin.to}</td>
              <td>{bin.count}</td>
            </tr>
          ))}
        </SmallTable>
      </details>
    </figure>
  );
}

const SWINGS = [
  ["D", "minor", "D · nhỏ"],
  ["D", "major", "D · lớn"],
  ["W", "minor", "W · nhỏ"],
  ["W", "major", "W · lớn"],
] as const;

export function StructureV2({ model }: { model: V2Model }) {
  const { structure, v2 } = model;
  const units = v2.units;

  const [selection, setSelection] = useState(0);

  const [frame, size, label] = SWINGS[selection];
  const reference = v2.swings[frame][size];
  const selected = structure[frame][size];

  const history = useMemo(
    () => [...reference.completed].reverse(),
    [reference.completed],
  );

  return (
    <section
      className="tc-section"
      data-testid="time-block-b"
      aria-label="B. Cấu trúc thời gian"
    >
      <header className="tv2-heading">
        <span className="tc-letter" aria-hidden="true">B</span>

        <div>
          <h3>Nhịp và thời gian xác nhận</h3>
          <p className="tc-muted">
            Cực trị, thời điểm xác nhận và thời lượng được ghi riêng.
          </p>
        </div>
      </header>

      <div className="tv2-grid tv2-stats">
        <Stat label="Tuổi nhịp nhỏ D" value={<NumField field={units.candles} suffix=" nến" />} />

        <Stat
          label="Thời gian thị trường"
          value={<NumField field={units.marketSessions} suffix=" phiên" />}
          note={`Thiếu ${num(units.missingSessions.value)} phiên`}
        />

        <Stat
          label="Thời gian lịch"
          value={<NumField field={units.calendarDays} suffix=" ngày" />}
        />

        <Stat
          label="Độ trễ xác nhận"
          value={<NumField field={units.confirmationLag} suffix=" phiên" />}
          note={`Đã biết ${num(units.confirmedAgo.value)} phiên`}
        />
      </div>

      <SmallTable
        caption="Nhịp hiện tại và phân bố nhịp cùng hướng, cùng cấp"
        headings={[
          "Khung",
          "Hướng",
          "Cực trị",
          "Xác nhận",
          "Tuổi",
          "Đã biết",
          "Trễ",
          "Nhịp trước",
          "Tỷ lệ",
          "n",
          "Min",
          "P25",
          "Trung vị",
          "P75",
          "Max",
          "Phân vị",
        ]}
      >
        {SWINGS.map(([tf, level, name]) => {
          const swing = structure[tf][level];
          const d = swing.history;
          const ref = v2.swings[tf][level];

          return (
            <tr key={name}>
              <th scope="row">{name}</th>

              <td>
                {swing.direction.value === "UP"
                  ? "Tăng"
                  : swing.direction.value === "DOWN" ? "Giảm" : "—"}
              </td>

              <td>{dateVi(swing.pivotDate.value)}</td>
              <td>{dateVi(swing.confirmedDate.value)}</td>

              <td><NumField field={swing.age} /></td>
              <td><NumField field={swing.knownAge} /></td>
              <td><NumField field={ref.currentLag} /></td>
              <td><NumField field={swing.previousDuration} /></td>
              <td><NumField field={swing.durationRatio} suffix="×" /></td>
              <td><NumField field={d.n} /></td>
              <td><NumField field={d.min} /></td>
              <td><NumField field={d.p25} /></td>
              <td><NumField field={d.median} /></td>
              <td><NumField field={d.p75} /></td>
              <td><NumField field={d.max} /></td>
              <td><NumField field={d.percentile} format={rank} /></td>
            </tr>
          );
        })}
      </SmallTable>

      <p className="tc-muted">
        D và W đo bằng khoảng nến của từng khung. Phân vị mô tả vị trí
        tuổi hiện tại giữa các nhịp đã hoàn tất của chính mã.
      </p>

      <div className="tv2-grid">
        {SWINGS.map(([tf, level, name]) => {
          const swing = structure[tf][level];
          const ref = v2.swings[tf][level];

          return (
            <div className="tv2-card" key={name}>
              <DurationHistogram
                values={ref.durations}
                current={swing.age.value}
                distribution={swing.history}
                label={`Độ dài nhịp ${name}`}
                unit={`nến ${tf}`}
              />

              <p className="tc-muted">
                Trung vị trễ xác nhận{" "}
                <NumField field={ref.lagHistory.median} suffix={` nến ${tf}`} />
                {" · "}n={ref.confirmationLags.length}
              </p>
            </div>
          );
        })}
      </div>

      <div className="tv2-toolbar">
        <h4>Nhịp đã hoàn tất</h4>

        <div role="group" aria-label="Chọn cấp nhịp" className="tv2-controls">
          {SWINGS.map(([, , name], index) => (
            <button
              key={name}
              type="button"
              aria-pressed={selection === index}
              onClick={() => setSelection(index)}
            >
              {name}
            </button>
          ))}
        </div>
      </div>

      <SmallTable
        caption={`Lịch sử nhịp ${label}`}
        headings={["Hướng", "Từ", "Đến", "Ngày biết", "Độ dài"]}
      >
        {history.map((leg, index) => (
          <tr key={`${leg.from}-${leg.to}-${index}`}>
            <th scope="row">{leg.direction === "UP" ? "Tăng" : "Giảm"}</th>
            <td>{dateVi(leg.from)}</td>
            <td>{dateVi(leg.to)}</td>
            <td>{dateVi(leg.knownAt)}</td>
            <td>{leg.duration} nến {frame}</td>
          </tr>
        ))}

        {!history.length && (
          <EmptyRow columns={5}>
            Chưa có nhịp hoàn tất được xác nhận ở cấp này.
          </EmptyRow>
        )}
      </SmallTable>

      <p className="tc-muted">
        Bảng liệt kê mọi hướng. Phân bố chỉ dùng các nhịp cùng hướng
        đã vượt bộ lọc thời điểm xác nhận.
        {" "}Mẫu tham chiếu n={selected.history.n.value ?? 0}.
      </p>

      <SmallTable
        caption="Xu hướng Dow và thời gian tích lũy nền"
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
        {(["D", "W"] as const).map(tf => {
          const { base, dow } = structure[tf];

          return (
            <tr key={tf}>
              <th scope="row">{tf}</th>
              <td>{dow.label.value ?? "—"}</td>
              <td>{dateVi(dow.since.value)}</td>
              <td><NumField field={dow.age} /></td>
              <td>{base.pattern.value ?? "—"}</td>
              <td>{dateVi(base.start.value)}</td>
              <td>{dateVi(base.end.value)}</td>
              <td><NumField field={base.bars} /></td>
              <td><NumField field={base.calendarWeeks} /></td>

              <td>
                {base.ongoing.value === null
                  ? "—"
                  : base.ongoing.value ? "Có" : "Không"}
              </td>

              <td>{base.breakout.value ?? "—"}</td>
            </tr>
          );
        })}
      </SmallTable>

      <TimeSpace3D model={model} />
    </section>
  );
}

export function StageV2({ model }: { model: V2Model }) {
  const { stage, v2 } = model;

  const methods = [
    ["MTF3-D", stage.D],
    ["MTF3-W", stage.W],
    ["MTF3-M", stage.M],
    ["Weinstein W30", stage.W30],
  ] as const;

  const rows = methods.flatMap(([method, reading]) =>
    (reading.segments.value ?? []).map(segment => ({
      method,
      reading,
      segment,
    })),
  ).sort((a, b) =>
    b.segment.from.localeCompare(a.segment.from) ||
    a.method.localeCompare(b.method),
  );

  const weeks = stage.W.availableBars.value ?? 0;
  const months = stage.M.availableBars.value ?? 0;

  return (
    <section
      className="tc-section"
      data-testid="time-block-c"
      aria-label="C. Giai đoạn thị trường"
    >
      <header className="tv2-heading">
        <span className="tc-letter" aria-hidden="true">C</span>
        <h3>Giai đoạn thị trường</h3>
      </header>

      <div className="tv2-source-line">
        <strong>Khung lớn</strong>

        <span>
          MTF3-W {weeks}/{stage.W.requiredBars.value ?? 220}
          {" · "}{stage.W.label.value ?? "Chưa đủ dữ liệu"}
        </span>

        <span>
          MTF3-M {months}/{stage.M.requiredBars.value ?? 220}
          {" · "}{stage.M.label.value ?? "Chưa đủ dữ liệu"}
        </span>
      </div>

      <SmallTable
        caption="Stage hiện tại theo phương pháp"
        headings={[
          "Phương pháp",
          "Stage",
          "Trạng thái",
          "Bắt đầu",
          "Ngày biết",
          "Tuổi",
          "Đã biết",
          "n",
          "Trung vị",
          "P25–P75",
          "Phân vị",
          "Có / cần",
        ]}
      >
        {methods.map(([method, reading]) => {
          const d = reading.history;

          return (
            <tr key={method}>
              <th scope="row">{method}</th>

              <td title={reading.stage.reason}>
                {reading.stage.value ?? "—"}
              </td>

              <td>{reading.label.value ?? reading.label.reason}</td>
              <td>{dateVi(reading.start.value)}</td>
              <td>{dateVi(reading.knownAt.value)}</td>

              <td><NumField field={reading.age} /></td>
              <td><NumField field={reading.knownAge} /></td>
              <td><NumField field={d.n} /></td>
              <td><NumField field={d.median} /></td>

              <td>
                {d.p25.value !== null && d.p75.value !== null
                  ? `${num(d.p25.value)}–${num(d.p75.value)}`
                  : "—"}
              </td>

              <td><NumField field={d.percentile} format={rank} /></td>

              <td>
                {reading.availableBars.value ?? 0}/
                {reading.requiredBars.value ?? "—"}
              </td>
            </tr>
          );
        })}
      </SmallTable>

      {methods.map(([method, reading]) => {
        const count = reading.availableBars.value ?? 0;
        const required = reading.requiredBars.value ?? 0;

        return count < required ? (
          <p key={method} className="tv2-missing">
            {method} cần {required} {frameUnit(reading.frame)} đã đóng,
            hiện có {count}. Còn thiếu {required - count}.
          </p>
        ) : null;
      })}

      <h4>Lịch sử chuyển giai đoạn</h4>

      <p className="tc-muted">
        {v2.longHistory.used
          ? "Lịch sử tham chiếu lấy từ D dài đã đối chiếu. Tuổi hiện tại D và Weinstein W30 giữ theo chuỗi TA gần đây."
          : "Lịch sử được dựng từ chuỗi TA đã đóng."}
        {" "}Đoạn thiếu đầu kỳ và đoạn đang chạy được ghi riêng.
      </p>

      <SmallTable
        caption={`Toàn bộ lịch sử Stage · ${rows.length} đoạn`}
        testId="time-v2-stage-history"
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
        {rows.map(({ method, reading, segment }, index) => (
          <tr key={`${method}-${segment.from}-${index}`}>
            <th scope="row">{method}</th>
            <td>{segment.stage}</td>
            <td>{dateVi(segment.from)}</td>
            <td>{dateVi(segment.to)}</td>
            <td>{dateVi(segment.knownAt)}</td>

            <td>
              {segment.duration} {frameUnit(reading.frame)}
            </td>

            <td>
              {segment.current ? "Đang diễn ra" : "Đã kết thúc"}
              {segment.clipped && " · Thiếu đầu kỳ"}
            </td>
          </tr>
        ))}

        {!rows.length && (
          <EmptyRow columns={7}>
            Chưa có giai đoạn xác nhận được trong phạm vi dữ liệu.
          </EmptyRow>
        )}
      </SmallTable>

      <MissingSample
        n={stage.D.history.n.value ?? 0}
        minimum={10}
        purpose="hiện trung vị Stage D cùng loại"
      />
    </section>
  );
}
