// A4 (docs/than-den/07 C8, R49): micro tiếng Việt bằng Web Speech API của trình duyệt.
// Chỉ ghi khi người dùng bấm, kết quả là BẢN NHÁP trong ô hỏi (không tự gửi), web không lưu âm thanh.
// Tệp này thuần (không React) để test được: tìm hàm dựng nhận dạng, lời đồng ý, chuẩn hoá mã cổ phiếu đọc thành chữ cái.

/** Phần tối thiểu của SpeechRecognition mà micro dùng (Chrome/Edge/Safari có tiền tố webkit). */
export interface Recognizer {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
export type RecognizerCtor = new () => Recognizer;

/** Hàm dựng nhận dạng của trình duyệt, hoặc null khi không hỗ trợ (Firefox) -> ẩn nút micro. */
export function recognizerCtor(w: unknown = typeof window !== "undefined" ? window : undefined): RecognizerCtor | null {
  const o = w as { SpeechRecognition?: RecognizerCtor; webkitSpeechRecognition?: RecognizerCtor } | undefined;
  return o?.SpeechRecognition ?? o?.webkitSpeechRecognition ?? null;
}

/** Lỗi nghĩa là người dùng / trình duyệt chặn quyền micro -> ẩn nút (C8). */
export const DENIED_ERRORS = new Set(["not-allowed", "service-not-allowed"]);

export const VOICE_CONSENT_KEY = "gq:genie:voice-consent";
export const VOICE_NOTICE_VI =
  "Micro dùng bộ nhận dạng giọng nói của trình duyệt: âm thanh có thể được gửi tới dịch vụ nhận dạng của hãng (Chrome gửi tới Google). " +
  "Web này không ghi, không lưu âm thanh. Chữ nghe được chỉ là bản nháp trong ô hỏi, bạn sửa rồi tự bấm Hỏi.";
export const hasConsent = (s: Pick<Storage, "getItem"> | null | undefined): boolean => { try { return s?.getItem(VOICE_CONSENT_KEY) === "1"; } catch { return false; } };
export const giveConsent = (s: Pick<Storage, "setItem"> | null | undefined): void => { try { s?.setItem(VOICE_CONSENT_KEY, "1"); } catch { /* bỏ qua */ } };

// Tên chữ cái khi đọc mã (tiếng Việt + kiểu đọc tiếng Anh hay gặp). Chỉ dùng khi đứng thành chuỗi ≥ 2 chữ cái liền nhau.
const LETTER: Record<string, string> = {
  a: "A", "ây": "A", "bê": "B", "bờ": "B", bi: "B", "xê": "C", "cờ": "C", si: "C", "đê": "D", "dê": "D", "đờ": "D", "di": "D",
  e: "E", "ép": "F", "ếp": "F", "phờ": "F", "giê": "G", "gờ": "G", "hát": "H", "hắt": "H", "hờ": "H", i: "I", "gi": "J", "giây": "J",
  ca: "K", "ka": "K", "lờ": "L", "e-lờ": "L", "en-lờ": "L", "em": "M", "mờ": "M", "en": "N", "nờ": "N", o: "O", "pê": "P", "pờ": "P", pi: "P",
  "quy": "Q", "cu": "Q", "rờ": "R", "e-rờ": "R", "ét": "S", "sờ": "S", "tê": "T", "tờ": "T", "ti": "T", u: "U", "vê": "V", "vờ": "V",
  "ích": "X", "ít": "X", "dét": "Z", "zét": "Z", "i-dài": "Y", "i-grếch": "Y", "oai": "Y",
};
// Tên chữ cái hai tiếng ("e lờ") gộp thành một từ trước. Biên từ \b của JS không hiểu chữ có dấu -> neo bằng khoảng trắng.
const PAIRS: [RegExp, string][] = ([["e lờ", "e-lờ"], ["en lờ", "en-lờ"], ["e rờ", "e-rờ"], ["i dài", "i-dài"], ["i grếch", "i-grếch"]] as const)
  .map(([a, b]): [RegExp, string] => [new RegExp(`(?<= )${a}(?= )`, "giu"), b]);

const letterOf = (w: string): string | null => { const lw = w.toLowerCase().replace(/[.,?!]$/, ""); return /^[a-z]$/.test(lw) ? lw.toUpperCase() : LETTER[lw] ?? null; };

/**
 * Gộp mã đọc rời thành chữ hoa: "f p t" / "ép pê tê" -> "FPT". Chỉ gộp ĐÚNG 3 tên chữ cái liền nhau (mã HOSE/HNX dài 3),
 * chuỗi dài hơn để nguyên (không đoán), để chữ thường trong câu ("em", "a") ít bị biến thành mã. Từ khác giữ nguyên.
 */
export function normalizeTranscript(raw: string): string {
  let s = ` ${raw.normalize("NFC").replace(/\s+/g, " ").trim()} `;
  for (const [re, to] of PAIRS) s = s.replace(re, to);
  const words = s.trim().split(" ").filter(Boolean), out: string[] = [];
  for (let i = 0; i < words.length;) {
    let j = i; while (j < words.length && letterOf(words[j])) j++;
    if (j - i === 3) { const tail = /[.,?!]$/.exec(words[j - 1])?.[0] ?? ""; out.push(words.slice(i, j).map((w) => letterOf(w)).join("") + tail); i = j; }
    else { out.push(...words.slice(i, Math.max(j, i + 1))); i = Math.max(j, i + 1); }
  }
  return out.join(" ");
}

/** Mã 3 chữ hoa (kiểu HOSE/HNX) xuất hiện trong bản nháp — hiện để người dùng xác nhận trước khi gửi (R49). */
export function heardTickers(text: string): string[] {
  const seen = new Set<string>();
  for (const m of text.matchAll(/(?<![A-Za-zÀ-ỹ0-9])([A-Z]{3})(?![A-Za-zÀ-ỹ0-9])/g)) seen.add(m[1]);
  return [...seen].slice(0, 4);
}

/** Ghép kết quả nhận dạng thành chữ: phần đã chốt + phần đang nghe. */
export function transcriptOf(results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>): { text: string; final: boolean } {
  let text = "", final = true;
  for (let i = 0; i < results.length; i++) { const r = results[i]; text += r[0]?.transcript ?? ""; if (!r.isFinal) final = false; }
  return { text: text.trim(), final };
}
