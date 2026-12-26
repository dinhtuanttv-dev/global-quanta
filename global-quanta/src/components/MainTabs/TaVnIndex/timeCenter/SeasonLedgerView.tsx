// T-257: phần đầu khối E — khoảng ngày nào hay lặp lại, và có lặp lại ở năm khác không. Chỉ vẽ số worker đã tính (lib/time-center/seasonLedger.ts).
import { useState } from "react";

import {
  LEDGER,
  VERDICT_TEXT,
  estimateText,
  placeText,
  recordText,
  type LedgerEstimate,
  type LedgerRole,
  type LedgerSpan,
  type LedgerZone,
  type SeasonBucket,
  type SeasonLedger,
} from "../../../../lib/time-center";
import { slotText } from "../../../../lib/ta-command-center/season/seasonPath";

import { SIGNIFICANCE } from "./seasonLabels";
import { dateVi, num, pct } from "./TimeV2Shared";

const ROLE: Record<LedgerRole, string> = {
  pick: "năm dùng để chọn",
  before: "năm kiểm lại",
  after: "năm kiểm lại, đến sau khi chọn",
};

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
const at = (share: number) => `${Math.round(share * 1000) / 10}%`;
const signed = (value: number) => `${value > 0 ? "+" : ""}${num(value)}%`;
const monthsText = (from: number, to: number) =>
  from === to ? `Tháng ${from}` : `Tháng ${from} đến ${to}`;

function EstimateBar({
  est,
  base,
}: {
  est: LedgerEstimate;
  base: number;
}) {
  return (
    <div className="tv2-estimate" aria-hidden="true">
      <i style={{ left: at(est.lo), width: at(est.hi - est.lo) }} />
      <s style={{ left: at(base) }} />
      <b style={{ left: at(est.mean) }} />
    </div>
  );
}

function ZoneCard({
  zone,
  current,
  here,
  months,
}: {
  zone: LedgerZone;
  current: number;
  here: boolean;
  months: readonly SeasonBucket[];
}) {
  const picks = zone.years.filter(item => item.role === "pick");
  const after = zone.years.find(item => item.role === "after");

  const related = months.filter(bucket => zone.months.includes(bucket.key));

  return (
    <article
      className="tv2-card tv2-zone"
      data-testid="time-v2-season-zone"
      data-here={here || undefined}
    >
      <header className="tv2-card-head">
        <h4>
          <span
            className="tv2-zone-arrow"
            data-dir={zone.dir > 0 ? "up" : "down"}
            aria-label={zone.dir > 0 ? "Vùng tăng" : "Vùng giảm"}
          >
            {zone.dir > 0 ? "▲" : "▼"}
          </span>{" "}
          {slotText(zone.from)} đến {slotText(zone.to)}
        </h4>

        <span className="tv2-significance" data-verdict={zone.verdict}>
          {VERDICT_TEXT[zone.verdict]}
        </span>
      </header>

      <ol className="tv2-year-dots" aria-label="Kết quả từng năm">
        {zone.years.map(item => {
          const text =
            `${item.year}: ${signed(item.pct)}, ` +
            `${item.hit ? "đúng chiều" : "ngược chiều"}, ${ROLE[item.role]}`;

          return (
            <li
              key={item.year}
              data-role={item.role}
              data-hit={item.hit || undefined}
              title={text}
            >
              <span className="sr-only">{text}</span>
              <i aria-hidden="true" />
              <span aria-hidden="true">{String(item.year).slice(2)}</span>
            </li>
          );
        })}
      </ol>

      <p>
        Năm dùng để chọn {picks.filter(item => item.hit).length}/{picks.length}
        {" · "}năm kiểm lại <strong>{zone.hits}/{zone.checks}</strong>
      </p>

      {zone.est && <EstimateBar est={zone.est} base={zone.base} />}

      <p>{estimateText(zone.est, zone.base)}</p>

      <small>
        {after
          ? `${after.year}: ${signed(after.pct)}, ${after.hit ? "đúng chiều" : "ngược chiều"}`
          : `${current}: vùng chưa đi hết, chưa chấm`}
      </small>

      {related.map(bucket => (
        <small key={bucket.key}>
          Đối chiếu cả {bucket.label.toLowerCase()}:
          {" "}trung vị {pct(bucket.distribution.median.value)}
          {" · "}{SIGNIFICANCE[bucket.significance ?? "chua-du-mau"]}
        </small>
      ))}
    </article>
  );
}

/** Khoảng mở sẵn: theo vùng đang diễn ra hoặc sắp tới, không có thì vùng đầu tiên, rồi tới tháng này. */
function firstSpan(ledger: SeasonLedger): [number, number] {
  const { place, zones } = ledger;
  const zone = zones[place.when === "now" || place.when === "next" ? place.i : 0];
  const list = zone?.months ?? [];
  const month = Number(ledger.through?.slice(5, 7) ?? 1);

  if (!list.length) return [month, month];

  return [
    list[0],
    Math.min(list[list.length - 1], list[0] + LEDGER.maxSpan - 1),
  ];
}

function SpanCard({ ledger }: { ledger: SeasonLedger }) {
  const [[from, to], setRange] = useState(() => firstSpan(ledger));

  const span: LedgerSpan | undefined = ledger.spans.find(
    item => item.from === from && item.to === to,
  );

  const last = Math.min(12, from + LEDGER.maxSpan - 1);

  if (!span) return null;

  return (
    <article
      className="tv2-card tv2-span"
      data-testid="time-v2-season-span"
    >
      <header className="tv2-card-head">
        <h4>Hỏi một khoảng tháng</h4>
        <span className="tv2-count">n={span.n}</span>
      </header>

      <div className="tv2-controls">
        <label>
          Từ tháng{" "}
          <select
            value={from}
            onChange={event => {
              const next = Number(event.target.value);

              setRange([
                next,
                Math.min(
                  12,
                  next + LEDGER.maxSpan - 1,
                  Math.max(next, to),
                ),
              ]);
            }}
          >
            {MONTHS.map(month => (
              <option key={month} value={month}>{month}</option>
            ))}
          </select>
        </label>

        <label>
          đến hết tháng{" "}
          <select
            value={to}
            onChange={event => setRange([from, Number(event.target.value)])}
          >
            {MONTHS.filter(month => month >= from && month <= last).map(month => (
              <option key={month} value={month}>{month}</option>
            ))}
          </select>
        </label>
      </div>

      <output aria-live="polite">
        <strong>
          {monthsText(from, to)}: tăng {span.up}/{span.n} năm,
          {" "}giảm {span.down}/{span.n} năm
        </strong>

        <span>
          Khả năng tăng: {estimateText(span.est, span.base).toLowerCase()}
        </span>
        <span>Trung vị {signed(span.mid)} · {VERDICT_TEXT[span.verdict]}</span>
      </output>

      <EstimateBar est={span.est} base={span.base} />

      <small>
        Có {ledger.spans.length} khoảng để chọn nên luôn có khoảng trông đẹp.
        Hãy nghĩ ra khoảng trước, rồi mới xem số.
      </small>
    </article>
  );
}

export default function SeasonLedgerView({
  ledger,
  months,
}: {
  ledger: SeasonLedger;
  months: readonly SeasonBucket[];
}) {
  const { place, zones, picked } = ledger;
  const here = place.when === "now" ? place.i : -1;

  return (
    <div className="tv2-ledger" data-testid="time-v2-season-ledger">
      <div className="tv2-source-line">
        <strong>Sổ kiểm mùa</strong>
        <span>{placeText(ledger)}</span>
      </div>

      {zones.length > 0 && (
        <p className="tc-muted">
          Vùng chọn từ {picked[0]} đến {picked[picked.length - 1]}, chấm lại
          trên năm khác. Dữ liệu đến {dateVi(ledger.through)}. Viền đứt: năm
          dùng để chọn. Viền liền: năm kiểm lại. Tô kín: đúng chiều.
        </p>
      )}

      <div className="tv2-grid">
        {zones.map((zone, index) => (
          <ZoneCard
            key={zone.from}
            zone={zone}
            current={ledger.current}
            here={index === here}
            months={months}
          />
        ))}

        {ledger.spans.length > 0 && <SpanCard ledger={ledger} />}
      </div>

      {picked.length >= LEDGER.minYears && (
        <p data-testid="time-v2-season-record">{recordText(ledger.record)}</p>
      )}

      {zones.length > 0 && (
        <p className="tc-muted">
          Vùng được chọn vì đẹp nên số năm dùng để chọn không phải bằng chứng.
          Sổ này không góp mốc vào phần hội tụ thời gian ở khối H.
        </p>
      )}
    </div>
  );
}
