// T-198: giọng đọc AI Thần đèn bằng Google Cloud Text-to-Speech, dòng giọng Chirp 3: HD tiếng Việt (vi-VN).
// Khoá GOOGLE_TTS_API_KEY chỉ nằm trên Gateway, không bao giờ gửi xuống trình duyệt, không ghi log.
// Giữ 0 đồng: trần ký tự gửi Google mỗi tháng (GENIE_TTS_MONTH_CHARS, mặc định 900.000 < 1 triệu miễn phí của Chirp 3: HD);
// câu đã đọc được lưu đệm (RAM + volume) nên đọc lại không tính thêm ký tự.
import { createHash } from "node:crypto";
import { promises as fsp } from "node:fs";
import path from "node:path";

/** Tên giọng Chirp 3: HD (ghép thành vi-VN-Chirp3-HD-<tên>). */
export const TTS_VOICES = Object.freeze([
  "Achernar", "Achird", "Algenib", "Algieba", "Alnilam", "Aoede", "Autonoe", "Callirrhoe", "Charon", "Despina", "Enceladus", "Erinome",
  "Fenrir", "Gacrux", "Iapetus", "Kore", "Laomedeia", "Leda", "Orus", "Puck", "Pulcherrima", "Rasalgethi", "Sadachbia", "Sadaltager",
  "Schedar", "Sulafat", "Umbriel", "Vindemiatrix", "Zephyr", "Zubenelgenubi",
]);
export const TTS_LIMITS = Object.freeze({ maxLen: 400, ramBytes: 8 * 1024 * 1024, diskFiles: 3000, monthChars: 900_000, timeoutMs: 8000 });
export const TTS_ENDPOINT = "https://texttospeech.googleapis.com/v1/text:synthesize";

/** Tháng theo giờ Việt Nam, dạng YYYY-MM (trần ký tự đặt lại đầu mỗi tháng). */
export const vnMonth = (ms) => new Date(ms + 7 * 3_600_000).toISOString().slice(0, 7);

const ttsError = (code, message) => Object.assign(new Error(message), { code });

/**
 * @param {{ env?: Record<string, string|undefined>, dir?: string|null, fetchImpl?: typeof fetch, now?: () => number }} [o]
 */
export function createGenieTts({ env = process.env, dir = null, fetchImpl = globalThis.fetch, now = Date.now } = {}) {
  const key = String(env.GOOGLE_TTS_API_KEY ?? "").trim();
  const voiceName = TTS_VOICES.includes(String(env.GENIE_TTS_VOICE ?? "").trim()) ? String(env.GENIE_TTS_VOICE).trim() : "Kore";
  const voice = `vi-VN-Chirp3-HD-${voiceName}`;
  const cap = Number.isFinite(Number(env.GENIE_TTS_MONTH_CHARS)) && Number(env.GENIE_TTS_MONTH_CHARS) >= 0 ? Math.floor(Number(env.GENIE_TTS_MONTH_CHARS)) : TTS_LIMITS.monthChars;

  const ram = new Map(); let ramBytes = 0;
  const inflight = new Map();
  let usage = null; // { month, chars }
  let writes = 0;

  const remember = (k, buf) => {
    if (ram.has(k)) { ramBytes -= ram.get(k).length; ram.delete(k); }
    ram.set(k, buf); ramBytes += buf.length;
    while (ramBytes > TTS_LIMITS.ramBytes && ram.size > 1) { const [old, b] = ram.entries().next().value; ram.delete(old); ramBytes -= b.length; }
  };
  const usageFile = dir ? path.join(dir, "usage.json") : null;
  const loadUsage = async () => {
    const month = vnMonth(now());
    if (!usage && usageFile) { try { const u = JSON.parse(await fsp.readFile(usageFile, "utf8")); if (u && typeof u.month === "string" && Number.isFinite(u.chars)) usage = { month: u.month, chars: u.chars }; } catch { /* chưa có tệp */ } }
    if (!usage || usage.month !== month) usage = { month, chars: 0 };
    return usage;
  };
  const saveUsage = async () => { if (!usageFile) return; try { await fsp.mkdir(dir, { recursive: true }); await fsp.writeFile(usageFile, JSON.stringify(usage)); } catch { /* volume lỗi: vẫn đếm trong RAM */ } };
  const prune = async () => {
    try {
      const names = (await fsp.readdir(dir)).filter((n) => n.endsWith(".mp3"));
      if (names.length <= TTS_LIMITS.diskFiles) return;
      const stats = await Promise.all(names.map(async (n) => ({ n, t: (await fsp.stat(path.join(dir, n))).mtimeMs })));
      stats.sort((a, b) => a.t - b.t);
      await Promise.all(stats.slice(0, names.length - TTS_LIMITS.diskFiles).map((s) => fsp.unlink(path.join(dir, s.n)).catch(() => {})));
    } catch { /* bỏ qua */ }
  };

  async function produce(k, text) {
    if (dir) { try { const b = await fsp.readFile(path.join(dir, `${k}.mp3`)); remember(k, b); return { audio: b, cached: true }; } catch { /* chưa có */ } }
    const u = await loadUsage();
    if (u.chars + text.length > cap) throw ttsError("budget", "Đã chạm trần ký tự giọng đọc của tháng.");
    const ac = new AbortController(); const timer = setTimeout(() => ac.abort(), TTS_LIMITS.timeoutMs);
    let r;
    try {
      r = await fetchImpl(TTS_ENDPOINT, { method: "POST", signal: ac.signal, headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ input: { text }, voice: { languageCode: "vi-VN", name: voice }, audioConfig: { audioEncoding: "MP3" } }) });
    } catch { throw ttsError("upstream", "Không gọi được dịch vụ giọng đọc."); }
    finally { clearTimeout(timer); }
    if (!r.ok) throw ttsError(r.status === 429 ? "quota" : "upstream", `Dịch vụ giọng đọc trả ${r.status}.`);
    const j = await r.json().catch(() => null);
    if (!j || typeof j.audioContent !== "string" || !j.audioContent) throw ttsError("upstream", "Dịch vụ giọng đọc trả dữ liệu rỗng.");
    const audio = Buffer.from(j.audioContent, "base64");
    u.chars += text.length; void saveUsage();
    remember(k, audio);
    if (dir) {
      void (async () => { try { await fsp.mkdir(dir, { recursive: true }); await fsp.writeFile(path.join(dir, `${k}.mp3`), audio); if (++writes % 50 === 0) await prune(); } catch { /* bỏ qua */ } })();
    }
    return { audio, cached: false };
  }

  return {
    enabled: () => Boolean(key),
    /** @param {string} raw */
    async synth(raw) {
      if (!key) throw ttsError("no-key", "Gateway chưa có khoá giọng đọc.");
      const text = String(raw ?? "").normalize("NFC").replace(/\s+/g, " ").trim().slice(0, TTS_LIMITS.maxLen);
      if (!text) throw ttsError("bad", "Thiếu nội dung cần đọc.");
      const k = createHash("sha256").update(`v1|${voice}|${text}`).digest("hex").slice(0, 40);
      const hit = ram.get(k);
      if (hit) { remember(k, hit); return { audio: hit, cached: true }; }
      if (inflight.has(k)) return inflight.get(k);
      const p = produce(k, text).finally(() => inflight.delete(k));
      inflight.set(k, p);
      return p;
    },
    async status() { const u = await loadUsage(); return { enabled: Boolean(key), voice, month: u.month, usedChars: u.chars, capChars: cap, persistent: Boolean(dir) }; },
  };
}
