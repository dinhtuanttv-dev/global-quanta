// DA4 — Hiệu ứng ra khỏi sân khấu: vệt khói dẫn đường (lưu ảnh) bay tới đúng tab; thẻ điều ước biến hình thành dòng phân tích
// của mã; nhịp miệng theo từng từ. Hàm thuần ở trên (có test), phần chạy DOM ở dưới. Tắt hoạt ảnh -> không gọi các bộ chạy này.

export interface Pt { x: number; y: number }
export interface Box { left: number; top: number; width: number; height: number }

/** Đường bay Bézier bậc ba: rời điểm xuất phát đi lên, lượn một vòng nhẹ rồi hạ vào đích. t 0..1. */
export function trailPoint(from: Pt, to: Pt, t: number): Pt {
  const k = Math.max(0, Math.min(1, t)), dx = to.x - from.x, dy = to.y - from.y;
  const lift = Math.min(220, Math.hypot(dx, dy) * 0.35);
  const c1 = { x: from.x + dx * 0.15 - Math.sign(dx || 1) * 40, y: from.y - lift };
  const c2 = { x: from.x + dx * 0.75, y: Math.min(from.y, to.y) - lift * 0.6 };
  const u = 1 - k, a = u * u * u, b = 3 * u * u * k, c = 3 * u * k * k, d = k * k * k;
  return { x: a * from.x + b * c1.x + c * c2.x + d * to.x, y: a * from.y + b * c1.y + c * c2.y + d * to.y };
}

/** Ease cho vệt bay: tăng tốc nhẹ, hạ cánh êm. */
export const easeTrail = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; };

/** FLIP: transform đưa hộp `from` (đang đặt ở toạ độ from) về trùng hộp `to`. */
export function flipTransform(from: Box, to: Box): string {
  const sx = to.width / Math.max(1, from.width), sy = to.height / Math.max(1, from.height);
  return `translate(${(to.left - from.left).toFixed(1)}px,${(to.top - from.top).toFixed(1)}px) scale(${sx.toFixed(4)},${sy.toFixed(4)})`;
}

/** Mốc thời gian (ms) bắt đầu mỗi từ khi không có sự kiện ranh giới từ của giọng nói: chia theo độ dài từ, có nghỉ ở dấu câu. */
export function wordTimes(text: string, totalMs: number): number[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length || totalMs <= 0) return [];
  const w = words.map((x) => x.length + 2 + (/[.,;:!?…]$/.test(x) ? 4 : 0));
  const sum = w.reduce((a, b) => a + b, 0);
  const out: number[] = []; let acc = 0;
  for (const x of w) { out.push(Math.round((acc / sum) * totalMs)); acc += x; }
  return out;
}

// ───────────────────────────── Bộ chạy DOM ─────────────────────────────

/** Vệt khói: canvas toàn màn hình, mỗi khung làm mờ khung trước (lưu ảnh) + rải hạt quanh đầu vệt. Trả Promise khi tới đích. */
export function runTrail(from: Pt, to: Pt, opts: { ms?: number; rgb?: string } = {}): Promise<void> {
  const ms = opts.ms ?? 1100, rgb = opts.rgb ?? "255,226,170";
  return new Promise((done) => {
    const cv = document.createElement("canvas"), dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.className = "gn-trail"; cv.setAttribute("aria-hidden", "true"); cv.dataset.testid = "genie-trail";
    cv.width = Math.round(window.innerWidth * dpr); cv.height = Math.round(window.innerHeight * dpr);
    const head = document.createElement("div"); head.className = "genie-ribbon";
    document.body.append(cv, head);
    const c = cv.getContext("2d");
    if (c) c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const t0 = performance.now(); let raf = 0;
    const sparks: { x: number; y: number; vx: number; vy: number; life: number }[] = [];
    const frame = (now: number) => {
      const t = Math.min(1, (now - t0) / ms), p = trailPoint(from, to, easeTrail(t));
      head.style.transform = `translate(${(p.x - 7).toFixed(1)}px,${(p.y - 7).toFixed(1)}px) scale(${(1.3 - 0.5 * t).toFixed(3)})`;
      if (c) {
        c.globalCompositeOperation = "destination-out"; c.fillStyle = "rgba(0,0,0,0.14)"; c.fillRect(0, 0, window.innerWidth, window.innerHeight); // lưu ảnh mờ dần
        c.globalCompositeOperation = "lighter";
        for (let i = 0; i < 5; i++) sparks.push({ x: p.x, y: p.y, vx: (Math.random() - 0.5) * 1.6, vy: (Math.random() - 0.5) * 1.6 - 0.4, life: 1 });
        for (const s of sparks) {
          s.x += s.vx; s.y += s.vy; s.life -= 0.04; if (s.life <= 0) continue;
          c.fillStyle = `rgba(${rgb},${(0.35 * s.life).toFixed(3)})`;
          c.beginPath(); c.arc(s.x, s.y, 1.5 + 5 * (1 - s.life), 0, Math.PI * 2); c.fill();
        }
        while (sparks.length && sparks[0].life <= 0) sparks.shift();
      }
      if (t < 1) { raf = requestAnimationFrame(frame); return; }
      head.remove(); done();
      // Để vệt tan hết rồi mới gỡ canvas.
      if (typeof cv.animate !== "function") { cv.remove(); return; }
      const fade = cv.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, easing: "ease-out" });
      fade.onfinish = () => cv.remove();
      window.setTimeout(() => cv.remove(), 800);
    };
    raf = requestAnimationFrame(frame);
    void raf;
  });
}

/** Thẻ điều ước biến hình thành dòng phân tích của mã: thẻ gốc nhường chỗ cho một tấm kính mang tên mã (cùng khung),
 *  tấm kính bay + co lại trùng dòng của mã khi dòng hiện ra, rồi tan. Không nhân bản nội dung (tránh chữ chồng, không trùng data-testid). */
export function morphCard(card: HTMLElement, findTarget: () => HTMLElement | null, label: string, waitMs = 2600): void {
  const r = card.getBoundingClientRect();
  const ghost = document.createElement("div");
  ghost.className = "gn-ghost"; ghost.setAttribute("aria-hidden", "true");
  const b0 = document.createElement("b"); b0.textContent = label; ghost.appendChild(b0);
  card.style.visibility = "hidden";
  Object.assign(ghost.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  document.body.appendChild(ghost);
  const from: Box = { left: r.left, top: r.top, width: r.width, height: r.height };
  const t0 = performance.now();
  const go = (to: Box | null) => {
    window.setTimeout(() => { card.style.visibility = ""; }, 900); // nếu sân khấu còn mở, thẻ hiện lại
    const end = to ? flipTransform(from, to) : `translate(${window.innerWidth * 0.25}px,-40px) scale(0.4)`;
    if (typeof ghost.animate !== "function") { ghost.remove(); return; }
    const a = ghost.animate([{ transform: "none", opacity: 1 }, { transform: end, opacity: to ? 0.55 : 0 }, { transform: end, opacity: 0 }], { duration: 760, easing: "cubic-bezier(.22,.8,.2,1)", fill: "forwards" });
    a.onfinish = () => ghost.remove();
    window.setTimeout(() => ghost.remove(), 1100); // chốt an toàn: tab ẩn có thể không phát onfinish
    if (to) { const el = findTarget(); el?.classList.add("genie-target-glow"); window.setTimeout(() => el?.classList.remove("genie-target-glow"), 2000); }
  };
  let lastTop = NaN;
  const poll = () => {
    const el = findTarget();
    if (el) {
      const b = el.getBoundingClientRect();
      // Bảng còn cuộn mượt tới dòng: chỉ bay khi vị trí đã đứng yên giữa hai lần dò.
      if (b.width > 0 && Math.abs(b.top - lastTop) < 1) { go({ left: b.left, top: b.top, width: b.width, height: b.height }); return; }
      lastTop = b.top;
    }
    if (performance.now() - t0 > waitMs) { go(null); return; }
    window.setTimeout(poll, 80);
  };
  window.setTimeout(poll, 120);
}

// ───────────────────────────── DA6: bẫy tiêu điểm hộp thoại ─────────────────────────────
const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Phần tử cần nhận tiêu điểm khi nhấn Tab trong hộp thoại modal (null = để trình duyệt tự đi). Vòng đầu <-> cuối; ở ngoài -> về đầu. */
export function trapTarget(root: HTMLElement, active: Element | null, shift: boolean): HTMLElement | null {
  const items = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((e) => !e.closest("[hidden],[aria-hidden='true']") && e.getClientRects().length > 0);
  if (!items.length) return null;
  const first = items[0], last = items[items.length - 1];
  if (!active || !root.contains(active)) return shift ? last : first;
  if (!shift && active === last) return first;
  if (shift && active === first) return last;
  return null;
}
