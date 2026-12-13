// Nhật ký (JK + J9): cài đặt phí / vốn / quy tắc, bảo mật (đổi mật khẩu, mã dự phòng, mã 6 số), khoá nhận thư VPS, nhật ký bảo mật, báo cáo cuối ngày.
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import useSWR from "swr";
import { journalApi, journalErrorText, type JournalStatus } from "../../../services/journalApi";
import type { JournalSettings as Settings } from "../../../lib/quant-core/journal";
import { RecoveryCodes } from "./JournalLock";
import { JOURNAL_KEYS, fmtDateVi, fmtTimeVi, fmtVnd, numVN } from "./useJournal";

const input = "min-h-[30px] rounded border border-white/15 bg-black/30 px-2 text-[12px] text-slate-100 placeholder:text-slate-500 focus:border-white/40 focus:outline-none";
const btn = "min-h-[30px] rounded border border-white/20 px-3 text-[12px] font-semibold text-slate-100 hover:border-white/40 disabled:opacity-50";
const OPTS = { revalidateOnFocus: false, shouldRetryOnError: false } as const;
const EVENT_VI: Record<string, string> = {
  setup: "Đặt mật khẩu", unlock: "Mở khoá", unlock_failed: "Mở khoá sai", locked: "Tạm khoá do sai nhiều lần", lock: "Khoá",
  password_changed: "Đổi mật khẩu", recovery_regenerated: "Tạo lại mã dự phòng", recovered: "Khôi phục bằng mã dự phòng", recover_failed: "Mã dự phòng sai", password_change_failed: "Đổi mật khẩu sai mật khẩu cũ", recovery_regen_failed: "Tạo lại mã dự phòng sai mật khẩu", totp_off_failed: "Tắt mã 6 số sai",
  totp_on: "Bật mã 6 số", totp_off: "Tắt mã 6 số", admin_reset: "Quản trị đặt lại mật khẩu", intake_key_created: "Tạo khoá nhận thư", intake_key_revoked: "Thu hồi khoá nhận thư", eod_received: "Nhận báo cáo cuối ngày",
};

function Section({ title, children, testId }: { title: string; children: ReactNode; testId?: string }) {
  return <div className="space-y-2 rounded-lg border border-white/10 p-3" data-testid={testId}><p className="text-[13px] font-semibold text-slate-100">{title}</p>{children}</div>;
}
const numOrNull = (v: string) => { const t = v.trim().replace(",", "."); if (!t) return null; const n = Number(t); return Number.isFinite(n) ? n : NaN; };

function TradeSettings({ settings, onSaved }: { settings: Settings; onSaved: () => void }) {
  // Làm tròn khi hiện tỷ lệ %: 0,0035 × 100 = 0.35000000000000003 trong số thực.
  const pct = (x: number) => String(Number((x * 100).toFixed(6)));
  const [fee, setFee] = useState(settings.feeRate == null ? "" : pct(settings.feeRate));
  const [tax, setTax] = useState(pct(settings.taxRate));
  const [capital, setCapital] = useState(settings.capital == null ? "" : String(settings.capital));
  const [rules, setRules] = useState(settings.rules);
  const [maxRisk, setMaxRisk] = useState(String(Math.round(settings.rules.maxRiskPct * 1000) / 10));
  const [maxPos, setMaxPos] = useState(String(settings.rules.maxOpenPositions));
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    setRules(settings.rules); setMaxRisk(String(Math.round(settings.rules.maxRiskPct * 1000) / 10)); setMaxPos(String(settings.rules.maxOpenPositions));
  }, [settings.rules]);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setMsg(null);
    const f = numOrNull(fee), t = numOrNull(tax), c = numVN(capital), r = numOrNull(maxRisk), p = Number(maxPos);
    if (Number.isNaN(f) || Number.isNaN(t) || Number.isNaN(c) || t == null) { setMsg("Có ô nhập không phải số."); return; }
    if (r == null || Number.isNaN(r) || r <= 0 || r > 20) { setMsg("Rủi ro tối đa mỗi lệnh phải trong khoảng 0–20% vốn."); return; }
    if (!Number.isInteger(p) || p < 1 || p > 100) { setMsg("Số vị thế tối đa phải là số nguyên 1–100."); return; }
    try {
      await journalApi.saveSettings({ feeRate: f == null ? null : f / 100, taxRate: t / 100, capital: c, rules: { ...rules, maxRiskPct: r / 100, maxOpenPositions: p } });
      setMsg("Đã lưu."); onSaved();
    } catch (err) { setMsg(journalErrorText(err)); }
  };
  return (
    <form onSubmit={submit}>
      <Section title="Phí, thuế, vốn và quy tắc" testId="journal-trade-settings">
        <div className="flex flex-wrap gap-2">
          <label className="flex flex-col text-[11px] text-slate-400">Phí môi giới (% mỗi chiều, dùng khi file thiếu phí)
            <input className={input} value={fee} onChange={(e) => setFee(e.target.value)} placeholder="0,15" inputMode="decimal" data-testid="journal-fee-rate" />
          </label>
          <label className="flex flex-col text-[11px] text-slate-400">Thuế bán (%)
            <input className={input} value={tax} onChange={(e) => setTax(e.target.value)} inputMode="decimal" />
          </label>
          <label className="flex flex-col text-[11px] text-slate-400">Vốn tham chiếu (đồng)
            <input className={input} value={capital} onChange={(e) => setCapital(e.target.value)} inputMode="numeric" placeholder="500000000" data-testid="journal-capital" />
          </label>
        </div>
        <div className="flex flex-wrap gap-3 text-[12px] text-slate-300">
          <label className="flex items-center gap-1"><input type="checkbox" checked={rules.requireStop} onChange={(e) => setRules({ ...rules, requireStop: e.target.checked })} /> Bắt buộc ghi cắt lỗ</label>
          <label className="flex items-center gap-1"><input type="checkbox" checked={rules.noAveragingDown} onChange={(e) => setRules({ ...rules, noAveragingDown: e.target.checked })} /> Không bình quân giá xuống</label>
          <label className="flex items-center gap-1">Rủi ro tối đa mỗi lệnh (% vốn)
            <input className={`${input} w-16`} value={maxRisk} onChange={(e) => setMaxRisk(e.target.value)} inputMode="decimal" />
          </label>
          <label className="flex items-center gap-1">Số vị thế tối đa
            <input className={`${input} w-14`} value={maxPos} onChange={(e) => setMaxPos(e.target.value)} inputMode="numeric" />
          </label>
        </div>
        <div className="flex items-center gap-2"><button type="submit" className={btn} data-testid="journal-settings-save">Lưu cài đặt</button>{msg && <span className="text-[12px] text-slate-300" role="status">{msg}</span>}</div>
      </Section>
    </form>
  );
}

function Security({ status, onChanged }: { status: JournalStatus; onChanged: () => void }) {
  const [cur, setCur] = useState(""); const [next, setNext] = useState(""); const [next2, setNext2] = useState("");
  const [regenPw, setRegenPw] = useState(""); const [codes, setCodes] = useState<string[] | null>(null);
  const [totp, setTotp] = useState<{ secret: string; uri: string } | null>(null); const [totpCode, setTotpCode] = useState(""); const [offPw, setOffPw] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const run = async (fn: () => Promise<string | void>) => { setMsg(null); try { const m = await fn(); if (m) setMsg(m); onChanged(); } catch (e) { setMsg(journalErrorText(e)); } };
  if (codes) return <RecoveryCodes codes={codes} onDone={() => setCodes(null)} />;
  return (
    <Section title="Bảo mật Nhật ký" testId="journal-security">
      <div className="flex flex-wrap items-end gap-2">
        <input className={input} type="password" value={cur} onChange={(e) => setCur(e.target.value)} placeholder="Mật khẩu hiện tại" aria-label="Mật khẩu hiện tại" autoComplete="current-password" />
        <input className={input} type="password" value={next} onChange={(e) => setNext(e.target.value)} placeholder="Mật khẩu mới (≥ 10 ký tự)" aria-label="Mật khẩu mới" autoComplete="new-password" />
        <input className={input} type="password" value={next2} onChange={(e) => setNext2(e.target.value)} placeholder="Nhập lại mật khẩu mới" aria-label="Nhập lại mật khẩu mới" autoComplete="new-password" />
        <button type="button" className={btn} disabled={!cur || next.length < 10 || next !== next2} onClick={() => void run(async () => { await journalApi.changePassword(cur, next); setCur(""); setNext(""); setNext2(""); return "Đã đổi mật khẩu. Các thiết bị khác phải mở khoá lại."; })}>Đổi mật khẩu</button>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <span className="text-[12px] text-slate-400">Còn {status.recoveryLeft} mã dự phòng chưa dùng.</span>
        <input className={input} type="password" value={regenPw} onChange={(e) => setRegenPw(e.target.value)} placeholder="Mật khẩu Nhật ký" aria-label="Mật khẩu để tạo lại mã dự phòng" />
        <button type="button" className={btn} disabled={!regenPw} onClick={() => void run(async () => { const c = await journalApi.regenerateRecovery(regenPw); setRegenPw(""); setCodes(c); })}>Tạo lại 10 mã dự phòng</button>
      </div>
      {status.totp ? (
        <div className="flex flex-wrap items-end gap-2">
          <span className="text-[12px] text-slate-300">Mã 6 số đang bật.</span>
          <input className={input} type="password" value={offPw} onChange={(e) => setOffPw(e.target.value)} placeholder="Mật khẩu Nhật ký" aria-label="Mật khẩu để tắt mã 6 số" />
          <input className={input} value={totpCode} onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="Mã 6 số" aria-label="Mã 6 số hiện tại" inputMode="numeric" />
          <button type="button" className={btn} disabled={!offPw || totpCode.length !== 6} onClick={() => void run(async () => { await journalApi.totpDisable(offPw, totpCode); setOffPw(""); setTotpCode(""); return "Đã tắt mã 6 số."; })}>Tắt mã 6 số</button>
        </div>
      ) : totp ? (
        <div className="space-y-1 text-[12px] text-slate-300" data-testid="journal-totp-setup">
          <p>Thêm tài khoản vào ứng dụng xác thực (Google Authenticator, 1Password…) bằng khoá sau, rồi nhập mã 6 số đang hiện để xác nhận:</p>
          <p className="select-all break-all font-mono text-slate-100">{totp.secret}</p>
          <p className="text-[11px] text-slate-500">Trên điện thoại có thể mở liên kết: <a className="underline" href={totp.uri}>thêm vào ứng dụng xác thực</a></p>
          <div className="flex gap-2">
            <input className={input} value={totpCode} onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="Mã 6 số" aria-label="Mã 6 số để xác nhận" inputMode="numeric" data-testid="journal-totp-confirm-code" />
            <button type="button" className={btn} disabled={totpCode.length !== 6} onClick={() => void run(async () => { await journalApi.totpConfirm(totpCode); setTotp(null); setTotpCode(""); return "Đã bật mã 6 số."; })}>Xác nhận</button>
          </div>
        </div>
      ) : (
        <button type="button" className={btn} onClick={() => void run(async () => { setTotp(await journalApi.totpBegin()); })} data-testid="journal-totp-begin">Bật mã 6 số khi mở khoá</button>
      )}
      {msg && <p className="text-[12px] text-slate-300" role="status">{msg}</p>}
    </Section>
  );
}

function Intake() {
  const { data, mutate } = useSWR(JOURNAL_KEYS.intake, () => journalApi.intakeStatus(), OPTS);
  const [key, setKey] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const run = async (fn: () => Promise<void>) => { setMsg(null); try { await fn(); await mutate(); } catch (e) { setMsg(journalErrorText(e)); } };
  return (
    <Section title="Nhận báo cáo cuối ngày từ thư VPS" testId="journal-intake">
      <p className="text-[12px] text-slate-400">Apps Script trong Gmail của bạn gửi nội dung thư báo cáo cuối ngày tới Nhật ký bằng một khoá chỉ-ghi (không đọc được dữ liệu). Hướng dẫn cài: docs/journal/vps-intake.gs. Số đọc từ thư là gợi ý, chưa đối chiếu — không tự thêm vào sổ lệnh.</p>
      {data?.active ? (
        <p className="text-[12px] text-slate-300">Khoá đang hoạt động từ {fmtTimeVi(data.createdAt)} · đã nhận {data.count ?? 0} thư · lần cuối {fmtTimeVi(data.lastUsedAt)}.</p>
      ) : <p className="text-[12px] text-slate-300">Chưa có khoá nhận.</p>}
      {key && (
        <div className="space-y-1" data-testid="journal-intake-key">
          <p className="text-[12px] text-amber-300">Khoá chỉ hiện một lần. Dán vào Script Properties (JOURNAL_INTAKE_KEY) của Apps Script, không gửi cho ai.</p>
          <p className="select-all break-all font-mono text-[12px] text-slate-100">{key}</p>
        </div>
      )}
      <div className="flex gap-2">
        <button type="button" className={btn} onClick={() => void run(async () => setKey(await journalApi.createIntakeKey()))}>{data?.active ? "Tạo khoá mới (thay khoá cũ)" : "Tạo khoá nhận"}</button>
        {data?.active && <button type="button" className={btn} onClick={() => void run(async () => { await journalApi.revokeIntakeKey(); setKey(null); })}>Thu hồi khoá</button>}
      </div>
      {msg && <p className="text-[12px] text-rose-300">{msg}</p>}
    </Section>
  );
}

function EodReports() {
  const { data, error, mutate } = useSWR(JOURNAL_KEYS.eod, () => journalApi.eod(), OPTS);
  const [open, setOpen] = useState<string | null>(null);
  const LABEL: Record<string, string> = { nav: "Tài sản ròng", totalAssets: "Tổng tài sản", buyingPower: "Sức mua", cash: "Tiền mặt", stockValue: "Giá trị cổ phiếu", debt: "Dư nợ", pnlDay: "Lãi lỗ trong ngày", pnlTotal: "Lãi lỗ tạm tính" };
  return (
    <Section title="Báo cáo cuối ngày đã nhận" testId="journal-eod">
      {error && <p className="text-[12px] text-rose-300">{journalErrorText(error)}</p>}
      {!data?.length ? <p className="text-[12px] text-slate-400">Chưa có báo cáo nào.</p> : (
        <ul className="space-y-1 text-[12px] text-slate-300">
          {data.slice(0, 60).map((r) => (
            <li key={r.id} className="border-t border-white/5 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className="font-mono text-slate-100 underline" onClick={() => setOpen(open === r.id ? null : r.id)}>{fmtDateVi(r.date)}</button>
                <span className="text-slate-400">{r.subject ?? ""}</span>
                <span className="text-[11px] text-slate-500">{r.parsed.verified ? "" : "chưa đối chiếu"}</span>
                <button type="button" className="ml-auto text-rose-300 underline" onClick={() => void journalApi.deleteEod(r.id).then(() => mutate())}>Xoá</button>
              </div>
              {open === r.id && (
                <div className="mt-1 space-y-1 pl-2">
                  {Object.entries(r.parsed.summary).map(([k, v]) => <p key={k}>{LABEL[k] ?? k}: <span className="font-mono">{fmtVnd(v)}</span></p>)}
                  {r.parsed.holdings.length > 0 && <p>Danh mục trong thư: {r.parsed.holdings.map((h) => h.ticker).join(", ")}</p>}
                  {!Object.keys(r.parsed.summary).length && <p className="text-slate-500">Chưa đọc được số liệu từ mẫu thư này — cần thư mẫu để chỉnh bộ đọc.</p>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function Events() {
  const { data } = useSWR(JOURNAL_KEYS.events, () => journalApi.events(), OPTS);
  return (
    <Section title="Hoạt động bảo mật gần đây" testId="journal-events">
      {!data?.length ? <p className="text-[12px] text-slate-400">Chưa có.</p> : (
        <ul className="space-y-0.5 text-[12px] text-slate-300">
          {data.slice(0, 30).map((e, i) => <li key={`${e.at}${i}`}><span className="font-mono text-slate-400">{fmtTimeVi(e.at)}</span> · {EVENT_VI[e.type] ?? e.type}{e.ip ? ` · ${e.ip}` : ""}</li>)}
        </ul>
      )}
    </Section>
  );
}

export default function JournalSettingsView({ settings, status, onSettingsSaved, onStatusChanged }: { settings: Settings; status: JournalStatus; onSettingsSaved: () => void; onStatusChanged: () => void }) {
  return (
    <div className="grid gap-3 lg:grid-cols-2" data-testid="journal-settings">
      <TradeSettings settings={settings} onSaved={onSettingsSaved} />
      <Security status={status} onChanged={onStatusChanged} />
      <Intake />
      <EodReports />
      <Events />
    </div>
  );
}
