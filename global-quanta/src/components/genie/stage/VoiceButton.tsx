// A4 (docs/than-den/07 C8, R49): nút micro. Chỉ ghi khi bấm; lần đầu hiện lời báo nơi âm thanh đi tới và chờ đồng ý;
// chữ nghe được thành bản nháp trong ô hỏi (không tự gửi); trình duyệt không hỗ trợ hoặc bị chặn quyền thì ẩn nút.
import { useEffect, useRef, useState } from "react";
import { Mic, MicOff } from "lucide-react";
import { DENIED_ERRORS, VOICE_NOTICE_VI, giveConsent, hasConsent, normalizeTranscript, recognizerCtor, transcriptOf, type Recognizer, type RecognizerCtor } from "../core/voice";

const store = (): Storage | null => { try { return window.localStorage; } catch { return null; } };

export function VoiceButton({ onDraft, onStart, disabled, ctor = recognizerCtor() }: {
  /** Bản nháp (đang nghe / đã chốt). Không bao giờ tự gửi câu hỏi. */
  onDraft: (text: string, final: boolean) => void;
  /** Gọi ngay trước khi ghi (dừng giọng đọc của AI Thần đèn để micro không nghe lại chính nó). */
  onStart?: () => void;
  disabled?: boolean;
  ctor?: RecognizerCtor | null;
}) {
  const [state, setState] = useState<"idle" | "consent" | "listening" | "denied">("idle");
  const [err, setErr] = useState<string | null>(null);
  const rec = useRef<Recognizer | null>(null);
  // Đóng sân khấu / gỡ nút giữa chừng: huỷ phiên nghe, không để micro mở.
  useEffect(() => () => { try { rec.current?.abort(); } catch { /* bỏ qua */ } rec.current = null; }, []);

  if (!ctor || state === "denied") return null;

  const start = () => {
    setErr(null); onStart?.();
    let r: Recognizer;
    try { r = new ctor(); } catch { setState("denied"); return; }
    r.lang = "vi-VN"; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
    r.onresult = (e) => { const t = transcriptOf(e.results); onDraft(normalizeTranscript(t.text), t.final); };
    r.onerror = (e) => {
      if (DENIED_ERRORS.has(e.error)) { setState("denied"); return; }
      if (e.error !== "aborted") setErr(e.error === "no-speech" ? "Chưa nghe thấy gì, bấm micro để thử lại." : e.error === "network" ? "Mất kết nối tới dịch vụ nhận dạng." : "Micro chưa dùng được lúc này.");
    };
    r.onend = () => { if (rec.current === r) rec.current = null; setState((s) => (s === "listening" ? "idle" : s)); };
    rec.current = r;
    try { r.start(); setState("listening"); } catch { rec.current = null; setErr("Micro chưa dùng được lúc này."); }
  };
  const click = () => {
    if (state === "listening") { try { rec.current?.stop(); } catch { /* bỏ qua */ } return; }
    if (!hasConsent(store())) { setState("consent"); return; }
    start();
  };

  return (
    <>
      <button type="button" className="genie-btn gn-mic" data-testid="genie-mic" data-state={state} disabled={disabled && state !== "listening"}
        aria-pressed={state === "listening"} aria-label={state === "listening" ? "Dừng nghe" : "Nói câu hỏi (bản nháp, không tự gửi)"} title={state === "listening" ? "Dừng nghe" : "Nói câu hỏi"} onClick={click}>
        {state === "listening" ? <MicOff aria-hidden /> : <Mic aria-hidden />}
        {state === "listening" && <span className="gb-label">Đang nghe…</span>}
      </button>
      {state === "consent" && (
        <div className="gn-voice-note" role="alertdialog" aria-label="Về micro" data-testid="genie-mic-consent">
          <p>{VOICE_NOTICE_VI}</p>
          <div className="gn-voice-act">
            <button type="button" className="genie-btn" data-testid="genie-mic-agree" onClick={() => { giveConsent(store()); start(); }}>Đồng ý, bật micro</button>
            <button type="button" className="genie-btn" onClick={() => setState("idle")}>Thôi</button>
          </div>
        </div>
      )}
      {err && <span className="gn-voice-err" role="status" data-testid="genie-mic-err">{err}</span>}
    </>
  );
}
