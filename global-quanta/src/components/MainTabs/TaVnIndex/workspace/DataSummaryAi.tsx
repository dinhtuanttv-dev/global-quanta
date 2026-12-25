"use client";
// T-233 (25/12/2026): "Tóm tắt bằng AI" chuyển từ Smart Note sang tab Tổng quan của bảng chi tiết.
// AI chỉ diễn giải lại các dữ kiện đã tính (promptFacts của Smart Note: Wyckoff · SMC · VSA · RSI / MACD / ADX), không thêm số.
import { useCallback, useEffect, useState } from "react";
import { Bot } from "lucide-react";
import { narratePatternNotes } from "../../../../hooks/usePatternNotes";

export interface DataSummaryAiState { sentences: string[]; at: string; model: string; cached?: boolean }

/** Gọi AI trên Gateway với dữ kiện đã tính; đổi mã thì xoá kết quả cũ. */
export function useDataSummaryAi(ticker: string, facts: () => string[]) {
  const [ai, setAi] = useState<DataSummaryAiState | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { setAi(null); setError(null); }, [ticker]);
  const ask = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const r = await narratePatternNotes(ticker, facts());
      setAi({ sentences: r.sentences, at: new Date(r.at).toLocaleTimeString("vi-VN"), model: r.model, cached: r.cached });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [ticker, facts]);
  return { ai, loading, error, ask };
}

export function DataSummaryAiResult({ ai, error }: { ai: DataSummaryAiState | null; error: string | null }) {
  if (!ai && !error) return null;
  return (
    <section aria-label="Tóm tắt bằng AI" className="ws-card space-y-1" data-testid="overview-ai">
      {error && <p className="text-[11px] text-rose-300" data-testid="overview-ai-error">{error}</p>}
      {ai && (
        <>
          <div className="flex items-start gap-1.5">
            <Bot className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
            <div className="space-y-1">{ai.sentences.map((s, i) => <p key={i} className="text-[12px] text-slate-200 leading-relaxed">{s}</p>)}</div>
          </div>
          <p className="text-[11px] text-slate-500">AI ({ai.model}) · {ai.cached ? "bản đã lưu" : "cập nhật"} {ai.at} · chỉ dùng số liệu đã tính, không phải khuyến nghị.</p>
        </>
      )}
    </section>
  );
}
