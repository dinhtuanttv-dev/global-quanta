// T-058 — thẻ "Trạng thái dòng tiền" (FS-v1) + dải nhịp 20 phiên. Chỉ dựng khi FEATURE_TA_FLOW_STATE bật (FlowCenter prop v2).
// Mô tả, chưa kiểm định: màu chỉ phân biệt nghiêng, không phải tín hiệu mua / bán.
import type { FlowSeriesDay } from "../../../../hooks/useResearch";
import { classifyFlowDay, flowReasons, type FlowStateView, type FlowStateId } from "./flowState";

const fin = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const pct = (x: number | null | undefined, d = 1) => (fin(x) ? `${(x * 100).toLocaleString("vi-VN", { maximumFractionDigits: d })}%` : "—");
const BIAS_FILL = { 1: "rgba(52,211,153,0.55)", [-1]: "rgba(251,113,133,0.55)", 0: "rgba(148,163,184,0.30)" } as const;
const SHORT: Record<FlowStateId, string> = { KEO: "K", DE: "Đ", HAP_THU_BAN: "H", CHAN_MUA: "C", GOM: "G", XA: "X", CAN_KL: "·", LAN_LON: "~" };

export interface FlowStateContext {
  /** Vị trí giá so vùng giá trị (Cấu trúc, khung chart). */
  position: "above" | "below" | "inside" | null;
  /** Khối ngoại ròng 5 phiên (đồng), null = thiếu. */
  foreign5: number | null;
  /** Biến động giá phiên mới nhất (%) và vị trí đóng cửa trong nến (−1..+1). */
  changePct: number | null;
  clv: number | null;
  /** Tín hiệu sổ đang bật trong phiên mới nhất (nhãn). */
  activeSignals: string[];
  asOf: string | null;
}

export function FlowStateCard({ view, ctx }: { view: FlowStateView | null; ctx: FlowStateContext }) {
  const st = view?.latest?.state ?? null;
  if (!view || !view.latest) return <p className="text-slate-400" data-testid="flow-state-empty">Chưa có chuỗi dòng tiền đã chốt cho mã này (kho research).</p>;
  const last = view.latest;
  const ctxBits: string[] = [];
  if (ctx.position) ctxBits.push(ctx.position === "below" ? "giá dưới vùng giá trị" : ctx.position === "above" ? "giá trên vùng giá trị" : "giá trong vùng giá trị");
  if (fin(ctx.foreign5) && st && st.bias !== 0) ctxBits.push(Math.sign(ctx.foreign5) === st.bias ? "khối ngoại 5 phiên cùng chiều" : "khối ngoại 5 phiên NGƯỢC chiều");
  if (fin(ctx.changePct)) ctxBits.push(`phiên ${ctx.changePct >= 0 ? "+" : ""}${ctx.changePct.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}%${fin(ctx.clv) ? `, đóng cửa ${ctx.clv >= 0.3 ? "gần đỉnh" : ctx.clv <= -0.3 ? "gần đáy" : "giữa"} nến` : ""}`);
  return (
    <div className="rounded-md p-2 space-y-1" style={{ background: "var(--q-surface-2)", border: "1px solid var(--q-line-2)" }} data-testid="flow-state">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-slate-400">Trạng thái dòng tiền {last.date}:</span>
        <b className="text-[14px] text-slate-100" data-testid="flow-state-label">{st ? st.label : "Chưa đủ dữ liệu"}</b>
        {st && <span className="text-slate-300">— {st.reading}</span>}
        <span className="ml-auto text-slate-500">luật FS-v1 · Mô tả, chưa kiểm định</span>
      </div>
      {st && <p className="text-slate-300" data-testid="flow-state-reasons">Vì: {flowReasons(view.latestInputs).join(" · ")}</p>}
      {st && st.bias !== 0 && (
        <p className="text-slate-300" data-testid="flow-state-streak">Độ bền: {view.streak} phiên liên tiếp nghiêng {st.bias > 0 ? "mua" : "bán"}{view.lastFlipDate ? ` · lần nghiêng ngược gần nhất ${view.lastFlipDate}` : " · không có phiên nghiêng ngược trong 20 phiên"}</p>
      )}
      <p className="text-slate-300" data-testid="flow-state-who">
        Ai (20 phiên, % KL khớp liên tục): lệnh lớn {pct(view.large20Pct)} · lệnh nhỏ {pct(view.small20Pct)}{view.bigSmallSplit ? " · hai nhóm NGƯỢC chiều" : ""}
        {view.hmm && <> · HMM: {view.hmm === "ACC" ? "tích luỹ" : "phân phối"} ({view.netIntent?.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}) — IFE_INTENT không có lợi thế trong sổ (T+10 50,2% vs nền 49,5%)</>}
      </p>
      {ctxBits.length > 0 && <p className="text-slate-400" data-testid="flow-state-ctx">Bối cảnh: {ctxBits.join(" · ")}.</p>}
      {ctx.activeSignals.length > 0 && <p className="text-slate-400" data-testid="flow-state-signals">Tín hiệu sổ đang bật {ctx.asOf ?? ""}: {ctx.activeSignals.join(", ")} (bậc bằng chứng xem mục Bằng chứng / tab tương ứng).</p>}
      <p className="text-slate-500">"Lệnh lớn" = lệnh vượt ngưỡng phân vị KL theo phút của chính mã, không phải danh tính tổ chức. Trạng thái mô tả phiên đã qua, không dự báo giá: backtest FS-v1 không thấy vượt trội T+5 / T+10 ở trạng thái nào (sau Kéo / Đè giá còn đảo nhẹ ở T+1).</p>
    </div>
  );
}

const ROW_H = 16, LABEL_W = 132, W = 640;
/** Dải nhịp: mỗi cột một phiên (cùng trục ngày), mỗi hàng một chuỗi. Ô trống = thiếu dữ liệu (không vẽ 0). */
export function FlowStrip({ series, foreign }: { series: FlowSeriesDay[]; foreign: { date: string; netVal: number }[] }) {
  const days = [...series].sort((a, b) => (a.date < b.date ? -1 : 1));
  if (days.length < 2) return null;
  const fMap = new Map(foreign.map((f) => [f.date.slice(0, 10), f.netVal]));
  const cv = (d: FlowSeriesDay) => (fin(d.continuousVolume) && d.continuousVolume > 0 ? d.continuousVolume : null);
  const ratio = (a: number | null, d: FlowSeriesDay) => { const c = cv(d); return fin(a) && c ? a / c : null; };
  const rows: { label: string; vals: (number | null)[]; fmt: (x: number) => string }[] = [
    { label: "Lợi suất phiên", vals: days.map((d) => (fin(d.ret) ? d.ret : null)), fmt: (x) => pct(x, 2) },
    { label: "Delta chủ động % KL", vals: days.map((d) => ratio(d.delta, d)), fmt: (x) => pct(x) },
    { label: "Lệnh lớn % KL", vals: days.map((d) => ratio(d.largeDelta, d)), fmt: (x) => pct(x) },
    { label: "Lệnh nhỏ % KL", vals: days.map((d) => ratio(d.smallDelta, d)), fmt: (x) => pct(x) },
    { label: "Ngoại ròng (tỷ)", vals: days.map((d) => (fMap.has(d.date) && fMap.get(d.date) !== 0 ? fMap.get(d.date)! : null)), fmt: (x) => (x / 1e9).toLocaleString("vi-VN", { maximumFractionDigits: 1 }) },
  ];
  const colW = (W - LABEL_W) / days.length;
  const H = ROW_H * (rows.length + 1) + 14;
  return (
    <div data-testid="flow-strip">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Nhịp dòng tiền 20 phiên">
        <text x={0} y={ROW_H - 4} fontSize={10} fill="rgb(148,163,184)">Trạng thái FS-v1</text>
        {days.map((d, i) => {
          const st = classifyFlowDay(d);
          return (
            <g key={d.date} data-testid="flow-strip-state">
              <rect x={LABEL_W + i * colW + 1} y={2} width={colW - 2} height={ROW_H - 4} rx={2} fill={st ? BIAS_FILL[st.bias] : "transparent"} stroke="rgba(148,163,184,0.25)"><title>{`${d.date}: ${st ? st.label : "thiếu dữ liệu"}`}</title></rect>
              {st && <text x={LABEL_W + i * colW + colW / 2} y={ROW_H - 5} fontSize={9} textAnchor="middle" fill="rgb(226,232,240)">{SHORT[st.id]}</text>}
            </g>
          );
        })}
        {rows.map((r, k) => {
          const y0 = ROW_H * (k + 1), mid = y0 + ROW_H / 2;
          const max = Math.max(...r.vals.filter(fin).map(Math.abs), 1e-12);
          return (
            <g key={r.label}>
              <text x={0} y={mid + 3} fontSize={10} fill="rgb(148,163,184)">{r.label}</text>
              <line x1={LABEL_W} x2={W} y1={mid} y2={mid} stroke="rgba(148,163,184,0.25)" />
              {r.vals.map((v, i) => {
                if (!fin(v)) return null;
                const h = Math.max(1, (Math.abs(v) / max) * (ROW_H / 2 - 1));
                return <rect key={i} x={LABEL_W + i * colW + colW * 0.2} width={colW * 0.6} y={v >= 0 ? mid - h : mid} height={h} fill={v >= 0 ? BIAS_FILL[1] : BIAS_FILL[-1]}><title>{`${days[i].date} · ${r.label}: ${r.fmt(v)}`}</title></rect>;
              })}
            </g>
          );
        })}
        <text x={LABEL_W} y={H - 2} fontSize={9} fill="rgb(100,116,139)">{days[0].date}</text>
        <text x={W} y={H - 2} fontSize={9} textAnchor="end" fill="rgb(100,116,139)">{days[days.length - 1].date}</text>
      </svg>
      <p className="text-slate-500">Mỗi hàng chuẩn hoá theo giá trị lớn nhất của chính hàng đó trong 20 phiên. K Kéo · Đ Đè · H Hấp thụ bán · C Chặn mua · G Gom âm thầm · X Xả âm thầm · · Cạn KL · ~ Lẫn lộn. Rê chuột để xem số.</p>
    </div>
  );
}
