"use client";
// Smart Note — bảng chi tiết tab Kỹ thuật.
// N0 (28/11/2026, Smart Note v2): tóm tắt dựng TỪ SỐ LIỆU ĐÃ TÍNH luôn hiện (không phụ thuộc AI); nút AI chuyển sang Gemini trên
// Gateway (Q4, cần đăng nhập) thay địa chỉ /api/chat cũ đã hỏng (404 / 500); giao diện theo chuẩn dự án (chữ ≥ 11px, không vàng trang trí).
// N2 (cùng ngày): phần "Mô hình bộ lọc phát hiện" (PatternNotes) nằm trên phần tóm tắt.
// T-233 (25/12/2026): tóm tắt số liệu + nút AI chuyển sang tab Tổng quan (InspectorOverview); Smart Note trong bảng chi tiết chỉ còn
// mô hình. Bố cục cổ điển (không có tab Tổng quan) truyền `summary` để giữ nguyên phần tóm tắt như trước.
import { useState, type ReactNode } from "react";
import { Sparkles, ChevronDown, ChevronUp, RefreshCw, Bot } from "lucide-react";
import { WYCKOFF_PHASE_LABEL, type WyckoffResult } from "../../../lib/ta-command-center/detectors/wyckoffDetector";
import type { SmcState } from "../../../lib/ta-command-center/AnalysisController";
import type { VsaSignal as VSASignal } from "../../../lib/quant-core";
import type { RsiResult, MacdResult, AdxResult } from "../../../lib/ta-command-center/detectors/technicalOscillators";
import { narratePatternNotes } from "../../../hooks/usePatternNotes";
// T-236 (L11): nhãn ADX tiếng Việt dùng chung với Bản tin (trước đây in mã thô "trung_binh" và ngưỡng khác: 15,3 là "trung_binh" ở đây, "xu hướng yếu" ở Bản tin).
import { adxBriefLabel } from "../../../lib/ta-command-center/brief/composeBrief";

/** Số liệu đã tính để dựng tóm tắt / lời nhắc AI (Wyckoff · SMC · VSA · RSI / MACD / ADX). */
export interface SummaryData {
  ticker: string;
  wyckoff: WyckoffResult;
  smc: SmcState;
  vsa: VSASignal[];
  rsi: RsiResult;
  macd: MacdResult;
  adx: AdxResult;
}
type Props = SummaryData;

interface PanelProps {
  /** Super Chart SC4: hiển thị ngay trong bảng chi tiết (không đè lên nến, không thu gọn). */
  inline?: boolean;
  ticker: string;
  /** T-233: chỉ bố cục cổ điển truyền — hiện tóm tắt số liệu + nút AI dưới phần mô hình. */
  summary?: SummaryData | null;
  /** Smart Note v2 (N2): khối mô hình bộ lọc phát hiện. */
  children?: ReactNode;
}

// Prompt CHỈ chứa số liệu đã tính, kèm nhãn nguồn gốc (DERIVED/INFERRED) — AI không được bịa thêm số.
export function buildPrompt(p: Props): string {
  const lastVsa = p.vsa[p.vsa.length - 1];
  const lastOb = p.smc.obs[p.smc.obs.length - 1];
  const t = p.smc.totals;
  return [
    `Bạn là chuyên gia phân tích kỹ thuật chứng khoán Việt Nam. Dưới đây là dữ liệu ĐÃ TÍNH cho mã ${p.ticker}. CHỈ dùng đúng các số này, KHÔNG tự đưa ra giá mục tiêu hay xác suất không có trong danh sách:`,
    p.wyckoff.status === "historical"
      ? `- Wyckoff (INFERRED): CHƯA XÁC ĐỊNH pha hiện tại — cấu trúc gần nhất đã hết hiệu lực (${p.wyckoff.statusReason ?? "lịch sử"}). KHÔNG được mô tả cấu trúc cũ như pha hiện tại.`
      : p.wyckoff.status === "insufficient"
        ? `- Wyckoff (INFERRED): chưa đủ bằng chứng để xác định pha (${p.wyckoff.statusReason ?? "thiếu dữ liệu"}).`
        : `- Wyckoff (INFERRED — suy luận mẫu hình giá/khối lượng, không phải dòng tiền tổ chức thật): ${WYCKOFF_PHASE_LABEL[p.wyckoff.phase]}${p.wyckoff.wyckoffPhase ? ` (Phase ${p.wyckoff.wyckoffPhase})` : ""}; ${p.wyckoff.status ? (p.wyckoff.statusReason ?? "") : `sự kiện khớp mẫu ${p.wyckoff.confidenceScore}% (không phải xác suất)`}. Kiểm định 10/2024–10/2026: nhãn pha chưa có lợi thế dự báo nhất quán.`,
    `- SMC (DERIVED): ${t.obs} Order Block, ${t.fvgs} FVG, ${t.bos} BOS, ${t.choch} CHoCH trên toàn bộ dữ liệu.${lastOb ? ` OB gần nhất: ${lastOb.type}, vùng ${lastOb.bottom.toLocaleString("vi-VN")}–${lastOb.top.toLocaleString("vi-VN")}.` : ""}`,
    `- VSA (DERIVED): ${lastVsa ? `${lastVsa.type} ngày ${lastVsa.date}` : "chưa có tín hiệu gần đây"}.`,
    `- RSI(14) (DERIVED): ${p.rsi.latest === null ? "chưa đủ dữ liệu" : p.rsi.flat ? "không xác định — giá không biến động 14 phiên (quy ước 50)" : p.rsi.latest.toFixed(1)}.`,
    `- MACD(12,26,9) (DERIVED): histogram ${p.macd.latest.histogram !== null ? p.macd.latest.histogram.toFixed(2) : "chưa đủ dữ liệu"}.`,
    `- ADX(14) (DERIVED): ${p.adx.latest !== null ? `${p.adx.latest.toFixed(1)} (${adxBriefLabel(p.adx.latest)})` : "chưa đủ dữ liệu — không kết luận độ mạnh xu hướng"}.`,
    ``,
    `Viết đúng 3 câu: Câu 1 trạng thái chu kỳ Wyckoff. Câu 2 xác nhận từ SMC/VSA hoặc động lượng (RSI/MACD/ADX). Câu 3 vùng giá quan trọng hoặc rủi ro cấu trúc. KHÔNG khuyến nghị mua/bán, KHÔNG bịa số liệu ngoài danh sách.`,
  ].join("\n");
}

/** Dữ kiện đã tính (các dòng "- …" của buildPrompt) — gửi kèm lời nhắc AI trên Gateway. */
export const promptFacts = (p: Props) => buildPrompt(p).split("\n").filter((l) => l.startsWith("- ")).map((l) => l.slice(2));

const vn = (v: number, d = 1) => v.toLocaleString("vi-VN", { maximumFractionDigits: d, minimumFractionDigits: d });
/** N0: tóm tắt 3 câu dựng thẳng từ số liệu đã tính — luôn hiện, không gọi AI, không thêm số ngoài dữ liệu. */
export function dataSummary(p: Props): string[] {
  const w = p.wyckoff;
  const s1 = w.status === "historical" ? `Wyckoff: chưa xác định pha hiện tại — cấu trúc gần nhất đã hết hiệu lực${w.statusReason ? ` (${w.statusReason})` : ""}.`
    : w.status === "insufficient" ? `Wyckoff: chưa đủ bằng chứng để xác định pha${w.statusReason ? ` (${w.statusReason})` : ""}.`
      : `Wyckoff (suy luận): ${WYCKOFF_PHASE_LABEL[w.phase]}${w.wyckoffPhase ? `, Phase ${w.wyckoffPhase}` : ""} — nhãn pha chưa có lợi thế dự báo đã kiểm định.`;
  const rsi = p.rsi.latest === null ? "RSI 14 chưa đủ dữ liệu" : p.rsi.flat ? "RSI 14 không xác định (giá đứng yên)"
    : `RSI 14 = ${vn(p.rsi.latest)} (${p.rsi.latest >= 70 ? "quá mua" : p.rsi.latest <= 30 ? "quá bán" : p.rsi.latest >= 50 ? "trên 50" : "dưới 50"})`;
  const h = p.macd.latest.histogram;
  const macd = h === null ? "MACD chưa đủ dữ liệu" : `histogram MACD ${h >= 0 ? "dương" : "âm"} (${vn(h, 2)})`;
  const adx = p.adx.latest === null ? "ADX chưa đủ dữ liệu" : `ADX ${vn(p.adx.latest)} (${adxBriefLabel(p.adx.latest)})`;
  const s2 = `Động lượng: ${rsi}; ${macd}; ${adx}.`;
  const ob = p.smc.obs[p.smc.obs.length - 1], v = p.vsa[p.vsa.length - 1];
  const s3 = `${ob ? `Order Block gần nhất (${ob.type}) vùng ${Math.round(ob.bottom).toLocaleString("vi-VN")}–${Math.round(ob.top).toLocaleString("vi-VN")}` : "Chưa có Order Block"}; ${v ? `tín hiệu VSA gần nhất: ${v.type} ngày ${v.date}` : "chưa có tín hiệu VSA gần đây"}.`;
  return [s1, s2, s3];
}

const BOX = { background: "var(--q-surface-2)", border: "1px solid var(--q-line-2)" } as const;

export default function SmartNotePanel(props: PanelProps) {
  const [expandedState, setExpanded] = useState(false);
  const expanded = props.inline || expandedState;
  const [ai, setAi] = useState<{ sentences: string[]; at: string; model: string; cached?: boolean } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAskAI = async () => {
    setLoading(true); setError(null);
    try {
      if (!props.summary) return;
      const r = await narratePatternNotes(props.ticker, promptFacts(props.summary));
      setAi({ sentences: r.sentences, at: new Date(r.at).toLocaleTimeString("vi-VN"), model: r.model, cached: r.cached });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  if (!expanded) {
    return (
      <button onClick={() => setExpanded(true)} data-testid="smart-note-open" style={BOX}
        className="absolute top-3 right-3 z-10 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-semibold text-slate-100">
        <Sparkles className="w-3.5 h-3.5" /> Smart Note <ChevronDown className="w-3.5 h-3.5" />
      </button>
    );
  }

  const summary = props.summary ? dataSummary(props.summary) : null;
  return (
    <div data-testid="smart-note" style={{ ...BOX, maxWidth: props.inline ? undefined : 300 }}
      className={props.inline ? "rounded-lg p-2.5 space-y-2" : "absolute top-3 right-3 z-10 rounded-lg p-2.5 space-y-2"}>
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-semibold text-slate-100 flex items-center gap-1.5"><Sparkles className="w-3.5 h-3.5" /> Smart Note · {props.ticker}</span>
        {!props.inline && <button onClick={() => setExpanded(false)} className="text-slate-400 hover:text-slate-200" aria-label="Thu gọn Smart Note"><ChevronUp className="w-3.5 h-3.5" /></button>}
      </div>

      {props.children}

      {summary && <>
      <section aria-label="Tóm tắt từ số liệu" data-testid="smart-note-summary">
        <p className="text-[11px] text-slate-400 mb-1">Tóm tắt từ số liệu đã tính (Wyckoff · SMC · VSA · RSI / MACD / ADX)</p>
        <ul className="space-y-1">{summary.map((s, i) => <li key={i} className="text-[12px] leading-relaxed text-slate-200">{s}</li>)}</ul>
      </section>

      <section aria-label="Tóm tắt bằng AI" className="pt-1" style={{ borderTop: "1px solid var(--q-line-2)" }}>
        {error && <p className="text-[11px] text-rose-300 mb-1" data-testid="smart-note-ai-error">{error}</p>}
        {ai && (
          <div className="mb-1.5" data-testid="smart-note-ai">
            <div className="flex items-start gap-1.5">
              <Bot className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
              <div className="space-y-1">{ai.sentences.map((s, i) => <p key={i} className="text-[12px] text-slate-200 leading-relaxed">{s}</p>)}</div>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">AI ({ai.model}) · {ai.cached ? "bản đã lưu" : "cập nhật"} {ai.at} · chỉ dùng số liệu ở trên, không phải khuyến nghị.</p>
          </div>
        )}
        <button onClick={handleAskAI} disabled={loading} className="ws-btn w-full justify-center" data-testid="smart-note-ai-btn">
          {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          <span>{loading ? "Đang tóm tắt…" : ai ? "Tóm tắt lại bằng AI" : "Tóm tắt bằng AI (tuỳ chọn)"}</span>
        </button>
      </section>
      </>}
    </div>
  );
}
