// T-093 — thẻ cấu trúc Dow ba khung cho Cấu trúc MTF v2: thuật ngữ Việt chuẩn (bỏ chữ Nhật), chữ ≥ 11px, không màu chữ xanh nhấn.
// Dữ liệu vẫn lấy nguyên từ engine mtf3 (Context3); chỉ đổi cách trình bày.
import type { Context3, FrameSnapshot, Tf3 } from "../../../../hooks/useStructure3";
import { eventVi, STAGE_VI, TERMS } from "../../../../lib/mtf3-vn";
import { dateVi, numVi } from "../shared/analysisUi";

const TF_NAME: Record<Tf3, string> = { D: "Ngày", W: "Tuần", M: "Tháng" };
const UNIT: Record<Tf3, string> = { D: "phiên", W: "tuần", M: "tháng" };
/** Bỏ chữ Hán / Kana (kể cả trong ngoặc) còn sót trong nhãn của engine. */
export const stripCjk = (s: string): string => s.replace(/\s*[（(][^）)]*[\u3040-\u30ff\u3400-\u9fff][^）)]*[）)]/g, "").replace(/[\u3040-\u30ff\u3400-\u9fff]+/g, "").replace(/\s{2,}/g, " ").trim();
const px = (x: number | null | undefined) => numVi(x, x != null && x < 100 ? 2 : 0);

function Card({ f }: { f: FrameSnapshot }) {
  const n = f.template.length;
  return (
    <article className="mtf3v2-frame" data-testid={`frame-${f.tf}`}>
      <h5 className="mtf3v2-h5">{TF_NAME[f.tf]}</h5>
      <p className="mtf3v2-frame-line"><strong>{STAGE_VI[f.stage] ?? f.stage}</strong>{f.stage !== "NA" ? <span className="mtf3v2-dim"> · {f.stageAge} {UNIT[f.tf]}</span> : null}</p>
      <p className="mtf3v2-frame-line">{stripCjk(f.dowLabel)}</p>
      <dl className="mtf3v2-dl">
        {f.protectedLow != null ? <><dt>{TERMS.protectedLow}</dt><dd>{px(f.protectedLow)}</dd></> : null}
        {f.pullbackHigh != null ? <><dt>{TERMS.pullbackHigh}</dt><dd>{px(f.pullbackHigh)}</dd></> : null}
        <dt>Đỉnh sóng</dt><dd>{px(f.lastHigh)}</dd>
        <dt>Đáy sóng</dt><dd>{px(f.lastLow)}</dd>
      </dl>
      {f.lastEvent ? <p className="mtf3v2-dim">{eventVi(f.lastEvent.type)} · {f.lastEvent.ago === 0 ? "kỳ này" : `${f.lastEvent.ago} ${UNIT[f.tf]} trước`} ({dateVi(f.lastEvent.date)})</p> : null}
      {n > 0 ? <p className="mtf3v2-dim" title={f.template.map((c) => `${c.ok ? "✓" : c.ok === false ? "✗" : "—"} ${stripCjk(c.text)}`).join("\n")}>Mẫu xu hướng của engine (EMA): {f.templateScore}/{n}</p> : null}
    </article>
  );
}

export default function Mtf3FramesV2({ ctx }: { ctx: Context3 }) {
  const tr = ctx.trigger;
  return (
    <section className="mtf3v2-frames" data-testid="structure-frames" aria-label="Cấu trúc Dow và giai đoạn ba khung">
      <Card f={ctx.D} /><Card f={ctx.W} /><Card f={ctx.M} />
      <article className="mtf3v2-frame" data-testid="mtf3v2-trigger">
        <h5 className="mtf3v2-h5">Chân dưới đổi theo chân trên</h5>
        <p className="mtf3v2-frame-line" data-testid="mtf-trigger-side"><strong>{tr.side === "L" ? `Ngày vừa đổi chiều tăng cùng Tuần${tr.ago ? ` · ${tr.ago} phiên` : " · phiên này"}` : tr.side === "S" ? `Ngày vừa đổi chiều giảm cùng Tuần${tr.ago ? ` · ${tr.ago} phiên` : " · phiên này"}` : "Chưa có tín hiệu đổi chiều đồng thuận"}</strong></p>
        <ul className="mtf3v2-list">{tr.steps.map((s) => <li key={s.key}><span aria-hidden="true">{s.ok ? "✓" : "○"}</span> {stripCjk(s.text)}</li>)}</ul>
      </article>
    </section>
  );
}
