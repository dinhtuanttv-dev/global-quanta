"use client";
// T-011 P4 — dải KPI 4 chỉ số ("A có hàng rào"): Giá đóng cửa · Biên độ nến · KL / TB20 · ATR 14.
// Số liệu thật từ các nến đang vẽ (sessionKpis); thay đổi giá giữ xanh/đỏ (hàng rào 1); thiếu dữ liệu → "—".
// 05/12/2026 (chuẩn TradingView): một dòng mảnh ~34px, căn đúng cột chart (không tràn trên bảng chi tiết bên phải);
// thông tin phụ thu thành chữ nhỏ cùng hàng (tự ẩn khi hẹp) và luôn có đủ trong tooltip.
import { useMemo, type CSSProperties } from "react";
import type { OhlcvBar } from "../../../../lib/ta-command-center/types";
import { fmtPct, fmtPrice, fmtVol, sessionKpis } from "./sessionKpis";

interface Props {
  bars: readonly OhlcvBar[];
  /** "D" → "phiên", khung khác → "nến". */
  timeframe: string;
  /** Lề trái / phải để thẳng cột chart (thanh vẽ dọc bên trái, bảng chi tiết bên phải). */
  style?: CSSProperties;
}

const DASH = "—";

export default function SessionKpiStrip({ bars, timeframe, style }: Props) {
  const k = useMemo(() => sessionKpis(bars), [bars]);
  if (!k) return null;
  const unit = timeframe === "D" ? "phiên" : "nến";
  const tone = k.chg == null ? "text-slate-400" : k.chg >= 0 ? "text-emerald-300" : "text-rose-300";
  const cells = [
    {
      id: "close", label: "Đóng cửa",
      val: <>{fmtPrice(k.close)}{k.chgPct != null && <small className={tone}>{fmtPct(k.chgPct, true)}</small>}</>,
      sub: `${unit} ${k.date.slice(0, 16)}${k.chg != null ? ` · ${k.chg >= 0 ? "+" : ""}${fmtPrice(k.chg)}` : ""}`,
      title: `Giá đóng cửa ${unit} gần nhất và thay đổi so với ${unit} trước`,
    },
    {
      id: "range", label: `Biên độ ${unit}`,
      val: <>{fmtPrice(k.range)}{k.rangePct != null && <small>{fmtPct(k.rangePct)}</small>}</>,
      sub: "cao − thấp",
      title: `Cao − thấp của ${unit} gần nhất; % tính trên giá đóng cửa ${unit} trước`,
    },
    {
      id: "vol", label: "KL / TB20",
      val: k.volRatio != null ? <>{k.volRatio.toLocaleString("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}<small>×</small></> : DASH,
      sub: k.volume != null ? `KL ${fmtVol(k.volume)}${k.volAvg20 != null ? ` · TB20 ${fmtVol(k.volAvg20)}` : " · chưa đủ 20 nến"}` : "chưa có khối lượng",
      title: `Khối lượng ${unit} gần nhất chia trung bình 20 ${unit} trước đó`,
    },
    {
      id: "atr", label: "ATR 14",
      val: k.atrPct != null ? <>{fmtPct(k.atrPct)}</> : DASH,
      sub: k.atr14 != null ? `ATR ${fmtPrice(k.atr14)}` : "chưa đủ 15 nến",
      title: "Biến động ATR 14: Average True Range 14 (làm mượt Wilder) chia giá đóng cửa — độ rộng dao động trung bình, không phải dự báo",
    },
  ];
  return (
    <div className="ta-kpi-strip ta-kpi-slim" role="group" aria-label={`Chỉ số ${unit} gần nhất`} data-testid="session-kpis" style={style}>
      {cells.map((c) => (
        <div key={c.id} className="ta-kpi-cell" data-kpi={c.id} title={`${c.title}\n${c.sub}`}>
          <span className="ta-kpi-label">{c.label}</span>
          <span className="ta-kpi-val">{c.val}</span>
          <span className="ta-kpi-sub">{c.sub}</span>
        </div>
      ))}
    </div>
  );
}
