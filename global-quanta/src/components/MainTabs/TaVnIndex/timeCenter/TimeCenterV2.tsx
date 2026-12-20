
import type { ReactNode } from "react";

import { DESCRIPTION } from "../../../../lib/time-center";

import type {
  TimeCenterProps,
  TimeCenterResult,
} from "./useTimeCenter";

import AnswersBlock from "./AnswersBlock";
import { StructureV2, StageV2 } from "./DurationCharts";
import SeasonV2 from "./SeasonHeatmap";
import EventsBlockV2 from "./EventsBlockV2";
import MarketTimeBlock from "./MarketTimeBlock";
import { TimeNav } from "./TimeNav";
import type { V2Model } from "./TimeV2Shared";

import "./timeCenterV2.css";

interface Props {
  model: V2Model;
  data: TimeCenterResult;
  props: TimeCenterProps;
  cycle: ReactNode;
  session: ReactNode;
  convergence: ReactNode;
}

export default function TimeCenterV2({
  model,
  data,
  props,
  cycle,
  session,
  convergence,
}: Props) {
  return (
    <div
      className="q-ui tc-root tv2"
      data-testid="time-center-panel"
      data-time-version="2"
      aria-label={`Trung tâm Thời gian ${model.context.ticker}`}
    >
      <TimeNav
        blocks={{
          A: <AnswersBlock model={model} data={data} props={props} />,
          B: <StructureV2 model={model} />,
          C: <StageV2 model={model} />,
          D: cycle,
          E: <SeasonV2 model={model} />,
          F: <EventsBlockV2 model={model} data={data} props={props} />,
          G: session,

          H: (
            <div className="tv2-h">
              <MarketTimeBlock model={model} />
              {convergence}
            </div>
          ),
        }}
      />

      <footer className="tc-footer tv2-footer">
        <span>{DESCRIPTION}</span>
        <span>{model.v2.version}</span>

        <span>
          Dữ liệu · Mẫu · Kiểm định được đánh giá riêng.
        </span>
      </footer>
    </div>
  );
}

export function TimeCenterV2Loading({
  ticker,
  data,
}: {
  ticker: string;
  data: TimeCenterResult;
}) {
  const message = data.longLoading
    ? "Đang nhận lịch sử ngày…"
    : data.calendarLoading
      ? "Đang ghép lịch giao dịch…"
      : "Đang tính phân bố và kiểm tra dữ liệu…";

  return (
    <div
      className="q-ui tc-root tv2"
      data-testid="time-center-panel"
      data-time-version="2"
      aria-busy="true"
    >
      <div
        className="tc-section"
        role="status"
        data-testid="time-center-loading"
      >
        <h2>Thời gian · {ticker}</h2>
        <p>{message}</p>

        <div className="tv2-grid" aria-hidden="true">
          {Array.from({ length: 4 }, (_, i) => (
            <div className="tv2-card tv2-skeleton" key={i}>
              <i />
              <i />
              <i />
            </div>
          ))}
        </div>

        <p className="tc-muted">{DESCRIPTION}</p>
      </div>
    </div>
  );
}
