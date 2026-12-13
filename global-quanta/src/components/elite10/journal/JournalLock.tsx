// Nhật ký (JK): màn hình khoá — đặt mật khẩu lần đầu, mở khoá (kèm mã 6 số nếu đã bật), khôi phục bằng mã dự phòng.
// Mật khẩu Nhật ký tách khỏi mật khẩu đăng nhập: trộm được phiên đăng nhập vẫn không đọc được Nhật ký.
import { useState, type FormEvent } from "react";
import { journalApi, journalErrorText, type JournalStatus } from "../../../services/journalApi";

const PASSWORD_MIN = 10;
const input = "min-h-[32px] w-full rounded border border-white/15 bg-black/30 px-2 text-[13px] text-slate-100 placeholder:text-slate-500 focus:border-white/40 focus:outline-none";
const btn = "min-h-[32px] rounded border border-white/20 px-3 text-[12px] font-semibold text-slate-100 hover:border-white/40 disabled:opacity-50";

/** Mã khôi phục — chỉ hiện MỘT lần ngay sau khi tạo. */
export function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(codes.join("\n")); setCopied(true); } catch { setCopied(false); }
  };
  return (
    <div className="space-y-2 rounded-lg border border-white/15 p-3" data-testid="journal-recovery-codes">
      <p className="text-[13px] font-semibold text-slate-100">Mã khôi phục Nhật ký</p>
      <p className="text-[12px] text-amber-300">Lưu 10 mã này ở nơi an toàn (giấy, trình quản lý mật khẩu). Mỗi mã dùng một lần để đặt lại mật khẩu Nhật ký. Mã chỉ hiện lần này.</p>
      <ol className="grid grid-cols-2 gap-1 font-mono text-[13px] text-slate-100">
        {codes.map((c) => <li key={c}>{c}</li>)}
      </ol>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn} onClick={() => void copy()}>{copied ? "Đã chép" : "Chép các mã"}</button>
        <button type="button" className={btn} onClick={onDone} data-testid="journal-recovery-done">Tôi đã lưu xong</button>
      </div>
    </div>
  );
}

/** onCodes: mã dự phòng vừa tạo. Đặt mật khẩu xong thì Nhật ký mở ngay (màn này bị thay), nên tab cha giữ và hiện mã. */
export default function JournalLock({ status, onChanged, onCodes }: { status: JournalStatus; onChanged: () => void; onCodes: (codes: string[]) => void }) {
  const [mode, setMode] = useState<"unlock" | "recover">("unlock");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!status.available) return (
    <div className="space-y-1 rounded-lg border border-white/10 p-3 text-[12px] text-slate-300" data-testid="journal-unavailable">
      <p className="text-[13px] font-semibold text-slate-100">Nhật ký chưa sẵn sàng trên Gateway</p>
      <p>Quản trị cần đặt khoá chủ JOURNAL_KEK trên Railway (xem docs/journal/README.md). Chưa có khoá thì không lưu được dữ liệu riêng tư.</p>
    </div>
  );

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setErr(null);
    try { await fn(); } catch (e) { setErr(journalErrorText(e)); } finally { setBusy(false); }
  };
  const tooShort = pw.length < PASSWORD_MIN;
  const mismatch = pw !== pw2;

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!status.passwordSet) {
      if (tooShort || mismatch) return;
      void run(async () => { const c = await journalApi.setup(pw); onCodes(c); onChanged(); });
    } else if (mode === "unlock") {
      void run(async () => { await journalApi.unlock(pw, status.totp ? code.trim() : undefined); setPw(""); setCode(""); onChanged(); });
    } else {
      if (tooShort || mismatch) return;
      void run(async () => { await journalApi.recover(code.trim(), pw); setPw(""); setPw2(""); setCode(""); onChanged(); });
    }
  };

  const title = !status.passwordSet ? "Đặt mật khẩu Nhật ký" : mode === "unlock" ? "Mở khoá Nhật ký" : "Khôi phục bằng mã dự phòng";
  const needsConfirm = !status.passwordSet || mode === "recover";

  return (
    <form onSubmit={onSubmit} className="max-w-md space-y-2 rounded-lg border border-white/10 p-3" data-testid="journal-lock" aria-label={title}>
      <p className="text-[13px] font-semibold text-slate-100">{title}</p>
      {!status.passwordSet && <p className="text-[12px] text-slate-400">Nhật ký chứa lệnh và số tiền của riêng bạn nên có mật khẩu riêng, khác mật khẩu đăng nhập. Dữ liệu được mã hoá trên máy chủ theo khoá riêng của bạn.</p>}
      {status.kekMismatch && <p className="text-[12px] text-amber-300">Khoá chủ trên Gateway khác khoá lúc tạo Nhật ký: dữ liệu cũ chưa giải mã được. Hãy báo quản trị khôi phục đúng JOURNAL_KEK.</p>}
      {status.lockedUntil && <p className="text-[12px] text-amber-300" data-testid="journal-locked-until">Nhật ký tạm khoá do nhập sai nhiều lần, mở lại lúc {new Date(status.lockedUntil).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}.</p>}

      {mode === "recover" && (
        <label className="block text-[12px] text-slate-300">Mã khôi phục
          <input className={input} value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX-XXXX" autoComplete="off" data-testid="journal-recovery-input" />
        </label>
      )}
      <label className="block text-[12px] text-slate-300">{needsConfirm && status.passwordSet ? "Mật khẩu mới" : "Mật khẩu Nhật ký"}
        <input className={input} type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={needsConfirm ? "new-password" : "current-password"} data-testid="journal-password" />
      </label>
      {needsConfirm && (
        <label className="block text-[12px] text-slate-300">Nhập lại mật khẩu
          <input className={input} type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" data-testid="journal-password2" />
        </label>
      )}
      {needsConfirm && pw.length > 0 && tooShort && <p className="text-[12px] text-slate-400">Tối thiểu {PASSWORD_MIN} ký tự.</p>}
      {needsConfirm && pw2.length > 0 && mismatch && <p className="text-[12px] text-rose-300">Hai lần nhập chưa khớp.</p>}
      {status.passwordSet && mode === "unlock" && status.totp && (
        <label className="block text-[12px] text-slate-300">Mã 6 số từ ứng dụng xác thực
          <input className={input} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" data-testid="journal-totp" />
        </label>
      )}
      {err && <p className="text-[12px] text-rose-300" role="alert" data-testid="journal-lock-error">{err}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className={btn} disabled={busy || !pw || (needsConfirm && (tooShort || mismatch)) || (mode === "recover" && !code.trim())} data-testid="journal-submit">
          {busy ? "Đang xử lý…" : !status.passwordSet ? "Đặt mật khẩu" : mode === "unlock" ? "Mở khoá" : "Đặt lại mật khẩu"}
        </button>
        {status.passwordSet && (
          <button type="button" className="text-[12px] text-slate-400 underline hover:text-slate-200" onClick={() => { setMode(mode === "unlock" ? "recover" : "unlock"); setErr(null); setCode(""); }} data-testid="journal-mode">
            {mode === "unlock" ? "Quên mật khẩu Nhật ký?" : "Quay lại mở khoá"}
          </button>
        )}
      </div>
      {status.passwordSet && mode === "recover" && <p className="text-[12px] text-slate-500">Khôi phục sẽ tắt mã 6 số và đăng xuất Nhật ký ở các thiết bị khác. Còn {status.recoveryLeft} mã chưa dùng.</p>}
    </form>
  );
}
