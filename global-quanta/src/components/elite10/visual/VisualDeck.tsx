// T-196 (22/12/2026) — BUỒNG TRỰC QUAN Bảng quyết định Elite HL: 5 khối theo mẫu đã duyệt (docs/analysis — mẫu y1–y5).
//   1 Nhiệt độ thị trường (vòng đo độ rộng + cột mốc phiên) · 2 Hộp danh mục (10 đĩa trong khung kính) · 3 Đĩa vị trí giá (mã đang chọn)
//   4 Hai phiên cạnh nhau · 5 Buồng lọc (phễu thành các tấm kính, hạt sáng = mã).
// Chỉ trình bày mô hình thuần lib/elite10/visualDeck.ts. Mọi con số là số đếm / số đo thật của phiên — không dự báo. MÔ TẢ.
// Truy cập: mỗi khối có aria-label + danh sách chữ thay thế; đĩa / tấm lọc là nút bàn phím (Tab / Enter). prefers-reduced-motion -> không chuyển động.
import { useId, useMemo, useState, type ReactNode } from "react";
import type { EliteDecision } from "../../../lib/elite10/decisionTypes";
import {
  boxModel, chamberModel, compareModel, marketModel, positionModel, PZ_TONE, type BoxDisc, type SessionLite,
} from "../../../lib/elite10/visualDeck";
import "./visualDeck.css";

const vn = (x: number | null | undefined, d = 1) => (x == null || !Number.isFinite(x) ? "—" : x.toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d }));
const pct = (x: number | null | undefined, d = 1, sign = false) => (x == null || !Number.isFinite(x) ? "—" : `${sign && x > 0 ? "+" : ""}${vn(x * 100, d)}%`.replace("-", "−"));
const price = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? "—" : Math.round(x).toLocaleString("vi-VN"));
const dm = (s: string | null | undefined) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}` : "—");

/** Bộ lọc SVG dùng chung (glow mềm, quầng sáng). id duy nhất theo khối để nhiều SVG trên cùng trang không đè nhau. */
function Defs({ id }: { id: string }) {
  return (
    <defs>
      <filter id={`${id}-glow`} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.2" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
      <filter id={`${id}-soft`} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="9" /></filter>
      <linearGradient id={`${id}-heat`} x1="0" x2="1"><stop offset="0" stopColor="#ff3b5c" /><stop offset=".45" stopColor="#ffb547" /><stop offset=".7" stopColor="#2ef2a8" /><stop offset="1" stopColor="#3fe9ff" /></linearGradient>
    </defs>
  );
}

/** Vòng cung đo 270°: frac 0–1, ticks = [[frac, nhãn]]. */
function Arc({ id, cx, cy, r, frac, color, big, unit, top, sub, ticks = [] }: {
  id: string; cx: number; cy: number; r: number; frac: number | null; color: string; big: string; unit?: string; top: string; sub?: string; ticks?: [number, string][];
}) {
  const a0 = -225, a1 = 45, ang = (f: number) => ((a0 + (a1 - a0) * f) * Math.PI) / 180;
  const pt = (f: number, rr = r) => [cx + rr * Math.cos(ang(f)), cy + rr * Math.sin(ang(f))] as const;
  const arc = (f0: number, f1: number) => { const [x0, y0] = pt(f0), [x1, y1] = pt(f1); return `M${x0} ${y0} A${r} ${r} 0 ${(f1 - f0) * 270 > 180 ? 1 : 0} 1 ${x1} ${y1}`; };
  const f = frac == null ? 0 : Math.max(0.002, Math.min(1, frac)), [hx, hy] = pt(f);
  return (
    <g>
      <path d={arc(0, 1)} stroke="#152238" strokeWidth={r * 0.06} fill="none" strokeLinecap="round" />
      {frac != null && <path d={arc(0, f)} stroke={color} strokeWidth={r * 0.06} fill="none" strokeLinecap="round" filter={`url(#${id}-glow)`} className="vd-arc" />}
      {Array.from({ length: 41 }, (_, i) => { const t = i / 40, [x0, y0] = pt(t, r * 1.08), [x1, y1] = pt(t, r * (i % 5 ? 1.13 : 1.17)); return <line key={i} x1={x0} y1={y0} x2={x1} y2={y1} stroke={frac != null && t <= f ? color : "#1f2d45"} strokeWidth={i % 5 ? 1.2 : 2} />; })}
      {ticks.map(([t, lab]) => { const [x0, y0] = pt(t, r * 0.94), [x1, y1] = pt(t, r * 1.05), [lx, ly] = pt(t, r * 0.82); return <g key={lab}><line x1={x0} y1={y0} x2={x1} y2={y1} stroke="#cfe0ff" strokeWidth="2" /><text x={lx} y={ly + 4} fill="#8fa5c4" fontSize={12} textAnchor="middle">{lab}</text></g>; })}
      {frac != null && <circle cx={hx} cy={hy} r={r * 0.05} fill="#02040a" stroke={color} strokeWidth="3" filter={`url(#${id}-glow)`} />}
      <text x={cx} y={cy - r * 0.34} fill={color} fontSize={Math.max(11, r * 0.085)} textAnchor="middle" letterSpacing="2.5" fontWeight={600}>{top}</text>
      <text x={cx} y={cy + r * 0.15} fill="#fff" fontSize={r * 0.42} fontWeight={700} textAnchor="middle" className="vd-num">{big}{unit && <tspan fontSize={r * 0.19} dx="4">{unit}</tspan>}</text>
      {sub && <text x={cx} y={cy + r * 0.37} fill="#c9d6ea" fontSize={Math.max(11, r * 0.085)} textAnchor="middle">{sub}</text>}
    </g>
  );
}

/** Khung kính phát sáng (hộp phối cảnh). */
function Glass({ id, x, y, w, h, d = 56 }: { id: string; x: number; y: number; w: number; h: number; d?: number }) {
  const c = "#3fe9ff", k = d * 0.55;
  return (
    <g aria-hidden="true">
      <rect x={x} y={y} width={w} height={h} rx={8} fill="rgba(63,233,255,.03)" stroke={c} strokeOpacity={0.35} strokeWidth={1.5} />
      <rect x={x + d} y={y + k} width={w - 2 * d} height={h - 2 * k} rx={5} fill="rgba(63,233,255,.035)" stroke={c} strokeOpacity={0.2} />
      {[[x, y, x + d, y + k], [x + w, y, x + w - d, y + k], [x, y + h, x + d, y + h - k], [x + w, y + h, x + w - d, y + h - k]].map(([a, b, e, f], i) => <line key={i} x1={a} y1={b} x2={e} y2={f} stroke={c} strokeOpacity={0.28} />)}
      <line x1={x + 10} y1={y} x2={x + w - 10} y2={y} stroke={c} strokeWidth={2.5} filter={`url(#${id}-glow)`} opacity={0.85} className="vd-edge" />
      <line x1={x + 10} y1={y + h} x2={x + w - 10} y2={y + h} stroke={c} strokeWidth={2.5} filter={`url(#${id}-glow)`} opacity={0.6} />
    </g>
  );
}

function Card({ title, tag, children, testId, foot }: { title: string; tag: string; children: ReactNode; testId: string; foot?: ReactNode }) {
  return (
    <section className="vd-card" data-testid={testId} aria-label={title}>
      <header className="vd-head"><span className="vd-title">{title}</span><span className="vd-tag">{tag}</span></header>
      {children}
      {foot && <div className="vd-foot">{foot}</div>}
    </section>
  );
}

// ---------------------------------------------------------------- 1
export function MarketGauge({ d }: { d: EliteDecision }) {
  const id = useId().replace(/:/g, ""), m = useMemo(() => marketModel(d), [d]);
  const toneOf = { ok: "#2ef2a8", warn: "#ffb547", bad: "#ff4d6d", info: "#3a4e70" } as const;
  return (
    <Card title="Nhiệt độ thị trường" tag={`MÔ TẢ · phiên ${dm(d.date)}`} testId="vd-market"
      foot={<span>Độ rộng = % mã có giá trên MA20 · vạch 35 / 65 = ngưỡng chế độ thị trường của hệ thống · chỉ là bối cảnh, không đổi quy tắc chọn mã.</span>}>
      <div className="vd-split">
        <svg viewBox="0 0 420 330" className="vd-svg" role="img" aria-label={`Độ rộng thị trường ${vn(m.breadth)}%, ${m.regimeVi}`}>
          <Defs id={id} />
          <circle cx="210" cy="170" r="150" fill={m.tone} opacity={0.07} filter={`url(#${id}-soft)`} />
          <Arc id={id} cx={210} cy={172} r={128} frac={m.breadth == null ? null : m.breadth / 100} color={m.tone} big={vn(m.breadth)} unit="%" top="ĐỘ RỘNG" sub="mã trên MA20" ticks={[[m.lo / 100, String(m.lo)], [m.hi / 100, String(m.hi)]]} />
          <text x="210" y="262" fill={m.tone} fontSize={17} fontWeight={700} textAnchor="middle" letterSpacing="2" data-testid="vd-market-regime">{m.regimeVi.toUpperCase()}</text>
          <rect x="120" y="292" width="180" height="6" rx="3" fill={`url(#${id}-heat)`} />
          <text x="120" y="318" fill="#8fa5c4" fontSize={12}>Hẹp</text><text x="300" y="318" fill="#8fa5c4" fontSize={12} textAnchor="end">Rộng</text>
        </svg>
        <ol className="vd-timeline" data-testid="vd-market-timeline">
          {m.milestones.map((x, i) => (
            <li key={i}><span className="vd-tl-at">{x.at ?? ""}</span><span className="vd-tl-dot" style={{ background: toneOf[x.tone], boxShadow: x.tone === "info" ? "none" : `0 0 10px ${toneOf[x.tone]}` }} /><span className="vd-tl-text">{x.text}</span></li>
          ))}
        </ol>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- 2
export function PortfolioBox({ d, selected, onSelect, onOpenTicker }: { d: EliteDecision; selected: string | null; onSelect: (t: string) => void; onOpenTicker: (t: string) => void }) {
  const id = useId().replace(/:/g, ""), m = useMemo(() => boxModel(d), [d]);
  const [hover, setHover] = useState<string | null>(null);
  const n = m.discs.length, cols = n <= 5 ? n : Math.ceil(n / 2), rows = n <= 5 ? 1 : 2;
  const W = 640, H = 330, bx = 14, by = 14, bw = W - 28, bh = H - 40;
  const pos = (i: number) => {
    const r = Math.floor(i / cols), c = i % cols, inRow = r === rows - 1 ? n - cols * (rows - 1) : cols;
    const gx = (bw - 60) / Math.max(1, inRow);
    return { cx: bx + 30 + gx * (c + 0.5), cy: by + (rows === 1 ? bh / 2 : r === 0 ? bh * 0.3 : bh * 0.72) };
  };
  const radius = (w: number) => 18 + Math.sqrt(Math.max(0, w) / 0.15) * 30;
  const info = m.discs.find((x) => x.ticker === (hover ?? selected)) ?? null;
  return (
    <Card title="Hộp danh mục" tag={`MÔ TẢ · ${n} mã đang giữ`} testId="vd-box"
      foot={<span>Cỡ đĩa = tỷ trọng · màu = khoảng cách LS-v1 tới ngưỡng bán · viền sáng = Vùng mua · viền đứt = chưa có nền · bấm đĩa để xem Đĩa vị trí giá.</span>}>
      <div className="vd-split vd-split-wide">
        <svg viewBox={`0 0 ${W} ${H}`} className="vd-svg vd-wide-only" role="group" aria-label="Các mã đang giữ">
          <Defs id={id} />
          <Glass id={id} x={bx} y={by} w={bw} h={bh} d={46} />
          {m.discs.map((x: BoxDisc, i) => {
            const { cx, cy } = pos(i), r = radius(x.weight), on = x.ticker === selected;
            return (
              <g key={x.ticker} className="vd-disc" role="button" tabIndex={0} aria-pressed={on} data-testid={`vd-disc-${x.ticker}`}
                aria-label={`${x.ticker}, ${pct(x.weight)} danh mục, cách ngưỡng bán ${vn(x.buffer, 0)} điểm, ${x.pz ? PZ_TONE[x.pz].vi : "chưa xác định vị trí giá"}`}
                onClick={() => onSelect(x.ticker)} onDoubleClick={() => onOpenTicker(x.ticker)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(x.ticker); } }}
                onMouseEnter={() => setHover(x.ticker)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(x.ticker)} onBlur={() => setHover(null)}>
                <circle cx={cx} cy={cy} r={r + 9} fill={x.color} opacity={0.16} filter={`url(#${id}-soft)`} />
                <radialGradient id={`${id}-d${i}`}><stop offset="0" stopColor={x.color} stopOpacity={0.95} /><stop offset=".72" stopColor={x.color} stopOpacity={0.5} /><stop offset="1" stopColor="#0b1424" stopOpacity={0.9} /></radialGradient>
                <circle cx={cx} cy={cy} r={r} fill={`url(#${id}-d${i})`} stroke={on ? "#fff" : x.ring} strokeWidth={on ? 3.5 : x.glow ? 3 : 1.5} strokeDasharray={x.dashed ? "4 4" : undefined} filter={x.glow || on ? `url(#${id}-glow)` : undefined} />
                <text x={cx} y={cy + 2} fill="#06101c" fontSize={Math.max(12, r * 0.36)} fontWeight={800} textAnchor="middle">{x.ticker}</text>
                <text x={cx} y={cy + 2 + Math.max(13, r * 0.36)} fill="#06101c" fontSize={11} fontWeight={600} textAnchor="middle">{pct(x.weight)}</text>
                {x.warnings.length > 0 && <circle cx={cx + r * 0.72} cy={cy - r * 0.72} r={6} fill="#ffb547" stroke="#02040a" strokeWidth={2}><title>{x.warnings.join(" · ")}</title></circle>}
              </g>
            );
          })}
        </svg>
        <div className="vd-side">
          <svg viewBox="0 0 260 230" className="vd-svg" role="img" aria-label={`Tiền mặt ${pct(m.cash)}`}>
            <Defs id={`${id}c`} />
            <Arc id={`${id}c`} cx={130} cy={122} r={92} frac={m.cash / 0.3} color="#3fe9ff" big={vn(m.cash * 100)} unit="%" top="TIỀN MẶT" sub={`${pct(m.invested)} đang đầu tư`} />
          </svg>
          <div className="vd-info" data-testid="vd-box-info" aria-live="polite">
            {info ? (
              <>
                <p className="vd-info-t"><b>{info.ticker}</b> · {pct(info.weight)} · {info.pz ? PZ_TONE[info.pz].vi : "chưa xác định"}</p>
                <p>LS-v1 phân vị {vn(info.ls, 0)} · cách ngưỡng bán <b style={{ color: info.color }}>{vn(info.buffer, 0)}</b> điểm · từ lúc vào {pct(info.sinceRet, 1, true)}</p>
                {info.warnings.slice(0, 2).map((w) => <p key={w} className="vd-warn">⚠ {w}</p>)}
                <button type="button" className="vd-btn" onClick={() => onOpenTicker(info.ticker)}>Mở Hồ sơ 360° {info.ticker} →</button>
              </>
            ) : m.nearest ? <p>Gần ngưỡng bán nhất: <b>{m.nearest.ticker}</b> (cách {vn(m.nearest.buffer, 0)} điểm). Rê hoặc bấm đĩa để xem chi tiết.</p> : <p>Chưa có vị thế.</p>}
          </div>
          <div className="vd-legend"><svg viewBox="0 0 200 8" className="vd-legend-bar" aria-hidden="true"><Defs id={`${id}l`} /><rect x="0" y="1" width="200" height="6" rx="3" fill={`url(#${id}l-heat)`} /></svg><small>Gần ngưỡng bán</small><small>An toàn</small></div>
        </div>
      </div>
      <ul className="vd-narrow-list" data-testid="vd-box-list">{m.discs.map((x) => (
        <li key={x.ticker}><button type="button" onClick={() => onSelect(x.ticker)} aria-pressed={x.ticker === selected} style={{ borderColor: x.ring }}>
          <i style={{ background: x.color }} /><b>{x.ticker}</b> {pct(x.weight)} · cách {vn(x.buffer, 0)}</button></li>))}</ul>
    </Card>
  );
}

// ---------------------------------------------------------------- 3
export function PositionDisc({ d, ticker, onOpenTicker }: { d: EliteDecision; ticker: string | null; onOpenTicker: (t: string) => void }) {
  const id = useId().replace(/:/g, ""), m = useMemo(() => (ticker ? positionModel(d, ticker) : null), [d, ticker]);
  if (!m) return <Card title="Đĩa vị trí giá" tag="MÔ TẢ · mã đang chọn" testId="vd-position"><p className="vd-empty">Bấm một đĩa trong Hộp danh mục để xem vị trí giá.</p></Card>;
  const W = 600, H = 320, cx = 300, cy = 178, scale = 1500; // điểm ảnh cho 100% lệch so với pivot
  const hasPivot = m.pivot != null, X = (r: number) => cx + Math.max(-0.19, Math.min(0.19, r)) * scale;
  const zl = hasPivot && m.zoneLow != null ? m.zoneLow / m.pivot! - 1 : -0.03, zh = hasPivot && m.zoneHigh != null ? m.zoneHigh / m.pivot! - 1 : 0.05;
  const stopR = m.stopVsPivot, cur = m.vsPivot;
  const stopTone = m.stopBasis === "v12" ? "#ff4d6d" : "#ff8aa0";
  const gaugeFrac = m.toStop == null ? null : Math.max(0, Math.min(1, m.toStop / 0.25));
  const gaugeTone = m.toStop == null ? "#6b7d99" : m.toStop < 0.03 ? "#ff4d6d" : m.toStop < 0.08 ? "#ffb547" : "#2ef2a8";
  return (
    <Card title="Đĩa vị trí giá" tag={`MÔ TẢ · ${m.ticker}`} testId="vd-position"
      foot={<span>{m.stopBasis === "v12" ? "Cắt lỗ −8% từ giá lúc vào (E4-HL v1.2, giá vào tính trên chuỗi điều chỉnh)." : m.stopBasis === "ref" ? "Vòng cắt lỗ chỉ để tham khảo: luật −8% chưa bật (v1.2) và giá vào suy từ giá tham chiếu v1.1 (có thể lệch sau chia cổ phiếu)." : "Chưa tính được giá lúc vào."}</span>}>
      <div className="vd-split vd-split-wide">
        <div className="vd-scroll"><svg viewBox={`0 0 ${W} ${H}`} className="vd-svg vd-minw" role="img" aria-label={`${m.ticker}: ${pct(cur, 1, true)} so với pivot; còn ${pct(m.toStop)} tới cắt lỗ`}>
          <Defs id={id} />
          <Glass id={id} x={12} y={12} w={W - 24} h={H - 24} d={44} />
          <text x="40" y="58" fill="#fff" fontSize={30} fontWeight={800} data-testid="vd-position-ticker">{m.ticker}</text>
          <text x="40" y="80" fill="#9fb3cf" fontSize={13}>{pct(m.weight)} danh mục · {m.state ? PZ_TONE[m.state].vi : "chưa xác định"}{m.runner ? " · Chạy lãi" : ""}</text>
          <ellipse cx={cx} cy={cy} rx={250} ry={72} fill="rgba(63,233,255,.05)" stroke="#3fe9ff" strokeOpacity={0.3} />
          {hasPivot ? (
            <>
              {stopR != null && <ellipse cx={cx} cy={cy} rx={Math.min(240, Math.abs(stopR) * scale)} ry={Math.min(240, Math.abs(stopR) * scale) * 0.3} fill="none" stroke={stopTone} strokeWidth={2.5} strokeDasharray="6 6" filter={`url(#${id}-glow)`} data-testid="vd-stop-ring" />}
              <ellipse cx={cx + ((zh + zl) / 2) * scale} cy={cy} rx={Math.max(8, ((zh - zl) / 2) * scale)} ry={Math.max(8, ((zh - zl) / 2) * scale) * 0.3} fill="rgba(46,242,168,.14)" stroke="#2ef2a8" strokeWidth={3} filter={`url(#${id}-glow)`} />
              <line x1={X(0.05)} y1={cy - 36} x2={X(0.05)} y2={cy + 30} stroke="#ffb547" strokeDasharray="3 4" /><text x={X(0.05) + 4} y={cy - 40} fill="#ffb547" fontSize={11}>+5% Tăng nóng</text>
              <circle cx={cx} cy={cy} r={4.5} fill="#cfe0ff" /><text x={cx} y={cy - 14} fill="#cfe0ff" fontSize={12} textAnchor="middle">pivot {price(m.pivot)}</text>
              {cur != null && <><circle cx={X(cur)} cy={cy} r={10} fill="#2ef2a8" filter={`url(#${id}-glow)`} className="vd-pulse" /><text x={X(cur)} y={cy + 52} fill="#2ef2a8" fontSize={15} fontWeight={700} textAnchor="middle">{pct(cur, 1, true)} so với pivot</text></>}
              {stopR != null && <text x={cx} y={cy + 92} fill={stopTone} fontSize={12} textAnchor="middle">vòng đỏ = cắt lỗ {price(m.stop)} ({pct(stopR, 1, true)} so với pivot)</text>}
              <text x={cx} y={H - 30} fill="#9fb3cf" fontSize={12} textAnchor="middle">Vùng mua {price(m.zoneLow)} – {price(m.zoneHigh)}{m.source ? ` (${m.source})` : ""}</text>
            </>
          ) : (
            <>
              <circle cx={cx} cy={cy} r={4.5} fill="#cfe0ff" /><text x={cx} y={cy - 14} fill="#cfe0ff" fontSize={12} textAnchor="middle">giá lúc vào {price(m.entry)}</text>
              {m.sinceRet != null && <><circle cx={cx + Math.max(-0.19, Math.min(0.19, m.sinceRet)) * scale} cy={cy} r={10} fill="#2ef2a8" filter={`url(#${id}-glow)`} /><text x={cx} y={cy + 52} fill="#2ef2a8" fontSize={15} fontWeight={700} textAnchor="middle">{pct(m.sinceRet, 1, true)} từ lúc vào</text></>}
              <ellipse cx={cx} cy={cy} rx={m.stopLoss * scale} ry={m.stopLoss * scale * 0.3} fill="none" stroke={stopTone} strokeWidth={2.5} strokeDasharray="6 6" data-testid="vd-stop-ring" />
              <text x={cx} y={H - 30} fill="#9fb3cf" fontSize={12} textAnchor="middle">Chưa nhận diện được nền giá — chỉ hiện giá lúc vào và vòng cắt lỗ</text>
            </>
          )}
        </svg></div>
        <div className="vd-side">
          <svg viewBox="0 0 260 230" className="vd-svg" role="img" aria-label={`Còn ${pct(m.toStop)} tới cắt lỗ`}>
            <Defs id={`${id}g`} />
            <Arc id={`${id}g`} cx={130} cy={122} r={92} frac={gaugeFrac} color={gaugeTone} big={m.toStop == null ? "—" : vn(m.toStop * 100)} unit={m.toStop == null ? "" : "%"} top="CÒN TỚI CẮT LỖ" sub="giá hiện tại → mức −8%" />
          </svg>
          <dl className="vd-facts" data-testid="vd-position-facts">
            <div><dt>Vào danh mục</dt><dd>{dm(m.since)}</dd></div>
            <div><dt>Từ lúc vào</dt><dd style={{ color: (m.sinceRet ?? 0) >= 0 ? "#2ef2a8" : "#ff8aa0" }}>{pct(m.sinceRet, 1, true)}</dd></div>
            <div><dt>Vị trí giá từ</dt><dd>{dm(m.pzSince)}</dd></div>
            <div><dt>Giá đóng cửa</dt><dd>{price(m.close)}</dd></div>
          </dl>
          <button type="button" className="vd-btn" onClick={() => onOpenTicker(m.ticker)}>Mở Hồ sơ 360° {m.ticker} →</button>
        </div>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- 4
export function SessionCompare({ d, sessions, onOpenTicker }: { d: EliteDecision; sessions: SessionLite[] | undefined; onOpenTicker: (t: string) => void }) {
  const id = useId().replace(/:/g, ""), m = useMemo(() => compareModel(d, sessions), [d, sessions]);
  const disc = (s: NonNullable<typeof m.prev>, cx: number) => (
    <g>
      <circle cx={cx} cy={150} r={118} fill="#0b1424" stroke="#c9d6ea" strokeOpacity={0.45} strokeWidth={4} />
      {s.dots.map((x, i) => {
        const a = i * 2.399963, rr = 22 + 80 * Math.sqrt((i + 0.5) / s.dots.length), px = cx + rr * Math.cos(a), py = 150 + rr * Math.sin(a);
        const c = (PZ_TONE as Record<string, { color: string }>)[x.pz ?? "UNKNOWN"]?.color ?? "#6b7d99", r = 11 + x.w * 55;
        return (
          <g key={x.t} role="button" tabIndex={0} className="vd-dot" onClick={() => onOpenTicker(x.t)} onKeyDown={(e) => { if (e.key === "Enter") onOpenTicker(x.t); }} aria-label={`${x.t}: ${(PZ_TONE as Record<string, { vi: string }>)[x.pz ?? "UNKNOWN"]?.vi ?? "—"}${x.on ? ", Hợp lưu" : ""}`}>
            <circle cx={px} cy={py} r={r + 5} fill={c} opacity={0.2} filter={`url(#${id}-soft)`} />
            <circle cx={px} cy={py} r={r} fill={c} opacity={x.on ? 0.95 : 0.5} filter={x.on ? `url(#${id}-glow)` : undefined} />
            <text x={px} y={py + 4} fill="#04101c" fontSize={11} fontWeight={800} textAnchor="middle">{x.t}</text>
          </g>
        );
      })}
      <text x={cx} y={300} fill="#9fb3cf" fontSize={13} textAnchor="middle" letterSpacing="3">PHIÊN {dm(s.date)}</text>
      <text x={cx} y={334} fill="#fff" fontSize={28} fontWeight={700} textAnchor="middle">{s.inZone} / {s.n}</text>
      <text x={cx} y={354} fill="#8fa5c4" fontSize={12} textAnchor="middle">ở Vùng mua · {s.confluence} mã Hợp lưu</text>
    </g>
  );
  const dz = m.dConfluence, tone = dz == null ? "#6b7d99" : dz > 0 ? "#2ef2a8" : dz < 0 ? "#ff4d6d" : "#3fe9ff";
  return (
    <Card title="Hai phiên cạnh nhau" tag={m.prev ? `MÔ TẢ · ${dm(m.prev.date)} → ${dm(m.cur.date)}` : "MÔ TẢ · chưa có phiên trước"} testId="vd-compare"
      foot={<span>Mỗi chấm là một mã đang giữ · màu = vị trí giá · chấm sáng = Hợp lưu, chấm mờ = đã rời luật mua (vẫn giữ theo luật bán chậm){m.entered.length || m.left.length ? ` · vào: ${m.entered.join(", ") || "—"} · ra: ${m.left.join(", ") || "—"}` : ""}.</span>}>
      <div className="vd-split vd-split-wide">
        <div className="vd-scroll"><svg viewBox="0 0 640 370" className="vd-svg vd-minw" role="group" aria-label="So sánh hai phiên">
          <Defs id={id} />
          <Glass id={id} x={8} y={8} w={624} h={354} d={40} />
          {m.prev ? disc(m.prev, 170) : <text x={170} y={160} fill="#7f93ad" fontSize={13} textAnchor="middle">Chưa có lịch sử phiên trước</text>}
          {disc(m.cur, 470)}
        </svg></div>
        <div className="vd-side">
          <svg viewBox="0 0 260 230" className="vd-svg" role="img" aria-label={`Thay đổi số mã Hợp lưu: ${dz ?? "chưa có"}`}>
            <Defs id={`${id}g`} />
            <Arc id={`${id}g`} cx={130} cy={122} r={92} frac={dz == null ? null : 0.5 + dz / 10} color={tone} big={dz == null ? "—" : `${dz > 0 ? "+" : dz < 0 ? "−" : ""}${Math.abs(dz)}`} top="SO VỚI PHIÊN TRƯỚC" sub="mã Hợp lưu trong danh mục" />
          </svg>
          <p className="vd-note" data-testid="vd-compare-zone">Vùng mua: {m.dZone == null ? "—" : `${m.dZone > 0 ? "+" : m.dZone < 0 ? "−" : "±"}${Math.abs(m.dZone)} mã`}</p>
          <div className="vd-keys">{(["BUY_ZONE", "IN_BASE", "NO_SETUP", "EXTENDED"] as const).map((k) => <span key={k}><i style={{ background: PZ_TONE[k].color }} />{PZ_TONE[k].vi}</span>)}</div>
        </div>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- 5
export function FilterChamber({ d, onOpenTicker }: { d: EliteDecision; onOpenTicker: (t: string) => void }) {
  const id = useId().replace(/:/g, ""), m = useMemo(() => chamberModel(d), [d]);
  const [focus, setFocus] = useState<string>("selected");
  const st = m.stages, W = 1400, H = 330, step = W / st.length;
  const particles = useMemo(() => {
    let seed = 7; const R = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    return st.map((s, i) => {
      const next = st[i + 1]?.n ?? s.n, shown = Math.min(s.n, 260), out: { x: number; y: number; pass: boolean }[] = [];
      for (let k = 0; k < shown; k++) { const pass = k < (i < st.length - 1 ? Math.min(next, shown) : shown); out.push({ x: R(), y: R(), pass }); }
      return out;
    });
  }, [st]);
  const cur = st.find((s) => s.id === focus) ?? st[0];
  return (
    <Card title="Buồng lọc" tag={`MÔ TẢ · phễu phiên ${dm(d.date)}`} testId="vd-chamber"
      foot={<span>Mỗi hạt sáng là một mã · hạt đỏ = bị giữ lại ở tấm lọc · {m.carried > 0 ? `${m.carried}/${m.held} mã đang giữ không còn đạt Hợp lưu — vẫn giữ theo luật bán chậm` : "mọi mã đang giữ đều còn Hợp lưu"} · bấm tấm lọc để xem lý do.</span>}>
      <ol className="vd-narrow-list vd-stage-list">{st.map((s) => (
        <li key={s.id}><button type="button" onClick={() => setFocus(s.id)} aria-pressed={s.id === focus} style={{ borderColor: s.alarm ? "#ff4d6d" : undefined }}><b>{s.n}</b> {s.vi}{s.dropped ? ` · −${s.dropped}` : ""}</button></li>))}</ol>
      <svg viewBox={`0 0 ${W} ${H}`} className="vd-svg vd-wide-only" role="group" aria-label="Các lớp lọc">
        <Defs id={id} />
        {st.map((s, i) => {
          const x = i * step, px = x + step * 0.42, on = s.id === focus, red = s.alarm;
          return (
            <g key={s.id}>
              {particles[i].map((p, k) => <circle key={k} cx={x + 14 + p.x * (step * 0.5) + (p.pass ? step * 0.12 : -step * 0.05)} cy={70 + p.y * 200} r={i >= 3 ? 3.6 : 2.1} fill={p.pass ? (i >= 3 ? "#2ef2a8" : "#3fe9ff") : "#ff4d6d"} opacity={p.pass ? 0.9 : 0.35} className={p.pass ? "vd-flow" : undefined} style={{ animationDelay: `${(k % 17) * 0.11}s` }} />)}
              <g role="button" tabIndex={0} aria-pressed={on} data-testid={`vd-stage-${s.id}`} className="vd-pane" aria-label={`${s.vi}: ${s.n} mã${s.dropped ? `, loại ${s.dropped}` : ""}`}
                onClick={() => setFocus(s.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setFocus(s.id); } }}>
                <path d={`M${px} 60 L${px + 44} 84 L${px + 44} 276 L${px} 300 Z`} fill={red ? "rgba(255,77,109,.12)" : "rgba(63,233,255,.06)"} stroke={red ? "#ff4d6d" : on ? "#fff" : "#3fe9ff"} strokeOpacity={on || red ? 0.95 : 0.5} strokeWidth={on ? 2.5 : 2} filter={red || on ? `url(#${id}-glow)` : undefined} />
                <text x={px + 22} y={46} fill="#fff" fontSize={24} fontWeight={800} textAnchor="middle" className="vd-num">{s.n}</text>
                <text x={px + 22} y={322} fill="#dbe6f6" fontSize={13} textAnchor="middle">{s.vi}</text>
                {s.dropped > 0 && <text x={px + 52} y={46} fill={red ? "#ff8aa0" : "#7f93ad"} fontSize={14} fontWeight={600}>−{s.dropped}</text>}
              </g>
            </g>
          );
        })}
      </svg>
      <div className="vd-detail" data-testid="vd-chamber-detail" aria-live="polite">
        <b>{cur.vi}: {cur.n} mã{cur.dropped ? ` · loại ${cur.dropped}` : ""}</b> — {cur.reasonVi}
        {cur.samples.length > 0 && <span className="vd-chips">{cur.samples.map((t) => <button key={t} type="button" onClick={() => onOpenTicker(t)}>{t}</button>)}</span>}
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- bố cục
const COLLAPSE_KEY = "gq.hl.visual.collapsed.v1";
/** Buồng trực quan: 1 + 2 ở hàng đầu; 3 + 4 hàng hai (3 theo mã bấm ở hộp danh mục); 5 cuối. Thu gọn được, nhớ trên trình duyệt. */
export default function VisualDeck({ d, sessions, onOpenTicker }: { d: EliteDecision; sessions: SessionLite[] | undefined; onOpenTicker: (t: string) => void }) {
  const first = useMemo(() => boxModel(d).nearest?.ticker ?? d.portfolio[0]?.ticker ?? null, [d]);
  const [sel, setSel] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<boolean>(() => { try { return window.localStorage.getItem(COLLAPSE_KEY) === "1"; } catch { return false; } });
  const flip = () => { const n = !collapsed; setCollapsed(n); try { window.localStorage.setItem(COLLAPSE_KEY, n ? "1" : "0"); } catch { /* chỉ trong phiên */ } };
  const ticker = sel && d.portfolio.some((p) => p.ticker === sel) ? sel : first;
  return (
    <section className="vd-deck" data-hl-layer="visual" data-testid="visual-deck" aria-label="Buồng trực quan">
      <div className="vd-deck-head">
        <span><b>BUỒNG TRỰC QUAN</b> · thị trường, danh mục, vị trí giá, thay đổi phiên, phễu lọc · số thật phiên {dm(d.date)}</span>
        <button type="button" className="vd-btn vd-btn-ghost" onClick={flip} aria-expanded={!collapsed} data-testid="visual-collapse">{collapsed ? "Mở buồng trực quan ▾" : "Thu gọn ▴"}</button>
      </div>
      {!collapsed && (
        <div className="vd-grid">
          <div className="vd-c5"><MarketGauge d={d} /></div>
          <div className="vd-c7"><PortfolioBox d={d} selected={ticker} onSelect={setSel} onOpenTicker={onOpenTicker} /></div>
          <div className="vd-c7"><PositionDisc d={d} ticker={ticker} onOpenTicker={onOpenTicker} /></div>
          <div className="vd-c5"><SessionCompare d={d} sessions={sessions} onOpenTicker={onOpenTicker} /></div>
          <div className="vd-c12"><FilterChamber d={d} onOpenTicker={onOpenTicker} /></div>
        </div>
      )}
    </section>
  );
}
