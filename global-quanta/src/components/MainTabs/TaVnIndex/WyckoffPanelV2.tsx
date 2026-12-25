// T-098 (20/12/2026) — bảng "Wyckoff" (cờ wyckoffPanelV2): hợp nhất Wyckoff Cycle (v2 mặc định) + Wyckoff Pro trong khung của bảng Thời gian
// (6 câu trả lời × 3 chip, khối A–G). Gỡ hai khối SMC · VSA khỏi tab này; khối "Mẫu Wyckoff (Wyckoff Pro)" của Smart Note chuyển vào khối C.
// MÔ TẢ, chưa kiểm định: v2 chưa có lợi thế dự báo; Wyckoff Pro trượt WY-r1 và WY-r2. Không phải tín hiệu giao dịch.
import { useEffect, useMemo, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import { WYCKOFF_PHASE_LABEL, type WyckoffResult } from "../../../lib/ta-command-center/detectors/wyckoffDetector";
import { wyckoffProScreen } from "../../../lib/quant-core/wyckoffPro/screen";
import { buildWyckoffAnswers, WY_VALIDATION_LINES, WY_KIND_VI, frameLine, type WyAnswer } from "../../../lib/wyckoff-ui/answers";
import type { OhlcvBar } from "../../../lib/ta-command-center/types";
import { MissingNote, QaBlock, QualityChips, SectionNav, useCollapsed, useNavRoot, type QaSection } from "./shared/analysisUi";
import { WyckoffCycleMap, WyckoffEvidenceBlock, WyckoffPlanBlock, WyckoffSignalsBlock, WyckoffTestsBlock } from "./MethodPanels";
import { FrameBlock } from "./wyckoff/WyckoffProScreen";
import WyckoffProLine from "./wyckoff/WyckoffProLine";
import "./shared/analysisUi.css";
import "./elliottV2.css";

const COLLAPSE_KEY = "gq.wyckoff.v2.collapsed.1";
const fmt = (v: number | null | undefined) => (v == null ? "—" : Math.round(v).toLocaleString("vi-VN"));
const dmy = (d: string | null | undefined) => (d && /^\d{4}-\d{2}-\d{2}/.test(d) ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "—");

export interface WyckoffPanelV2Props {
  ticker: string; timeframe: string; dailyBars: OhlcvBar[];
  result: WyckoffResult | null; compare: WyckoffResult | null;
  /** Lớp trên biểu đồ: v2 (vùng nén), Pro (cấu trúc), Pro thất bại. */
  layers: { wyckoff: boolean; wyckoffPro: boolean; wyckoffProFailed: boolean };
  onToggleLayer: (k: "wyckoff" | "wyckoffPro" | "wyckoffProFailed") => void;
  /** Yêu cầu mở một khối từ nơi khác (VD thanh công cụ). */
  tabRequest?: { block: string; n: number } | null;
}

function AnswerCards({ answers }: { answers: WyAnswer[] }) {
  return (
    <div className="ew2-answers" data-testid="wy2-answers">
      {answers.map((a) => (
        <article key={a.id} className="ew2-answer" data-testid={`wy2-answer-${a.id}`}>
          <h4 className="ew2-q">{a.title}</h4>
          <p className="ew2-a">{a.text}</p>
          <p className="ew2-basis">n = {a.n} · {a.basis}</p>
          <QualityChips axes={a.quality} />
          {a.details.length ? <details className="ew2-details"><summary>Xem căn cứ</summary><ul className="ew2-list">{a.details.map((x) => <li key={x}>{x}</li>)}</ul></details> : null}
        </article>
      ))}
    </div>
  );
}

export default function WyckoffPanelV2(p: WyckoffPanelV2Props) {
  const { ticker, timeframe, dailyBars, result, compare, layers, onToggleLayer, tabRequest } = p;
  const root = useNavRoot();
  const rootRef = root as unknown as React.RefObject<HTMLElement | null>;
  const [collapsed, toggle] = useCollapsed(COLLAPSE_KEY);
  const close = dailyBars.length ? dailyBars[dailyBars.length - 1].close : null;
  // Cùng hàm + cùng loại dữ liệu như cột của Bộ lọc Hợp lưu (docs/wyckoff-pro/30): nến Ngày, tuần đã đóng gộp từ Ngày. Không phụ thuộc khung đang xem.
  const screen = useMemo(() => { if (dailyBars.length < 60) return null; try { return wyckoffProScreen(dailyBars); } catch { return null; } }, [dailyBars]);
  const answers = useMemo(() => buildWyckoffAnswers({ v2: result, alt: compare, screen, close, barCount: dailyBars.length }), [result, compare, screen, close, dailyBars.length]);
  useEffect(() => {
    if (!tabRequest) return;
    toggle(tabRequest.block, true);
    setTimeout(() => (rootRef.current?.querySelector(`#${CSS.escape(tabRequest.block)}`) as HTMLElement | null)?.scrollIntoView?.({ block: "start" }), 0);
  }, [tabRequest]); // eslint-disable-line react-hooks/exhaustive-deps
  const status = result ? (result.status ?? (result.phase === "undetermined" ? "insufficient" : "active")) : "insufficient";
  const active = !!result && status === "active" && result.phase !== "undetermined";
  const events = result ? [...result.events].sort((a, b) => a.index - b.index).slice(-8) : [];
  const sections: QaSection[] = [
    { id: "wy2-a", nav: "Tóm tắt", title: "Câu trả lời" },
    { id: "wy2-b", nav: "Pha & sự kiện", title: "Pha và sự kiện (engine v2 mặc định)" },
    { id: "wy2-c", nav: "Wyckoff Pro", title: "Mẫu Wyckoff (Wyckoff Pro · thử nghiệm)" },
    { id: "wy2-d", nav: "Bằng chứng", title: "Bằng chứng khối lượng (VSA) và phép thử" },
    { id: "wy2-e", nav: "Kế hoạch", title: "Giả định và kế hoạch theo tài liệu" },
    { id: "wy2-f", nav: "Kiểm định", title: "Kiểm định và hiệu quả" },
    { id: "wy2-g", nav: "Đối chiếu", title: "Đối chiếu engine và lưu ý" },
  ];
  const sec = (k: string) => sections.find((s) => s.id === `wy2-${k}`)!;
  const block = (s: QaSection, badge: ReactNode, body: ReactNode) => (
    <QaBlock key={s.id} id={s.id} title={`${s.id.slice(-1).toUpperCase()} · ${s.title}`} badge={badge} collapsed={collapsed.has(s.id)} onToggle={() => toggle(s.id)}>{body}</QaBlock>
  );
  const LayerBtn = ({ k, label, title }: { k: "wyckoff" | "wyckoffPro" | "wyckoffProFailed"; label: string; title: string }) => (
    <button type="button" className="ew2-btn" aria-pressed={layers[k]} title={title} data-testid={`wy2-layer-${k}`} onClick={() => onToggleLayer(k)}>
      {layers[k] ? <Eye className="ew2-ico" aria-hidden="true" /> : <EyeOff className="ew2-ico" aria-hidden="true" />}{label}
    </button>
  );
  const phaseTitle = !result ? "Chưa có kết quả" : active ? `${WYCKOFF_PHASE_LABEL[result.phase]}${result.wyckoffPhase ? ` · Phase ${result.wyckoffPhase}` : ""}` : status === "historical" ? "Chưa xác định pha hiện tại" : "Chưa đủ bằng chứng";
  return (
    <div className="q-ui ew2" ref={root} data-testid="wyckoff-panel-v2">
      <header className="ew2-head">
        <h2 className="ew2-title">Wyckoff</h2>
        <span className="ew2-badge" title={WY_VALIDATION_LINES.join("\n")}>MÔ TẢ · chưa kiểm định</span>
        <span className="ew2-actions ew2-right" role="group" aria-label="Lớp Wyckoff trên biểu đồ">
          <LayerBtn k="wyckoff" label="Vùng v2" title="Vẽ vùng nén / sự kiện của engine v2 lên biểu đồ" />
          <LayerBtn k="wyckoffPro" label="Cấu trúc Pro" title="Vẽ cấu trúc Wyckoff Pro (range, sự kiện, pha) — chỉ khung Ngày / Tuần" />
          <LayerBtn k="wyckoffProFailed" label="Pro thất bại" title="Hiện cả cấu trúc Pro đã thất bại" />
        </span>
      </header>
      <p className="ew2-meta" data-testid="wy2-source">
        {ticker} · khung {timeframe} · {dailyBars.length} nến Ngày · engine {result?.engine ?? "v2"} · dữ liệu tới {dmy(result?.asOf ?? (dailyBars.length ? dailyBars[dailyBars.length - 1].date : null))}
      </p>
      <SectionNav sections={sections} collapsed={collapsed} onOpen={(id) => toggle(id, true)} root={rootRef} />

      {block(sec("a"), `${answers.length} câu trả lời · MÔ TẢ`, <AnswerCards answers={answers} />)}

      {block(sec("b"), phaseTitle, !result ? <MissingNote>Đang chờ kết quả phân tích…</MissingNote> : (
        <div className="ew2-legacy" data-testid="wy2-v2">
          {result.statusReason ? <p className="ew2-dim">{result.statusReason}</p> : null}
          {result.rangeLow != null && result.rangeHigh != null ? <p>{active ? "Range" : "Range lịch sử"} <b>{fmt(result.rangeLow)}–{fmt(result.rangeHigh)}</b> · {dmy(result.rangeStartDate)} → {result.rangeEndDate ? dmy(result.rangeEndDate) : "nay"}</p> : <p className="ew2-dim">Chưa tìm thấy trading range.</p>}
          {result.historical ? <p className="ew2-dim">Cấu trúc gần nhất: {WYCKOFF_PHASE_LABEL[result.historical.phase]}{result.historical.wyckoffPhase ? `, Phase ${result.historical.wyckoffPhase}` : ""} — {result.historical.reason}</p> : null}
          {result.phaseC && active ? <p>{result.phaseC}</p> : null}
          {result.phaseE ? <p>{result.phaseE}</p> : null}
          {active && result.signals ? <WyckoffSignalsBlock signals={result.signals} /> : null}
          {events.length ? (
            <table className="ew2-table" data-testid="wy2-events">
              <caption>Sự kiện gần đây (v2)</caption>
              <thead><tr><th scope="col">Sự kiện</th><th scope="col">Ngày</th><th scope="col">Trạng thái</th></tr></thead>
              <tbody>{events.map((e, i) => <tr key={`${e.event}-${e.index}-${i}`}><th scope="row">{e.label && e.label !== e.event ? `${e.event} (${e.label})` : e.event}</th><td>{dmy(e.date)}</td><td>{e.confirmedIndex === null ? "chờ xác nhận" : e.confirmedDate && e.confirmedDate !== e.date ? `xác nhận ${dmy(e.confirmedDate)}` : "đã xác nhận"}</td></tr>)}</tbody>
            </table>
          ) : <MissingNote>Chưa có sự kiện nào đã nhận diện.</MissingNote>}
          {active && (result.phases?.length ?? 0) > 0 ? <WyckoffCycleMap kind={result.phase === "distribution" || result.phase === "decline" ? "distribution" : "accumulation"} current={result.phases!.find((x) => x.current)?.phase ?? null} /> : null}
        </div>
      ))}

      {block(sec("c"), screen?.D ? frameLine(screen.D) : "Chưa có", (
        <div className="ew2-legacy" data-testid="wy2-pro">
          {!screen ? <MissingNote>Chưa có dữ liệu (cần ≥ 60 phiên Ngày).</MissingNote> : (
            <>
              <FrameBlock name="Ngày" fr={screen.D} />
              <FrameBlock name="Tuần" fr={screen.W} />
              <p>Ngày ↔ Tuần: <b>{screen.dw === "same" ? "Tuần cùng phía" : screen.dw === "opposite" ? "Tuần NGƯỢC phía" : screen.dw === "open" ? "Ngày hoặc Tuần chưa rõ phía" : "không có cấu trúc Tuần chứa"}</b>.</p>
              <p className="ew2-dim">Engine {screen.engine}, phiên {dmy(screen.asOf)}; khung Tuần gộp từ {screen.weeks} tuần đã đóng của dữ liệu Ngày (lớp chart dùng lịch sử dài hơn nên có thể khác). Wyckoff Pro tìm cấu trúc theo SC/BC → AR → ST, nên có thể khác engine v2.</p>
            </>
          )}
          <WyckoffProLine symbol={ticker} />
        </div>
      ))}

      {block(sec("d"), result?.evidence ? "Có bảng bằng chứng" : "Chưa có", !result ? <MissingNote>Chưa có kết quả.</MissingNote> : (
        <div className="ew2-legacy" data-testid="wy2-evidence">
          {result.evidence ? <WyckoffEvidenceBlock ev={result.evidence} current={active} /> : <MissingNote>Chưa có bằng chứng VSA (cần cấu trúc đang hoạt động).</MissingNote>}
          {active && result.tests ? <WyckoffTestsBlock t={result.tests} /> : null}
          {(result.checks?.length ?? 0) > 0 ? <details className="ew2-details"><summary>Tiêu chí: {result.checks!.filter((c) => c.ok === true).length}/{result.checks!.filter((c) => c.ok !== null).length} đạt (đếm tiêu chí, không phải xác suất)</summary><ul className="ew2-list">{result.checks!.map((c) => <li key={c.label}>{c.ok === true ? "✓" : c.ok === false ? "✗" : "–"} {c.label}</li>)}</ul></details> : null}
        </div>
      ))}

      {block(sec("e"), active && result?.tranches ? "Có kịch bản minh hoạ" : "Chưa có", active && result?.tranches ? (
        <div className="ew2-legacy" data-testid="wy2-plan">
          <WyckoffPlanBlock plan={result.tranches} open />
          <p className="ew2-dim">Các bước giảm tỷ trọng ở đây chỉ để minh hoạ theo tài liệu Wyckoff, không phải khuyến nghị.</p>
        </div>
      ) : <MissingNote>Chỉ có khi cấu trúc v2 đang hoạt động.</MissingNote>)}

      {block(sec("f"), "KHÔNG ĐẠT", (
        <div className="ew2-legacy" data-testid="wy2-validation">
          <table className="ew2-table">
            <caption>Kết quả kiểm định đã chốt</caption>
            <thead><tr><th scope="col">Engine</th><th scope="col">Kết quả</th></tr></thead>
            <tbody>
              <tr><th scope="row">v2 (mặc định)</th><td>{WY_VALIDATION_LINES[0].replace("Wyckoff v2 (mặc định): ", "")}</td></tr>
              <tr><th scope="row">Pro · WY-r1</th><td>{WY_VALIDATION_LINES[1].replace(/^Wyckoff Pro WY-r1 \(04\/12\/2026\): /, "04/12/2026: ")}</td></tr>
              <tr><th scope="row">Pro · WY-r2</th><td>{WY_VALIDATION_LINES[2].replace(/^Wyckoff Pro WY-r2 \(16\/12\/2026\): /, "16/12/2026: ")}</td></tr>
            </tbody>
          </table>
          <p className="ew2-dim">Hệ quả: mọi kết luận ở bảng này là mô tả hình thái. Không cộng vào điểm Elite / Hợp lưu, không dùng làm tín hiệu.</p>
        </div>
      ))}

      {block(sec("g"), compare ? "Có engine thử nghiệm" : "—", (
        <div className="ew2-legacy" data-testid="wy2-compare">
          <table className="ew2-table">
            <caption>Các engine nói gì (khung Ngày)</caption>
            <thead><tr><th scope="col">Engine</th><th scope="col">Nói gì</th></tr></thead>
            <tbody>
              <tr><th scope="row">v2 (mặc định)</th><td>{phaseTitle}</td></tr>
              <tr><th scope="row">{compare?.engine ?? "v3"} (thử nghiệm)</th><td>{!compare ? "—" : compare.status === "active" && compare.phase !== "undetermined" ? `${WYCKOFF_PHASE_LABEL[compare.phase]}${compare.wyckoffPhase ? ` · Phase ${compare.wyckoffPhase}` : ""}` : "chưa xác định"}</td></tr>
              <tr><th scope="row">Pro · Ngày</th><td>{frameLine(screen?.D ?? null)}</td></tr>
              <tr><th scope="row">Pro · Tuần</th><td>{frameLine(screen?.W ?? null)}</td></tr>
            </tbody>
          </table>
          {(result?.caveats?.length ?? 0) > 0 ? <details className="ew2-details"><summary>Vì sao kết luận có thể sai</summary><ul className="ew2-list">{result!.caveats!.map((c) => <li key={c}>{c}</li>)}</ul></details> : null}
          <p className="ew2-dim">Loại cấu trúc dùng chung: {Object.values(WY_KIND_VI).join(" · ")}. SMC và VSA không còn là khối riêng ở tab này; lớp SMC / VSA vẫn bật được từ menu lớp, và khối Order Block gần giá nằm ở tab Tổng quan của bảng chi tiết.</p>
        </div>
      ))}
    </div>
  );
}
