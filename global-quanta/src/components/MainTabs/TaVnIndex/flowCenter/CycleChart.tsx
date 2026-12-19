// Hình chu kỳ dòng tiền trong phiên (T-065 ĐĐ PR 5, FEATURE_FLOW_PRESSURE): KL từng khung hôm nay (THẬT) trên dải p10–p90 của 20 phiên
// TRƯỚC, đường KL luỹ kế so với đường cong bình thường (F(m) của sàn, hoặc trung vị 20 phiên trước của mã), mốc đổi chiều, tỷ trọng ATC.
// Phiên đối soát lệch số sàn: không vẽ cột hôm nay. Thiếu hồ sơ (< 10 phiên trước): không vẽ dải. Mô tả, không dự báo.
import { COLOR, cumPolyline, cycleColumns, cycleSentences, type PressureDetail } from "./pressureModel";

const W = 640, H = 130, CW = 160, CH = 70;
const fin = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

export function CycleChart({ detail }: { detail: PressureDetail }) {
  const { cols, yMax } = cycleColumns(detail);
  if (!cols.length) return null;
  const colW = W / cols.length;
  const y = (v: number) => H - (v / yMax) * (H - 6);
  const today = cumPolyline(detail.recon === "OK" ? detail.cumToday : null, detail.layout, CW, CH);
  const normal = cumPolyline(detail.normal, detail.layout, CW, CH);
  const flipAt = new Set<number>();
  let prev = 0;
  detail.slots.forEach((s, i) => {
    if (!s || s.ratio === null || s.state === "AUCTION" || s.state === "UNKNOWN") return;
    const sign = Math.sign(s.ratio);
    if (sign && prev && sign !== prev) flipAt.add(i);
    if (sign) prev = sign;
  });
  const idxOf = detail.layout.map((l, i) => (l ? i : -1)).filter((i) => i >= 0);
  return (
    <div className="space-y-1" data-testid="pressure-cycle">
      <div className="flex flex-wrap justify-between gap-1 text-slate-400">
        <span>KL từng khung hôm nay (THẬT) trên dải p10–p90 của {detail.profileSessions} phiên trước</span>
        <span>nghìn cp · <span className="text-amber-300">│</span> đổi chiều</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H + 14}`} width="100%" role="img" aria-label="KL từng khung so với hồ sơ 20 phiên trước" data-testid="pressure-cycle-svg">
        {cols.map((c, k) => {
          const x = k * colW;
          return (
            <g key={c.label}>
              {fin(c.p10) && fin(c.p90) && <rect x={x + 1} width={colW - 2} y={y(c.p90)} height={Math.max(1, y(c.p10) - y(c.p90))} rx={2} fill={COLOR.band} />}
              {fin(c.p50) && <line x1={x + 1} x2={x + colW - 1} y1={y(c.p50)} y2={y(c.p50)} stroke={COLOR.muted} />}
              {fin(c.today) && <rect x={x + colW * 0.28} width={colW * 0.44} y={y(c.today)} height={Math.max(1, H - y(c.today))} fill={c.above ? COLOR.text : "rgb(125,137,147)"}><title>{`${c.label}: ${Math.round(c.today / 1000).toLocaleString("vi-VN")} nghìn cp${fin(c.p50) ? ` · thường ${Math.round(c.p50 / 1000).toLocaleString("vi-VN")}` : ""}`}</title></rect>}
              {flipAt.has(idxOf[k]) && <line x1={x} x2={x} y1={0} y2={H} stroke={COLOR.warn} strokeDasharray="2 2" data-testid="pressure-flip-mark" />}
              {k % 4 === 0 && <text x={x + colW / 2} y={H + 12} fontSize={10} textAnchor="middle" fill={COLOR.muted}>{c.label}</text>}
            </g>
          );
        })}
      </svg>
      <div className="flex flex-wrap gap-3 items-center">
        <svg viewBox={`0 0 ${CW} ${CH}`} preserveAspectRatio="none" role="img" aria-label="Đường KL luỹ kế hôm nay so với đường cong bình thường"
          className="flex-1 min-w-[220px] h-[110px] rounded-md" style={{ background: "var(--q-surface-2)" }} data-testid="pressure-cum-svg">
          {normal && <polyline points={normal} fill="none" stroke={COLOR.muted} strokeWidth={1} strokeDasharray="3 2" vectorEffect="non-scaling-stroke" />}
          {today && <polyline points={today} fill="none" stroke={COLOR.text} strokeWidth={2} vectorEffect="non-scaling-stroke" />}
        </svg>
        <div className="flex-1 min-w-[200px] space-y-1">
          <p><span className="text-slate-200">━</span> KL luỹ kế hôm nay · <span className="text-slate-400">┅</span> {detail.normalSource === "EXCHANGE_F" ? `đường cong bình thường F(m) của sàn ${detail.exchange}` : detail.normalSource === "OWN_20" ? "trung vị 20 phiên trước của mã (sàn chưa có đường cong)" : "chưa có đường bình thường"}</p>
          {cycleSentences(detail).map((t) => <p key={t} className="text-slate-300" data-testid="pressure-cycle-line">{t}</p>)}
          <p className="text-slate-500">Hồ sơ chỉ dùng {detail.profileSessions} phiên trước {detail.date}, không gồm phiên đang xem.{detail.profileSessions < 10 ? " Chưa đủ 10 phiên nên không vẽ dải." : ""}</p>
        </div>
      </div>
    </div>
  );
}
