// T-198: soạn lời cho tai nghe trước khi gửi giọng đọc Chirp 3: HD (giọng này KHÔNG nhận SSML, không có từ điển phát âm cho vi-VN).
// Thuần, có test. Chỉ dùng khi bật FEATURE_GENIE_TTS; tắt thì giọng trình duyệt đọc nguyên văn như main.
// Thử thật 23/12: chữ thô "MSN (-2,4%)" bị đọc thành "tăng 2,4%" (sai dấu) → dấu +/− của phần trăm phải đổi thành chữ ở đây.
import { answerBlocks } from "./richText";

/** Tên chữ cái kiểu đọc mã chứng khoán (FPT = "ép pê tê", VNM = "vê en em"). */
const LETTER_VI: Readonly<Record<string, string>> = {
  A: "a", B: "bê", C: "xê", D: "đê", E: "e", F: "ép", G: "giê", H: "hát", I: "i", J: "giây", K: "ca", L: "e lờ", M: "em",
  N: "en", O: "o", P: "pê", Q: "quy", R: "e rờ", S: "ét", T: "tê", U: "u", V: "vê", W: "vê kép", X: "ích", Y: "i dài", Z: "dét",
};
/** Từ viết hoa đọc theo nghĩa, không đánh vần. */
const WORDS: Readonly<Record<string, string>> = { USD: "đô la Mỹ", VND: "đồng", VNĐ: "đồng", OK: "ô kê" };

export const spellLetters = (w: string): string => [...w.toUpperCase()].map((c) => LETTER_VI[c] ?? c).join(" ");

const num = String.raw`\d+(?:[.,]\d+)*`;

/** Đổi một đoạn chữ hiển thị thành lời đọc: bỏ ký hiệu, đổi dấu/phần trăm/ngày/mã thành chữ. */
export function toSpokenText(raw: string): string {
  let s = String(raw ?? "").normalize("NFC");
  s = s.replace(/https?:\/\/\S+/g, " ");
  s = s.replace(/[*_`#>]+/g, " ");
  s = s.replace(/^\s*(?:[-•]|\d+[.)])\s+/gm, "");
  s = s.replace(/VN-?Index/gi, "vi en in đéc").replace(/VN30/g, "vi en ba mươi").replace(/HNX-?Index/gi, "hát en ích in đéc");
  s = s.replace(/\bT\s?\+\s?(\d+)/g, "tê cộng $1");
  // Phần trăm có dấu: +1,2% → tăng 1,2 phần trăm; −2,4% → giảm 2,4 phần trăm.
  s = s.replace(new RegExp(String.raw`(^|[^\d\p{L}])\+\s?(${num})\s?%`, "gu"), "$1tăng $2 phần trăm");
  s = s.replace(new RegExp(String.raw`(^|[^\d\p{L}])[-−–]\s?(${num})\s?%`, "gu"), "$1giảm $2 phần trăm");
  s = s.replace(new RegExp(String.raw`(${num})\s?%`, "g"), "$1 phần trăm");
  // Số âm còn lại: −350 → âm 350.
  s = s.replace(new RegExp(String.raw`(^|[\s(:])[-−](${num})`, "g"), "$1âm $2");
  // Ngày dd/mm(/yyyy).
  s = s.replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, "ngày $1 tháng $2 năm $3").replace(/\b(\d{1,2})\/(\d{1,2})\b/g, "ngày $1 tháng $2");
  s = s.replace(/±/g, " cộng trừ ").replace(/[≈~]\s?(?=\d)/g, "khoảng ").replace(/\s?(?:→|->|⇒)\s?/g, " sang ").replace(/\s?[·•|]\s?/g, ", ");
  s = s.replace(/[()[\]{}]/g, ", ").replace(/"|“|”/g, "");
  // Từ viết hoa 2–5 chữ cái: đọc theo nghĩa nếu có, còn lại đánh vần (mã cổ phiếu, ATC, HL…).
  s = s.replace(/(?<![\p{L}\d])([A-ZĐ]{2,5})(?![\p{L}\d])/gu, (_, w: string) => WORDS[w] ?? spellLetters(w));
  s = s.replace(/\s*,(\s*,)+/g, ",").replace(/\s+([,.!?;:])/g, "$1").replace(/([,.!?;:])(?=\S)/g, (m, p, i, all) => (/\d/.test(all[i - 1] ?? "") && /\d/.test(all[i + 1] ?? "") ? m : `${p} `));
  return s.replace(/\s+/g, " ").replace(/,\s*([.!?;:])/g, "$1").replace(/^[,\s]+|[,\s]+$/g, "").trim();
}

export const SPEECH_TAIL = "Chi tiết tôi để trên màn hình.";

/**
 * Lời đọc cho một câu trả lời. "summary" (mặc định): chỉ đọc đoạn kết luận (dòng đầu, tối đa ~2 câu),
 * phần danh sách để trên màn hình. "full": đọc tất cả.
 */
export function speechScript(text: string, mode: "summary" | "full" = "summary"): string {
  const { lead, items } = answerBlocks(text);
  if (mode === "full") return [lead, ...items].map(toSpokenText).filter(Boolean).join(". ").replace(/\.\s*\./g, ".");
  let spoken = toSpokenText(lead);
  let cut = false;
  const sentences = spoken.match(/[^.!?]+[.!?]?/g) ?? [spoken];
  if (sentences.length > 2 && spoken.length > 220) { spoken = sentences.slice(0, 2).join("").trim(); cut = true; }
  if (items.length || cut) spoken = `${spoken.replace(/[,;:]$/, "")}${/[.!?]$/.test(spoken) ? "" : "."} ${SPEECH_TAIL}`;
  return spoken;
}

/** Chia lời đọc thành các đoạn ≤ max ký tự theo ranh giới câu (đoạn đầu ngắn để phát sớm). */
export function speechChunks(spoken: string, max = 200, firstMax = 120): string[] {
  const parts = spoken.match(/[^.!?;]+[.!?;]?/g)?.map((x) => x.trim()).filter(Boolean) ?? [];
  const out: string[] = [];
  for (const p of parts) {
    const limit = out.length === 0 ? firstMax : max;
    const last = out[out.length - 1];
    if (last !== undefined && out.length > 1 && last.length + 1 + p.length <= max) { out[out.length - 1] = `${last} ${p}`; continue; }
    if (p.length <= limit || p.length <= max) { out.push(p); continue; }
    // Câu quá dài: cắt theo dấu phẩy.
    let cur = "";
    for (const piece of p.split(/(?<=,)\s*/)) {
      if (cur && cur.length + 1 + piece.length > max) { out.push(cur); cur = piece; } else cur = cur ? `${cur} ${piece}` : piece;
    }
    if (cur) out.push(cur.slice(0, 400));
  }
  return out;
}
