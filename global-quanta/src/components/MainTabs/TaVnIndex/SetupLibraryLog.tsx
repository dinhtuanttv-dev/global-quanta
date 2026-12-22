"use client";
// Thư viện setup trong Nhật ký tín hiệu (T-206, đợt 2 T-207, FEATURE_TA_SETUP_LIBRARY, mặc định TẮT): dòng setup theo sách của mã đang xem trong
// RECENT_BARS phiên gần nhất, mỗi dòng có trích sách và nhãn kiểm định của đúng chiều. Mặc định chỉ hiện dòng đã kiểm; nút bật để xem
// cả dòng chưa kiểm. Không điểm, không xác suất (luật R5). Tính ở trình duyệt từ engine pa-book-2 có sẵn + luật VSA, nến Nhật, Darvas theo trang sách.
import { useMemo, useState } from "react";
import { BookOpen } from "lucide-react";
import { usePriceAction, type RawBar } from "../../../hooks/usePriceAction";
import {
  EVIDENCE_LABEL_VI, SETUP_BACKLOG, SETUP_LIBRARY, SETUP_LIBRARY_LABEL_VI, citationVi, scanSetupLibrary, visibleHits,
  type EvidenceStatus, type SetupHit,
} from "../../../lib/setup-library/index.ts";

export const SETUP_LOG_RECENT_BARS = 20;

const EVIDENCE_CLASS: Readonly<Record<EvidenceStatus, string>> = Object.freeze({
  pass: "text-emerald-300 border-emerald-500/40", fail: "text-rose-300 border-rose-500/40", untested: "text-slate-400 border-slate-500/40",
});
const fmt = (x: number | null) => (x === null ? "—" : x.toLocaleString("vi-VN"));

/** Phần trình bày (thuần theo props, có test). */
export function SetupLibraryList({ hits, includeUntested, onToggle }: { hits: readonly SetupHit[]; includeUntested: boolean; onToggle: (v: boolean) => void }) {
  const shown = visibleHits(hits, { includeUntested });
  const untested = hits.length - visibleHits(hits).length;
  return (
    <div style={{ background: "rgba(2,6,15,0.6)", border: "1px solid rgba(148,163,184,0.1)" }} className="rounded-xl p-3 mb-2" data-testid="setup-library-log">
      <p className="text-[11px] font-semibold text-slate-300 mb-1 flex items-center gap-1">
        <BookOpen className="w-3 h-3" /> Thư viện setup theo sách ({shown.length})
        <label className="ml-auto flex items-center gap-1 font-normal text-slate-400">
          <input type="checkbox" checked={includeUntested} onChange={(e) => onToggle(e.target.checked)} data-testid="setup-library-untested" />
          Hiện cả setup chưa kiểm ({untested})
        </label>
      </p>
      <p className="text-[11px] text-amber-300/90 mb-2" data-testid="setup-library-label">{SETUP_LIBRARY_LABEL_VI}</p>
      {shown.length === 0 ? (
        <p className="text-[11px] text-slate-500 italic py-1">
          {hits.length === 0 ? `Không có setup nào trong ${SETUP_LOG_RECENT_BARS} phiên gần nhất.` : "Chỉ có setup chưa kiểm định; bật ô bên trên để xem."}
        </p>
      ) : (
        <ul className="space-y-1.5 max-h-56 overflow-y-auto">
          {shown.map((h) => (
            <li key={h.key} data-testid="setup-library-row" data-setup={h.setupId} data-evidence={h.evidence}
              style={{ background: "rgba(14,22,38,0.7)", border: "1px solid rgba(148,163,184,0.08)" }} className="rounded-lg p-2">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] text-slate-200 leading-snug">
                  <span className="font-mono text-slate-400">{h.date}</span> · {h.nameVi} {h.direction === "bullish" ? "tăng" : "giảm"}
                  {h.stateVi ? <span className="text-slate-400"> · {h.stateVi}</span> : null}
                </p>
                <span className={`shrink-0 rounded border px-1 text-[11px] ${EVIDENCE_CLASS[h.evidence]}`} title="Nhãn kiểm định của đúng chiều setup này">{h.evidenceVi}</span>
              </div>
              <p className="text-[11px] text-slate-400 leading-snug">{h.basisVi}</p>
              <p className="text-[11px] text-slate-500 leading-snug">
                Kích hoạt {fmt(h.trigger)} · vô hiệu {fmt(h.invalidation)} · {h.citationVi}
              </p>
            </li>
          ))}
        </ul>
      )}
      <details className="mt-2">
        <summary className="text-[11px] text-slate-400 cursor-pointer">Luật của {SETUP_LIBRARY.length} setup và phần chưa mã hoá</summary>
        <ul className="mt-1 space-y-1.5" data-testid="setup-library-defs">
          {SETUP_LIBRARY.map((d) => (
            <li key={d.id} className="text-[11px] text-slate-400 leading-snug">
              <span className="text-slate-200">{d.nameVi}</span> ({EVIDENCE_LABEL_VI[d.evidence.status]}{d.evidence.test ? `, ${d.evidence.test}` : ""}): {d.ruleVi}
              <br /><span className="text-slate-500">“{d.book.quote}” — {citationVi(d)}</span>
            </li>
          ))}
          {SETUP_BACKLOG.map((b) => (
            <li key={b.nameVi} className="text-[11px] text-slate-500 leading-snug">Chưa vào thư viện: {b.nameVi} ({b.source}). {b.reasonVi}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}

/** Nối dữ liệu: chạy engine Price Action khung ngày (dùng chung hook với tab Price Action) và luật VSA trên cùng chuỗi nến. */
export default function SetupLibraryLog({ ticker, bars, priceBasis }: { ticker: string; bars: readonly RawBar[]; priceBasis: string | null }) {
  const [includeUntested, setIncludeUntested] = useState(false);
  const pa = usePriceAction({ ticker, rawBars: bars, priceBasis, timeframe: "D" });
  const hits = useMemo(() => (pa.isIndex || !pa.bars.length ? []
    : scanSetupLibrary({ bars: pa.bars, priceAction: pa.result, isClosed: pa.closed !== false }, { recentBars: SETUP_LOG_RECENT_BARS })), [pa.bars, pa.result, pa.closed, pa.isIndex]);
  return <SetupLibraryList hits={hits} includeUntested={includeUntested} onToggle={setIncludeUntested} />;
}
