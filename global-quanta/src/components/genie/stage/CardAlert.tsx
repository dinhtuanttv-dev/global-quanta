// A5 (docs/than-den/07 C10): đặt cảnh báo giá ngay trên thẻ mã. Gõ mức -> xem trước -> Xác nhận mới lưu.
// Chưa đăng nhập: nút tắt kèm lý do. Lưu vào kho cảnh báo theo tài khoản (máy chủ kiểm sau phiên theo giá đóng cửa).
import { useState, type FormEvent } from "react";
import { Bell } from "lucide-react";
import { alertDraft } from "../core/priceAlert";
import { ALERT_RESULT_VI, addGenieAlert, canAlert, type GenieAlertResult } from "../api";

export function CardAlert({ ticker, close, asOf, save = addGenieAlert, loggedIn = canAlert() }: {
  ticker: string; close: number | null; asOf: string | null;
  save?: typeof addGenieAlert; loggedIn?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [raw, setRaw] = useState("");
  const [step, setStep] = useState<"edit" | "preview" | "saving">("edit");
  const [done, setDone] = useState<{ ok: boolean; textVi: string } | null>(null);
  const r = raw.trim() ? alertDraft(ticker, close, asOf, raw) : null;
  const reason = !loggedIn ? ALERT_RESULT_VI.login : close == null ? "Thẻ không có giá đóng cửa nên chưa đặt được cảnh báo." : null;

  if (!open) {
    return (
      <div className="gn-card-tool">
        <button type="button" className="genie-btn" data-testid={`genie-alert-${ticker}`} disabled={reason != null} title={reason ?? undefined}
          onClick={() => { setOpen(true); setDone(null); setStep("edit"); }}>
          <Bell aria-hidden size={14} /><span>Cảnh báo giá</span>
        </button>
        {reason && <small className="gn-card-why" data-testid={`genie-alert-why-${ticker}`}>{reason}</small>}
        {done && <small className="gn-card-why" role="status" data-ok={done.ok} data-testid={`genie-alert-done-${ticker}`}>{done.textVi}</small>}
      </div>
    );
  }
  const preview = (e: FormEvent) => { e.preventDefault(); if (r?.ok) setStep("preview"); };
  const confirm = async () => {
    if (!r?.ok) return;
    setStep("saving");
    const res: GenieAlertResult = await save(r.draft).catch(() => "error" as const);
    setOpen(false); setRaw("");
    setDone(res === "server" ? { ok: true, textVi: `Đã đặt: ${r.draft.label.replace(/^(AI Thần đèn|Thần Đèn) · /, "")}. Xem ở 🔔 Cảnh báo tab Kỹ thuật.` } : { ok: false, textVi: ALERT_RESULT_VI[res] });
  };
  return (
    <form className="gn-alert" onSubmit={preview} data-testid={`genie-alert-form-${ticker}`} aria-label={`Cảnh báo giá ${ticker}`}>
      {step === "edit" ? (
        <>
          <label className="gn-alert-row">
            <span>Báo khi {ticker} đóng cửa chạm mức</span>
            <input inputMode="numeric" value={raw} onChange={(e) => setRaw(e.target.value)} placeholder="ví dụ 100.000" aria-label={`Mức giá cảnh báo ${ticker}`}
              data-testid={`genie-alert-price-${ticker}`} maxLength={16} autoFocus />
          </label>
          {r && !r.ok && <small className="gn-alert-err" data-testid={`genie-alert-err-${ticker}`}>{r.errorVi}</small>}
          <div className="gn-alert-act">
            <button type="submit" className="genie-btn" disabled={!r?.ok} data-testid={`genie-alert-next-${ticker}`}>Xem trước</button>
            <button type="button" className="genie-btn" onClick={() => setOpen(false)}>Thôi</button>
          </div>
        </>
      ) : r?.ok ? (
        <>
          <p className="gn-alert-preview" data-testid={`genie-alert-preview-${ticker}`}>{r.previewVi}</p>
          <div className="gn-alert-act">
            <button type="button" className="genie-btn" disabled={step === "saving"} onClick={() => void confirm()} data-testid={`genie-alert-confirm-${ticker}`}>
              {step === "saving" ? "Đang lưu…" : "Xác nhận"}
            </button>
            <button type="button" className="genie-btn" disabled={step === "saving"} onClick={() => setStep("edit")}>Sửa mức</button>
          </div>
        </>
      ) : null}
    </form>
  );
}
