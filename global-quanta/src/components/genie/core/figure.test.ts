import { describe, expect, it } from "vitest";
import { FIGURE_RULES, FIGURE_STYLES, blendStyle, moodClass, poseOf, sleepLevel, stepStyle, type MoodClass } from "./figure";
import { GENIE_STATES } from "./types";

describe("T-229 moodClass — Q2 ngưỡng 0,40 / 0,60, trễ ±0,03", () => {
  it("không có lớp trước: so thẳng ngưỡng, gồm cả biên", () => {
    expect(moodClass(0.6)).toBe("up");
    expect(moodClass(0.599)).toBe("flat");
    expect(moodClass(0.4)).toBe("down");
    expect(moodClass(0.401)).toBe("flat");
    expect(moodClass(0.5)).toBe("flat");
    expect(moodClass(0)).toBe("down");
    expect(moodClass(1)).toBe("up");
  });
  it("chưa có số / không hữu hạn -> Đi ngang", () => {
    for (const b of [null, undefined, Number.NaN, Number.POSITIVE_INFINITY]) expect(moodClass(b as number | null)).toBe("flat");
    expect(moodClass(null, "up")).toBe("flat");
  });
  it("đang Tăng: giữ tới 0,57, rời khi dưới 0,57", () => {
    expect(moodClass(0.58, "up")).toBe("up");
    expect(moodClass(0.57, "up")).toBe("up");
    expect(moodClass(0.569, "up")).toBe("flat");
    expect(moodClass(0.3, "up")).toBe("down");
  });
  it("đang Giảm: giữ tới 0,43, rời khi trên 0,43", () => {
    expect(moodClass(0.42, "down")).toBe("down");
    expect(moodClass(0.43, "down")).toBe("down");
    expect(moodClass(0.431, "down")).toBe("flat");
    expect(moodClass(0.65, "down")).toBe("up");
  });
  it("đang Đi ngang: chỉ vào Tăng/Giảm khi chạm đúng ngưỡng (trễ không nới ngưỡng vào)", () => {
    expect(moodClass(0.59, "flat")).toBe("flat");
    expect(moodClass(0.41, "flat")).toBe("flat");
    expect(moodClass(0.6, "flat")).toBe("up");
    expect(moodClass(0.4, "flat")).toBe("down");
  });
  it("độ rộng dao động quanh 0,60 không làm lớp nhảy qua lại", () => {
    let cls: MoodClass | null = null; const seen: MoodClass[] = [];
    for (const b of [0.6, 0.59, 0.61, 0.58, 0.6, 0.575, 0.59]) { cls = moodClass(b, cls); seen.push(cls); }
    expect(seen).toEqual(["up", "up", "up", "up", "up", "up", "up"]);
    expect(moodClass(0.56, cls)).toBe("flat");
  });
  it("ngưỡng đối xứng quanh 0,5 và nằm giữa mốc màu 0,3 / 0,5 / 0,7", () => {
    expect(FIGURE_RULES.up - 0.5).toBeCloseTo(0.5 - FIGURE_RULES.down, 10);
    expect(FIGURE_RULES.down).toBeGreaterThan(0.3); expect(FIGURE_RULES.up).toBeLessThan(0.7);
  });
});

describe("T-229 giọng diễn — Q1 Tăng = B, Đi ngang = A, Giảm = C", () => {
  it("Tăng là hoạt hình: giơ tay, viền, mắt to, nảy, sao; không đốm khói, không ánh sáng điện ảnh", () => {
    const s = FIGURE_STYLES.up;
    expect(s.raise).toBe(1); expect(s.outline).toBe(1); expect(s.eyeScale).toBeGreaterThan(1); expect(s.bounce).toBe(1); expect(s.sparkle).toBe(1);
    expect(s.dots).toBe(0); expect(s.rays + s.rim + s.vignette).toBe(0);
  });
  it("Đi ngang là khói sống: khoanh tay, đốm khói đầy, không viền, không nảy, không ánh sáng điện ảnh", () => {
    const s = FIGURE_STYLES.flat;
    expect(s.arms).toBe(1); expect(s.dots).toBe(1); expect(s.outline + s.bounce + s.sparkle + s.rays + s.rim + s.vignette).toBe(0);
  });
  it("Giảm là điện ảnh: chống cằm, mày nhíu, tia sáng + viền sáng + góc tối, nhịp chậm", () => {
    const s = FIGURE_STYLES.down;
    expect(s.chin).toBe(1); expect(s.brow).toBeLessThan(0); expect(s.rays).toBe(1); expect(s.rim).toBe(1); expect(s.vignette).toBe(1);
    expect(s.tempo).toBeLessThan(1); expect(s.bounce).toBe(0);
  });
  it("blendStyle: 0 và 1 trả đúng hai đầu, giữa là nội suy, k ngoài [0,1] bị kẹp", () => {
    const a = FIGURE_STYLES.flat, b = FIGURE_STYLES.up;
    expect(blendStyle(a, b, 0)).toEqual({ ...a });
    expect(blendStyle(a, b, 1)).toEqual({ ...b });
    expect(blendStyle(a, b, 0.5).eyeScale).toBeCloseTo((a.eyeScale + b.eyeScale) / 2, 10);
    expect(blendStyle(a, b, 7)).toEqual({ ...b });
    expect(blendStyle(a, b, -3)).toEqual({ ...a });
  });
  it("stepStyle: chuyển mượt, ~1,2 s gần trọn (≥ 95%), không vượt đích; reduced nhảy thẳng", () => {
    const a = FIGURE_STYLES.flat, b = FIGURE_STYLES.down;
    let s = { ...a }; for (let i = 0; i < 6; i++) s = stepStyle(s, b, 1 / 60);
    expect(s.rays).toBeGreaterThan(0); expect(s.rays).toBeLessThan(0.5);
    for (let i = 0; i < 66; i++) s = stepStyle(s, b, 1 / 60);
    expect(s.rays).toBeGreaterThan(0.95); expect(s.rays).toBeLessThanOrEqual(1);
    expect(stepStyle(a, b, 1 / 60, true)).toEqual({ ...b });
    expect(stepStyle(a, b, 0)).toEqual({ ...a });
  });
});

describe("T-229 sleepLevel — Q3 ngủ gật ngoài giờ sau 20 s", () => {
  it("trong phiên không bao giờ ngủ", () => { expect(sleepLevel(false, 999)).toBe(0); });
  it("ngoài giờ: thức trước 20 s, lên dần tới 21,5 s, ngủ hẳn sau đó; tương tác (idle 0) là tỉnh", () => {
    expect(sleepLevel(true, 0)).toBe(0); expect(sleepLevel(true, 19.9)).toBe(0);
    const mid = sleepLevel(true, 20.75); expect(mid).toBeGreaterThan(0); expect(mid).toBeLessThan(1);
    expect(sleepLevel(true, 21.5)).toBe(1); expect(sleepLevel(true, 300)).toBe(1);
  });
});

describe("T-229 poseOf — dáng theo GenieState", () => {
  const flat = FIGURE_STYLES.flat, up = FIGURE_STYLES.up, down = FIGURE_STYLES.down;
  it("mọi trạng thái × giọng diễn × thời điểm cho số hữu hạn, trọng số trong [0,1], nghiêng ≤ 0,2", () => {
    for (const st of GENIE_STATES) for (const s of [flat, up, down]) for (const t of [0, 0.37, 1.9, 12.5]) for (const sleep of [0, 0.5, 1]) {
      const p = poseOf(st, s, { t, mouth: 0.7, point: 0.4, sleep });
      for (const v of Object.values(p)) expect(Number.isFinite(v)).toBe(true);
      for (const k of ["arms", "raise", "chin", "wave", "ear", "offer", "sleep", "talk", "hop", "slump"] as const) { expect(p[k]).toBeGreaterThanOrEqual(0); expect(p[k]).toBeLessThanOrEqual(1); }
      expect(Math.abs(p.tilt)).toBeLessThanOrEqual(0.2 + 1e-12);
    }
  });
  it("idle giữ dáng gốc của giọng diễn: A khoanh tay, B giơ tay reo, C chống cằm", () => {
    expect(poseOf("idle", flat, { t: 1 }).arms).toBe(1);
    expect(poseOf("idle", up, { t: 1 }).raise).toBe(1);
    const c = poseOf("idle", down, { t: 1 }); expect(c.chin).toBe(1); expect(c.brow).toBeLessThan(0);
  });
  it("hiện ra dang tay đón; thu về vẫy chào", () => {
    const s = poseOf("summoning", down, { t: 1 }); expect(s.arms).toBe(0); expect(s.chin).toBe(0);
    expect(poseOf("returning", flat, { t: 1 }).wave).toBe(1);
  });
  it("nghe: khum tay sau tai, nghiêng đầu; nghĩ: chống cằm, liếc lên", () => {
    const l = poseOf("listening", flat, { t: 0 }); expect(l.ear).toBe(1); expect(l.tilt).toBeGreaterThan(0);
    const th = poseOf("thinking", up, { t: 0 }); expect(th.chin).toBe(1); expect(th.lookY).toBeLessThan(0); expect(th.raise).toBe(0);
  });
  it("nói: miệng theo giọng (mouth), kẹp [0,1]; trạng thái khác không mở miệng", () => {
    expect(poseOf("speaking", flat, { t: 0, mouth: 0.6 }).talk).toBeCloseTo(0.6, 10);
    expect(poseOf("speaking", flat, { t: 0, mouth: 3 }).talk).toBe(1);
    expect(poseOf("idle", flat, { t: 0, mouth: 0.9 }).talk).toBe(0);
  });
  it("trao điều ước dâng tay; bullish reo, bearish nhăn mặt", () => {
    const g = poseOf("granting", down, { t: 0 }); expect(g.offer).toBe(1); expect(g.smile).toBe(1);
    expect(poseOf("bullish", flat, { t: 0 }).raise).toBe(1);
    const b = poseOf("bearish", up, { t: 0 }); expect(b.smile).toBeLessThan(0); expect(b.raise).toBe(0);
  });
  it("alert chỉ theo setPoint (mặc định sang phải); dẫn đường ở trạng thái khác cũng chỉ", () => {
    expect(poseOf("alert", flat, { t: 0, point: -1 }).point).toBe(-1);
    expect(poseOf("alert", flat, { t: 0 }).point).toBe(1);
    expect(poseOf("alert", flat, { t: 0, point: 0 }).point).toBe(1);
    expect(poseOf("speaking", flat, { t: 0, point: 0.5 }).point).toBe(0.5);
    expect(poseOf("idle", flat, { t: 0 }).point).toBe(0);
  });
  it("offline: khoanh tay, rũ vai", () => { const o = poseOf("offline", up, { t: 2 }); expect(o.slump).toBe(1); expect(o.raise).toBe(0); expect(o.sy).toBeLessThan(1); });
  it("ngủ gật ghi đè: nhắm mắt, khoanh tay, không nói, không chỉ, không nảy", () => {
    const z = poseOf("speaking", up, { t: 3.3, mouth: 1, point: 1, sleep: 1 });
    expect(z.sleep).toBe(1); expect(z.arms).toBe(1); expect(z.talk).toBe(0); expect(z.point).toBe(0); expect(z.raise).toBe(0); expect(z.hop).toBe(0);
    expect(z.tilt).toBeCloseTo(0.16, 10);
  });
  it("chỉ giọng hoạt hình (B) nảy; A và C không nảy", () => {
    let maxUp = 0; for (let t = 0; t < 2; t += 0.05) maxUp = Math.max(maxUp, poseOf("idle", up, { t }).hop);
    expect(maxUp).toBeGreaterThan(0.9);
    for (let t = 0; t < 2; t += 0.05) { expect(poseOf("idle", flat, { t }).hop).toBe(0); expect(poseOf("idle", down, { t }).hop).toBe(0); }
  });
  it("giảm chuyển động: không nảy, không thở, không lắc khi nói — dáng không đổi theo thời gian", () => {
    for (const st of ["idle", "speaking", "offline"] as const) {
      const a = poseOf(st, up, { t: 0.3, mouth: 0.5, reduced: true }), b = poseOf(st, up, { t: 7.9, mouth: 0.5, reduced: true });
      expect(a).toEqual(b); expect(a.hop).toBe(0); expect(a.sy).toBeCloseTo(st === "offline" ? 0.97 : 1, 10);
    }
  });
});
