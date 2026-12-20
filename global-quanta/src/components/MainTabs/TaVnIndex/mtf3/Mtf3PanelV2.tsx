// T-093 (20/12/2026, docs/reviews/T-093-mtf-nang-cap-chuan-hoa.md) — bảng Cấu trúc MTF v2: khung giao diện chuẩn hoá theo bảng Thời gian
// (thanh neo, khối thu gọn có nhớ, câu trả lời kèm n + 3 chip chất lượng) + lớp đối chiếu sách Minervini + bối cảnh thị trường Việt Nam.
// Chỉ MÔ TẢ: MTF-v3 H1–H6 KHÔNG ĐẠT nên không có ngôn ngữ khuyến nghị mua/bán. Engine mtf3 không đổi. Cờ mtf3PanelV2 tắt = bảng cũ.
import { lazy, Suspense, useMemo, useRef } from "react";
import { History } from "lucide-react";
import { useMarketFeatures } from "../../../../hooks/useMarketFeatures";
import type { Structure3Doc, Tf3 } from "../../../../hooks/useStructure3";
import type { StructureMomentumStats } from "../../../../hooks/useStructure";
import { STRUCTURE_MODES, type StructureMode } from "../../../../lib/ta-command-center/chart/structure3Scene";
import type { Mtf3SpaceInput } from "../../../../lib/ta-command-center/chart/mtf3Space";
import { buildMtf3PanelV2Model, eventVi, HYPOTHESIS_VI, STAGE_VI } from "../../../../lib/mtf3-vn";
import type { ExchangePeriodLite, Mtf3PanelV2Model } from "../../../../lib/mtf3-vn";
import type { OhlcvBar } from "../../../../lib/ta-command-center/types";
import { MissingNote, QaBlock, QualityChips, SectionNav, SmallTable, StatTile, dateVi, numVi, pctVi, useCollapsed, useNavRoot, type QaSection } from "../shared/analysisUi";
import { BaseDepthScaleSvg, StageRibbonSvg, TrendTemplateBarSvg } from "./Mtf3ChartsSvg";
import { MomentumLedgerCard, ReplayBar, type ReplayControl } from "./Mtf3Panel";
import RibbonStrip from "./RibbonStrip";
import Mtf3FramesV2, { stripCjk } from "./Mtf3FramesV2";
import ElliottConfluence from "./ElliottConfluence";
import BasePanel from "./BasePanel";
import "./mtf3V2.css";

const StructureSpace3D = lazy(async () => {
  try { return await import("./StructureSpace3D"); } catch {
    return { default: function SpaceLoadError() { return <p role="alert" className="qa-missing">Không tải được mô phỏng 3D. Hãy tải lại trang để thử lại.</p>; } };
  }
});

export interface Mtf3PanelV2Props {
  doc: Structure3Doc;
  mode: StructureMode; onModeChange: (m: StructureMode) => void;
  replay?: ReplayControl; momentum?: StructureMomentumStats | null;
  dailyBars?: Mtf3SpaceInput["dailyBars"]; dailyPriceBasis?: Mtf3SpaceInput["dailyPriceBasis"]; replayDate?: Mtf3SpaceInput["replayDate"];
  onJumpDate?: (date: string) => void; dailyLastPartial?: boolean;
  benchmarkBars?: readonly OhlcvBar[] | null; exchange?: string | null; exchangeHistory?: readonly ExchangePeriodLite[];
}

const TF_NAME: Record<Tf3, string> = { D: "Ngày", W: "Tuần", M: "Tháng" };
const STORAGE_KEY = "gq.mtf3.v2.collapsed.1";

/** Tên thiết lập trung tính (engine đặt tên "Mua điều chỉnh"...: ở lớp hiển thị mới tránh ngôn ngữ như lệnh mua vì H1–H6 KHÔNG ĐẠT). */
const SETUP_VI: Record<string, string> = {
  pullback: "Điều chỉnh về vùng hỗ trợ — chân dưới đổi theo chân trên",
  breakout: "Phá vỡ nền trong giai đoạn 2",
  expansion: "Nén → mở rộng theo xếp lớp",
  reversal: "Đảo chiều — đổi tính chất ↑ sau nền",
};

function SetupCard({ doc }: { doc: Structure3Doc }) {
  const d = doc.decision;
  if (!d) return null;
  const h5 = doc.evidence?.H?.H5;
  return (
    <div className="mtf3v2-setup" data-testid="mtf3v2-setup">
      <h4 className="mtf3v2-h4">Thiết lập kỹ thuật (mô tả)</h4>
      <p className="mtf3v2-lead">{stripCjk(d.headline)}. <span>Chỉ là mô tả cấu trúc, không phải khuyến nghị — kiểm định H1–H6 chưa đạt.</span></p>
      <div className="mtf3v2-cols">
        <ul className="mtf3v2-list" aria-label="Các thiết lập kỹ thuật">
          {d.setups.map((s) => <li key={s.key} title={stripCjk(s.why)}><span aria-hidden="true">{s.on ? "●" : "○"}</span> {s.on ? <strong>{SETUP_VI[s.key] ?? stripCjk(s.label)}</strong> : (SETUP_VI[s.key] ?? stripCjk(s.label))}</li>)}
        </ul>
        <ul className="mtf3v2-list" aria-label="Điều kiện chặn (mô tả)">
          {d.gates.map((g) => <li key={g.key}><span aria-hidden="true">{g.hit ? "✗" : "✓"}</span> {stripCjk(g.label)}{g.hit && g.detail ? <span className="mtf3v2-dim"> · {stripCjk(g.detail)}</span> : null}</li>)}
          {d.late ? <li><span aria-hidden="true">✗</span> Giá đã cách điểm kích hoạt &gt; 1,5 ATR</li> : null}
        </ul>
      </div>
      {h5 && h5.verdict !== "PASS" ? <MissingNote>Kiểm định H5 không đạt: cổng chặn chỉ để mô tả rủi ro, không dùng để loại mã{(h5.OOS?.mean ?? 0) > 0 ? ` (nhóm bị chặn còn tốt hơn nhóm được phép ${pctVi((h5.OOS?.mean ?? 0))} ngoài mẫu)` : ""}.</MissingNote> : null}
      {d.plan ? (
        <details className="mtf3v2-details">
          <summary>Mức kỹ thuật tham khảo (không phải khuyến nghị)</summary>
          <ul className="mtf3v2-list">
            <li>Điểm kích hoạt {numVi(d.plan.entry, d.plan.entry < 100 ? 2 : 0)} · mức vô hiệu {numVi(d.plan.stop, d.plan.stop < 100 ? 2 : 0)} ({stripCjk(d.plan.stopBasis)})</li>
            <li>Mốc tham chiếu 1: {numVi(d.plan.target1, d.plan.target1 < 100 ? 2 : 0)} ({stripCjk(d.plan.target1Basis)}) · tỉ lệ 1 : {numVi(d.plan.rr1)}</li>
            <li>Rủi ro T+2: nếu giá quay đầu sau khi mua, chưa bán được tới phiên T+2 (trước 29/08/2022 là T+3).</li>
          </ul>
        </details>
      ) : null}
    </div>
  );
}

export default function Mtf3PanelV2(props: Mtf3PanelV2Props) {
  const { doc, mode, onModeChange, replay, momentum = null, dailyBars, dailyPriceBasis, replayDate, onJumpDate, dailyLastPartial, benchmarkBars, exchange, exchangeHistory } = props;
  const spaceEnabled = useMarketFeatures().mtf3Space3d === true;
  const root = useNavRoot();
  const rootRef = root as unknown as React.RefObject<HTMLElement | null>;
  const [collapsed, toggle] = useCollapsed(STORAGE_KEY);
  const replaying = replay?.index != null;
  const sliderDate = replaying && (replay?.available !== false || replayDate === undefined) ? replay?.date ?? "" : null;
  const spaceReplayDate = replayDate == null ? sliderDate : sliderDate == null || replayDate <= sliderDate ? replayDate : sliderDate;
  const bars = useMemo(() => (dailyLastPartial && dailyBars?.length ? dailyBars.map((b, i) => (i === dailyBars.length - 1 ? { ...b, partial: true } : b)) : dailyBars), [dailyBars, dailyLastPartial]);
  const model: Mtf3PanelV2Model = useMemo(
    () => buildMtf3PanelV2Model({ doc, ticker: doc.symbol, dailyBars: bars as never, dailyPriceBasis, replayDate: spaceReplayDate, benchmarkBars, exchange, exchangeHistory }),
    [doc, bars, dailyPriceBasis, spaceReplayDate, benchmarkBars, exchange, exchangeHistory],
  );
  const sections: QaSection[] = [
    { id: "mtf3v2-a", nav: "Tóm tắt", title: "Tóm tắt và câu trả lời" },
    { id: "mtf3v2-b", nav: "Xu hướng", title: "Xu hướng và cấu trúc Dow" },
    { id: "mtf3v2-c", nav: "Giai đoạn", title: "Giai đoạn và Trend Template theo sách" },
    { id: "mtf3v2-d", nav: "Nền giá", title: "Nền giá, điểm tựa và mức giá" },
    { id: "mtf3v2-e", nav: "Elliott", title: "Elliott × dải EMA" },
    ...(spaceEnabled ? [{ id: "mtf3v2-f", nav: "Mô phỏng 3D", title: "Mô phỏng 3D cấu trúc" }] : []),
    { id: "mtf3v2-g", nav: "Kiểm định", title: "Kiểm định và nguồn" },
  ];
  const ctx = doc.structure?.context ?? null, rb = doc.ribbon?.context ?? null;
  const vn = model.vn;
  const close = rb?.D.close ?? null;
  const block = (s: QaSection, badge: React.ReactNode, body: React.ReactNode) => (
    <QaBlock key={s.id} id={s.id} title={`${s.id.slice(-1).toUpperCase()} · ${s.title}`} badge={badge} collapsed={collapsed.has(s.id)} onToggle={() => toggle(s.id)}>{body}</QaBlock>
  );
  const sec = (k: string) => sections.find((s) => s.id === `mtf3v2-${k}`)!;
  const base = doc.bases?.D ?? doc.bases?.W ?? null;
  const evidenceH = doc.evidence?.H ?? {};
  return (
    <div className="q-ui mtf3v2" ref={root} data-testid="mtf3-panel-v2" data-structure-panel-version="2">
      <header className="mtf3v2-head">
        <h2 className="mtf3v2-title" data-testid="mtf3-title">Cấu trúc MTF v3 · {doc.symbol}</h2>
        <span className="mtf3v2-dim">Dữ liệu đến {dateVi(doc.asOf)}{replaying ? " (phát lại)" : ""} · engine {doc.version}</span>
        <span className="mtf3v2-badge" title={model.validationLine}>MÔ TẢ · chưa kiểm định</span>
      </header>
      <div className="mtf3v2-meta" data-testid="mtf3v2-meta">
        <span>Nến: {doc.bars.D} ngày · {doc.bars.W} tuần · {doc.bars.M} tháng</span>
        {model.basisLabel ? <span>Giá: {model.basisLabel}</span> : null}
        {vn.venue ? <span>Sàn {vn.venue === "UPCOM" ? "UPCoM" : vn.venue} · biên độ ±{numVi((vn.limitPct ?? 0) * 100, 0)}%</span> : <span>Sàn: chưa rõ</span>}
        <span className="mtf3v2-modes" role="group" aria-label="Mức chi tiết lớp vẽ trên biểu đồ">
          <span className="mtf3v2-dim">Lớp vẽ:</span>
          {STRUCTURE_MODES.map((m) => <button key={m.key} type="button" aria-pressed={mode === m.key} data-structure-mode={m.key} title={`Lớp vẽ trên biểu đồ: ${m.hint}`} onClick={() => onModeChange(m.key)} className="mtf3v2-mode">{m.label}</button>)}
        </span>
      </div>
      {replay ? <ReplayBar r={replay} /> : null}
      {replaying ? <p className="mtf3v2-replay" data-testid="structure-replay-note"><History className="mtf3v2-ico" aria-hidden="true" /> Đang phát lại tại {dateVi(doc.asOf)}: chỉ dùng dữ liệu tới phiên này; không tính Elliott; bối cảnh hiện tại (ngành, độ rộng, khối ngoại) không dùng cho quá khứ.</p> : null}
      {[...model.prep.notices, ...vn.warnings].map((w) => <MissingNote key={w}>{w}</MissingNote>)}
      <SectionNav sections={sections} collapsed={collapsed} onOpen={(id) => toggle(id, true)} root={rootRef} />

      {block(sec("a"), <>{model.answers.length} câu trả lời · MÔ TẢ</>, (
        <>
          <div className="mtf3v2-answers" data-testid="mtf3v2-answers">
            {model.answers.map((a) => (
              <article key={a.id} className="mtf3v2-answer" data-testid={`mtf3v2-answer-${a.id}`}>
                <h4 className="mtf3v2-q">{a.title}</h4>
                <p className="mtf3v2-a">{a.text}</p>
                <p className="mtf3v2-basis">n = {a.n} · {a.basis}</p>
                <QualityChips axes={a.quality} />
                {a.details.length ? <details className="mtf3v2-details"><summary>Xem căn cứ</summary><ul className="mtf3v2-list">{a.details.map((x) => <li key={x}>{x}</li>)}</ul></details> : null}
              </article>
            ))}
          </div>
          <SetupCard doc={doc} />
        </>
      ))}

      {block(sec("b"), ctx ? <>Căn cứ: {doc.bars.D} nến ngày</> : "Chưa đủ dữ liệu", (
        <div className="mtf3v2-legacy">
          {ctx && rb ? (
            <SmallTable caption="Ma trận ba khung" headings={["", ...(["D", "W", "M"] as Tf3[]).map((k) => TF_NAME[k])]} testId="mtf3-matrix">
              <tr><th scope="row">Giai đoạn</th>{(["D", "W", "M"] as Tf3[]).map((k) => <td key={k}>{STAGE_VI[ctx[k].stage]}{ctx[k].stage !== "NA" ? ` · ${ctx[k].stageAge} kỳ` : ""}</td>)}</tr>
              <tr><th scope="row">Cấu trúc Dow</th>{(["D", "W", "M"] as Tf3[]).map((k) => <td key={k}>{ctx[k].dowLabel.split(" (")[0]}{ctx[k].lastEvent ? <span className="mtf3v2-dim"> · {eventVi(ctx[k].lastEvent!.type)}</span> : null}</td>)}</tr>
              <tr><th scope="row">Xếp lớp EMA</th>{(["D", "W", "M"] as Tf3[]).map((k) => <td key={k}>{rb[k].order === 1 ? "Xếp lớp tăng" : rb[k].order === -1 ? "Xếp lớp giảm" : rb[k].order == null ? "—" : "Đan xen"}</td>)}</tr>
            </SmallTable>
          ) : <MissingNote>Chưa có ma trận ba khung.</MissingNote>}
          {rb ? <RibbonStrip ctx={rb} /> : null}
          {ctx ? <Mtf3FramesV2 ctx={ctx} /> : null}
        </div>
      ))}

      {block(sec("c"), model.book ? <>{model.book.pricePassed}/7 tiêu chí giá theo sách</> : "Chưa đối chiếu sách", (
        <>
          {model.book ? (
            <>
              <h4 className="mtf3v2-h4">Mẫu xu hướng (Trend Template) theo sách — sách tr. 101–102</h4>
              <TrendTemplateBarSvg book={model.book} />
              <ul className="mtf3v2-list" data-testid="mtf3v2-tt-list">
                {model.book.items.map((it) => <li key={it.key} title={it.note}><span aria-hidden="true">{it.ok === true ? "✓" : it.ok === false ? "✗" : "—"}</span> #{it.key.slice(1)} {it.label}{it.partialWindow ? " (tạm tính)" : ""}</li>)}
              </ul>
              <MissingNote>Lớp đối chiếu này tính riêng bằng SMA50/150/200 trên nến ngày đã đóng, khác engine MTF-v3 (EMA21/50/100 + MA200). Tiêu chí #8 (xếp hạng RS của IBD) chưa đo.{model.book.slope5mPct != null ? ` Dốc MA200 5 tháng: ${pctVi(model.book.slope5mPct)}.` : ""}</MissingNote>
              {model.rs ? (
                <SmallTable caption="Sức mạnh tương đối so VN-Index (mô tả)" headings={["Kỳ", "Mã", "VN-Index", "Chênh lệch"]} testId="mtf3v2-rs">
                  {model.rs.periods.map((p) => <tr key={p.sessions}><th scope="row">{p.sessions} phiên</th><td>{pctVi(p.stock)}</td><td>{pctVi(p.bench)}</td><td>{p.diff == null ? "—" : `${numVi(p.diff, 1)} điểm %`}</td></tr>)}
                </SmallTable>
              ) : null}
            </>
          ) : <MissingNote>Chưa có chuỗi ngày đã đóng cùng cơ sở giá nên chưa đối chiếu được với sách.</MissingNote>}
          {doc.structure ? <><h4 className="mtf3v2-h4">Dải giai đoạn khung Ngày</h4><StageRibbonSvg frame={doc.structure.frames.D} asOf={doc.asOf} />
            <ul className="mtf3v2-legend" aria-label="Chú giải giai đoạn"><li>GĐ1 Tích lũy</li><li>GĐ2 Tăng giá</li><li>GĐ3 Phân phối</li><li>GĐ4 Giảm giá</li></ul></> : null}
          {model.transition ? (
            <>
              <h4 className="mtf3v2-h4">Chuyển Giai đoạn 1 → 2 — {model.transition.passed}/{model.transition.evaluated || 6} tiêu chí đạt (sách tr. 90–92)</h4>
              <ul className="mtf3v2-list" data-testid="mtf3v2-g12">
                {model.transition.items.map((it) => <li key={it.key} title={it.note}><span aria-hidden="true">{it.ok === true ? "✓" : it.ok === false ? "✗" : "—"}</span> {it.label}</li>)}
              </ul>
              {model.transition.escaped25 != null ? <p className="mtf3v2-dim">Thoát đáy 52 tuần ≥ 25%: {model.transition.escaped25 ? "có" : "chưa"} (sách: 25%–30%).</p> : null}
            </>
          ) : null}
          {model.climax ? (
            <p className="mtf3v2-dim" data-testid="mtf3v2-climax">Kể từ đầu GĐ2 ({dateVi(model.climax.since)}): ngày giảm mạnh nhất {model.climax.maxDownDay ? `${dateVi(model.climax.maxDownDay.date)} (${pctVi(model.climax.maxDownDay.ret * 100)})` : "—"}; tuần giảm mạnh nhất {model.climax.maxDownWeek ? `${dateVi(model.climax.maxDownWeek.date)} (${pctVi(model.climax.maxDownWeek.ret * 100)})` : "—"}; {model.climax.highVolDown.length} phiên giảm kèm khối lượng lớn (≥ 2× TB50, tham số mô tả). Sách tr. 114: cảnh báo khi ngày/tuần giảm mạnh nhất xuất hiện cùng khối lượng áp đảo.</p>
          ) : null}
        </>
      ))}

      {block(sec("d"), base ? <>{base.patternLabel} · {base.footprint}</> : "Chưa có nền", (
        <>
          <div className="mtf3v2-legacy">{doc.bases ? <BasePanel D={doc.bases.D} W={doc.bases.W} levels={doc.bases.levels} close={close} /> : <MissingNote>Chưa có nền giá.</MissingNote>}</div>
          {(["D", "W"] as const).map((tf) => {
            const rows = tf === "D" ? model.ratiosD : model.ratiosW;
            return rows.length ? (
              <SmallTable key={tf} caption={`Nhịp co thắt khung ${TF_NAME[tf]} — so ngưỡng engine và ngưỡng mô tả`} headings={["Nhịp", "Độ sâu", "Tỉ lệ so nhịp trước", "Engine ≤ 0,75", "Mô tả ~nửa ≤ 0,55"]} testId={`mtf3v2-ratio-${tf}`}>
                {rows.map((r) => <tr key={r.label}><th scope="row">{r.label}</th><td>{numVi(r.depthPct, 1)}%</td><td>{r.ratioToPrev == null ? "—" : numVi(r.ratioToPrev, 3)}</td><td>{r.meetsEngine == null ? "—" : r.meetsEngine ? "đạt" : "chưa"}</td><td>{r.meetsBookHalf == null ? "—" : r.meetsBookHalf ? "đạt" : "chưa"}</td></tr>)}
              </SmallTable>
            ) : null;
          })}
          <BaseDepthScaleSvg depths={[...(doc.bases?.D ? [{ label: "Nền ngày", depthPct: doc.bases.D.depthPct }] : []), ...(doc.bases?.W ? [{ label: "Nền tuần", depthPct: doc.bases.W.depthPct }] : [])]} />
          <MissingNote>Ngưỡng 0,75 (co thắt), 0,75 (cạn khối lượng) và 1,4 (khối lượng phá vỡ) là tham số vận hành của engine; sách mô tả định tính (~một nửa, khối lượng cạn, mở rộng khi phá vỡ). Số “nền thứ N” là ước lượng theo đỉnh sóng nhỏ, khác cách đếm nền thực của sách (tr. 103–104).</MissingNote>
          {vn.maxTwoDayLimitLossPct != null ? <p className="mtf3v2-dim" data-testid="mtf3v2-t2">Rủi ro T+2: sau khi mua chưa bán được tới phiên T+2 (T+3 trước 29/08/2022). Lỗ tối đa lý thuyết sau 2 phiên kịch sàn {pctVi(vn.maxTwoDayLimitLossPct)} (sàn {vn.venue}). Thanh khoản TB20: {vn.avgValue20 == null ? "chưa đủ 20 phiên" : `${numVi(vn.avgValue20 / 1e9, 1)} tỷ đồng/phiên`}.</p> : null}
        </>
      ))}

      {block(sec("e"), doc.elliott && !("error" in doc.elliott) ? "Có đếm sóng" : "Chưa có", (
        <div className="mtf3v2-legacy">{doc.elliott && !("error" in doc.elliott) ? <ElliottConfluence e={doc.elliott} /> : <MissingNote>{replaying ? "Elliott không tính trong chế độ phát lại." : "Chưa đếm được sóng Elliott cho mã này."}</MissingNote>}</div>
      ))}

      {spaceEnabled ? block(sec("f"), "Canvas 2D · MÔ TẢ", collapsed.has("mtf3v2-f") ? null : (
        <Suspense fallback={<div role="status" aria-busy="true" data-testid="mtf3-space-loading" className="qa-missing">Đang tải mô phỏng 3D cấu trúc…</div>}>
          <StructureSpace3D key={doc.symbol} doc={doc} dailyBars={dailyBars} dailyPriceBasis={dailyPriceBasis} dailyLastPartial={dailyLastPartial} replayDate={spaceReplayDate} onJumpDate={onJumpDate} />
        </Suspense>
      )) : null}

      {block(sec("g"), `${doc.evidence?.verdicts ? Object.values(doc.evidence.verdicts).filter((v) => v === "PASS").length : 0}/6 giả thuyết ĐẠT`, (
        <div data-testid="mtf3-evidence">
          <MissingNote>{model.validationLine}. Số liệu kiểm định chạy trước khi sửa đối xứng CHoCH↓ (26/11/2026), chưa chạy lại cho bản đang hiển thị.</MissingNote>
          <SmallTable caption="Kiểm định đặt trước MTF-v3 (ngoài mẫu, sau phí)" headings={["GT", "Nội dung", "Ngoài mẫu", "Kết quả"]} testId="mtf3-prereg-table">
            {(["H1", "H2", "H3", "H4", "H5", "H6"] as const).map((k) => {
              const e = evidenceH[k], o = e?.OOS;
              return (
                <tr key={k} data-testid={`prereg-${k}`}>
                  <th scope="row">{k}</th><td>{HYPOTHESIS_VI[k]}</td>
                  <td>{o?.mean != null ? <>{pctVi(o.mean, 2)} <span className="mtf3v2-dim">[{pctVi(o.ci?.[0], 2)}; {pctVi(o.ci?.[1], 2)}] n {k === "H5" ? `${o.nF}/${o.nA}` : o.n}</span></> : "—"}</td>
                  <td>{e?.verdict === "PASS" ? "ĐẠT" : e?.verdict === "FAIL" ? "KHÔNG ĐẠT" : "chưa chạy"}</td>
                </tr>
              );
            })}
          </SmallTable>
          <details className="mtf3v2-details"><summary>Phương pháp, giai đoạn và sổ thời gian thực</summary>
            {doc.evidence?.note ? <p className="mtf3v2-dim" data-testid="mtf3-evidence-summary">{doc.evidence.note}</p> : null}
            {doc.evidence?.stageTable ? <p className="mtf3v2-dim" data-testid="mtf3-stage-table">Lợi suất vượt trội 20 phiên theo giai đoạn ngày (trong / ngoài mẫu): {(["S1", "S2", "S3", "S4"] as const).map((g) => { const r = doc.evidence.stageTable![g]; return <span key={g} className="mtf3v2-nowrap"> {STAGE_VI[g]} {pctVi(r?.IS?.mean, 2)} / {pctVi(r?.OOS?.mean, 2)};</span>; })} — chỉ MÔ TẢ.</p> : null}
            <MomentumLedgerCard m={momentum} />
          </details>
          <p className="mtf3v2-dim">Bảng này chỉ đo thành phần xu hướng và cấu trúc giá; cơ bản và chất xúc tác xem tab Cơ bản / CAN SLIM.</p>
        </div>
      ))}
    </div>
  );
}
