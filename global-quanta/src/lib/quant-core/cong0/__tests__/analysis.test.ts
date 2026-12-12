// Kiểm thử đầu-cuối trên DỮ LIỆU TỔNG HỢP: lược đồ JSON (AC-24), không nhìn trước (AC-02, AC-14), tái lập (AC-10), ổn định ±20% (AC-07),
// gộp tháng (AC-27), không đường chặn / hạ bậc khi chưa kiểm định (AC-29), cấu hình đổi thì kết quả đổi (AC-25).
import { describe, expect, it } from "vitest";
import { analyzeCong0, Cong0RecordSchema, cong0JsonSchema } from "../index";
import { CAU_HINH_V04, SWITCHES_CONG1, configHash } from "../config";
import { synthBars } from "../synthetic";
import { agreeLabel } from "../mtfAgree";
import { monthKey } from "../../mtf3/series";

const bars = synthBars({ seed: 11, repeat: 3 });
const a = analyzeCong0(bars, { ma: "TONGHOP" });

const mainSeq = (ph: string[]) => {
  const out: string[] = [];
  for (const p of ph) { const m = p === "P3" ? "P2" : p; if (out[out.length - 1] !== m) out.push(m); }
  return out;
};

describe("Cổng 0 v0.4 · đầu-cuối trên dữ liệu tổng hợp", () => {
  it("máy pha đi qua đủ chu kỳ trên chu kỳ chuẩn tổng hợp", () => {
    const seen = new Set(a.phaseRun.steps.map((s) => s.phase));
    for (const p of ["P1", "P2", "P4", "P6"]) expect(seen.has(p as never), p).toBe(true);
    expect(a.granville.event.filter(Boolean).length).toBeGreaterThan(10);
  });

  it("AC-24: mọi bản ghi đúng lược đồ; lược đồ JSON sinh được", () => {
    for (let t = 0; t < bars.length; t += 7) {
      const r = Cong0RecordSchema.safeParse(a.record(t));
      expect(r.success, r.success ? "" : JSON.stringify(r.error.issues.slice(0, 3))).toBe(true);
    }
    expect(Cong0RecordSchema.safeParse(a.latest()).success).toBe(true);
    const js = cong0JsonSchema();
    expect(js.type).toBe("object");
    expect(Object.keys((js as { properties: object }).properties)).toContain("khung");
  });

  it("P0 thì muc_phu_hop null; trường thiếu dữ liệu là null, không phải 0", () => {
    const r0 = a.record(0);
    expect(r0.pha.ma).toBe("P0");
    expect(r0.muc_phu_hop).toBeNull();
    expect(r0.chi_bao.d1.ma).toBeNull();
    expect(r0.khung.dong_thuan).toBe("CHUA_DU_DU_LIEU");
  });

  it("AC-02 / AC-14: phát lại tiền tố cho đúng bản ghi tại t (không nhìn trước)", () => {
    const full = analyzeCong0(bars, { ma: "TONGHOP", dataHash: null });
    for (const t of [150, 333, 517, 640, 777, 901, 1100, bars.length - 2]) {
      const pre = analyzeCong0(bars.slice(0, t + 1), { ma: "TONGHOP", dataHash: null, asOf: full.record(t).as_of });
      const x = { ...full.record(t), pha: { ...full.record(t).pha, pha_tam: null } };
      const y = { ...pre.record(t), pha: { ...pre.record(t).pha, pha_tam: null } };
      expect(y, `t=${t}`).toEqual(x);
    }
  });

  it("AC-10: tái lập — hai lần chạy cho cùng kết quả và cùng mã băm", () => {
    const b = analyzeCong0(bars, { ma: "TONGHOP" });
    expect(b.cfgHash).toBe(a.cfgHash);
    expect(b.dataHash).toBe(a.dataHash);
    expect(b.phaseD).toEqual(a.phaseD);
    expect(JSON.stringify(b.latest())).toBe(JSON.stringify(a.latest()));
    expect(a.cfgHash).toMatch(/^sha256:[0-9a-f]{64}$/);
  });

  it("AC-07: đổi ±20% SLOPE_EPS và CONFIRM_BARS không đổi thứ tự pha chính trên kịch bản chuẩn", () => {
    const calm = synthBars({ seed: 3, repeat: 2, vol: 0.006, regimes: [{ days: 160, drift: 0 }, { days: 200, drift: 0.004 }, { days: 160, drift: 0 }, { days: 200, drift: -0.004 }] });
    const base = mainSeq(analyzeCong0(calm).phaseRun.steps.map((s) => s.phase));
    for (const eps of [CAU_HINH_V04.SLOPE_EPS * 0.8, CAU_HINH_V04.SLOPE_EPS * 1.2]) {
      const r = analyzeCong0(calm, { cfg: { ...CAU_HINH_V04, SLOPE_EPS: eps } });
      expect(mainSeq(r.phaseRun.steps.map((s) => s.phase)), `SLOPE_EPS=${eps}`).toEqual(base);
    }
    // CONFIRM_BARS là số nguyên: ±20% của 2 (1,6 và 2,4) làm tròn về 2, nên kịch bản ±20% trùng cấu hình gốc
    for (const cb of [Math.round(CAU_HINH_V04.CONFIRM_BARS * 0.8), Math.round(CAU_HINH_V04.CONFIRM_BARS * 1.2)]) {
      const r = analyzeCong0(calm, { cfg: { ...CAU_HINH_V04, CONFIRM_BARS: cb } });
      expect(mainSeq(r.phaseRun.steps.map((s) => s.phase)), `CONFIRM_BARS=${cb}`).toEqual(base);
    }
  });

  it("AC-25: đổi tham số CauHinh làm đổi kết quả và mã băm", () => {
    const b = analyzeCong0(bars, { cfg: { ...CAU_HINH_V04, DEV_THETA: 1.5 } });
    expect(b.cfgHash).not.toBe(a.cfgHash);
    expect(b.granville.label).not.toEqual(a.granville.label);
    expect(configHash(CAU_HINH_V04, { ...SWITCHES_CONG1, NZ_MODE: "downgrade" })).not.toBe(a.cfgHash);
  });

  it("AC-27: phiên đầu tháng dùng tháng đã đóng trước đó; cuối tháng chưa dùng tháng đang chạy", () => {
    const f = a.frames;
    for (let t = 1; t < bars.length; t++) {
      const k = monthKey(bars[t].date), m = f.mIdx[t];
      if (m >= 0) expect(monthKey(f.mn.bars[m].date) < k).toBe(true);
      if (m + 1 < f.mn.bars.length) expect(monthKey(f.mn.bars[m + 1].date) >= k).toBe(true);
    }
  });

  it("AC-29: ở Cổng 1 cờ NZ / PHA-LECH và nhãn đa khung không đổi mức phù hợp", () => {
    for (const s of a.suit) if (s) { expect(s.cuoi).toBe(s.goc); expect(s.ly_do_ha_bac).toEqual([]); }
    const dg = analyzeCong0(bars, { sw: { ...SWITCHES_CONG1, NZ_MODE: "downgrade", PHA_LECH_MODE: "downgrade" } });
    // ở chế độ hạ bậc (phiên bản quy tắc mới) mức cuối chỉ được thấp hơn hoặc bằng, không bao giờ cao hơn
    const order = ["RAT_PHU_HOP", "PHU_HOP", "CO_DIEU_KIEN", "CHI_DE_THOAT", "KHONG_PHU_HOP"];
    for (const s of dg.suit) if (s) expect(order.indexOf(s.cuoi)).toBeGreaterThanOrEqual(order.indexOf(s.goc));
  });

  it("AC-28: dữ liệu tổng hợp nhiều chế độ phủ các tổ hợp đa khung; hàm nhãn phủ đủ 27", () => {
    const combos = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const regimes = [{ days: 200 + 20 * seed, drift: 0.003 }, { days: 30 + seed * 5, drift: -0.006 }, { days: 60, drift: 0.004 }, { days: 120, drift: -0.003 }, { days: 25, drift: 0.008 }, { days: 90, drift: 0 }];
      const r = analyzeCong0(synthBars({ seed, regimes, repeat: 3 }));
      r.agree.forEach((x) => { if (x.m && x.w && x.d) combos.add(`${x.m}|${x.w}|${x.d}`); });
    }
    expect(combos.size).toBe(27); // AC-28: dữ liệu tổng hợp phủ ĐỦ 27 tổ hợp (siết từ ≥ 20 khi tích hợp 12/12/2026)
    const T = ["TANG", "NGANG", "GIAM"] as const;
    const labels = new Set<string>();
    for (const m of T) for (const w of T) for (const d of T) labels.add(agreeLabel(m, w, d));
    expect(labels.size).toBe(9);
  });
});

describe("Cổng 0 v0.4 · các quy tắc bổ sung khi tích hợp (12/12/2026)", () => {
  it("pha_tam chỉ có ở bản ghi cuối; mọi bản ghi trước đó là null", () => {
    const last = bars.length - 1;
    for (let t = 0; t < last; t += 7) expect(a.record(t).pha.pha_tam).toBeNull();
    expect(a.record(last).pha.pha_tam).not.toBeNull();
    // phát lại tiền tố: bản ghi cuối của tiền tố có pha_tam, cùng phiên trong chuỗi dài thì không
    const t = 500, pre = analyzeCong0(bars.slice(0, t + 1), { ma: "TONGHOP" });
    expect(pre.record(t).pha.pha_tam).not.toBeNull();
    expect(a.record(t).pha.pha_tam).toBeNull();
    expect(pre.record(t).pha.ma).toBe(a.record(t).pha.ma);
  });
  it("Granville v0.4: không phiên nào có hai tín hiệu cùng chiều (trên nhiều hạt giống tổng hợp)", () => {
    for (const seed of [1, 2, 3, 11, 21]) {
      const g = analyzeCong0(synthBars({ seed, repeat: 2 })).granville;
      g.thoa.forEach((xs) => {
        expect(xs.filter((x) => x.startsWith("M")).length).toBeLessThanOrEqual(1);
        expect(xs.filter((x) => x.startsWith("B")).length).toBeLessThanOrEqual(1);
      });
    }
  });
  it("đa khung: dưới 23 tháng đã đóng là CHƯA ĐỦ DỮ LIỆU; khung Tháng có hướng từ tháng đóng thứ 23", () => {
    const first = a.agree.findIndex((x) => x.m !== null);
    expect(first).toBeGreaterThan(0);
    expect(a.agree[first].mIdx).toBe(CAU_HINH_V04.MA_N + CAU_HINH_V04.SLOPE_K_MN - 1);
    for (let t = 0; t < first; t++) expect(a.agree[t].code).toBe("CHUA_DU_DU_LIEU");
    // mã ngắn hơn 23 tháng vẫn có bản ghi (không bị loại), chỉ mang nhãn chưa đủ dữ liệu
    const short = analyzeCong0(bars.slice(0, 400), { ma: "NGAN" });
    expect(short.summary()!.khung.dongThuan).toBe("CHUA_DU_DU_LIEU");
    expect(short.summary()!.khung.m).toBeNull();
  });
  it("summaryAt(t) chỉ dùng dữ liệu ≤ t và summary() = summaryAt(phiên cuối)", () => {
    expect(a.summary()).toEqual(a.summaryAt(bars.length - 1));
    for (const t of [320, 640]) {
      const pre = analyzeCong0(bars.slice(0, t + 1), { ma: "TONGHOP" });
      const x = a.summaryAt(t)!, y = pre.summaryAt(t)!;
      expect({ ...x, phaTam: null }).toEqual({ ...y, phaTam: null }); // pha tạm chỉ có ở phiên cuối của chính chuỗi đó
    }
    expect(a.summaryAt(-1)).toBeNull();
    expect(a.summaryAt(bars.length)).toBeNull();
  });
});
