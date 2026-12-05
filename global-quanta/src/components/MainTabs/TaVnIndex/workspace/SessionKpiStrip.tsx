"use client";
// T-011 P4 — dải KPI 4 cột kiểu kính ("A có hàng rào"): Giá đóng cửa · Biên độ nến · KL / TB20 · ATR 14.
// Số liệu thật từ các nến đang vẽ (sessionKpis); thay đổi giá giữ xanh/đỏ (hàng rào 1); thiếu dữ liệu → "—".
import { useMemo } from "react";
import type { OhlcvBar } from "../../../../lib/ta-command-center/types";
import { fmtPct, fmtPrice, fmtVol, sessionKpis } from "./sessionKpis";

interface Props { bars: readonly OhlcvBar[]; /** "D" → "phiên", khung khác → "nến". */ timeframe: string }

const DASH = "—";

export default function SessionKpiStrip({ bars, timeframe }: Props) {
  const k = useMemo(() => sessionKpis(bars), [bars]);
  if (!k) return null;
  const unit = timeframe === "D" ? "phiên" : "nến";
  const tone = k.chg == null ? "text-slate-400" : k.chg >= 0 ? "text-emerald-300" : "text-rose-300";
  const cells = [
    {
      id: "close", label: "Giá đóng cửa",
      val: <>{fmtPrice(k.close)}{k.chgPct != null && <small className={tone}>{fmtPct(k.chgPct, true)}</small>}</>,
      sub: `${unit} ${k.date.slice(0, 16)}${k.chg != null ? ` · ${k.chg >= 0 ? "+" : ""}${fmtPrice(k.chg)}` : ""}`,
      title: `Giá đóng cửa ${unit} gần nhất và thay đổi so với ${unit} trước`,
    },
    {
      id: "range", label: `Biên độ ${unit}`,
      val: <>{fmtPrice(k.range)}{k.rangePct != null && <small>{fmtPct(k.rangePct)}</small>}</>,
      sub: "cao − thấp · % so với giá trước",
      title: `Cao − thấp của ${unit} gần nhất; % tính trên giá đóng cửa ${unit} trước`,
    },
    {
      id: "vol", label: "KL / TB20",
      val: k.volRatio != null ? <>{k.volRatio.toLocaleString("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}<small>×</small></> : DASH,
      sub: k.volume != null ? `KL ${fmtVol(k.volume)}${k.volAvg20 != null ? ` · TB20 ${fmtVol(k.volAvg20)}` : " · chưa đủ 20 nến"}` : "chưa có khối lượng",
      title: `Khối lượng ${unit} gần nhất chia trung bình 20 ${unit} trước đó`,
    },
    {
      id: "atr", label: "Biến động ATR 14",
      val: k.atrPct != null ? <>{fmtPct(k.atrPct)}</> : DASH,
      sub: k.atr14 != null ? `ATR ${fmtPrice(k.atr14)} · theo % giá` : "chưa đủ 15 nến",
      title: "Average True Range 14 (làm mượt Wilder) chia giá đóng cửa — độ rộng dao động trung bình, không phải dự báo",
    },
  ];
  return (
    <div className="ta-kpi-strip" role="group" aria-label={`Chỉ số ${unit} gần nhất`} data-testid="session-kpis">
      {cells.map((c) => (
        <div key={c.id} className="ta-kpi-cell" data-kpi={c.id} title={c.title}>
          <span className="ta-label block truncate">{c.label}</span>
          <div className="ta-kpi-val">{c.val}</div>
          <span className="block text-[11px] text-slate-400 truncate">{c.sub}</span>
        </div>
      ))}
    </div>
  );
}
