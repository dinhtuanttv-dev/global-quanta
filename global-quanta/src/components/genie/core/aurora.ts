// T-197 Viên kính cực quang (sau cờ FEATURE_GENIE_AURORA): kênh VTV + Zalo cho AI Thần đèn.
// TV: nhúng TRANG KÊNH CHÍNH THỨC của VTVgo (trình phát, điều khoản, quảng cáo của VTV giữ nguyên) — không lấy luồng phát riêng.
// Đường dẫn kênh đọc từ trang vtvgo.vn ngày 23/12/2026 (href "/channel/<mã>"); chủ dự án báo đã có giấy phép VTV.
// Zalo: liên kết zalo.me/<số> — điện thoại mở thẳng ứng dụng Zalo, máy tính mở Zalo PC (có cài) hoặc Zalo Web. Không tải mã của Zalo vào trang.

export interface TvChannel { id: string; label: string }

export const VTV_CHANNELS: readonly TvChannel[] = Object.freeze([
  { id: "vtv1", label: "VTV1" }, { id: "vtv2", label: "VTV2" }, { id: "vtv3", label: "VTV3" }, { id: "vtv4", label: "VTV4" },
  { id: "vtv5", label: "VTV5" }, { id: "vtv5-tay-nam-bo", label: "VTV5 Tây Nam Bộ" }, { id: "vtv5-tay-nguyen", label: "VTV5 Tây Nguyên" },
  { id: "vtv6", label: "VTV6" }, { id: "vtv7", label: "VTV7" }, { id: "vtv8", label: "VTV8" }, { id: "vtv9", label: "VTV9" }, { id: "vtv10", label: "VTV10" },
]);
export const DEFAULT_CHANNEL = "vtv1";
const VTVGO = "https://vtvgo.vn/channel/";

/** Trang kênh chính thức trên VTVgo; mã lạ -> VTV1 (không bao giờ ghép chuỗi tuỳ ý vào URL). */
export function vtvPage(id: string): string {
  const ch = VTV_CHANNELS.find((c) => c.id === id) ?? VTV_CHANNELS[0];
  return VTVGO + ch.id;
}
export const channelOf = (id: string): TvChannel => VTV_CHANNELS.find((c) => c.id === id) ?? VTV_CHANNELS[0];

/** Số Zalo của chủ dự án (do chủ dự án cung cấp 23/12/2026, công khai trên giao diện). */
export const ZALO_PHONE = "0917416689";
export function zaloLink(phone: string = ZALO_PHONE): string {
  const digits = phone.replace(/\D/g, "");
  return `https://zalo.me/${digits}`;
}

/** Nội dung chép vào bộ nhớ tạm trước khi mở Zalo (Zalo không nhận nội dung soạn sẵn qua liên kết). */
export function shareText(kind: "answer" | "report", opts: { question?: string; answer?: string; state?: string; at?: Date }): string {
  const at = (opts.at ?? new Date()).toLocaleString("vi-VN", { hour12: false });
  const q = (opts.question ?? "").trim().slice(0, 300), a = (opts.answer ?? "").trim().slice(0, 1500);
  if (kind === "answer") return [`AI Thần đèn (${at})`, q && `Hỏi: ${q}`, a ? `Đáp: ${a}` : "Chưa có câu trả lời."].filter(Boolean).join("\n");
  return [`Báo lỗi / góp ý AI Thần đèn (${at})`, `Trạng thái: ${opts.state ?? "?"}`, q && `Câu hỏi cuối: ${q}`, "Mô tả: "].filter(Boolean).join("\n");
}

// ---- Lưu lựa chọn (chỉ trên máy người dùng) ----
export interface AuroraPrefs { open: boolean; channel: string; tv: "off" | "theater" | "pip" }
const KEY = "gq:genie:aurora";
const DEF: AuroraPrefs = { open: false, channel: DEFAULT_CHANNEL, tv: "off" };
export function readAurora(store: Pick<Storage, "getItem"> | null): AuroraPrefs {
  try {
    const raw = JSON.parse(store?.getItem(KEY) ?? "{}") as Partial<AuroraPrefs>;
    return {
      open: raw.open === true,
      channel: VTV_CHANNELS.some((c) => c.id === raw.channel) ? (raw.channel as string) : DEFAULT_CHANNEL,
      // TV không tự phát khi mở lại Thần đèn: chỉ nhớ kênh, không nhớ "đang phát".
      tv: "off",
    };
  } catch { return { ...DEF }; }
}
export function writeAurora(store: Pick<Storage, "setItem"> | null, p: AuroraPrefs): void {
  try { store?.setItem(KEY, JSON.stringify({ open: p.open, channel: p.channel })); } catch { /* bỏ qua */ }
}

/** Dòng trạng thái tiếng Việt cho viên kính theo trạng thái máy Thần đèn. */
export function statusLine(state: string): string {
  switch (state) {
    case "listening": return "Thần đèn đang nghe";
    case "thinking": return "Thần đèn đang nghĩ";
    case "speaking": case "granting": return "Thần đèn đang trả lời";
    case "offline": return "Thần đèn đang ngoại tuyến";
    case "summoning": return "Đèn đang sáng dần";
    default: return "Thần đèn sẵn sàng";
  }
}

// ---- Zalo OA: khung chat chính thức của Zalo (Widget Chat, developers.zalo.me/docs/social/zalo-chat-widget) ----
// Mã OA do chủ dự án cung cấp 23/12/2026 (công khai, không phải khoá bí mật). Mã của Zalo CHỈ tải khi người dùng bấm "Chat ngay tại đây".
// Thử thật 23/12: khung nổi ở góc phải dưới (Zalo tự quản vị trí/kích thước; ép vị trí khác làm vỡ khung);
// ZaloSocialSDK.openChatWidget() không mở được khung -> người dùng bấm biểu tượng Zalo để mở.
export const ZALO_OA_ID = "4010132723232997194";
export const ZALO_SDK_URL = "https://sp.zalo.me/plugins/sdk.js";
interface ZaloSdk { reload(): void; openChatWidget?(): void }
type ZaloWin = Window & { ZaloSocialSDK?: ZaloSdk };
let sdkPromise: Promise<boolean> | null = null;

/** Tải mã của Zalo một lần cho cả trang. true = đã có ZaloSocialSDK; false = bị chặn / lỗi mạng / quá 10 giây. */
export function loadZaloSdk(win: ZaloWin = window as ZaloWin, timeoutMs = 10_000): Promise<boolean> {
  if (win.ZaloSocialSDK) { try { win.ZaloSocialSDK.reload(); } catch { /* bỏ qua */ } return Promise.resolve(true); }
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise<boolean>((resolve) => {
    const doc = win.document;
    const s = doc.createElement("script");
    s.src = ZALO_SDK_URL; s.async = true; s.dataset.gq = "zalo-sdk";
    const t = win.setTimeout(() => done(false), timeoutMs);
    const done = (ok: boolean) => { win.clearTimeout(t); const fine = ok && Boolean(win.ZaloSocialSDK); if (!fine) { sdkPromise = null; s.remove(); } resolve(fine); };
    s.onload = () => done(true);
    s.onerror = () => done(false);
    doc.head.appendChild(s);
  });
  return sdkPromise;
}
/** Chỉ cho test: quên trạng thái tải. */
export function __resetZaloSdk(): void { sdkPromise = null; }
