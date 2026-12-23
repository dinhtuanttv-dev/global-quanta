// T-198: phát giọng đọc Chirp 3: HD theo từng đoạn. Đoạn sau được tải trước trong lúc đoạn trước đang phát (gần như liền mạch);
// khẩu hình lấy từ âm lượng THẬT của tiếng phát ra (AnalyserNode), không đoán theo giây.
// Lỗi ở đoạn đầu → reject với played=0 để sân khấu quay về giọng trình duyệt; lỗi giữa chừng → reject với played>0 (dừng, phụ đề vẫn còn).

export type FetchAudio = (text: string, signal: AbortSignal) => Promise<Blob>;
export interface SpeakHooks { onLevel?: (v: number) => void }
export interface TtsPlayer { speak(chunks: string[], hooks?: SpeakHooks): Promise<void>; stop(): void }
export class TtsError extends Error { constructor(message: string, readonly played: number) { super(message); } }

interface AudioLike {
  src: string; onended: (() => void) | null; onerror: (() => void) | null;
  play(): Promise<void>; pause(): void; crossOrigin?: string | null;
}
interface Deps {
  fetchAudio: FetchAudio;
  makeAudio?: () => AudioLike;
  makeUrl?: (b: Blob) => string;
  revokeUrl?: (u: string) => void;
  /** Trả hàm đo âm lượng 0..1 cho phần tử audio, hoặc null (không có Web Audio). */
  meter?: (a: AudioLike) => (() => number) | null;
  raf?: (cb: () => void) => number;
  caf?: (id: number) => void;
  cacheSize?: number;
}

/** Đo âm lượng bằng Web Audio; tạo một lần cho mỗi phần tử audio. */
export function webAudioMeter(): (a: AudioLike) => (() => number) | null {
  let ctx: AudioContext | null = null; const made = new WeakMap<object, () => number>();
  return (a) => {
    const hit = made.get(a); if (hit) return hit;
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      ctx ??= new Ctx();
      if (ctx.state === "suspended") void ctx.resume();
      const src = ctx.createMediaElementSource(a as unknown as HTMLMediaElement);
      const an = ctx.createAnalyser(); an.fftSize = 512;
      src.connect(an); an.connect(ctx.destination);
      const buf = new Uint8Array(an.fftSize);
      const read = () => { an.getByteTimeDomainData(buf); let s = 0; for (const x of buf) { const d = (x - 128) / 128; s += d * d; } return Math.min(1, Math.sqrt(s / buf.length) * 4); };
      made.set(a, read); return read;
    } catch { return null; }
  };
}

export function createTtsPlayer({
  fetchAudio, makeAudio = () => new Audio() as unknown as AudioLike, makeUrl = (b) => URL.createObjectURL(b), revokeUrl = (u) => URL.revokeObjectURL(u),
  meter = webAudioMeter(), raf = (cb) => window.requestAnimationFrame(cb), caf = (id) => window.cancelAnimationFrame(id), cacheSize = 40,
}: Deps): TtsPlayer {
  const cache = new Map<string, Promise<string>>();
  let audio: AudioLike | null = null;
  let gen = 0; let ctl: AbortController | null = null; let frame = 0; let meterSeq = 0;
  let finishCurrent: (() => void) | null = null;

  const load = (text: string, signal: AbortSignal): Promise<string> => {
    const hit = cache.get(text);
    if (hit) { cache.delete(text); cache.set(text, hit); return hit; }
    const p = fetchAudio(text, signal).then(makeUrl);
    p.catch(() => cache.delete(text));
    cache.set(text, p);
    while (cache.size > cacheSize) { const [k, old] = cache.entries().next().value as [string, Promise<string>]; cache.delete(k); void old.then(revokeUrl, () => {}); }
    return p;
  };
  const stopMeter = (hooks?: SpeakHooks) => { meterSeq++; if (frame) caf(frame); frame = 0; hooks?.onLevel?.(0); };

  const stop = () => {
    gen++; ctl?.abort(); ctl = null;
    try { audio?.pause(); } catch { /* bỏ qua */ }
    finishCurrent?.(); finishCurrent = null;
    meterSeq++; if (frame) caf(frame); frame = 0;
  };

  const speak = async (chunks: string[], hooks?: SpeakHooks): Promise<void> => {
    stop();
    const my = ++gen; const ac = new AbortController(); ctl = ac;
    const list = chunks.map((c) => c.trim()).filter(Boolean);
    if (!list.length) return;
    audio ??= makeAudio();
    const el = audio;
    const pending = list.map((_, i) => (i < 2 ? load(list[i], ac.signal) : null));
    let played = 0;
    for (let i = 0; i < list.length; i++) {
      if (my !== gen) return;
      let url: string;
      try { url = await (pending[i] ?? load(list[i], ac.signal)); }
      catch (e) { if (my !== gen) return; throw new TtsError(e instanceof Error ? e.message : "tts", played); }
      if (my !== gen) return;
      if (i + 2 < list.length && !pending[i + 2]) pending[i + 2] = load(list[i + 2], ac.signal);
      pending[i + 2]?.catch(() => {});
      const read = hooks?.onLevel ? meter(el) : null;
      try {
        await new Promise<void>((resolve, reject) => {
          finishCurrent = resolve;
          el.onended = () => { finishCurrent = null; resolve(); };
          el.onerror = () => { finishCurrent = null; reject(new Error("audio")); };
          el.src = url;
          el.play().then(() => {
            if (read && hooks?.onLevel) { const seq = ++meterSeq; const tick = () => { if (seq !== meterSeq) return; hooks.onLevel?.(read()); frame = raf(tick); }; frame = raf(tick); }
          }, reject);
        });
      } catch (e) { stopMeter(hooks); if (my !== gen) return; throw new TtsError(e instanceof Error ? e.message : "play", played); }
      stopMeter(hooks);
      played++;
    }
    if (my === gen) ctl = null;
  };

  return { speak, stop };
}
