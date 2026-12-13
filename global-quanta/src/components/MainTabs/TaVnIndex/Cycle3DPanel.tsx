// Tab Kỹ thuật › Chu kỳ 3D — Cycle3D v1.3: nhãn đồng thuận của năm trường phái (khung Tuần) toàn universe, và bảng 3D của một mã
// (quỹ đạo 3D + biểu đồ nến tuần đồng bộ, theo trang giao diện mẫu v1.3). Mở tab là thấy ngay bảng 3D của mã đứng đầu danh sách;
// bấm mã khác trong bảng hoặc gõ mã vào ô tìm để đổi. Chỉ hiện khi Gateway bật FEATURE_CYCLE3D. Mọi nhãn MÔ TẢ cho tới khi giả thuyết tương ứng ĐẠT trên tập khóa; cửa sổ thời gian chỉ hiện khi
// C3D/H-ENS-3 ĐÃ KIỂM ĐỊNH. Không ẩn, không chặn, không đổi thứ tự mã của bộ lọc nào.
import { lazy, Suspense, useMemo, useState } from "react";
import { Boxes, ChevronDown, Search } from "lucide-react";
import { useCycle3dDetail, useCycle3dSummary, windowAllowed } from "../../../hooks/useCycle3d";
import { C3D_FLAG_VI, C3D_LABEL_VI, C3D_SCHOOL_VI as SCHOOL_VI, C3D_STATE_VI, ConsensusChip, EvidenceChip, unclearWhy } from "./Cycle3dCells";

const Cycle3DCube = lazy(() => import("./Cycle3DCube"));
const LABELS = ["DONG_THUAN_4", "DONG_THUAN_3", "LECH_NGUOC", "CHUA_RO", "THIEU_TIN_HIEU"] as const;
const PAGE = 60;

function Detail({ symbol, onSelectTicker }: { symbol: string; onSelectTicker?: (t: string) => void }) {
  const { data, error, isLoading } = useCycle3dDetail(symbol);
  if (isLoading) return <p className="text-[11px] text-slate-500" data-testid="c3d-detail-loading">Đang tính bảng 3D của {symbol} (quỹ đạo và trạng thái 104 tuần)…</p>;
  if (error) return <p className="text-[11px] text-amber-300" data-testid="c3d-detail-error">Chưa vẽ được bảng 3D của {symbol}: {/404|không đủ|chưa đủ/i.test(error.message) ? "mã chưa đủ dữ liệu (cần khoảng 40 tuần đã đóng) hoặc không có trong kho." : error.message}</p>;
  if (!data) return null;
  const showWin = windowAllowed(data.statuses);
  return (
    <div className="space-y-2" data-testid="c3d-detail">
      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <span className="text-slate-500">Bảng 3D của</span>
        <button type="button" className="text-sm font-bold text-slate-100 underline-offset-2 hover:underline" onClick={() => onSelectTicker?.(symbol)} title="Mở mã này ở các tab khác">{symbol}</button>
        <ConsensusChip row={data.row} />
        <span className="text-slate-500">phiên {data.asOf ?? "—"}</span>
      </div>
      <Suspense fallback={<p className="text-[11px] text-slate-500">Đang tải bảng 3D…</p>}><Cycle3DCube trajectory={data.trajectory} history={data.history} structure={data.structure} symbol={symbol} live={data.row} /></Suspense>
      <div className="space-y-1 rounded-lg border border-slate-800/60 bg-q-surface p-2 text-[11px]">
        <table className="w-full text-left">
          <thead><tr className="text-slate-500"><th>Trường phái (Tuần)</th><th>Nhãn</th><th>Trạng thái</th></tr></thead>
          <tbody>
            {data.views.W.map((v) => (
              <tr key={v.school} className="border-t border-slate-800/40" data-testid="c3d-school">
                <td className="py-0.5 text-slate-300">{SCHOOL_VI[v.school] ?? v.school}</td>
                <td className="py-0.5 font-mono text-slate-200">{v.nativeLabel}</td>
                <td className="py-0.5 text-slate-400">{C3D_STATE_VI[v.state] ?? v.state}{v.state === "KHONG_RO" && v.votes && unclearWhy(v.warnings) ? <span className="block text-slate-500" data-testid="c3d-unclear-why">{unclearWhy(v.warnings)}</span> : null}{v.window && showWin ? <span className="block text-teal-300" data-testid="c3d-window">cửa sổ đáy {v.window.from} → {v.window.to}{v.window.prob != null ? ` · ${(v.window.prob * 100).toFixed(0)}%` : ""}</span> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!showWin && <p className="text-slate-500" data-testid="c3d-window-hidden">Cửa sổ thời gian đang ẩn: giả thuyết C3D/H-ENS-3 chưa đạt trên tập khóa.</p>}
        {data.ensemble.flags.length > 0 && <p className="text-amber-300/90">{data.ensemble.flags.map((f) => C3D_FLAG_VI[f] ?? f).join(" · ")}</p>}
      </div>
    </div>
  );
}

export default function Cycle3DPanel({ onSelectTicker }: { onSelectTicker?: (t: string) => void }) {
  const { enabled, data, error, isLoading } = useCycle3dSummary();
  const [open, setOpen] = useState(true);
  const [label, setLabel] = useState<string | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const query = q.trim().toUpperCase();
  const byLabel = useMemo(() => (data?.rows ?? []).filter((r) => !label || r.nhan === label).sort((a, b) => b.k - a.k || a.ma.localeCompare(b.ma)), [data, label]);
  const rows = useMemo(() => (query ? byLabel.filter((r) => r.ma.startsWith(query)) : byLabel), [byLabel, query]);
  if (!enabled) return null;
  const shown = rows.slice(0, limit);
  // Chưa chọn mã thì mở sẵn mã đứng đầu danh sách (đồng thuận mạnh nhất), để vào tab là thấy ngay bảng 3D.
  // Mã tự chọn KHÔNG đi theo chữ đang gõ trong ô tìm: mỗi lần đổi mã là một lần Gateway tính chi tiết (vài giây), nên chỉ vẽ mã mới khi bấm Enter hoặc bấm hàng.
  const active = pick ?? byLabel[0]?.ma ?? null;
  const submit = () => { if (/^[A-Z0-9]{2,10}$/.test(query)) setPick(rows.find((r) => r.ma === query)?.ma ?? rows[0]?.ma ?? query); };
  return (
    <section className="rounded-lg border border-slate-800/60 bg-q-surface p-2 mb-2" data-testid="c3d-panel" aria-label="Chu kỳ 3D · Đồng thuận năm trường phái">
      <header className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex items-center gap-1 text-[11px] font-bold text-slate-200">
          <ChevronDown className={`w-3 h-3 transition-transform ${open ? "" : "-rotate-90"}`} /><Boxes className="w-3 h-3 text-teal-300" /> Chu kỳ 3D · Đồng thuận năm trường phái (v1.3)
        </button>
        <EvidenceChip level="MO_TA" />
        {data && <span className="text-[11px] text-slate-500">{data.rows.length} mã · {data.asOf?.slice(0, 10)} · quy tắc {data.ruleVersion}</span>}
      </header>
      {open && (
        <div className="mt-2 space-y-2">
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Lọc theo nhãn đồng thuận">
            {LABELS.map((l) => (
              <button key={l} type="button" aria-pressed={label === l} onClick={() => setLabel(label === l ? null : l)}
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${label === l ? "text-teal-200 border-teal-400/50 bg-teal-500/15" : "text-slate-400 border-slate-700/60"}`} data-testid={`c3d-label-${l}`}>
                {C3D_LABEL_VI[l]}{data?.counts?.[l] ? ` · ${data.counts[l]}` : ""}
              </button>
            ))}
            <label className="ml-auto inline-flex items-center gap-1 rounded-full border border-slate-700/60 px-2 py-0.5 text-[11px] text-slate-400">
              <Search className="w-3 h-3" aria-hidden="true" />
              <input value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
                placeholder="Tìm mã, Enter để vẽ" aria-label="Tìm mã để vẽ bảng 3D" className="w-32 bg-transparent text-slate-200 outline-none placeholder:text-slate-500" data-testid="c3d-search" />
            </label>
          </div>
          {isLoading && <p className="text-[11px] text-slate-500">Đang tải…</p>}
          {error && <p className="text-[11px] text-amber-300">Chưa tải được bản tóm tắt ({error.message}). Các bộ lọc khác vẫn chạy bình thường.</p>}
          {data && (
            <div className="max-h-[300px] overflow-auto">
              <table className="w-full text-left text-[11px] border-collapse" data-testid="c3d-table">
                <thead className="sticky top-0 bg-q-surface/95"><tr className="border-b border-slate-800/60 text-slate-500"><th className="py-1">Mã</th><th className="py-1">Đồng thuận</th><th className="py-1">Weinstein · Cổng 0 · Wyckoff · Chu kỳ</th></tr></thead>
                <tbody className="divide-y divide-slate-800/30">
                  {shown.map((r) => (
                    <tr key={r.ma} className={`hover:bg-q-accent/10 ${active === r.ma ? "bg-teal-500/10" : ""}`} data-testid="c3d-row" aria-selected={active === r.ma}>
                      <td className="py-1"><button type="button" className="font-semibold text-slate-100" onClick={() => setPick(r.ma)} aria-label={`Vẽ bảng 3D của ${r.ma}`}>{r.ma}</button></td>
                      <td className="py-1"><ConsensusChip row={r} /></td>
                      <td className="py-1 font-mono text-slate-400">{["weinstein", "cong0", "wyckoff", "timeCycle"].map((s) => r.w?.[s as keyof typeof r.w] ?? "—").join(" · ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {rows.length > shown.length && <button type="button" className="mt-1 text-[11px] text-indigo-300" onClick={() => setLimit(limit + PAGE)}>Xem thêm {Math.min(PAGE, rows.length - shown.length)} mã</button>}
            </div>
          )}
          {data && !rows.length && <p className="text-[11px] text-slate-500" data-testid="c3d-empty">Không có mã nào khớp bộ lọc{query ? ` và ô tìm "${query}" (Enter để vẽ thẳng mã này)` : ""}.</p>}
          {active && <Detail key={active} symbol={active} onSelectTicker={onSelectTicker} />}
          <p className="text-[11px] text-slate-500 leading-snug" data-testid="c3d-disclaimer">{data?.tuyenBo ?? "Nhãn đồng thuận chỉ mô tả trạng thái của năm trường phái; chưa kiểm định trên tập khóa, không phải khuyến nghị mua bán."}</p>
        </div>
      )}
    </section>
  );
}
