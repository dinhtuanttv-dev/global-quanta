
import { useId, useState } from "react";

import {
  DESCRIPTION,
  sampleQuality,
  worst,
  type AnswerId,
  type Field,
  type Quality,
  type TimeAnswer,
} from "../../../../lib/time-center";

import { PRICE_BASIS_LABEL } from "../../../../hooks/useTaSeries";

import type {
  TimeCenterProps,
  TimeCenterResult,
} from "./useTimeCenter";

import {
  QualityPill,
  dateVi,
  type V2Model,
} from "./TimeV2Shared";

const TITLES: Record<AnswerId, string> = {
  swing: "Nhịp hiện tại dài đến đâu?",
  stage: "Giai đoạn hiện tại đã kéo dài bao lâu?",
  confirmation: "Hệ thống xác nhận trễ bao lâu?",
  "higher-frame": "Khung lớn đang ở đâu?",
  event: "Mốc tiếp theo là gì?",
  insufficient: "Dữ liệu còn thiếu gì?",
  season: "Đang ở đâu trong mùa vụ?",
};

interface AnswerEvidence {
  data: Quality;
  sample: Quality;
  dataReason: string;
  sampleReason: string;
}

function evidenceOf(
  model: V2Model,
  answer: TimeAnswer,
): AnswerEvidence {
  const { context, structure, stage, v2 } = model;
  const n = answer.n;

  let fields: readonly Field<unknown>[] = [];
  let sample: Quality = "ok";
  let sampleReason = "";
  let reference = false;

  switch (answer.id) {
    case "swing":
      fields = [
        structure.D.minor.age,
        structure.D.minor.history.percentile,
        v2.units.marketSessions,
        v2.units.missingSessions,
        v2.units.confirmedAgo,
      ];

      sample = structure.D.minor.history.percentile.detail?.sampleQuality ??
        sampleQuality(n, 20, 20);

      sampleReason =
        `${n} nhịp hoàn tất cùng hướng và cùng cấp. ` +
        "Cần 20 nhịp để tính phân vị.";

      reference = true;
      break;

    case "stage":
      fields = [stage.D.age, stage.D.history.median];

      sample = stage.D.history.median.detail?.sampleQuality ??
        sampleQuality(n);

      sampleReason =
        `${n} giai đoạn đã kết thúc cùng loại. ` +
        "Từ 10 đoạn có trung vị, từ 20 đoạn có dải phân vị.";

      reference = true;
      break;

    case "confirmation":
      fields = [
        v2.swings.D.minor.currentLag,
        v2.swings.D.minor.lagHistory.median,
        v2.units.confirmationLag,
      ];

      sample = v2.swings.D.minor.lagHistory.median.detail?.sampleQuality ??
        sampleQuality(n);

      sampleReason =
        `${n} cực trị đã xác nhận cùng loại. ` +
        "Độ trễ đo từ nến cực trị đến nến xác nhận.";

      reference = true;
      break;

    case "higher-frame": {
      const required = stage.W.requiredBars.value ?? 220;

      fields = [stage.W.availableBars];

      sample = n >= required ? "ok" : "partial";

      sampleReason =
        `${n}/${required} tuần đóng cho MTF3-W. ` +
        `Weinstein cần ${stage.W30.requiredBars.value ?? 34} tuần.`;

      reference = true;
      break;
    }

    case "event":
      fields = [v2.agenda.nearest];

      sample = n > 0 ? "ok" : "na";

      sampleReason =
        `${n} mốc chưa kết thúc sau khi loại xung đột. ` +
        "Đây là số sự kiện trong lịch.";

      break;

    case "insufficient": {
      const currentMonth = Number(context.today.slice(5, 7));

      const month = v2.season.months.find(item => item.key === currentMonth);

      fields = month ? [month.n] : [];

      sample = "partial";

      sampleReason =
        `n=${n} là số quan sát tháng ${currentMonth}. ` +
        "Các ngưỡng còn thiếu được ghi riêng trong câu trả lời.";

      break;
    }

    case "season":
      fields = [v2.season.completedMonths];

      sample = n >= 10 ? "ok" : n > 0 ? "partial" : "na";

      sampleReason =
        `${n} lượt kiểm lại trên năm không dùng để chọn vùng. ` +
        "Ít năm nên khoảng ước tính rộng.";

      reference = true;
      break;
  }

  const data = worst(
    ...fields.map(field => field.detail?.dataQuality ?? field.quality),
    ...(answer.id === "event" ? [] : [context.quality]),
    ...(reference && v2.longHistory.used
      ? [v2.longHistory.dataQuality]
      : []),
  );

  const reasons = [
    ...fields.map(field => field.reason),
    ...(answer.id === "event" ? [] : context.warnings),
    ...(reference ? v2.longHistory.warnings : []),
  ].filter(Boolean);

  return {
    data,
    sample,
    dataReason: [...new Set(reasons)].join(". ") || answer.basis,
    sampleReason,
  };
}

function AnswerCard({
  answer,
  model,
}: {
  answer: TimeAnswer;
  model: V2Model;
}) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const evidence = evidenceOf(model, answer);

  return (
    <article
      className="tv2-card tv2-answer"
      data-answer={answer.id}
      data-quality={answer.quality}
    >
      <header className="tv2-card-head">
        <h4>{TITLES[answer.id]}</h4>

        <span className="tv2-count" title={evidence.sampleReason}>
          n={answer.n}
        </span>
      </header>

      <p className="tv2-answer-text">{answer.text}</p>

      <div className="tv2-chips">
        <QualityPill
          axis="data"
          label="Dữ liệu"
          quality={evidence.data}
          reason={evidence.dataReason}
        />

        <QualityPill
          axis="sample"
          label="Mẫu"
          quality={evidence.sample}
          reason={evidence.sampleReason}
        />

        <QualityPill
          axis="validation"
          label="Kiểm định"
          value="Mô tả"
          quality="partial"
          reason={answer.id === "season"
            ? "Mùa vụ theo tháng đã kiểm định 2016 đến 2019 trên nhiều mã " +
              "và không đạt sau phí. Cách tìm vùng này chưa kiểm định riêng."
            : "Chưa có kiểm định ngoài mẫu xác nhận giá trị dự báo. " +
              "Các con số mô tả lịch sử của mã."
          }
        />
      </div>

      <button
        type="button"
        className="tv2-link-button"
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => setExpanded(value => !value)}
      >
        {expanded ? "Ẩn căn cứ" : "Xem căn cứ"}
      </button>

      <div className="tv2-evidence" id={id} hidden={!expanded}>
        <p>{answer.basis}</p>
        <p>{evidence.dataReason}</p>
        <p>{evidence.sampleReason}</p>
        <p>{DESCRIPTION}</p>
      </div>
    </article>
  );
}

export default function AnswersBlock({
  model,
  data,
  props,
}: {
  model: V2Model;
  data: TimeCenterResult;
  props: TimeCenterProps;
}) {
  const { context, v2 } = model;
  const history = v2.longHistory;

  const warnings = [...new Set([
    ...context.warnings,
    ...history.warnings,
    ...(props.warnings ?? []),
    data.longWarning,
    data.calendarWarning,
    props.provenance?.isStale
      ? "Chuỗi TA đang cũ. Kiểm tra phiên dữ liệu cuối."
      : null,
  ].filter((item): item is string => Boolean(item)))];

  return (
    <section
      className="tc-section tv2-answers"
      data-testid="time-block-a"
      aria-label="A. Câu trả lời"
    >
      <header className="tv2-heading">
        <span className="tc-letter" aria-hidden="true">A</span>

        <div>
          <h2>Thời gian · {context.ticker}</h2>
          <h3>Câu trả lời</h3>
        </div>

        <span className="tc-evidence">{DESCRIPTION}</span>
      </header>

      <div className="tv2-meta">
        <span>Dữ liệu đến {dateVi(context.dataThrough)}</span>
        <span>{context.closedDaily.length} nến D gần đây</span>

        <span>
          {props.priceBasis
            ? PRICE_BASIS_LABEL[props.priceBasis]
            : "Chưa rõ cơ sở giá"}
        </span>

        {context.replay && (
          <strong>Hồi phát · {dateVi(context.today)}</strong>
        )}
      </div>

      <div className="tv2-source-line">
        <strong>
          {history.used ? "Tham chiếu Elliott D" : "Tham chiếu TA"}
        </strong>

        {history.used ? (
          <span>
            {dateVi(history.from)} – {dateVi(history.through)}
            {" · "}{history.nD} D
            {" · "}{history.nW} W
            {" · "}{history.nM} M
          </span>
        ) : (
          <span>{context.closedDaily.length} nến ngày đã đóng</span>
        )}

        <span title={history.basis.reason}>
          Đối chiếu {history.basis.comparedReturns} lợi suất
        </span>
      </div>

      {!context.closedDaily.length && (
        <p
          className="tc-empty"
          role="status"
          data-testid="time-center-empty"
        >
          Chưa có nến ngày hoàn tất. Cần tối thiểu 30 nến D để mô tả
          mùa vụ và 220 nến D để khởi động MTF3-D.
        </p>
      )}

      {v2.agenda.conflicts > 0 && (
        <p className="tc-warning">
          Có {v2.agenda.conflicts} mốc đang mâu thuẫn giữa các nguồn.
          Các mốc này đã được loại khỏi lựa chọn gần nhất và hội tụ.
        </p>
      )}

      {warnings.length > 0 && (
        <div className="tv2-warning-list">
          {warnings.map(warning => <p key={warning}>{warning}</p>)}
        </div>
      )}

      <div className="tv2-grid">
        {v2.answers.slice(0, v2.seasonLedger ? 7 : 6).map(answer => (
          <AnswerCard
            key={answer.id}
            answer={answer}
            model={model}
          />
        ))}
      </div>

      {!v2.answers.length && (
        <p className="tc-empty">
          Chưa đủ điều kiện tạo câu trả lời. Phân bố cần ít nhất 10 mẫu,
          phân vị cần 20 mẫu và Stage MTF3 cần 220 nến của từng khung.
        </p>
      )}
    </section>
  );
}
