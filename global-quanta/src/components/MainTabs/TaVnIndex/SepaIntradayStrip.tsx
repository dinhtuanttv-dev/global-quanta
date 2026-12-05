// SEPA SP6 — dải "Cảnh báo phá vỡ trong phiên" (tab SEPA + Golden SEPA). Mã SEPA đang chờ pivot: giá hiện tại so với pivot,
// khối lượng cả phiên NGOẠI SUY (255 phút HOSE) so với TB50 — phá vỡ đạt chuẩn khi ≥ 1,4× và chưa quá pivot + 5% (s.265, s.270).
// Thông báo trình duyệt: chỉ khi người dùng bật; mỗi mã / ngày báo một lần (ghi nhớ trên máy).
import { useEffect, useState } from "react";
import { Bell, BellOff, Zap } from "lucide-react";
import { useSepaIntraday, type SepaIntradayRow } from "../../../hooks/useSepaIntraday";

const STYLE: Record<string, string> = {
  BREAKOUT: "border-emerald-500/50 bg-emerald-500/10 text-emerald-200",
  BREAKOUT_LOW_VOL: "border-amber-500/40 bg-amber-500/10 text-amber-200",
  BREAKOUT_NO_VOL: "border-slate-500/40 bg-slate-500/10 text-slate-200",
  EXTENDED: "border-slate-600 bg-slate-500/10 text-slate-300",
  NEAR: "border-sky-500/30 bg-sky-500/5 text-sky-200",
};
const SESSION_VI: Record<string, string> = { PRE_OPEN: "trước giờ mở cửa", ATO: "ATO", LO: "khớp lệnh liên tục", BREAK: "nghỉ trưa", ATC: "ATC", PT: "UPCoM còn khớp", PLO: "PLO", CLOSED: "ngoài giờ" };
const REASON_VI: Record<string, string> = { NO_QUOTE: "chưa có giá", NO_NEW_QUOTE: "chưa có giá mới hơn bản quét", SCAN_STALE: "bản quét quá hạn", CORP_ACTION_UNKNOWN: "ngày GDKHQ chưa rõ hệ số" };
/** IA0: cờ chất lượng của một dòng (hiện trên chip + tiêu đề). */
function flagsOf(r: SepaIntradayRow): string[] {
  const f: string[] = [];
  if (r.exchange && r.exchange !== "HOSE") f.push(r.exchange === "UPCOM" ? "UPCoM" : "HNX");
  if (r.ceilingFlag === "NO_ASK") f.push("trần · trắng bán");
  else if (r.ceilingFlag === "AT_CEILING") f.push("chạm trần");
  if (r.corpAction) f.push(`GDKHQ ×${r.corpAction.priceFactor.toLocaleString("vi-VN", { maximumFractionDigits: 3 })}`);
  if (r.staleQuote) f.push("giá cũ");
  if (r.volumeMet && r.state?.startsWith("BREAKOUT")) f.push("KL đã đủ thật");
  return f;
}
const NOTIFY_KEY = "gq_sepa_intraday_notify";
const SEEN_KEY = "gq_sepa_intraday_seen";
const fmtP = (v?: number) => (v == null || !Number.isFinite(v) ? "—" : Math.round(v).toLocaleString("vi-VN"));
const pct = (v?: number) => (v == null || !Number.isFinite(v) ? "—" : `${v > 0 ? "+" : ""}${v.toFixed(1).replace(".", ",")}%`);
const hm = (iso?: string | null) => (iso ? new Date(iso).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) : "");
const read = (k: string) => { try { return window.localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { window.localStorage.setItem(k, v); } catch { /* bỏ qua */ } };

function useBreakoutNotifications(rows: SepaIntradayRow[], date: string | undefined) {
  const supported = typeof window !== "undefined" && "Notification" in window;
  const [on, setOn] = useState(() => supported && read(NOTIFY_KEY) === "1" && Notification.permission === "granted");
  useEffect(() => {
    if (!on || !date) return;
    let seen: Record<string, string[]> = {};
    try { seen = JSON.parse(read(SEEN_KEY) ?? "{}"); } catch { seen = {}; }
    const today = new Set(seen[date] ?? []);
    for (const r of rows) {
      if (r.state !== "BREAKOUT" || !r.reliable || r.staleQuote || today.has(r.ticker)) continue;
      today.add(r.ticker);
      try { new Notification(`SEPA · ${r.ticker} phá vỡ pivot ${fmtP(r.pivot)}`, { body: `Giá ${fmtP(r.price)} (${pct(r.distPct)}) · KL dự phóng ${r.projRatio?.toFixed(1).replace(".", ",")}× TB50 · ${r.pattern ?? ""} ${r.footprint ?? ""}${flagsOf(r).length ? ` · ${flagsOf(r).join(" · ")}` : ""}`.trim(), tag: `sepa-${date}-${r.ticker}` }); } catch { /* bỏ qua */ }
    }
    write(SEEN_KEY, JSON.stringify({ [date]: [...today] }));
  }, [on, rows, date]);
  const toggle = async () => {
    if (!supported) return;
    if (on) { setOn(false); write(NOTIFY_KEY, "0"); return; }
    const p = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    const ok = p === "granted";
    setOn(ok); write(NOTIFY_KEY, ok ? "1" : "0");
  };
  return { supported, on, toggle };
}

export default function SepaIntradayStrip({ onOpen }: { onOpen?: (ticker: string) => void }) {
  const { data, error, live } = useSepaIntraday();
  const rows = (data?.rows ?? []).filter((r) => r.state && r.state !== "BELOW");
  // IA0: chỉ báo chuông khi bản quét đúng phiên liền trước.
  const notify = useBreakoutNotifications(data?.scanMode && data.scanMode !== "LIVE" ? [] : data?.rows ?? [], data?.date);
  const paused = (data?.rows ?? []).filter((r) => !r.state && r.reason && r.reason !== "NO_NEW_QUOTE");
  if (error) return <p className="text-[10px] text-slate-500" data-testid="sepa-intraday-error">Cảnh báo trong phiên chưa sẵn sàng: {error.message}</p>;
  if (!data) return null;
  return (
    <div className="rounded-lg border border-emerald-900/50 bg-emerald-950/20 p-2 space-y-1" data-testid="sepa-intraday">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px]">
        <Zap className="w-3 h-3 text-emerald-400" />
        <b className="text-slate-200">Cảnh báo phá vỡ trong phiên</b>
        <span className="text-slate-400" data-testid="sepa-intraday-session">
          {data.date} · {SESSION_VI[data.session] ?? data.session}{live ? ` · ${data.minutesElapsed}/${data.sessionMinutes} phút` : ""} · {data.candidates} mã chờ pivot (quét {data.scanDataAsOf})
        </span>
        {notify.supported && (
          <button type="button" onClick={() => void notify.toggle()} aria-pressed={notify.on} data-testid="sepa-intraday-notify"
            className="ml-auto inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded border border-slate-700 text-slate-300 hover:text-emerald-300">
            {notify.on ? <Bell className="w-3 h-3" /> : <BellOff className="w-3 h-3" />}{notify.on ? "Đang bật thông báo" : "Bật thông báo"}
          </button>
        )}
      </div>
      {data.scanMode === "STALE" && <p className="text-[10px] text-amber-300" data-testid="sepa-intraday-scan-stale">Bản quét SEPA ngày {data.scanDataAsOf ?? "—"} quá hạn (cần {data.expectedScanDate}) — tạm ngừng cảnh báo cho tới khi quét lại.</p>}
      {data.scanMode === "NEXT" && <p className="text-[10px] text-slate-400" data-testid="sepa-intraday-scan-next">Bản quét đã gồm phiên {data.scanDataAsOf}: pivot dành cho phiên giao dịch kế tiếp.</p>}
      {rows.length ? (
        <div className="flex flex-wrap gap-1.5" data-testid="sepa-intraday-rows">
          {rows.map((r) => (
            <button key={r.ticker} type="button" onClick={() => onOpen?.(r.ticker)} data-testid="sepa-intraday-chip" data-state={r.state ?? ""}
              title={`${r.label} · pivot ${fmtP(r.pivot)}${r.corpAction ? ` (quy đổi GDKHQ ${r.corpAction.label} từ ${fmtP(r.scanPivot)})` : ""} · vùng mua tới ${fmtP(r.buyZoneTop)} · KL ${fmtP(r.totalVolume)} cp${r.projRatio != null ? `, dự phóng ${r.projRatio.toFixed(2)}× TB50` : ""}${r.volumeMissing ? " · nguồn giá chưa trả khối lượng — không ngoại suy" : r.reliable === false ? " · mới mở cửa, ngoại suy kém tin cậy" : ""}`}
              className={`text-left text-[10px] px-1.5 py-1 rounded-md border ${STYLE[r.state!] ?? ""}`}>
              <b className="font-black">{r.ticker}</b> <span>{r.label}</span>
              <span className="block font-mono text-[10px] opacity-90">
                {fmtP(r.price)} · {pct(r.distPct)} so pivot · KL {r.volumeMissing ? "chưa có" : r.projRatio != null ? `${r.projRatio.toFixed(1).replace(".", ",")}×` : "—"}{r.projRatio != null && r.reliable === false ? "*" : ""}{r.since ? ` · từ ${hm(r.since)}` : ""}
              </span>
              {flagsOf(r).length > 0 && <span className="block text-[10px] text-amber-200/90" data-testid="sepa-intraday-flags">{flagsOf(r).join(" · ")}</span>}
            </button>
          ))}
        </div>
      ) : (data.rows ?? []).length > 0 && data.rows.every((r) => r.reason === "NO_NEW_QUOTE")
        ? <p className="text-[10px] text-slate-500" data-testid="sepa-intraday-waiting">{data.rows.length} mã chờ pivot (quét {data.scanDataAsOf}) — chờ giá của phiên giao dịch kế tiếp.</p>
        : <p className="text-[10px] text-slate-500" data-testid="sepa-intraday-empty">Chưa có mã nào vượt hoặc tiến sát pivot{live ? "" : " (ngoài giờ giao dịch — số liệu là của phiên gần nhất)"}.</p>}
      {paused.length > 0 && (
        <p className="text-[10px] text-slate-500" data-testid="sepa-intraday-paused">
          Tạm ngừng: {paused.map((r) => `${r.ticker} (${REASON_VI[r.reason!] ?? r.reason})`).join(", ")}
        </p>
      )}
      <p className="text-[10px] text-slate-500">{data.rule}. KL dự phóng = KL hiện tại × số phút cả phiên / số phút đã giao dịch (s.270; HOSE 255, HNX/UPCoM 270); * = dưới 15 phút, kém tin cậy; "KL đã đủ thật" = KL đã khớp ≥ ngưỡng, không cần ngoại suy. Chỉ báo hiệu để xem xét — không phải lệnh mua.</p>
    </div>
  );
}
