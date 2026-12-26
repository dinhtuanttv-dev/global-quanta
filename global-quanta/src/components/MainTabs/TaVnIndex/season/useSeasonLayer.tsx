// T-253 (cờ taSeason) — lớp Mùa vụ: một hook gom lựa chọn, dữ liệu, pane và chip để TVChartPanel chỉ thêm vài dòng.
// Dữ liệu: lịch sử giá NGÀY điều chỉnh sẵn có (cổ phiếu từ 2013, VN-Index từ 2000), chỉ tải khi lớp bật. Lớp tắt -> không tải, không vẽ, chart y như trước.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CalendarRange } from "lucide-react";
import { useElliottHistory } from "../../../../hooks/useElliottHistory";
import type { TVChartManager } from "../../../../lib/ta-command-center/TVChartManager";
import { futureDates } from "../../../../lib/ta-command-center/chart/futureDates";
import { isIntradayTf, type Timeframe } from "../../../../lib/ta-command-center/TimeframeController";
import type { MonthStat } from "../../../../lib/ta-command-center/season/seasonPath";
import { Popover } from "../workspace/ui";
import { SEASON_COLOR, SEASON_PREFS_KEY, aheadBars, buildSeason, chipMonth, parseSeasonPrefs, pctText, spanYears, toggleSeasonPref, type SeasonModel, type SeasonPrefs } from "./seasonModel";
import "./season.css";

const read = (): SeasonPrefs => { try { return parseSeasonPrefs(window.localStorage.getItem(SEASON_PREFS_KEY)); } catch { return parseSeasonPrefs(null); } };

export interface SeasonLayer { title: string | null; note: string | null; /** Giá trị tại nến `i` (crosshair). */ value: (i: number) => string | null; chip: ReactNode }
const OFF: SeasonLayer = { title: null, note: null, value: () => null, chip: null };

export function useSeasonLayer(a: { on: boolean; tv: TVChartManager | null; ticker: string; timeframe: Timeframe; dates: readonly string[]; /** Đóng bảng đang mở (để thấy chart sau khi dời). */ closePanel?: () => void }): SeasonLayer {
  const { on, tv, ticker, timeframe, dates, closePanel } = a;
  const [prefs, setPrefs] = useState<SeasonPrefs>(read);
  const toggle = useCallback((k: keyof SeasonPrefs) => setPrefs((p) => {
    const n = toggleSeasonPref(p, k);
    try { window.localStorage.setItem(SEASON_PREFS_KEY, JSON.stringify(n)); } catch { /* bộ nhớ bị chặn: chỉ mất phần nhớ */ }
    return n;
  }), []);
  const intraday = isIntradayTf(timeframe), hist = useElliottHistory(on ? ticker : null, "D");
  const history = hist.data && hist.data.symbol === ticker ? hist.data.bars : null, asOf = history?.[history.length - 1]?.date ?? null;
  const model = useMemo(() => (on && !intraday && history && asOf ? buildSeason({ history, dates, future: futureDates(dates), timeframe, asOf, prefs }) : null), [on, intraday, history, asOf, dates, timeframe, prefs]);

  const drawnOn = useRef<TVChartManager | null>(null); // chưa từng vẽ thì không gọi gì: lớp tắt = chart y như trước
  useEffect(() => {
    if (!tv || (!model && drawnOn.current !== tv)) return;
    tv.setSeasonPane(model ? { dates, values: model.values, drawing: model.drawing } : null);
    drawnOn.current = model ? tv : null;
  }, [tv, model, dates]);

  return useMemo((): SeasonLayer => {
    if (!on) return OFF;
    const why = intraday ? "chỉ xem ở khung Ngày, Tuần, Tháng"
      : hist.isLoading ? "đang tải lịch sử giá…"
      : hist.error || !hist.enabled ? "chưa tải được lịch sử giá dài"
      : !model ? "mã chưa có đủ 3 năm trọn vẹn" : null;
    if (!model || !asOf) return { ...OFF, chip: <span className="sea-off" role="status" data-testid="season-off">Mùa vụ: {why}</span> };
    return {
      title: prefs.detrend ? "Mùa vụ, bỏ xu hướng" : "Mùa vụ",
      note: "Phần trăm so với cuối năm trước: trung vị của các năm trước, dải mờ là khoảng 25–75%. Nét đứt là phần chưa tới. Mô tả quá khứ, không phải tín hiệu.",
      value: (i) => model.series.lines.map((l) => (l.values[i] == null ? null : `${l.span} năm ${pctText(l.values[i]!, Math.abs(l.values[i]!) >= 10 ? 0 : 1)}`)).filter(Boolean).join(" · ") || "chưa đủ năm",
      chip: <SeasonChip ticker={ticker} model={model} asOf={asOf} prefs={prefs} onToggle={toggle} onAhead={() => { closePanel?.(); tv?.showAhead(aheadBars(timeframe)); }} />,
    };
  }, [on, intraday, hist.isLoading, hist.error, hist.enabled, model, asOf, prefs, toggle, ticker, tv, timeframe, closePanel]);
}

const cell = (s: MonthStat | null) => (s ? <><b>{pctText(s.mid)}</b> <span>{s.up}/{s.n} năm tăng</span></> : <span>chưa đủ năm</span>);

export function SeasonChip({ ticker, model, asOf, prefs, onToggle, onAhead }: { ticker: string; model: SeasonModel; asOf: string; prefs: SeasonPrefs; onToggle: (k: keyof SeasonPrefs) => void; onAhead: () => void }) {
  const m = chipMonth(model, asOf), l5 = model.series.lines.find((l) => l.span === 5), l10 = model.series.lines.find((l) => l.span === 10);
  const wide = (r: SeasonModel["months"][number]) => r.y10 ?? r.y5;
  const sw = (k: keyof SeasonPrefs, text: string, title: string, color?: string) => (
    <button type="button" className="ws-btn" aria-pressed={prefs[k]} title={title} data-season-option={k} onClick={() => onToggle(k)}>{color && <i className="sea-key" style={{ background: color }} aria-hidden />}{text}</button>
  );
  return (
    <span className="sea-chip" data-testid="season-chip">
      <Popover testid="season-btn" panelTestid="season-panel" width={360} title={`Mùa vụ ${ticker}`} icon={<CalendarRange className="w-3.5 h-3.5" />}
        label={<>Tháng {m.month}: {m.y5 && <><i className="sea-key" style={{ background: SEASON_COLOR[5] }} aria-hidden /> 5 năm {pctText(m.y5.mid)}</>}{m.y10 && <> <i className="sea-key" style={{ background: SEASON_COLOR[10] }} aria-hidden /> 10 năm {pctText(m.y10.mid)}</>}{!m.y5 && "chưa đủ năm"}</>}>
        <div className="sea">
          <h3>Mùa vụ {ticker}</h3>
          <table>
            <thead><tr><th scope="col">Tháng</th><th scope="col">5 năm</th>{!model.short && <th scope="col">10 năm</th>}<th scope="col">Thấp đến cao</th></tr></thead>
            <tbody>{model.months.map((r) => (
              <tr key={r.month} data-season-month={r.month}>
                <th scope="row">{r.month}/{r.year}</th><td>{cell(r.y5)}</td>{!model.short && <td>{cell(r.y10)}</td>}
                <td>{wide(r) ? `${pctText(wide(r)!.min, 0)} đến ${pctText(wide(r)!.max, 0)}` : ""}</td>
              </tr>))}</tbody>
          </table>
          <div className="sea-opts" role="group" aria-label="Đường mùa vụ">
            {sw("y5", "5 năm", "Trung vị 5 năm trước", SEASON_COLOR[5])}
            {!model.short && sw("y10", "10 năm", "Trung vị 10 năm trước", SEASON_COLOR[10])}
            {sw("band", "Dải 25–75%", "Một nửa số năm nằm trong dải này")}
            {sw("detrend", "Bỏ xu hướng năm", "Trừ mức tăng giảm đều của cả năm, chỉ còn đoạn nào nhanh hay chậm hơn nhịp chung")}
          </div>
          <button type="button" className="ws-btn sea-ahead" onClick={onAhead} data-testid="season-ahead">Xem 3 tháng tới trên chart</button>
          <p>Con số là trung vị của tháng đó. {l5?.current && <>Đường 5 năm lấy {spanYears(l5.current.years)}{l5.current.years.length < 5 ? ` (chỉ có ${l5.current.years.length} năm trọn vẹn)` : ""}. </>}{l10?.current && <>Đường 10 năm lấy {spanYears(l10.current.years)}{l10.current.years.length < 10 ? ` (chỉ có ${l10.current.years.length} năm trọn vẹn)` : ""}. </>}{model.short && "Mã chưa có quá 5 năm trọn vẹn nên chưa có đường 10 năm. "}Đường của năm nào chỉ dùng các năm trước năm đó.</p>
          <p>Mô tả quá khứ, không phải tín hiệu: 5 hay 10 năm là rất ít mẫu, và phép thử mùa vụ theo tháng của dự án không đạt. Tết rơi vào ngày khác nhau mỗi năm nên nhịp tháng 1 và tháng 2 dễ lệch.</p>
        </div>
      </Popover>
    </span>
  );
}
