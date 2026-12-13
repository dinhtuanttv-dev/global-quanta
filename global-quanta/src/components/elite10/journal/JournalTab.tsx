// Tab con "Nhật ký" của tab Quyết định (thay "Rủi ro danh mục" khi bật FEATURE_JOURNAL). Bản kế hoạch: docs/journal/README.md.
// Khoá -> chỉ thấy màn hình mật khẩu và rủi ro danh mục Elite (dữ liệu công khai). Mở khoá -> 5 mục: Tổng quan, Lệnh, Tín hiệu, Rủi ro, Cài đặt.
import { useEffect, useState, type ReactNode } from "react";
import { useSWRConfig } from "swr";
import { BarChart3, ListOrdered, Radar, Settings2, ShieldAlert } from "lucide-react";
import { GlassSubtabs } from "../../shared/glass";
import RiskTab from "../center/RiskTab";
import { journalApi, journalErrorText } from "../../../services/journalApi";
import JournalLock, { RecoveryCodes } from "./JournalLock";
import JournalOverview from "./JournalOverview";
import JournalFills from "./JournalFills";
import JournalSignals from "./JournalSignals";
import JournalRisk from "./JournalRisk";
import JournalSettingsView from "./JournalSettings";
import { JOURNAL_KEYS, useAutoLockWhenHidden, useJournalData, useJournalStatus } from "./useJournal";

type View = "overview" | "fills" | "signals" | "risk" | "settings";
const VIEWS: { id: View; label: string; icon: ReactNode }[] = [
  { id: "overview", label: "Tổng quan", icon: <BarChart3 /> },
  { id: "fills", label: "Lệnh", icon: <ListOrdered /> },
  { id: "signals", label: "Thiết lập & tín hiệu", icon: <Radar /> },
  { id: "risk", label: "Rủi ro", icon: <ShieldAlert /> },
  { id: "settings", label: "Cài đặt", icon: <Settings2 /> },
];
const PRIVATE_KEYS: string[] = [JOURNAL_KEYS.fills, JOURNAL_KEYS.settings, JOURNAL_KEYS.eod, JOURNAL_KEYS.events, JOURNAL_KEYS.intake];

export default function JournalTab() {
  const status = useJournalStatus();
  const data = useJournalData();
  const { mutate } = useSWRConfig();
  const [view, setView] = useState<View>("overview");
  const [codes, setCodes] = useState<string[] | null>(null);
  useAutoLockWhenHidden(data.unlocked);

  // Khoá lại -> xoá dữ liệu đã giải mã khỏi bộ nhớ đệm SWR, không chỉ ẩn.
  useEffect(() => {
    if (data.unlocked) return;
    for (const k of PRIVATE_KEYS) void mutate(k, undefined, { revalidate: false });
  }, [data.unlocked, mutate]);

  if (status.isLoading && !status.data) return <p className="py-6 text-center text-xs italic text-slate-500">Đang mở Nhật ký…</p>;
  if (status.error || !status.data) return (
    <div className="tw-scope flex flex-wrap items-center gap-2 text-xs text-rose-300" data-testid="journal-status-error">
      <span>{status.error ? journalErrorText(status.error) : "Không tải được Nhật ký."}</span>
      <button type="button" onClick={() => void status.mutate()} className="min-h-[28px] rounded border border-white/15 px-2 text-slate-200 hover:border-white/30">Thử lại</button>
    </div>
  );

  if (codes) return <div className="tw-scope max-w-md"><RecoveryCodes codes={codes} onDone={() => setCodes(null)} /></div>;

  if (!data.unlocked) return (
    <div className="tw-scope space-y-4 text-slate-200" data-testid="journal-tab-locked">
      <JournalLock status={status.data} onChanged={() => void status.mutate()} onCodes={setCodes} />
      <div className="space-y-2">
        <p className="text-[13px] font-semibold text-slate-100">Rủi ro danh mục Elite (không cần mật khẩu Nhật ký)</p>
        <RiskTab />
      </div>
    </div>
  );

  const reload = () => { void data.reloadFills(); };
  return (
    <div className="tw-scope space-y-3 text-slate-200" data-testid="journal-tab">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] font-bold text-q-text">Nhật ký giao dịch</p>
        <div className="flex items-center gap-2 text-[12px] text-slate-400">
          <span>Tự khoá sau 10 phút không dùng, tối đa 2 giờ mỗi lần mở.</span>
          <button type="button" className="min-h-[28px] rounded border border-white/20 px-2 text-slate-100 hover:border-white/40" onClick={() => void journalApi.lock().then(() => status.mutate())} data-testid="journal-lock-btn">Khoá</button>
        </div>
      </div>
      <GlassSubtabs ariaLabel="Nhật ký" idPrefix="journal" value={view} onChange={setView} items={VIEWS} />
      {data.error && <p className="text-[12px] text-rose-300" role="alert">{journalErrorText(data.error)}</p>}
      {data.isLoading ? <p className="py-6 text-center text-xs italic text-slate-500">Đang giải mã Nhật ký…</p> : (
        <section id={`journal-${view}-panel`} role="tabpanel" aria-labelledby={`journal-${view}-tab`}>
          {view === "overview" && <JournalOverview episodes={data.episodes} stats={data.stats} rules={data.rules} />}
          {view === "fills" && <JournalFills fills={data.fills} onChanged={reload} />}
          {view === "signals" && <JournalSignals episodes={data.episodes} />}
          {view === "risk" && <JournalRisk episodes={data.episodes} settings={data.settings} />}
          {view === "settings" && <JournalSettingsView settings={data.settings} status={status.data} onSettingsSaved={() => void data.reloadSettings()} onStatusChanged={() => void status.mutate()} />}
        </section>
      )}
    </div>
  );
}
