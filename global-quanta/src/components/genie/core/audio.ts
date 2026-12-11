// DA5 — Âm thanh nền tự tổng hợp bằng WebAudio (K7: không tệp ghi âm, MẶC ĐỊNH TẮT). Tiếng ù trầm lái bởi dữ liệu
// (độ xoáy khói = biến động, ngọn lửa = nhịp phiên), gió khi triệu hồi / trở về, tiếng vút khi vệt khói dẫn đường.
// Không có âm nào gắn với tăng / giảm (K5).

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** Tham số tiếng ù theo dữ liệu: biến động cao -> lọc mở hơn (sáng, gắt hơn); lửa phiên -> to / nhỏ. Thuần, để test. */
export function humParams(turbulence: number, flame: number): { freq: number; cutoff: number; gain: number } {
  const t = clamp(Number.isFinite(turbulence) ? turbulence : 1, 0.5, 2), f = clamp(Number.isFinite(flame) ? flame : 1, 0.3, 1.3);
  return { freq: 55, cutoff: Math.round(180 + (t - 0.5) * 260), gain: Math.round((0.012 + 0.018 * (f - 0.3)) * 10000) / 10000 };
}

type Ctx = AudioContext;
type CtxCtor = new () => AudioContext;

export class AmbientAudio {
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private hum: { o1: OscillatorNode; o2: OscillatorNode; lp: BiquadFilterNode; g: GainNode } | null = null;
  private noise: AudioBuffer | null = null;
  private last = { turbulence: 1, flame: 1 };

  constructor(private Ctor: CtxCtor | undefined = (globalThis as { AudioContext?: CtxCtor; webkitAudioContext?: CtxCtor }).AudioContext ?? (globalThis as { webkitAudioContext?: CtxCtor }).webkitAudioContext) {}

  get supported() { return Boolean(this.Ctor); }
  get running() { return Boolean(this.ctx); }

  /** Bật (phải gọi trong cử chỉ người dùng để trình duyệt cho phát). */
  start() {
    if (this.ctx || !this.Ctor) return;
    try {
      const ctx = new this.Ctor(); this.ctx = ctx;
      const master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination); this.master = master;
      master.gain.linearRampToValueAtTime(1, ctx.currentTime + 1.2);
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 0.7;
      const g = ctx.createGain(); g.gain.value = 0;
      const o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
      o1.type = "sine"; o2.type = "triangle"; o2.detune.value = 7;
      o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(master);
      o1.start(); o2.start();
      this.hum = { o1, o2, lp, g };
      const n = ctx.sampleRate * 2, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
      this.setMood(this.last.turbulence, this.last.flame);
    } catch { this.ctx = null; }
  }

  /** Tắt êm (0,4 s) rồi giải phóng. */
  stop() {
    const ctx = this.ctx; if (!ctx) return;
    this.ctx = null;
    try { this.master?.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.4); } catch { /* bỏ qua */ }
    window.setTimeout(() => { try { this.hum?.o1.stop(); this.hum?.o2.stop(); void ctx.close(); } catch { /* bỏ qua */ } this.hum = null; }, 450);
  }

  /** Trình duyệt treo ngữ cảnh khi chưa có cử chỉ: gọi lại trong lần chạm / phím tiếp theo. */
  resume() { if (this.ctx?.state === "suspended") void this.ctx.resume(); }

  setMood(turbulence: number, flame: number) {
    this.last = { turbulence, flame };
    const ctx = this.ctx, h = this.hum; if (!ctx || !h) return;
    const p = humParams(turbulence, flame), t = ctx.currentTime;
    h.o1.frequency.setTargetAtTime(p.freq, t, 0.5); h.o2.frequency.setTargetAtTime(p.freq * 1.5, t, 0.5);
    h.lp.frequency.setTargetAtTime(p.cutoff, t, 0.8); h.g.gain.setTargetAtTime(p.gain, t, 0.8);
  }

  /** Gió: nhiễu trắng qua lọc thông dải quét lên (triệu hồi) hoặc xuống (trở về). */
  wind(seconds: number, rising = true) {
    const ctx = this.ctx, master = this.master; if (!ctx || !master || !this.noise) return;
    const t = ctx.currentTime, src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(rising ? 220 : 1400, t); bp.frequency.exponentialRampToValueAtTime(rising ? 1400 : 200, t + seconds);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + seconds * 0.35); g.gain.linearRampToValueAtTime(0, t + seconds);
    src.connect(bp); bp.connect(g); g.connect(master); src.start(t); src.stop(t + seconds + 0.05);
  }

  /** Vút ngắn theo vệt khói dẫn đường. */
  whoosh(seconds = 1.1) { this.wind(seconds * 0.8, true); }
}
