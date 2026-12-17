import { describe, expect, it } from "vitest";
import { initial, step, SM } from "./stateMachine";
import { rubFeed, rubInit } from "./rubDetector";
import { hueOfBreadth, breadthShare, smokeParams, pickQuality, downgrade, PARTICLES, HUE } from "./smoke";
import { ritualOf, vnMinutes } from "./rhythm";
import { greeting, hasBanned, moodLine, BANNED_VI } from "./lines";
import { GENIE_STATES, type WishesDoc } from "./types";
import { isNewWishes } from "../api";

describe("máy trạng thái (đặc tả mục 9)", () => {
  it("đủ 12 trạng thái", () => expect(GENIE_STATES).toHaveLength(12));
  it("triệu hồi 2,5 s -> idle; DISMISS -> returning 1,5 s -> dormant", () => {
    let s = initial(0);
    s = step(s, { type: "SUMMON" }, 0); expect(s.state).toBe("summoning");
    s = step(s, { type: "TICK" }, 2000); expect(s.state).toBe("summoning");
    s = step(s, { type: "TICK" }, SM.summonMs); expect(s.state).toBe("idle");
    s = step(s, { type: "DISMISS" }, 3000); expect(s.state).toBe("returning");
    s = step(s, { type: "TICK" }, 3000 + SM.returnMs); expect(s.state).toBe("dormant");
  });
  it("đang khép lại: hẹn giờ đọc xong (SET idle, user) hay gửi câu hỏi không đánh thức lại — chỉ SUMMON (lỗi 'Mở phân tích' không đóng, 17/12)", () => {
    let s = step(initial(0), { type: "SUMMON" }, 0);
    s = step(s, { type: "TICK" }, SM.summonMs);
    s = step(s, { type: "SET", state: "speaking", user: true }, 3000);
    s = step(s, { type: "DISMISS" }, 4000); expect(s.state).toBe("returning");
    s = step(s, { type: "SET", state: "idle", user: true }, 4500); expect(s.state).toBe("returning");
    s = step(s, { type: "SET", state: "thinking", user: true }, 4600); expect(s.state).toBe("returning");
    s = step(s, { type: "TICK" }, 4000 + SM.returnMs); expect(s.state).toBe("dormant");
    expect(step(s, { type: "SET", state: "idle", user: true }, 6000).state).toBe("dormant");
    expect(step(s, { type: "SUMMON" }, 6000).state).toBe("summoning");
  });
  it("khói offline (Gateway báo dữ liệu cũ, vd ban đêm): DISMISS vẫn đóng được -> returning -> dormant", () => {
    let s = step(initial(0), { type: "SUMMON" }, 0);
    s = step(s, { type: "OFFLINE", offline: true }, 100); expect(s.state).toBe("offline");
    s = step(s, { type: "DISMISS" }, 200); expect(s.state).toBe("returning");
    s = step(s, { type: "TICK" }, 200 + SM.returnMs); expect(s.state).toBe("dormant");
  });
  it("guard 1,5 s cho sự kiện hệ thống; hành động người dùng bỏ qua guard", () => {
    let s = { state: "idle" as const, since: 0, lastInput: 0 };
    expect(step(s, { type: "SET", state: "alert" }, 1000).state).toBe("idle");
    expect(step(s, { type: "SET", state: "alert" }, 1600).state).toBe("alert");
    expect(step(s, { type: "SET", state: "thinking", user: true }, 100).state).toBe("thinking");
  });
  it("speaking ưu tiên: sự kiện hệ thống không cắt ngang", () => {
    const s = { state: "speaking" as const, since: 0, lastInput: 0 };
    expect(step(s, { type: "SET", state: "alert" }, 5000).state).toBe("speaking");
  });
  it("bullish/bearish/alert tự về idle sau 8 s; 10 phút không tương tác -> returning", () => {
    const s = { state: "bullish" as const, since: 0, lastInput: 0 };
    expect(step(s, { type: "TICK" }, SM.moodHoldMs).state).toBe("idle");
    const i = { state: "idle" as const, since: 0, lastInput: 0 };
    expect(step(i, { type: "TICK" }, SM.idleTimeoutMs).state).toBe("returning");
    expect(step(step(i, { type: "INPUT" }, SM.idleTimeoutMs - 1), { type: "TICK" }, SM.idleTimeoutMs).state).toBe("idle");
  });
  it("offline: mất dữ liệu -> offline, có lại -> idle; sự kiện hệ thống không đánh thức đèn ngủ", () => {
    const s = { state: "idle" as const, since: 0, lastInput: 0 };
    const off = step(s, { type: "OFFLINE", offline: true }, 10); expect(off.state).toBe("offline");
    expect(step(off, { type: "OFFLINE", offline: false }, 20).state).toBe("idle");
    expect(step(initial(0), { type: "SET", state: "alert" }, 5000).state).toBe("dormant");
  });
});

describe("xoa đèn (mục 8)", () => {
  const run = (xs: number[], dt = 60) => { let s = rubInit(), fired = false; xs.forEach((x, i) => { const r = rubFeed(s, x, i * dt); s = r.s; fired ||= r.fire; }); return fired; };
  it("2 lần đổi chiều (≈ 3 nét) trong 1,5 s -> triệu hồi", () => expect(run([0, 20, 40, 20, 0, 20, 40])).toBe(true));
  it("1 lần đổi chiều chưa đủ; rung nhỏ < 12 px không tính", () => {
    expect(run([0, 20, 40, 20, 0])).toBe(false);
    expect(run([0, 3, 0, 3, 0, 3, 0, 3])).toBe(false);
  });
  it("quá chậm (hai lần đổi chiều cách > 1,5 s) không tính", () => expect(run([0, 20, 40, 20, 0, 20, 40], 1000)).toBe(false));
});

describe("khói dữ liệu (R12–R13c)", () => {
  it("hue trùng công thức backend: 0,3 / 0,5 / 0,7 và độ rộng prod 132/155", () => {
    expect(hueOfBreadth(0.3)).toBe(HUE.red); expect(hueOfBreadth(0.5)).toBe(HUE.brass); expect(hueOfBreadth(0.7)).toBe(HUE.green);
    const b = breadthShare({ advances: 132, declines: 155 } as never)!;
    expect(b).toBeCloseTo(0.4599, 3);
    expect(hueOfBreadth(b)).toBeCloseTo(35.99, 1);
    expect(breadthShare({ advances: 0, declines: 0 } as never)).toBeNull();
  });
  it("offline -> xám; ngoài giờ chậm 50%; mật độ nhân số hạt; giảm hoạt ảnh chậm 80%", () => {
    expect(smokeParams(null, "high").grey).toBe(true);
    const base = { hue: 36, turbulence: 1, density: 1, motion: 1, state: "live" as const };
    const live = smokeParams(base, "medium"), closed = smokeParams({ ...base, motion: 0.5, state: "closed" }, "medium");
    expect(closed.speed).toBeCloseTo(live.speed / 2, 3);
    expect(smokeParams({ ...base, density: 1.8 }, "medium").count).toBeGreaterThan(smokeParams({ ...base, density: 0.4 }, "medium").count);
    expect(smokeParams(base, "medium", true).speed).toBeCloseTo(live.speed * 0.2, 3);
    expect(smokeParams(base, "low").count).toBeLessThanOrEqual(PARTICLES.low * 1.4);
  });
  it("mức chất lượng theo thiết bị + hạ khi fps thấp", () => {
    expect(pickQuality({ deviceMemory: 8, hardwareConcurrency: 8 }, false, 1920)).toBe("high");
    expect(pickQuality({ deviceMemory: 8, hardwareConcurrency: 8 }, true, 1920)).toBe("low");
    expect(pickQuality(undefined, false, 390)).toBe("low");
    expect(downgrade("high", 30)).toBe("medium"); expect(downgrade("high", 58)).toBe("high");
  });
});

describe("nhịp phiên (ý 8, R19)", () => {
  const at = (iso: string) => new Date(iso);
  it("giờ VN = UTC+7", () => expect(vnMinutes(at("2026-12-10T02:00:00Z"))).toBe(9 * 60));
  it("theo pha topbar: holiday ngủ, break nghỉ trưa, open sớm = ATO, open muộn = ATC", () => {
    expect(ritualOf("holiday", at("2026-12-10T03:00:00Z")).ritual).toBe("sleep");
    expect(ritualOf("break", at("2026-12-10T05:00:00Z")).ritual).toBe("lunch");
    expect(ritualOf("open", at("2026-12-10T02:05:00Z")).ritual).toBe("ato");
    expect(ritualOf("open", at("2026-12-10T07:35:00Z")).ritual).toBe("atc");
    expect(ritualOf("pre_open", at("2026-12-10T01:30:00Z")).grant).toBe(true);
  });
  it("không có pha: cuối tuần ngủ, sau 15:00 khói đọng", () => {
    expect(ritualOf(null, at("2026-12-12T03:00:00Z")).ritual).toBe("sleep");
    expect(ritualOf("closed", at("2026-12-10T09:00:00Z")).ritual).toBe("dusk");
  });
});

describe("lời thoại (Q1, R8, R17)", () => {
  const doc = (n: number, extra: Partial<WishesDoc> = {}): WishesDoc => ({ version: "x", status: "OK", date: "2026-12-10", reasonVi: null, disclaimer: "d", label: "THĂM DÒ", labelKind: "exploratory", wishes: Array.from({ length: n }, (_, i) => ({ symbol: `A${i}0` }) as never), baseline: [], cash: null, market: null, ...extra });
  it("chào theo số điều ước, ghi phiên; ngày 0 đọc lý do của Gateway", () => {
    expect(greeting(doc(3))).toMatch(/phiên đóng cửa 10\/12, đây là ba điều ước/);
    expect(greeting(doc(0, { reasonVi: "Không mã nào của Elite HL đang ở vùng mua." }))).toMatch(/vùng mua/);
    expect(greeting(doc(2, { status: "LATE", sessionsBehind: 1 }))).toMatch(/chậm 1 phiên/);
  });
  it("không câu nào chứa từ cấm; từ cấm nhận cả khi không dấu", () => {
    for (const t of [greeting(doc(3)), greeting(null), moodLine(20, "live"), moodLine(100, "closed"), moodLine(40, "offline")]) expect(hasBanned(t)).toBe(false);
    expect(hasBanned("Mã này CHAC CHAN tăng")).toBe(true);
    expect(BANNED_VI.length).toBeGreaterThanOrEqual(8);
  });
  it("ngọc báo điều ước mới chỉ khi có điều ước và chưa xem ngày đó", () => {
    expect(isNewWishes(doc(3), null)).toBe(true);
    expect(isNewWishes(doc(3), "2026-12-10")).toBe(false);
    expect(isNewWishes(doc(0), null)).toBe(false);
  });
});
