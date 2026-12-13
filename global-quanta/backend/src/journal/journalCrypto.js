// Nhật ký giao dịch — mật mã (JK, 13/12/2026). CHỈ node:crypto, không thư viện ngoài.
//   Khoá chủ JOURNAL_KEK (biến môi trường Railway): 32 byte, base64 hoặc base64url. Không lưu trên đĩa, không in ra log.
//   Khoá dữ liệu: 32 byte ngẫu nhiên cho MỖI người dùng, bọc (wrap) bằng khoá chủ — AES-256-GCM, AAD "journal-dk|<userId>".
//   Bản ghi: AES-256-GCM, nonce 12 byte ngẫu nhiên, AAD "<userId>|<kind>|<recordId>" (đổi chỗ bản ghi giữa người dùng / loại -> giải mã lỗi).
//   Khoá chống trùng: HMAC-SHA256 bằng khoá dẫn xuất HKDF từ khoá dữ liệu — không lộ nội dung lệnh.
//   Mã phiên Nhật ký: 32 byte ngẫu nhiên, chỉ lưu SHA-256. Mã khôi phục: 10 mã dùng một lần, chỉ lưu SHA-256.
//   Mã 6 số (tuỳ chọn): TOTP RFC 6238 (HMAC-SHA1, 30 giây, 6 chữ số), bí mật mã hoá bằng khoá dữ liệu.
import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";

const fail = (message, statusCode = 500) => Object.assign(new Error(message), { statusCode });

/** Đọc khoá chủ từ chuỗi base64 / base64url. Trả null khi thiếu hoặc sai độ dài (Nhật ký báo "chưa cấu hình", không sập Gateway). */
export function parseKek(raw) {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  if (!/^[A-Za-z0-9+/_-]+={0,2}$/.test(s)) return null;
  const buf = Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");
  return buf.length === 32 ? buf : null;
}

/** Dấu vân tay ngắn của khoá chủ (8 ký tự) — để phát hiện khoá chủ bị đổi; không đủ để đoán khoá. */
export const kekFingerprint = (kek) => createHash("sha256").update(Buffer.concat([Buffer.from("journal-kek-fp|"), kek])).digest("base64url").slice(0, 8);

function seal(key, plaintext, aad) {
  const nonce = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, nonce);
  c.setAAD(Buffer.from(aad));
  const ct = Buffer.concat([c.update(plaintext), c.final()]);
  return { n: nonce.toString("base64url"), c: ct.toString("base64url"), t: c.getAuthTag().toString("base64url") };
}

function open(key, box, aad) {
  try {
    // authTagLength 16: không nhận thẻ xác thực bị cắt ngắn (Node mặc định chấp nhận thẻ ngắn hơn).
    const d = createDecipheriv("aes-256-gcm", key, Buffer.from(box.n, "base64url"), { authTagLength: 16 });
    d.setAAD(Buffer.from(aad));
    d.setAuthTag(Buffer.from(box.t, "base64url"));
    return Buffer.concat([d.update(Buffer.from(box.c, "base64url")), d.final()]);
  } catch {
    throw fail("Không giải mã được dữ liệu Nhật ký (khoá chủ đổi hoặc dữ liệu hỏng).", 500);
  }
}

export function newDataKey() { return randomBytes(32); }
export const wrapDataKey = (kek, userId, dk) => seal(kek, dk, `journal-dk|${userId}`);
export const unwrapDataKey = (kek, userId, box) => open(kek, box, `journal-dk|${userId}`);

const recordAad = (userId, kind, id) => `${userId}|${kind}|${id}`;
export const encryptJson = (dk, userId, kind, id, value) => seal(dk, Buffer.from(JSON.stringify(value)), recordAad(userId, kind, id));
export const decryptJson = (dk, userId, kind, id, box) => JSON.parse(open(dk, box, recordAad(userId, kind, id)).toString("utf8"));

/** Khoá chống trùng: cùng nội dung chuẩn hoá -> cùng chuỗi, nhưng không đọc ngược được nội dung. */
export function dedupKey(dk, canonical) {
  const k = Buffer.from(hkdfSync("sha256", dk, Buffer.alloc(0), Buffer.from("journal-dedup-v1"), 32));
  return createHmac("sha256", k).update(String(canonical)).digest("base64url");
}

export const sha256 = (s) => createHash("sha256").update(String(s)).digest("base64url");
export const newToken = () => randomBytes(32).toString("base64url");
export function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

// ---------- Mã khôi phục ----------
const RC_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // bỏ I, O, 0, 1 cho dễ đọc
export function newRecoveryCodes(n = 10) {
  return Array.from({ length: n }, () => {
    const b = randomBytes(12);
    const chars = Array.from(b, (x) => RC_ALPHABET[x % RC_ALPHABET.length]).join("");
    return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
  });
}
/** Chuẩn hoá mã người dùng gõ: bỏ dấu cách / gạch, chữ hoa. */
export const normalizeRecoveryCode = (s) => String(s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
export const hashRecoveryCode = (s) => sha256(`journal-rc|${normalizeRecoveryCode(s)}`);

// ---------- TOTP (RFC 6238 / RFC 4226) ----------
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function base32Encode(buf) {
  let bits = 0, value = 0, out = "";
  for (const byte of buf) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
export function base32Decode(s) {
  const clean = String(s).toUpperCase().replace(/[\s=-]/g, "");
  let bits = 0, value = 0;
  const out = [];
  for (const ch of clean) {
    const i = B32.indexOf(ch);
    if (i < 0) throw fail("Bí mật TOTP không hợp lệ.", 400);
    value = (value << 5) | i; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}
export function hotp(secret, counter, digits = 6) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = createHmac("sha1", secret).update(msg).digest();
  const off = h[h.length - 1] & 15;
  const code = ((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  return String(code % 10 ** digits).padStart(digits, "0");
}
export const totpStep = (nowMs, period = 30) => Math.floor(nowMs / 1000 / period);
/**
 * Kiểm mã 6 số trong cửa sổ ±1 bước (lệch đồng hồ ≤ 30 giây). Trả bước khớp (để chặn dùng lại) hoặc null.
 * `lastStep`: bước đã dùng gần nhất — mã của bước đó hoặc cũ hơn bị từ chối (chống phát lại).
 */
export function verifyTotp(secret, code, { nowMs = Date.now(), lastStep = -1, window = 1 } = {}) {
  const c = String(code ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(c)) return null;
  const now = totpStep(nowMs);
  for (let s = now - window; s <= now + window; s++) {
    if (s <= lastStep) continue;
    if (safeEqual(hotp(secret, s), c)) return s;
  }
  return null;
}
export const newTotpSecret = () => randomBytes(20);
export const otpauthUri = (secretB32, label = "Nhat ky") =>
  `otpauth://totp/${encodeURIComponent(`DinhTuan:${label}`)}?secret=${secretB32}&issuer=DinhTuan&algorithm=SHA1&digits=6&period=30`;
