"use client";
// T-143 (Chart Pro C1) — tab "Kiểu dáng" của hộp Chỉ báo, như tab Style của TradingView: mỗi đường một dòng
// (hiện / ẩn · màu · độ dày · kiểu nét) + "Đặt lại mặc định". Chỉ sửa plotStyles của bố cục; không đụng tham số / công thức.
import { useState } from "react";
import { PLOT_PALETTE, PLOT_SPEC, patchPlotStyle, resetLayerStyles, type PlotDash, type PlotStyle, type PlotStyles } from "../../../../lib/ta-command-center/chart/plotStyles";

const DASHES: { id: PlotDash; label: string }[] = [{ id: "solid", label: "Liền" }, { id: "dashed", label: "Gạch" }, { id: "dotted", label: "Chấm" }];

export default function PlotStyleForm({ layer, styles, onChange, labels = {} }: {
  layer: string; styles: PlotStyles; onChange: (next: PlotStyles) => void;
  /** Tên hiển thị theo tham số hiện tại (VD đường MA: "EMA 21"); thiếu -> tên mặc định. */ labels?: Record<string, string>;
}) {
  const plots = PLOT_SPEC[layer] ?? [];
  const [palette, setPalette] = useState<string | null>(null);
  if (!plots.length) return <p className="ws-picker-desc">Chỉ báo này chưa có kiểu dáng chỉnh được.</p>;
  const set = (key: string, patch: PlotStyle) => onChange(patchPlotStyle(styles, key, patch));
  const changed = plots.some((p) => styles[`${layer}.${p.key}`]);
  return (
    <div className="ws-style" data-testid="plot-style-form">
      {plots.map((p) => {
        const key = `${layer}.${p.key}`, st = styles[key] ?? {};
        const color = st.color ?? p.color, width = st.width ?? p.width, dash = st.dash ?? "solid", visible = st.visible ?? true;
        return (
          <div key={key} className="ws-style-row" data-plot={key}>
            <label className="ws-style-name">
              <input type="checkbox" checked={visible} onChange={(e) => set(key, { visible: e.target.checked })} aria-label={`Hiện ${labels[p.key] ?? p.label}`} data-testid={`plot-visible-${key}`} />
              <span>{labels[p.key] ?? p.label}</span>
            </label>
            <button type="button" className="ws-style-swatch" style={{ background: color }} aria-label={`Màu ${labels[p.key] ?? p.label}: ${color}`} aria-expanded={palette === key}
              onClick={() => setPalette(palette === key ? null : key)} data-testid={`plot-color-${key}`} />
            <select className="ws-input" value={width} onChange={(e) => set(key, { width: Number(e.target.value) as 1 | 2 | 3 | 4 })} aria-label="Độ dày" data-testid={`plot-width-${key}`}>
              {[1, 2, 3, 4].map((w) => <option key={w} value={w}>{w} px</option>)}
            </select>
            <select className="ws-input" value={dash} onChange={(e) => set(key, { dash: e.target.value as PlotDash })} aria-label="Kiểu nét" data-testid={`plot-dash-${key}`}>
              {DASHES.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
            </select>
            {palette === key && (
              <div className="ws-style-palette" role="group" aria-label="Bảng màu">
                {PLOT_PALETTE.map((c) => (
                  <button key={c} type="button" style={{ background: c }} aria-label={c} aria-pressed={c.toUpperCase() === color.toUpperCase()} onClick={() => { set(key, { color: c }); setPalette(null); }} data-palette={c} />
                ))}
                <input type="color" value={color.length === 7 ? color : "#2962ff"} onChange={(e) => set(key, { color: e.target.value })} aria-label="Màu tuỳ chọn" data-testid={`plot-color-custom-${key}`} />
              </div>
            )}
          </div>
        );
      })}
      <button type="button" className="ws-btn mt-1" disabled={!changed} onClick={() => onChange(resetLayerStyles(styles, layer))} data-testid="plot-style-reset">Đặt lại mặc định</button>
    </div>
  );
}
