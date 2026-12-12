// Bộ Lọc · PHẦN 1 — Cổng 0 v0.4 (mục 3.3): cổ phiếu đang ở đâu trong chu kỳ. Pha W1, giai đoạn mtf3, vùng điều chỉnh, sự kiện Granville v0.4,
// mức phù hợp, cờ, đa khung Tháng · Tuần · Ngày. Chỉ MÔ TẢ cho tới khi qua Cổng 1; bộ lọc nhanh theo pha chỉ làm nổi ở phần 2, không ẩn mã ở đó.
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Compass } from "lucide-react";
import { setCong0Focus, useCong0Focus, useCong0Summary } from "../../../hooks/useCong0";
import type { Cong0SummaryRow } from "../../../lib/quant-core/cong0/output";
import { PHASE_VI, STAGE_VI, TUYEN_BO } from "../../../lib/quant-core/cong0/labels";
import { FrameArrows, JoinBadge, PhaseChip, ZoneTag } from "./Cong0Cells";
import { FILTER_VI, type FilterKey } from "../../../lib/quant-core/cong0/join";
import Cong0DetailCard from "./Cong0DetailCard";

const PHASES = ["P1", "P2", "P3", "P4", "P5", "P6"] as const;
const SUIT_TONE: Record<string, string> = { "Rất phù hợp": "text-emerald-300", "Phù hợp": "text-indigo-300", "Có điều kiện": "text-amber-300", "Chỉ để thoát": "text-orange-300", "Không phù hợp": "text-rose-300" };
const PAGE = 60;

export function Cong0Table({ rows, onSelectTicker, focusTicker }: { rows: Cong0SummaryRow[]; onSelectTicker?: (t: string) => void; focusTicker?: string | null }) {
  const refs = useRef(new Map<string, HTMLTableRowElement>());
  const [detail, setDetail] = useState<string | null>(null); // thẻ chi tiết "Đa khung" (mục 7A.7) — một mã mở tại một thời điểm
  useEffect(() => { if (focusTicker) refs.current.get(focusTicker)?.scrollIntoView?.({ block: "nearest" }); }, [focusTicker]);
  return (
    <table className="w-full text-left text-[11px] border-collapse" data-testid="cong0-table">
      <thead className="sticky top-0 bg-q-surface/95">
        <tr className="border-b border-slate-800/60 text-slate-500">
          <th className="py-1.5">Mã</th><th className="py-1.5">Pha</th><th className="py-1.5" title="Tháng · Tuần · Ngày">Khung T·T·N</th>
          <th className="py-1.5">Giai đoạn</th><th className="py-1.5">Sự kiện</th><th className="py-1.5">Mức phù hợp</th><th className="py-1.5">Cờ</th>
          <th className="py-1.5" title="Bộ lọc phần 2 đang bắt mã (phía mua, cùng ngày dữ liệu); Chờ mô hình = có sự kiện mua phù hợp nhưng chưa bộ lọc nào bắt">Kết nối phần 2</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-800/30">
        {rows.map((r) => {
          const flags = [...r.co.nz, ...r.co.mauHinh, ...(r.phaLech ? ["PHA-LECH"] : []), ...(r.co.thanhKhoanThap ? ["thanh khoản thấp"] : []), ...(r.co.ketGia ? ["kẹt giá"] : [])];
          return (
            <Fragment key={r.ma}>
            <tr ref={(el) => { if (el) refs.current.set(r.ma, el); else refs.current.delete(r.ma); }}
              className={`hover:bg-q-accent/10 ${focusTicker === r.ma ? "bg-teal-500/10" : ""}`} data-testid="cong0-row">
              <td className="py-1.5"><button type="button" className="font-semibold text-slate-100 hover:text-white" onClick={() => onSelectTicker?.(r.ma)}>{r.ma}</button>
                <span className="block text-slate-600">{r.asOf.slice(0, 10)}</span></td>
              <td className="py-1.5"><PhaseChip row={r} /><ZoneTag row={r} /></td>
              <td className="py-1.5">
                <button type="button" className="text-left hover:text-white" aria-expanded={detail === r.ma} data-testid="cong0-detail-toggle"
                  title="Mở thẻ chi tiết Đa khung (Tháng · Tuần · Ngày)" onClick={() => setDetail(detail === r.ma ? null : r.ma)}>
                  <FrameArrows row={r} withLabel />
                </button>
              </td>
              <td className="py-1.5 text-slate-300" title={STAGE_VI[r.giaiDoan]}>{r.giaiDoan}</td>
              <td className="py-1.5">{r.suKien ? <span className="font-mono text-slate-200">{r.suKien.nhan}<span className="text-slate-500"> · {r.suKien.cachPhien}p trước</span></span> : <span className="text-slate-600">—</span>}</td>
              <td className="py-1.5">{r.suKien?.cuoi ? <span className={SUIT_TONE[r.suKien.cuoi]} title={r.suKien.goc !== r.suKien.cuoi ? `gốc ${r.suKien.goc}` : undefined}>{r.suKien.cuoi}</span> : <span className="text-slate-600">—</span>}</td>
              <td className="py-1.5 text-slate-400">{flags.length ? flags.join(" · ") : "—"}</td>
              <td className="py-1.5" data-testid="cong0-part2">{!r.ketNoi ? <span className="text-slate-600">—</span>
                : r.ketNoi.boLoc.length ? <span className="text-slate-300">{r.ketNoi.boLoc.map((k) => FILTER_VI[k as FilterKey] ?? k).join(" · ")}</span>
                : r.ketNoi.choMoHinh ? <JoinBadge label="CHO_MO_HINH" reason="có sự kiện mua phù hợp gần đây nhưng chưa bộ lọc nào ở phần 2 bắt được mã" />
                : <span className="text-slate-600">—</span>}</td>
            </tr>
            {detail === r.ma && <tr data-testid="cong0-detail-row"><td colSpan={8} className="py-1"><Cong0DetailCard ma={r.ma} /></td></tr>}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}

export default function Cong0Panel({ onSelectTicker }: { onSelectTicker?: (t: string) => void }) {
  const { enabled, data, error, isLoading } = useCong0Summary();
  const focus = useCong0Focus();
  const [open, setOpen] = useState(true);
  const [onlyEvent, setOnlyEvent] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const rows = useMemo(() => {
    const xs = (data?.rows ?? []).filter((r) => (!focus.phase || r.pha === focus.phase) && (!onlyEvent || r.suKienMuaGanDay));
    return xs.sort((a, b) => Number(b.suKienMuaPhuHop) - Number(a.suKienMuaPhuHop) || (a.suKien?.cachPhien ?? 1e9) - (b.suKien?.cachPhien ?? 1e9) || a.ma.localeCompare(b.ma));
  }, [data, focus.phase, onlyEvent]);
  const counts = useMemo(() => { const m = new Map<string, number>(); for (const r of data?.rows ?? []) m.set(r.pha, (m.get(r.pha) ?? 0) + 1); return m; }, [data]);
  // chọn mã ở phần 2 -> mở rộng danh sách để dòng của mã có mặt
  const focusIdx = focus.ticker ? rows.findIndex((r) => r.ma === focus.ticker) : -1;
  const shown = rows.slice(0, Math.max(limit, focusIdx + 1));
  if (!enabled) return null; // Gateway đặt FEATURE_CONG0=0 (tắt khẩn): giữ giao diện như trước tích hợp

  return (
    <section className="rounded-lg border border-slate-800/60 bg-q-surface p-2 mb-2" data-testid="cong0-panel" aria-label="Phần 1 · Cổng 0 v0.4">
      <header className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex items-center gap-1 text-[11px] font-bold text-slate-200">
          <ChevronDown className={`w-3 h-3 transition-transform ${open ? "" : "-rotate-90"}`} /><Compass className="w-3 h-3 text-teal-300" /> Phần 1 · Pha và chu kỳ (Cổng 0 v0.4)
        </button>
        <span className="text-[11px] px-1.5 py-0.5 rounded border border-slate-600/60 text-slate-300 font-bold" title="Chưa qua Cổng 1: mọi nhãn chỉ có tính mô tả">MÔ TẢ</span>
        {data && <span className="text-[11px] text-slate-500">{data.rows.length} mã · {data.asOf.slice(0, 10)} · quy tắc {data.ruleVersion}</span>}
      </header>
      {open && (
        <div className="mt-2 space-y-2">
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Lọc nhanh theo pha">
            {PHASES.map((p) => (
              <button key={p} type="button" aria-pressed={focus.phase === p} onClick={() => setCong0Focus({ phase: focus.phase === p ? null : p })} title={PHASE_VI[p]}
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${focus.phase === p ? "text-teal-200 border-teal-400/50 bg-teal-500/15" : "text-slate-400 border-slate-700/60"}`} data-testid={`cong0-phase-${p}`}>
                {p}{counts.get(p) ? ` · ${counts.get(p)}` : ""}
              </button>
            ))}
            <button type="button" aria-pressed={onlyEvent} onClick={() => setOnlyEvent(!onlyEvent)}
              className={`ml-2 px-2 py-0.5 rounded-full text-[11px] font-bold border ${onlyEvent ? "text-emerald-300 border-emerald-400/40 bg-emerald-500/10" : "text-slate-400 border-slate-700/60"}`}>Có sự kiện mua gần đây</button>
            {focus.phase && <span className="text-[11px] text-slate-500">Phần 2 đang làm nổi mã ở {focus.phase}</span>}
          </div>
          {isLoading && <p className="text-[11px] text-slate-500">Đang tải phần 1…</p>}
          {error && <p className="text-[11px] text-amber-300">Chưa tải được phần 1 ({error.message}). Phần 2 vẫn chạy bình thường.</p>}
          {data && (
            <div className="max-h-[360px] overflow-auto">
              <Cong0Table rows={shown} onSelectTicker={onSelectTicker} focusTicker={focus.ticker} />
              {rows.length > shown.length && <button type="button" className="mt-1 text-[11px] text-indigo-300" onClick={() => setLimit(limit + PAGE)}>Xem thêm {Math.min(PAGE, rows.length - shown.length)} mã</button>}
            </div>
          )}
          <p className="text-[11px] text-slate-500 leading-snug" data-testid="cong0-disclaimer">{data?.tuyenBo ?? TUYEN_BO}</p>
        </div>
      )}
    </section>
  );
}
