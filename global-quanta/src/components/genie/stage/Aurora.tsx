// T-197 Viên kính cực quang (sau cờ FEATURE_GENIE_AURORA). Lớp THÊM, không thay nút nào của thanh Thần đèn:
//   AuroraGem      — nút ngọc 34px ở góc trên bên phải sân khấu (mở / thu gọn viên kính).
//   AuroraCapsule  — viên kính phủ lên vùng cảnh: TV VTV làm "ảnh bìa", lời Thần đèn đang nói, mic giữa, Zalo cạnh mic.
//   AuroraPip      — TV thu nhỏ ở góc, vẫn phát khi viên kính đã thu gọn.
// Mọi lối tắt (Khói nói gì?, Đèn nhớ, Kiến thức, Đọc to, Hoạt ảnh, mic) gọi ĐÚNG hàm của nút cũ -> không có hai trạng thái lệch nhau.
import { useEffect, useId, useRef, useState } from "react";
import { BookCheck, ChevronUp, ExternalLink, Flag, GraduationCap, MessageCircle, MessagesSquare, Mic, PictureInPicture2, Play, RotateCw, Send, Smartphone, Tv, Wind, X } from "lucide-react";
import "./aurora.css";
import { VTV_CHANNELS, ZALO_OA_ID, channelOf, loadZaloSdk, shareText, statusLine, vtvPage, zaloLink, type AuroraPrefs } from "../core/aurora";

export type ZaloChatStatus = "off" | "loading" | "ready" | "error";

export function AuroraGem({ open, live, onToggle }: { open: boolean; live: boolean; onToggle: () => void }) {
  const id = useId().replace(/:/g, "");
  return (
    <button type="button" className="gn-aurora-gem" data-testid="genie-aurora-gem" aria-pressed={open} aria-expanded={open}
      aria-label={open ? "Thu gọn Viên kính cực quang" : "Mở Viên kính cực quang: TV, Zalo, giọng nói"} title="Viên kính cực quang · TV, Zalo, giọng nói (phím V)" onClick={onToggle}>
      <svg viewBox="0 0 34 34" width="34" height="34" aria-hidden>
        <defs>
          <linearGradient id={`r${id}`} x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#22e3a5" /><stop offset=".35" stopColor="#f7d36b" /><stop offset=".7" stopColor="#ff6fb5" /><stop offset="1" stopColor="#3b82f6" /></linearGradient>
          <radialGradient id={`c${id}`} cx=".38" cy=".32"><stop offset="0" stopColor="#3b4152" /><stop offset="1" stopColor="#0b0d14" /></radialGradient>
          <radialGradient id={`k${id}`}><stop offset="0" stopColor="#fff6d6" /><stop offset=".5" stopColor="#f7d36b" /><stop offset="1" stopColor="#c9962c" /></radialGradient>
        </defs>
        <g className="gag-ring"><circle cx="17" cy="17" r="14" fill="none" stroke={`url(#r${id})`} strokeWidth="4" opacity={open ? 0.6 : 0.3} className="gag-glow" />
          <circle cx="17" cy="17" r="12" fill={`url(#c${id})`} stroke={`url(#r${id})`} strokeWidth="2.2" /></g>
        <circle cx="17" cy="17" r="4.4" fill={`url(#k${id})`} />
        <path d="M11 10.4q3.6-3 8.4-1.2" stroke="#fff" strokeOpacity=".55" strokeWidth="1.4" fill="none" strokeLinecap="round" />
        {live && <circle cx="28" cy="6" r="4" fill="#ff3b5c" stroke="#04070e" strokeWidth="1.5" data-testid="genie-aurora-live" />}
      </svg>
    </button>
  );
}

function TvFrame({ channel, title }: { channel: string; title: string }) {
  // Trang kênh chính thức VTVgo (trình phát + điều khoản của VTV). sandbox: cho chạy trình phát và đăng nhập, KHÔNG cho điều hướng trang cha.
  return <iframe className="gn-aurora-iframe" data-testid="genie-aurora-iframe" src={vtvPage(channel)} title={title}
    allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"
    sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms allow-presentation" />;
}

function ChannelSelect({ value, onChange, testId }: { value: string; onChange: (id: string) => void; testId: string }) {
  return (
    <label className="gn-aurora-chip gn-aurora-select"><Tv aria-hidden />
      <span className="sr">Chọn kênh</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} data-testid={testId} aria-label="Chọn kênh VTV">
        {VTV_CHANNELS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
      </select>
    </label>
  );
}

const Wave = ({ active, still }: { active: boolean; still: boolean }) => (
  <div className="gn-aurora-wave" data-active={active} data-still={still} aria-hidden>
    {Array.from({ length: 56 }, (_, i) => <i key={i} style={{ height: `${4 + Math.abs(Math.sin(i * 0.45) * Math.cos(i * 0.13)) * 22}px`, animationDelay: `${(i % 9) * 0.09}s` }} />)}
  </div>
);

export interface AuroraCapsuleProps {
  state: string;
  subtitle: string | null;
  still: boolean;
  muted: boolean;
  panel: string;
  knowOn: boolean;
  aurora: AuroraPrefs;
  lastQuestion: string | null;
  lastAnswer: string | null;
  onAurora: (p: Partial<AuroraPrefs>) => void;
  onPanel: (p: "mood" | "ledger" | "knowledge") => void;
  onToggleMuted: () => void;
  onToggleStill: () => void;
  onMic: () => void;
  /** Khung chat Zalo OA trong trang (T-197b). Không truyền -> chỉ mở ứng dụng Zalo như bản đầu. */
  zaloChat?: ZaloChatStatus;
  onZaloChat?: (on: boolean) => void;
}

export function AuroraCapsule(p: AuroraCapsuleProps) {
  const [zalo, setZalo] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const ch = channelOf(p.aurora.channel);
  const theater = p.aurora.tv === "theater";
  const talking = p.state === "speaking" || p.state === "granting";
  const toastT = useRef<number | null>(null);
  useEffect(() => () => { if (toastT.current) window.clearTimeout(toastT.current); }, []);
  const flash = (t: string) => { setToast(t); if (toastT.current) window.clearTimeout(toastT.current); toastT.current = window.setTimeout(() => setToast(null), 3500); };

  const chatOn = p.zaloChat != null && p.zaloChat !== "off";
  const openZalo = async (kind: "chat" | "answer" | "report") => {
    setZalo(false);
    if (kind !== "chat") {
      const text = shareText(kind, { question: p.lastQuestion ?? undefined, answer: p.lastAnswer ?? undefined, state: p.state });
      try { await navigator.clipboard.writeText(text); flash("Đã chép nội dung — dán vào khung chat Zalo."); }
      catch { flash("Trình duyệt không cho chép tự động — hãy chép tay câu trả lời."); }
      // Khung chat Zalo đang mở trong trang -> chỉ chép để dán vào đó, không mở thêm ứng dụng.
      if (chatOn) return;
    }
    window.open(zaloLink(), "_blank", "noopener,noreferrer");
  };

  return (
    <div className="gn-aurora" data-testid="genie-aurora" data-theater={theater} data-still={p.still} data-zalo={chatOn ? "on" : undefined} role="region" aria-label="Viên kính cực quang">
      <svg className="gn-aurora-glow" viewBox="0 0 1000 300" preserveAspectRatio="none" aria-hidden>
        <defs><filter id="gnAuB" x="-20%" y="-80%" width="140%" height="260%"><feGaussianBlur stdDeviation="18" /></filter>
          <linearGradient id="gnAuG" x1="0" x2="1"><stop offset="0" stopColor="#22e3a5" /><stop offset=".45" stopColor="#f7d36b" /><stop offset=".75" stopColor="#ff6fb5" /><stop offset="1" stopColor="#3b82f6" /></linearGradient></defs>
        <path d="M80 190 C 240 140, 400 220, 560 170 S 820 150, 920 180" stroke="url(#gnAuG)" strokeWidth="26" fill="none" filter="url(#gnAuB)" />
      </svg>

      {theater ? (
        <div className="gn-aurora-theater" data-testid="genie-aurora-theater">
          <div className="gn-aurora-bar">
            <span className="gn-aurora-live">TRỰC TIẾP</span><b>{ch.label}</b><span className="gn-aurora-muted">trên VTVgo</span>
            <span className="sp" />
            <ChannelSelect value={ch.id} onChange={(id) => p.onAurora({ channel: id })} testId="genie-aurora-channel-theater" />
            <button type="button" className="gn-aurora-chip" data-testid="genie-aurora-pip" onClick={() => p.onAurora({ tv: "pip", open: false })}><PictureInPicture2 aria-hidden />Thu nhỏ góc</button>
            <a className="gn-aurora-chip" href={vtvPage(ch.id)} target="_blank" rel="noopener noreferrer"><ExternalLink aria-hidden />Mở VTVgo</a>
            <button type="button" className="gn-aurora-chip" data-testid="genie-aurora-tv-off" onClick={() => p.onAurora({ tv: "off" })}><X aria-hidden />Tắt TV</button>
          </div>
          <TvFrame channel={ch.id} title={`${ch.label} trực tiếp trên VTVgo`} />
        </div>
      ) : (
        <>
          <div className="gn-aurora-capsule">
            <button type="button" className="gn-aurora-cover" data-testid="genie-aurora-play" onClick={() => p.onAurora({ tv: "theater" })} aria-label={`Xem ${ch.label} trực tiếp`}>
              <span className="gn-aurora-cover-ch">{ch.label}</span>
              <span className="gn-aurora-cover-play"><Play aria-hidden /></span>
              <span className="gn-aurora-cover-src">Trực tiếp trên VTVgo</span>
            </button>
            <div className="gn-aurora-main">
              <div className="gn-aurora-kicker"><span className="gn-aurora-live">TRỰC TIẾP</span>{ch.label} · trên VTVgo</div>
              <div className="gn-aurora-status" data-testid="genie-aurora-status">{statusLine(p.state)}</div>
              <Wave active={talking} still={p.still} />
              {p.subtitle && <div className="gn-aurora-sub" title={p.subtitle}>{p.subtitle}</div>}
            </div>
            <div className="gn-aurora-quick">
              <button type="button" className="gn-aurora-round" aria-pressed={p.panel === "mood"} onClick={() => p.onPanel("mood")} title="Khói nói gì?" aria-label="Khói nói gì?" data-testid="genie-aurora-mood"><Wind aria-hidden /></button>
              <button type="button" className="gn-aurora-round" aria-pressed={p.panel === "ledger"} onClick={() => p.onPanel("ledger")} title="Đèn nhớ" aria-label="Đèn nhớ" data-testid="genie-aurora-ledger"><BookCheck aria-hidden /></button>
              {p.knowOn && <button type="button" className="gn-aurora-round" aria-pressed={p.panel === "knowledge"} onClick={() => p.onPanel("knowledge")} title="Kiến thức chờ duyệt" aria-label="Kiến thức chờ duyệt" data-testid="genie-aurora-knowledge"><GraduationCap aria-hidden /></button>}
            </div>
          </div>

          <div className="gn-aurora-center">
            <button type="button" className="gn-aurora-mic" data-testid="genie-aurora-mic" data-state={p.state} onClick={p.onMic} aria-label="Hỏi AI Thần đèn bằng giọng nói" title="Hỏi bằng giọng nói">
              <svg className="gn-aurora-orb" viewBox="0 0 120 120" aria-hidden>
                <defs><radialGradient id="gnMicC" cx=".4" cy=".35"><stop offset="0" stopColor="#3a3f4e" /><stop offset="1" stopColor="#101219" /></radialGradient>
                  <linearGradient id="gnMicR" x1="0" x2="1"><stop offset="0" stopColor="#22e3a5" /><stop offset=".6" stopColor="#f7d36b" /><stop offset="1" stopColor="#ff6fb5" /></linearGradient></defs>
                <g className="gn-aurora-rays">{Array.from({ length: 40 }, (_, i) => { const a = 0.3 + (i / 39) * (Math.PI - 0.6), r1 = 47 + Math.abs(Math.sin(i * 1.3)) * 10;
                  return <line key={i} x1={60 + 42 * Math.cos(a)} y1={60 + 42 * Math.sin(a)} x2={60 + r1 * Math.cos(a)} y2={60 + r1 * Math.sin(a)} />; })}</g>
                <circle cx="60" cy="60" r="38" fill="url(#gnMicC)" stroke="url(#gnMicR)" strokeWidth="2.5" />
              </svg>
              <Mic aria-hidden className="gn-aurora-mic-ic" />
            </button>
            <div className="gn-aurora-zalo-wrap">
              <button type="button" className="gn-aurora-zalo" data-testid="genie-aurora-zalo" data-active={chatOn} aria-expanded={zalo} onClick={() => setZalo((v) => !v)}><span className="zb">Zalo</span>{chatOn ? "Đang chat" : "Nhắn"}</button>
              {zalo && (
                <div className="gn-aurora-menu" role="menu" data-testid="genie-aurora-zalo-menu">
                  {p.onZaloChat && (chatOn
                    ? <button type="button" role="menuitem" onClick={() => { setZalo(false); p.onZaloChat?.(false); }} data-testid="genie-aurora-zalo-embed-close"><X aria-hidden />Đóng khung chat Zalo</button>
                    : <button type="button" role="menuitem" className="gn-aurora-menu-main" onClick={() => { setZalo(false); p.onZaloChat?.(true); }} data-testid="genie-aurora-zalo-embed"><MessagesSquare aria-hidden /><span>Chat ngay tại đây<small>Khung chat Zalo của dự án, không rời trang</small></span></button>)}
                  <button type="button" role="menuitem" onClick={() => void openZalo("chat")} data-testid="genie-aurora-zalo-chat">{p.onZaloChat ? <Smartphone aria-hidden /> : <MessageCircle aria-hidden />}{p.onZaloChat ? "Mở ứng dụng Zalo" : "Nhắn chủ dự án"}</button>
                  <button type="button" role="menuitem" onClick={() => void openZalo("answer")} disabled={!p.lastAnswer} data-testid="genie-aurora-zalo-answer"><Send aria-hidden />Gửi câu trả lời vừa rồi</button>
                  <button type="button" role="menuitem" onClick={() => void openZalo("report")} data-testid="genie-aurora-zalo-report"><Flag aria-hidden />Báo lỗi / góp ý</button>
                  <p>{p.onZaloChat ? "\"Chat ngay tại đây\" tải khung chat của Zalo vào trang (chỉ khi bấm). Ứng dụng: điện thoại mở Zalo, máy tính mở Zalo PC hoặc Zalo Web." : "Mở ứng dụng Zalo (máy tính: Zalo PC hoặc Zalo Web). Trang không gửi gì cho Zalo."}</p>
                </div>
              )}
              {chatOn && (
                <div className="gn-aurora-zstatus" data-testid="genie-aurora-zalo-status" data-status={p.zaloChat} role="status">
                  {p.zaloChat === "loading" && <>Đang mở khung chat Zalo…</>}
                  {p.zaloChat === "ready" && <>Khung chat Zalo ở góc phải dưới — bấm biểu tượng Zalo để chat.</>}
                  {p.zaloChat === "error" && <>Không mở được khung chat Zalo (mạng hoặc trình chặn quảng cáo).
                    <button type="button" onClick={() => void openZalo("chat")} data-testid="genie-aurora-zalo-fallback"><Smartphone aria-hidden />Mở ứng dụng</button>
                    <button type="button" onClick={() => { p.onZaloChat?.(false); window.setTimeout(() => p.onZaloChat?.(true), 0); }} data-testid="genie-aurora-zalo-retry"><RotateCw aria-hidden />Thử lại</button></>}
                </div>
              )}
            </div>
          </div>

          <div className="gn-aurora-foot">
            <div className="gn-aurora-row">
              <ChannelSelect value={ch.id} onChange={(id) => p.onAurora({ channel: id })} testId="genie-aurora-channel" />
              <button type="button" className="gn-aurora-chip" onClick={() => p.onAurora({ tv: "pip", open: false })} data-testid="genie-aurora-pip-cover"><PictureInPicture2 aria-hidden />Thu nhỏ góc</button>
            </div>
            <div className="gn-aurora-row">
              <button type="button" className="gn-aurora-chip" aria-pressed={!p.muted} onClick={p.onToggleMuted} data-testid="genie-aurora-voice">Đọc to · {p.muted ? "Tắt" : "Bật"}</button>
              <button type="button" className="gn-aurora-chip" aria-pressed={!p.still} onClick={p.onToggleStill} data-testid="genie-aurora-motion">Hoạt ảnh · {p.still ? "Tắt" : "Bật"}</button>
              <button type="button" className="gn-aurora-chip" onClick={() => p.onAurora({ open: false })} data-testid="genie-aurora-collapse"><ChevronUp aria-hidden />Thu gọn</button>
            </div>
          </div>
        </>
      )}
      {toast && <div className="gn-aurora-toast" role="status" data-testid="genie-aurora-toast">{toast}</div>}
    </div>
  );
}

export function AuroraPip({ channel, onExpand, onClose }: { channel: string; onExpand: () => void; onClose: () => void }) {
  const ch = channelOf(channel);
  return (
    <div className="gn-aurora-pipbox" data-testid="genie-aurora-pipbox" role="region" aria-label={`${ch.label} thu nhỏ`}>
      <div className="gn-aurora-pipbar"><span className="gn-aurora-live">TRỰC TIẾP</span><b>{ch.label}</b><span className="sp" />
        <button type="button" onClick={onExpand} aria-label="Phóng to trong Viên kính" data-testid="genie-aurora-pip-expand"><Tv aria-hidden /></button>
        <button type="button" onClick={onClose} aria-label="Tắt TV" data-testid="genie-aurora-pip-close"><X aria-hidden /></button></div>
      <TvFrame channel={ch.id} title={`${ch.label} trực tiếp trên VTVgo (thu nhỏ)`} />
    </div>
  );
}

/** Khung chat Zalo OA (Widget Chat chính thức). Gắn khi người dùng chọn "Chat ngay tại đây"; gỡ ra là khung + biểu tượng Zalo biến mất.
 *  Zalo tự đặt khung ở góc phải dưới (position: fixed). Thẻ div.zalo-chat-widget tạo bằng DOM thuần (không qua React):
 *  mã của Zalo JSON.stringify thẻ này — thẻ do React tạo có thuộc tính __reactFiber vòng tròn làm Zalo lỗi (thử thật 23/12). */
export function ZaloDock({ onStatus, load = loadZaloSdk, waitMs = 8000 }: { onStatus: (s: ZaloChatStatus) => void; load?: () => Promise<boolean>; waitMs?: number }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let live = true, timer = 0;
    const el = document.createElement("div");
    el.className = "zalo-chat-widget";
    el.setAttribute("data-testid", "genie-zalo-widget");
    el.setAttribute("data-oaid", ZALO_OA_ID);
    el.setAttribute("data-autopopup", "0");
    el.setAttribute("data-width", "350");
    el.setAttribute("data-height", "420");
    host.current?.appendChild(el);
    onStatus("loading");
    void load().then((ok) => {
      if (!live) return;
      if (!ok) { onStatus("error"); return; }
      const t0 = Date.now();
      const tick = () => {
        if (!live) return;
        if (el.querySelector("iframe")) { onStatus("ready"); return; }
        if (Date.now() - t0 > waitMs) { onStatus("error"); return; }
        timer = window.setTimeout(tick, 200);
      };
      tick();
    });
    return () => { live = false; window.clearTimeout(timer); el.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <div ref={host} className="gn-zalo-host" />;
}
