// Bảng kết quả kinh doanh (số 7) nằm góc trên trái biểu đồ; màn hình hẹp mặc định thu gọn còn một nút để không che nến.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { BaseMapDoc } from "../../../../lib/quant-core/base-map/types";
import { earningsView, type EarningsTrendView, type KqkdEarnings } from "../../../../lib/kqkd-base-map/earningsFromKqkd";
import "./baseMap.css";

export interface BaseMapEarningsProps {
  earnings: KqkdEarnings | null; doc: Pick<BaseMapDoc, "metrics"> | null;
  loading?: boolean; error?: string | null;
  /** Trạng thái mở ban đầu; bỏ trống = mở khi màn hình rộng hơn 760px. */ defaultOpen?: boolean;
  /** Báo vùng bảng và chip đang che chart (toạ độ màn hình) để nhãn trên chart né; [] khi gỡ. */ onCover?: (rects: DOMRect[]) => void;
}
const wide = () => typeof matchMedia !== "function" || !matchMedia("(max-width: 760px)").matches;
const tone = (s: string) => (s.startsWith("−") || s.startsWith("<") ? "down" : s.startsWith("+") || s.startsWith(">") ? "up" : undefined);
const Pct = ({ v }: { v: string }) => <td className="bm-n" data-tone={tone(v)}>{v}</td>;
const Trend = ({ t }: { t: EarningsTrendView }) => <><td className="bm-n bm-strong" title={t.periods || undefined}>{t.text}</td><td className="bm-n"><span className="bm-dot" data-state={t.state ?? "none"} role="img" aria-label={t.stateText} title={t.stateText} /></td></>;

/** Đặt hàng chip ngay dưới chú giải; trả về vị trí (px) cho bảng: dưới hàng chip nếu có chip, không thì dưới chú giải. */
export function stackUnderLegend(legend: { offsetTop: number; offsetHeight: number }, chips: { offsetHeight: number; style: { top: string } } | null): number {
  const under = legend.offsetTop + legend.offsetHeight;
  if (!chips || !chips.offsetHeight) { if (chips) chips.style.top = ""; return under + 6; }
  chips.style.top = `${under + 4}px`;
  return under + 4 + chips.offsetHeight + 6;
}

export default function BaseMapEarnings({ earnings, doc, loading = false, error = null, defaultOpen, onCover }: BaseMapEarningsProps) {
  const [open, setOpen] = useState(() => defaultOpen ?? wide()), id = useId();
  const v = useMemo(() => (earnings ? earningsView(earnings.rows, doc, earnings) : null), [earnings, doc]);
  // Chú giải giá (.ws-legend) và hàng chip (.ws-chips, ví dụ chip Cấu trúc MTF) cùng góc, cao thấp theo số lớp đang bật
  // -> đo rồi xếp dọc: chú giải, hàng chip (nếu có), bảng.
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current, legend = el?.parentElement?.querySelector<HTMLElement>(":scope > .ws-legend") ?? el?.parentElement?.querySelector<HTMLElement>(".ws-legend");
    if (!el || !legend || typeof ResizeObserver !== "function") return;
    const chips = el.parentElement?.querySelector<HTMLElement>(".ws-chips") ?? null;
    const place = () => {
      el.style.setProperty("--bm-earn-top", `${stackUnderLegend(legend, chips)}px`);
      onCover?.([el, ...(chips?.children ?? [])].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0));
    }, ro = new ResizeObserver(place);
    place(); ro.observe(el); ro.observe(legend); if (chips) ro.observe(chips);
    return () => { ro.disconnect(); onCover?.([]); if (chips) chips.style.top = ""; };
  }, [onCover]);
  return (
    <section ref={ref} className="q-ui bm-earn" data-open={open} data-testid="bm-earnings" aria-label="Kết quả kinh doanh">
      <button type="button" className="bm-earn-toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <span aria-hidden="true">{open ? "▾" : "▸"}</span> Kết quả{earnings?.latest ? ` · ${earnings.latest}` : ""}
      </button>
      <div id={id} hidden={!open}>
        {v && earnings ? (
          <>
            <table className="bm-earn-table">
              <thead><tr><th scope="col">Năm</th><th scope="col" className="bm-n">{v.epsLabel}</th><th scope="col" className="bm-n">%</th><th scope="col" className="bm-n">{v.salesLabel}</th><th scope="col" className="bm-n">%</th></tr></thead>
              <tbody>
                {v.years.map((y) => <tr key={y.period} data-estimate={y.estimate || undefined}><th scope="row">{y.period}</th><td className="bm-n bm-strong">{y.eps}</td><Pct v={y.epsGrowth} /><td className="bm-n bm-strong">{y.sales}</td><Pct v={y.salesGrowth} /></tr>)}
                <tr><th scope="row" title="Tăng trưởng so với cùng kỳ của ba quý gần nhất">Tăng tốc quý</th><Trend t={v.epsTrend} /><Trend t={v.salesTrend} /></tr>
                <tr className="bm-gap"><th scope="row" title="Khoảng cách tới đường TB trung hạn, đo bằng số lần ATR">ATR% × TB50</th><td className="bm-n bm-strong">{v.atrMultiple}</td><td /><td className="bm-n">ATR {v.atrPct}</td><td className="bm-n">TB50 {v.midPct}</td></tr>
              </tbody>
            </table>
            {v.hasEstimate ? null : <p className="bm-earn-note">Chưa có dự báo</p>}
            {earnings.notes.map((n) => <p key={n} className="bm-earn-note">{n}</p>)}
          </>
        ) : <p className="bm-earn-note" role={error ? "alert" : "status"}>{loading ? "Đang tải kết quả kinh doanh…" : error ? "Không tải được kết quả kinh doanh." : "Chưa có kết quả kinh doanh cho mã này."}</p>}
      </div>
    </section>
  );
}
