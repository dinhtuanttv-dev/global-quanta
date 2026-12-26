// PA2 → PA5 (16/12/2026, docs/price-action-dock): tab con "Price Action" dưới chart Kỹ thuật, thay hẳn tab "Chỉ báo" (PA5 bỏ công tắc).
// Cùng engine pa-book-2 + hook usePriceAction với Hồ sơ 360° (tab Quyết định). Chạy trên chính chuỗi nến của chart: khung D hoặc W,
// khung còn lại để làm bối cảnh. Chỉ MÔ TẢ — PA-VOL-r1 và PA-SMC-r1 KHÔNG ĐẠT; không phải tín hiệu mua.
import { useMemo } from "react";
import PriceActionPro from "./PriceActionPro";
import { usePriceAction } from "../../../hooks/usePriceAction";
import { aggregateToWeekly } from "../../../lib/ta-command-center/TimeframeController";
import type { OhlcvBar } from "../../../lib/ta-command-center/types";
import { PATTERN_VI, PRICE_ACTION_ENGINE_VERSION, SETUP_VI, type PASetup, type TrendState } from "../../../lib/price-action/index.ts";
import { venueLimitPct, venueTickLabel } from "../../../lib/price-action/market.ts";
import { buildPaView, PA_PATTERN_WINDOW, PA_STUDY_HORIZONS, type PaSetupView, type PaSideView } from "../../../lib/price-action/view.ts";
import { PA_VOL_R1 } from "../../../lib/price-action/validation.ts";
import { PATTERN_SHORT } from "../../../lib/ta-command-center/chart/priceActionScene";
import { paAlertRoles, type PaAlertRole } from "../../../lib/price-action/alerts.ts";

const TREND: Record<TrendState, { text: string; cls: string }> = {
  bullish: { text: "Tăng (HH + HL)", cls: "text-emerald-300" },
  bearish: { text: "Giảm (LH + LL)", cls: "text-rose-300" },
  mixed: { text: "Hỗn hợp", cls: "text-amber-300" },
  undetermined: { text: "Chưa xác định", cls: "text-slate-400" },
};
const dmy = (d?: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—");
const px = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "—" : v.toLocaleString("vi-VN", { maximumFractionDigits: v >= 1000 ? 0 : 2 }));
const num = (v: number | null | undefined, d = 2) => (v == null || !Number.isFinite(v) ? "—" : v.toLocaleString("vi-VN", { maximumFractionDigits: d }));
const pct = (v: number | null | undefined, d = 1) => (v == null || !Number.isFinite(v) ? "—"
  : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v * 100).toLocaleString("vi-VN", { maximumFractionDigits: d })}%`);
const agoText = (n: number | null, unit: string) => (n == null ? "" : n === 0 ? `${unit} cuối` : `${n} ${unit} trước`);

const BOX = "rounded-xl border border-white/10 bg-black/20 p-3";
const H = "text-[11px] font-semibold text-slate-300 mb-1.5";

interface Props {
  ticker: string;
  focusBar?: {date:string};
  active?: boolean;
  /** Nến ngày của chart (cùng chuỗi /ta-series). Khung tuần gộp bằng aggregateToWeekly như chart. */
  dailyBars: readonly OhlcvBar[];
  timeframe: string;
  priceBasis: string | null;
  /** Nhảy chart tới một ngày (thu khung quanh nến đó). */
  onJump?: (date: string) => void;
  /** PA4: cảnh báo từ thẻ setup (kho theo tài khoản, kiểm theo giá đóng cửa). `note` = lý do không gắn được (VD chưa đăng nhập). */
  alerts?: PaAlerts;
}
export interface PaAlerts {
  add: (s: PASetup, role: PaAlertRole) => void;
  armed: (s: PASetup, role: PaAlertRole) => boolean;
  note: string | null;
}

function AlertButtons({ s, alerts, daily }: { s: PASetup; alerts?: PaAlerts; daily: boolean }) {
  const roles = paAlertRoles(s);
  if (!alerts || !roles.length) return null;
  if (!daily) return <p className="mt-1 text-[10.5px] text-slate-500">Cảnh báo chỉ cho khung Ngày (máy chủ kiểm giá đóng cửa ngày).</p>;
  const bull = s.direction === "bullish";
  const text = (r: PaAlertRole) => (r === "trigger" ? `Đóng cửa ${bull ? "vượt" : "thủng"} kích hoạt` : `Đóng cửa ${bull ? "thủng" : "vượt"} cắt lỗ`);
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1.5" data-testid="pa-dock-alerts">
      {roles.map((r) => {
        const on = alerts.armed(s, r);
        return (
          <button key={r} type="button" disabled={on || alerts.note != null} onClick={() => alerts.add(s, r)} data-testid={`pa-dock-alert-${r}`} data-armed={on ? "1" : "0"}
            className="rounded-md border border-white/15 px-1.5 py-0.5 text-[10.5px] text-slate-200 hover:bg-white/10 disabled:opacity-60">
            {on ? "🔔 Đã gắn · " : "🔔 "}{text(r)}
          </button>
        );
      })}
      {alerts.note && <span className="text-[10.5px] text-slate-500">{alerts.note}</span>}
    </div>
  );
}

function SetupRow({ v, unit, onJump, alerts, daily }: { v: PaSetupView; unit: string; onJump?: (d: string) => void; alerts?: PaAlerts; daily: boolean }) {
  const s: PASetup = v.setup, t = s.targetReferences[0];
  const vol = s.volume;
  return (
    <div className="rounded-lg border border-white/10 p-2 text-[11px]" data-testid="pa-dock-setup-row" data-setup-state={s.state}>
      <button type="button" className="text-left font-semibold text-slate-100 hover:underline" onClick={() => onJump?.(s.confirmedDate)}>
        {SETUP_VI[s.kind]} · {PATTERN_VI[s.patternId]} · mẫu hình {dmy(s.confirmedDate)}
      </button>
      <span className="ml-1 text-slate-400">
        {v.sessionsAgo == null ? (s.direction==="bullish"?"· chờ giá đóng cửa vượt mức kích hoạt":"· chờ giá đóng cửa thủng mức kích hoạt") : `· kích hoạt ${agoText(v.sessionsAgo, unit)} (${dmy(s.stateDate)})`}
      </span>
      <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 md:grid-cols-4 text-slate-300">
        <span>Kích hoạt <b className="text-slate-100">{px(s.entryReference)}</b></span>
        <span>Cắt lỗ <b className="text-slate-100">{px(s.invalidationLevel)}</b></span>
        <span title={t?.basis}>Mục tiêu <b className="text-slate-100">{px(t?.price)}</b>{t ? "" : " (chưa có vùng đối diện)"}</span>
        <span>Lời : lỗ <b className={s.rewardRiskOk === false ? "text-amber-300" : "text-slate-100"}>{s.rewardRisk == null ? "—" : `${num(s.rewardRisk, 1)} : 1`}</b>
          {s.rewardRiskOk === false && <span className="text-amber-300"> · dưới 1,5</span>}</span>
      </div>
      <p className="mt-0.5 text-slate-400">
        RVOL mẫu hình {num(vol.patternRvol)}×{s.state === "triggered" && <> · phiên kích hoạt {num(vol.triggerRvol)}× · KL tăng/giảm {num(vol.upDownRatio)} → {vol.confirmed == null ? "thiếu dữ liệu khối lượng" : vol.confirmed ? "khối lượng xác nhận" : "khối lượng chưa xác nhận"}</>}
      </p>
      <AlertButtons s={s} alerts={alerts} daily={daily} />
    </div>
  );
}

function SideBox({ title, side, unit, testid, onJump, note, alerts, daily }: { title: string; side: PaSideView; unit: string; testid: string; onJump?: (d: string) => void; note?: string; alerts?: PaAlerts; daily: boolean }) {
  const rows = [side.recent, side.pending].filter((x): x is PaSetupView => Boolean(x));
  return (
    <div className={BOX} data-testid={testid}>
      <p className={H}>{title}</p>
      {rows.length ? <div className="space-y-1.5">{rows.map((v) => <SetupRow key={v.setup.id} v={v} unit={unit} onJump={onJump} alerts={alerts} daily={daily} />)}</div>
        : <p className="text-[11px] text-slate-500">Không có setup đang chờ hoặc vừa kích hoạt.</p>}
      {side.hiddenInconsistent > 0 && <p className="mt-1.5 text-[10.5px] text-amber-300" data-testid={`${testid}-hidden`}>
        Ẩn {side.hiddenInconsistent} setup có mức kích hoạt / cắt lỗ không nhất quán (lớp bảo vệ hiển thị).
      </p>}
      {note && <p className="mt-1.5 text-[10.5px] text-slate-500">{note}</p>}
    </div>
  );
}

export default function PriceActionPanel({ focusBar, active=true, ticker, dailyBars, timeframe, priceBasis, onJump, alerts }: Props) {
  const applies = active && (timeframe === "D" || timeframe === "W");
  const weekly = useMemo(() => aggregateToWeekly(dailyBars as OhlcvBar[]), [dailyBars]);
  const d = usePriceAction({ ticker, rawBars: dailyBars, priceBasis, timeframe: "D", enabled: applies });
  const w = usePriceAction({ ticker, rawBars: weekly, priceBasis, timeframe: "W", enabled: applies });
  const main = timeframe === "W" ? w : d;
  const other = timeframe === "W" ? d : w;
  const unit = timeframe === "W" ? "tuần" : "phiên";
  // Biên độ trần chỉ có nghĩa ở khung ngày (loại lệnh vào mở cửa sát trần).
  const view = useMemo(() => buildPaView(main.result, main.bars, Boolean(main.closed), main.limit),
    [main.result, main.bars, main.closed, main.limit]);

  if (!active) return null;
  if (main.isIndex) return <p className="text-[11px] text-slate-500" data-testid="pa-dock">Price Action (setup mua cổ phiếu) không áp dụng cho chỉ số {ticker}.</p>;
  if (!applies) return <p className="text-[11px] text-slate-500" data-testid="pa-dock">Price Action chạy trên khung Ngày hoặc Tuần. Chuyển khung D / W để xem.</p>;
  // Chờ danh sách mã (sàn -> bước giá, biên độ) để không hiện kết quả tạm tính không có bước giá rồi đổi khi danh sách về.
  if (!main.instrumentsReady && !main.instrumentsError) return <p className="text-[11px] text-slate-500" data-testid="pa-dock">Đang tải danh sách mã để xác định sàn và bước giá…</p>;
  if (!view) {
    return <p className="text-[11px] text-slate-500" data-testid="pa-dock">
      {main.instrumentsLoading ? "Đang tải danh sách mã…" : main.result?.status === "invalid" ? "Chuỗi nến không hợp lệ cho engine Price Action." : "Chưa đủ nến để xác nhận đỉnh / đáy."}
    </p>;
  }
  const otherTrend = other.result?.status === "ready" ? other.result.trend.state : "undetermined";
  // Nến tuần mang ngày thứ Hai: ghi "tuần dd/mm" để không đọc nhầm thành một phiên.
  const asOf = timeframe === "W" ? `tuần ${dmy(view.asOfDate)}` : dmy(view.asOfDate);
  return (
    <PriceActionPro key={[ticker,timeframe,priceBasis,asOf,main.venue,main.moved?.from].join("|")} ticker={ticker} active={active}
      timeframe={timeframe} priceBasis={priceBasis} venue={main.venue} moved={main.moved} limit={main.limit} view={view} result={main.result!}
      discarded={(timeframe==="W"?weekly:dailyBars).length-main.bars.length}
      bars={main.bars} focusBar={focusBar} onJump={onJump}
      trendText={TREND[view.trend].text} otherText={TREND[otherTrend].text}
      context={
      <div className={`${BOX} grid grid-cols-2 gap-2 md:grid-cols-4`} data-testid="pa-dock-context">
        <div><p className="text-[10.5px] text-slate-500">Cấu trúc {timeframe === "W" ? "tuần" : "ngày"}</p>
          <p className={`text-[12px] font-semibold ${TREND[view.trend].cls}`} data-testid="pa-dock-trend">{TREND[view.trend].text}</p>
          {view.broken && <p className="text-[10.5px] text-amber-300">Giá đã đóng cửa phá đỉnh / đáy cấu trúc gần nhất</p>}</div>
        <div><p className="text-[10.5px] text-slate-500">Cấu trúc {timeframe === "W" ? "ngày" : "tuần"} (bối cảnh)</p>
          <p className={`text-[12px] font-semibold ${TREND[otherTrend].cls}`} data-testid="pa-dock-trend-other">{TREND[otherTrend].text}</p></div>
        <div><p className="text-[10.5px] text-slate-500">Dữ liệu</p>
          <p className="text-[11px] text-slate-300">đến {asOf} · {view.closed ? `nến ${unit === "tuần" ? "tuần" : "ngày"} cuối đã đóng` : `nến cuối chưa đóng — phân tích tới ${asOf}`}</p></div>
        <div><p className="text-[10.5px] text-slate-500">Sàn / bước giá</p>
          <p className="text-[11px] text-slate-300">{main.venue ? `${main.venue} · ${venueTickLabel(main.venue)}` : main.instrumentsError && !main.instrumentsReady ? "Không tải được danh sách mã — chưa tính bước giá" : "Chưa xác định (không tính bước giá)"}</p>
          {main.moved && <p className="text-[11px] text-slate-400" data-testid="pa-dock-moved">Trước {dmy(main.moved.effective)}: {main.moved.from}, biên độ ±{Math.round(venueLimitPct(main.moved.from) * 100)}%, bước giá {venueTickLabel(main.moved.from)}</p>}</div>
      </div>
      }
      sides={
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
        <SideBox title="Setup mua" side={view.buy} unit={unit} testid="pa-dock-buy" onJump={onJump} alerts={alerts} daily={timeframe === "D"} />
        <SideBox title="Setup bán (thoát / tránh mua)" side={view.sell} unit={unit} testid="pa-dock-sell" onJump={onJump} alerts={alerts} daily={timeframe === "D"}
          note="Thị trường cơ sở không bán khống: setup bán chỉ để cân nhắc thoát vị thế hoặc chưa mua." />
      </div>
      }
      zones={
      <div className={BOX} data-testid="pa-dock-zones">
        <p className={H}>Vùng hỗ trợ / kháng cự đang hiệu lực · gần giá nhất</p>
        {view.zones.length ? (
          <table className="w-full text-[11px]">
            <thead><tr className="text-left text-slate-500"><th className="font-normal">Vai trò</th><th className="font-normal">Vùng</th><th className="font-normal">Cách giá</th><th className="font-normal">Chạm / từ chối</th><th className="font-normal">Độ mạnh</th><th className="font-normal">Từ</th></tr></thead>
            <tbody>{view.zones.map((z) => (
              <tr key={z.id} className="border-t border-white/5 text-slate-300 hover:bg-white/5 cursor-pointer" onClick={() => onJump?.(z.confirmedDate)} data-testid="pa-dock-zone">
                <td className={z.role === "support" ? "text-emerald-300" : "text-rose-300"}>{z.role === "support" ? "Hỗ trợ" : "Kháng cự"}{z.state === "flipped" ? " · đổi vai" : ""}</td>
                <td>{px(z.low)} – {px(z.high)}</td>
                <td>{z.inside ? "giá trong vùng" : pct(z.distance)}</td>
                <td>{z.touches} / {z.rejections}</td>
                <td>{Math.round(z.strength * 100)}/100</td>
                <td>{dmy(z.confirmedDate)}</td>
              </tr>))}</tbody>
          </table>
        ) : <p className="text-[11px] text-slate-500">Chưa có vùng nào đang hiệu lực.</p>}
        <p className="mt-1 text-[10.5px] text-slate-500">Độ mạnh = trung bình số chạm, độ mới, tỉ lệ từ chối (0–100 điểm), chỉ để xếp hạng. Biên vùng là biên đã biết tại nến cuối, không nhìn trước.</p>
      </div>
      }
      patterns={(pick) =>
        <div className={BOX} data-testid="pa-dock-patterns">
          <p className={H}>Mẫu nến {PA_PATTERN_WINDOW} {unit} gần nhất</p>
          {view.patterns.length ? (
            <ul className="space-y-0.5 text-[11px]">{[...new Set(view.patterns.map(x=>x.pattern.confirmedDate))].map(date=>{
              const group=view.patterns.filter(x=>x.pattern.confirmedDate===date);
              return <li key={date}>
                <button type="button" className="w-full text-left text-slate-300 hover:underline" onClick={() => { pick(date); onJump?.(date); }} data-testid="pa-dock-pattern">
                  <span className="text-slate-500">{dmy(date)} · {agoText(group[0].sessionsAgo,unit)}</span>
                  {group.map(({pattern:p})=><span key={p.id}>　<b className={p.direction === "bullish" ? "text-emerald-300" : p.direction === "bearish" ? "text-rose-300" : "text-slate-200"}>{PATTERN_VI[p.id]}</b>
                  <span className="text-slate-500"> · {p.role === "reversal" ? "đảo chiều" : p.role === "continuation" ? "tiếp diễn" : "bối cảnh"}</span></span>)}
                </button>
              </li>;
            })}</ul>
          ) : <p className="text-[11px] text-slate-500">Không có mẫu nến.</p>}
          {view.patterns.length > 0 && <p className="mt-1 text-[10.5px] text-slate-500" data-testid="pa-dock-pattern-codes">
            Mã trên chart (lớp Price Action): {[...new Set(view.patterns.map(({ pattern: p }) => p.id))].map((id) => `${PATTERN_SHORT[id]} = ${PATTERN_VI[id]}`).join(" · ")}.
            Chart chỉ ghi mẫu nằm tại vùng cùng chiều hoặc cùng chiều xu hướng.
          </p>}
        </div>
      }
      swings={
        <div className={BOX} data-testid="pa-dock-swings">
          <p className={H}>Đỉnh / đáy đã xác nhận gần nhất</p>
          {view.swings.length ? (
            <ul className="space-y-0.5 text-[11px]">{view.swings.map((s) => (
              <li key={`${s.kind}-${s.originIndex}`}>
                <button type="button" className="w-full text-left text-slate-300 hover:underline" onClick={() => onJump?.(s.originDate)} data-testid="pa-dock-swing">
                  <span className="text-slate-500">{dmy(s.originDate)}</span>{" "}
                  <b className={s.label === "HH" || s.label === "HL" ? "text-emerald-300" : s.label === "LH" || s.label === "LL" ? "text-rose-300" : "text-slate-200"}>{s.label === "unclassified" ? "—" : s.label === "equal" ? "Ngang" : s.label}</b>
                  <span className="text-slate-500"> · {s.kind === "high" ? "đỉnh" : "đáy"} {px(s.price)} · xác nhận {dmy(s.confirmedDate)}</span>
                </button>
              </li>))}</ul>
          ) : <p className="text-[11px] text-slate-500">Chưa có đỉnh / đáy đã xác nhận.</p>}
        </div>
      }
      history={
      <div className={BOX} data-testid="pa-dock-study">
        <p className={H}>Thống kê quá khứ trên {ticker} · setup mua đã kích hoạt</p>
        {view.study ? (<>
          <table className="w-full text-[11px]">
            <thead><tr className="text-left text-slate-500"><th className="font-normal">Sau</th><th className="font-normal">Số lần</th><th className="font-normal">Trung bình</th><th className="font-normal">Trung vị</th><th className="font-normal">Tỉ lệ dương</th></tr></thead>
            <tbody>{view.study.summary.map((r) => (
              <tr key={r.horizon} className="border-t border-white/5 text-slate-300">
                <td>{r.horizon} {unit}</td><td>{r.observed}{r.censored ? ` (+${r.censored} bỏ)` : ""}</td><td>{pct(r.meanNetReturn, 2)}</td><td>{pct(r.medianNetReturn, 2)}</td><td>{r.positiveRate == null ? "—" : `${Math.round(r.positiveRate * 100)}%`}</td>
              </tr>))}</tbody>
          </table>
          <p className="mt-1 text-[10.5px] text-slate-500">
            {view.study.triggered} setup · vào ở giá mở {unit} sau phiên kích hoạt, phí {num(view.study.feePctPerSide, 3)}%/chiều, bỏ phiên mở cửa sát trần · các lần có thể chồng nhau,
            mẫu một mã rất nhỏ — chỉ mô tả lịch sử ({PA_STUDY_HORIZONS.join(" / ")} {unit}), không phải xác suất thắng.
          </p>
        </>) : <p className="text-[11px] text-slate-500">Chưa có setup mua nào kích hoạt trong lịch sử chuỗi này.</p>}
      </div>
      }
      validation={
      <p className="rounded-lg border border-amber-400/40 px-2 py-1 text-[10.5px] leading-relaxed text-amber-200" data-testid="pa-dock-validation">
        <b>Chỉ mô tả · {PA_VOL_R1.test} · {PA_VOL_R1.verdict}</b> — {PA_VOL_R1.summaryVi} Engine {PRICE_ACTION_ENGINE_VERSION}.
      </p>
      }
    />
  );
}
