"use client";
// T-011 P4 — dải KPI ("A có hàng rào"): Biên độ nến · KL / TB20 · ATR 14.
// 05/12/2026: bỏ ô "Giá đóng cửa" — trùng ô giá trên thanh đầu (thanh đầu dùng giá trực tiếp, là nơi duy nhất hiện giá).
// Số liệu thật từ các nến đang vẽ (sessionKpis); thay đổi giá giữ xanh/đỏ (hàng rào 1); thiếu dữ liệu → "—".
// 05/12/2026 (chuẩn TradingView): một dòng mảnh ~34px, căn đúng cột chart (không tràn trên bảng chi tiết bên phải);
// thông tin phụ thu thành chữ nhỏ cùng hàng (tự ẩn khi hẹp) và luôn có đủ trong tooltip.
import { useMemo, type CSSProperties } from "react";
import { Gauge } from "lucide-react";
import { Popover } from "./ui";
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

function kpiCells(k: NonNullable<ReturnType<typeof sessionKpis>>, timeframe: string) {
  const unit = timeframe === "D" ? "phiên" : "nến";
  const cells = [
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
  return { unit, cells };
}

export default function SessionKpiStrip({ bars, timeframe, style }: Props) {
  const k = useMemo(() => sessionKpis(bars), [bars]);
  if (!k) return null;
  const { unit, cells } = kpiCells(k, timeframe);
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

/** T-146 (Chart Pro C5a, cờ taToolbarV2): dải KPI gộp thành MỘT nút trên thanh đầu — bấm mở đủ 3 chỉ số (cùng số liệu, cùng tooltip). */
export function SessionKpiButton({ bars, timeframe }: Omit<Props, "style">) {
  const k = useMemo(() => sessionKpis(bars), [bars]);
  if (!k) return null;
  const { unit, cells } = kpiCells(k, timeframe);
  const label = unit === "phiên" ? "Phiên" : "Nến";
  return (
    <Popover testid="session-kpis-btn" panelTestid="session-kpis" label={label} icon={<Gauge className="w-3.5 h-3.5" />} width={260} optionalLabel
      title={`Chỉ số ${unit} gần nhất: biên độ, KL / TB20, ATR 14`}>
      <div className="ws-kpi-pop" role="group" aria-label={`Chỉ số ${unit} gần nhất`}>
        {cells.map((c) => (
          <div key={c.id} data-kpi={c.id} title={c.title}>
            <span className="k-label">{c.label}</span><span className="k-val">{c.val}</span><span className="k-sub">{c.sub}</span>
          </div>
        ))}
      </div>
    </Popover>
  );
}
