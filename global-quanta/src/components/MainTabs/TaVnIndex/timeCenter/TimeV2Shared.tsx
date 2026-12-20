
import {
  useId,
  useState,
  type ReactNode,
} from "react";

import type {
  Field,
  Quality,
  TimeCenterModel,
  TimeCenterV2,
} from "../../../../lib/time-center";

export type V2Model = TimeCenterModel & {
  readonly v2: TimeCenterV2;
};

export function hasV2(model: TimeCenterModel): model is V2Model {
  return model.v2 !== undefined;
}

export const qualityNames: Record<Quality, string> = {
  ok: "Đủ",
  partial: "Hạn chế",
  na: "Chưa đủ",
};

export function num(
  value: number | null | undefined,
  digits = 1,
): string {
  return value == null || !Number.isFinite(value)
    ? "—"
    : value.toLocaleString("vi-VN", {
        maximumFractionDigits: digits,
      });
}

export function pct(
  value: number | null | undefined,
  digits = 1,
): string {
  return value == null || !Number.isFinite(value)
    ? "—"
    : `${num(value * 100, digits)}%`;
}

export function rank(
  value: number | null | undefined,
): string {
  return value == null ? "—" : `${num(value)}%`;
}

export function dateVi(date?: string | null): string {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return "—";

  return `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;
}

export function NumField({
  field,
  format = num,
  suffix = "",
}: {
  field: Field<number>;
  format?: (value: number) => string;
  suffix?: string;
}) {
  return (
    <span
      className="tv2-number"
      data-quality={field.quality}
      title={field.reason}
      aria-label={
        field.value === null
          ? field.reason
          : `${format(field.value)}${suffix}. ${field.reason}`
      }
    >
      {field.value === null ? "—" : `${format(field.value)}${suffix}`}
    </span>
  );
}

export function QualityPill({
  axis,
  label,
  quality,
  reason,
  value,
}: {
  axis: "data" | "sample" | "validation";
  label: string;
  quality: Quality;
  reason: string;
  value?: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);

  return (
    <span
      className="tv2-tip"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false);
        }
      }}
    >
      <button
        type="button"
        className="tv2-chip"
        data-axis={axis}
        data-quality={quality}
        title={reason}
        aria-describedby={id}
        aria-expanded={open}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onKeyDown={event => {
          if (event.key === "Escape") {
            setOpen(false);
            event.stopPropagation();
          }
        }}
      >
        <i aria-hidden="true" />
        {label} · {value ?? qualityNames[quality]}
      </button>

      <span
        id={id}
        role="tooltip"
        className="tv2-tooltip"
        hidden={!open}
      >
        {reason}
      </span>
    </span>
  );
}

export function SmallTable({
  caption,
  headings,
  children,
  testId,
}: {
  caption: string;
  headings: readonly string[];
  children: ReactNode;
  testId?: string;
}) {
  return (
    <div
      className="tc-table-wrap tv2-table"
      role="region"
      aria-label={caption}
      tabIndex={0}
    >
      <table data-testid={testId}>
        <caption>{caption}</caption>

        <thead>
          <tr>
            {headings.map((heading, index) => (
              <th key={`${index}-${heading}`} scope="col">
                {heading}
              </th>
            ))}
          </tr>
        </thead>

        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function MissingSample({
  n,
  minimum,
  purpose,
}: {
  n: number;
  minimum: number;
  purpose: string;
}) {
  if (n >= minimum) return null;

  return (
    <p className="tv2-missing">
      Có {n}/{minimum} mẫu. Cần thêm {minimum - n} mẫu để {purpose}.
    </p>
  );
}

export function Stat({
  label,
  value,
  note,
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
}) {
  return (
    <div className="tv2-stat">
      <span>{label}</span>
      <strong>{value}</strong>
      {note && <small>{note}</small>}
    </div>
  );
}

export function EmptyRow({
  columns,
  children,
}: {
  columns: number;
  children: ReactNode;
}) {
  return (
    <tr>
      <td colSpan={columns} className="tv2-empty">
        {children}
      </td>
    </tr>
  );
}
