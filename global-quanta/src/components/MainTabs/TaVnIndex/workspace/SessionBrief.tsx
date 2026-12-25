"use client";
// T-011 P4 — thẻ "Tóm tắt phiên · mô tả" kiểu kính (ảnh tham chiếu 2): đoạn văn hai sắc độ (câu đầu trắng → phần sau xám)
// lấy NGUYÊN VĂN từ dataSummary() của Smart Note (số liệu đã tính, không AI), đường giá nhỏ 20 nến trong viên kính,
// nút kim loại "Tóm tắt bằng AI" gọi onAskAi (T-233: Tổng quan tự gọi AI, trước đó chỉ chuyển sang tab Smart Note), nút tròn "…" mở / thu câu thứ 3.
import { useId, useState } from "react";
import { MoreHorizontal, Sparkles } from "lucide-react";

interface Props {
  ticker: string;
  /** Các câu từ dataSummary(); null khi chưa có kết quả phân tích. */
  summary: string[] | null;
  /** Giá đóng cửa các nến đang vẽ (lấy 20 nến cuối). */
  closes: readonly number[];
  onAskAi?: () => void;
  /** T-233: đang chờ AI trả lời — khoá nút. */
  aiBusy?: boolean;
}

function Spark({ values }: { values: readonly number[] }) {
  const id = useId().replace(/:/g, "");
  const v = values.slice(-20).filter(Number.isFinite);
  if (v.length < 2) return null;
  const W = 96, H = 26, lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1;
  const pts = v.map((x, i) => [(i / (v.length - 1)) * W, H - 3 - ((x - lo) / span) * (H - 6)] as const);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const [ex, ey] = pts[pts.length - 1];
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" data-testid="brief-spark" style={{ overflow: "visible" }}>
      <defs><filter id={`s${id}`} x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="1.6" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter></defs>
      <path d={d} fill="none" stroke="#f5f8fa" strokeWidth={1.4} strokeLinejoin="round" strokeLinecap="round" filter={`url(#s${id})`} />
      <circle cx={ex} cy={ey} r={2.6} fill="#10161b" stroke="#fff" strokeWidth={1.3} />
    </svg>
  );
}

export default function SessionBrief({ ticker, summary, closes, onAskAi, aiBusy }: Props) {
  const [more, setMore] = useState(false);
  const n = Math.min(20, closes.length);
  const first = summary?.[0], rest = summary ? summary.slice(1, more ? undefined : 2) : [];
  return (
    <section className="tw-scope ta-brief p-3.5 space-y-3" aria-label="Tóm tắt phiên" data-testid="session-brief">
      <div className="flex items-center justify-between gap-2">
        <span className="ta-label flex items-center gap-1.5"><Sparkles className="w-3.5 h-3.5" aria-hidden="true" />Tóm tắt phiên · mô tả</span>
        <span className="text-[11px] text-slate-400 shrink-0">{ticker}</span>
      </div>
      {summary ? (
        <p className="text-[13px] leading-relaxed" data-testid="brief-text">
          <span className="text-slate-100">{first}</span>{" "}
          <span className="text-slate-400">{rest.join(" ")}</span>
        </p>
      ) : <p className="text-[12px] text-slate-400">Đang chờ kết quả phân tích…</p>}
      {n >= 2 && (
        <div className="ta-card-2 inline-flex items-center gap-2.5 px-3 py-1.5" style={{ borderRadius: 999 }}>
          <Spark values={closes} />
          <span className="text-[11px] text-slate-400">giá đóng cửa {n} nến gần nhất</span>
        </div>
      )}
      <div className="flex items-center gap-2">
        {onAskAi && (
          <button type="button" className="ta-btn-metal flex-1" onClick={onAskAi} disabled={aiBusy} data-testid="brief-ai">
            <Sparkles className={`w-4 h-4${aiBusy ? " animate-spin" : ""}`} aria-hidden="true" />{aiBusy ? "Đang tóm tắt…" : "Tóm tắt bằng AI"}
          </button>
        )}
        {summary && summary.length > 2 && (
          <button type="button" className="ta-btn-round" onClick={() => setMore((m) => !m)} aria-expanded={more}
            aria-label={more ? "Thu gọn tóm tắt" : "Xem thêm tóm tắt"} data-testid="brief-more">
            <MoreHorizontal className="w-4 h-4" />
          </button>
        )}
      </div>
      <p className="text-[11px] text-slate-500">Thử nghiệm · mô tả từ số liệu đã tính, không phải khuyến nghị.</p>
    </section>
  );
}
