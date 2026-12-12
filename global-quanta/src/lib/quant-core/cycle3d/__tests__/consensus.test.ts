import { describe, it, expect } from "vitest";
import { consensus, mergeByGroup, timeCycleDisagrees, applyBuyCap, maLechNhieu } from "../ensemble/consensus";
import { groupsByKappa, pairKappas } from "../ensemble/redundancy";
import type { CanonicalState, Cycle3DView, School } from "../core/contract";

const STATES: CanonicalState[] = ["TANG", "GIAM", "TICH_LUY", "PHAN_PHOI", "KHONG_RO"];
const v = (school: School, state: CanonicalState, extra: Partial<Cycle3DView> = {}): Cycle3DView => ({ school, ruleVersion: "t", frame: "W", barIndex: 1, barDate: "2020-01-01",
  x: null, y: null, z: null, state, nativeLabel: state, window: null, invalidation: null, confidence: 1, status: "MO_TA", votes: school !== "elliott", warnings: [], ...extra });
const four = (a: CanonicalState, b: CanonicalState, c: CanonicalState, d: CanonicalState) => [v("weinstein", a), v("cong0", b), v("wyckoff", c), v("timeCycle", d), v("elliott", "GIAM")];
const ctx = { phaLechS4: false, ens2Status: "MO_TA" as const };

describe("cycle3d · đồng thuận khung W", () => {
  it("bốn phiếu giống nhau, không gộp -> DONG_THUAN_4; gộp Weinstein+Cổng 0 -> DONG_THUAN_3", () => {
    expect(consensus(four("TANG", "TANG", "TANG", "TANG"), [], ctx).label).toBe("DONG_THUAN_4");
    const r = consensus(four("TANG", "TANG", "TANG", "TANG"), [["weinstein", "cong0"]], ctx);
    expect(r.label).toBe("DONG_THUAN_3"); expect(r.n).toBe(3); expect(r.k).toBe(3);
  });
  it("Elliott không bỏ phiếu dù ngược chiều", () => {
    const r = consensus(four("TANG", "TANG", "TANG", "TANG"), [], ctx);
    expect(r.flags.includes("LECH_NGUOC")).toBe(false);
  });
  it("TANG và GIAM cùng có mặt -> LECH_NGUOC, buyCap chưa hạ khi H-ENS-2 chưa đạt", () => {
    const r = consensus(four("TANG", "TANG", "TANG", "GIAM"), [], ctx);
    expect(r.label).toBe("LECH_NGUOC"); expect(r.buyCap).toBe("KHONG_DOI");
    expect(consensus(four("TANG", "TANG", "TANG", "GIAM"), [], { ...ctx, ens2Status: "DA_KIEM_DINH" }).buyCap).toBe("CO_DIEU_KIEN");
  });
  it("hai phiếu không rõ -> THIEU_TIN_HIEU; pha tạm của Cổng 0 không được tính", () => {
    expect(consensus(four("TANG", "KHONG_RO", "KHONG_RO", "TANG"), [], ctx).label).toBe("THIEU_TIN_HIEU");
    const vs = four("TANG", "TANG", "KHONG_RO", "TANG"); vs[1].warnings.push("PHA_TAM:P2");
    expect(consensus(vs, [], ctx).label).toBe("THIEU_TIN_HIEU");
  });
  it("nhóm gộp khác nhau bên trong -> phiếu nhóm bị bỏ", () => {
    expect(mergeByGroup(four("TANG", "TICH_LUY", "TANG", "TANG").filter((x) => x.votes), [["weinstein", "cong0"]]).length).toBe(2);
  });
  it("PHA_LECH_S4 của Cổng 0 luôn hạ về CO_DIEU_KIEN", () => {
    expect(consensus(four("TANG", "TANG", "TANG", "TANG"), [], { ...ctx, phaLechS4: true }).buyCap).toBe("CO_DIEU_KIEN");
  });
  it("buyCap không bao giờ nâng: mọi tổ hợp 5^4 × cờ × trạng thái H-ENS-2", () => {
    let combos = 0;
    for (const a of STATES) for (const b of STATES) for (const c of STATES) for (const d of STATES)
      for (const s4 of [false, true]) for (const e2 of ["MO_TA", "DA_KIEM_DINH"] as const) for (const g of [[], [["weinstein", "cong0"]]]) {
        const r = consensus(four(a, b, c, d), g, { phaLechS4: s4, ens2Status: e2 });
        expect(["KHONG_DOI", "CO_DIEU_KIEN"].includes(r.buyCap)).toBe(true);
        expect(applyBuyCap("THAP", r.buyCap, "THAP")).toBe("THAP"); // mức thấp nhất không thể lên
        if (r.buyCap === "CO_DIEU_KIEN") expect(s4 || (e2 === "DA_KIEM_DINH" && r.flags.includes("LECH_NGUOC"))).toBe(true);
        combos++;
      }
    expect(combos).toBe(625 * 8);
  });
  it("CK_LECH_XU_HUONG chỉ khi chu kỳ thời gian khác cả Weinstein lẫn Cổng 0", () => {
    expect(timeCycleDisagrees(four("TANG", "TANG", "TANG", "GIAM"))).toBe(true);
    expect(timeCycleDisagrees(four("TANG", "GIAM", "TANG", "GIAM"))).toBe(false);
    expect(timeCycleDisagrees(four("TANG", "TANG", "TANG", "KHONG_RO"))).toBe(false);
  });
  it("MA_LECH_NHIEU khi lệch > 30% trong 52 tuần", () => {
    expect(maLechNhieu(Array.from({ length: 52 }, (_, i) => i % 3 === 0), 52, 0.3)).toBe(true);
    expect(maLechNhieu(Array.from({ length: 52 }, (_, i) => i % 5 === 0), 52, 0.3)).toBe(false);
    expect(maLechNhieu([true, true], 52, 0.3)).toBe(false); // chưa đủ lịch sử
  });
  it("gộp theo kappa có bắc cầu", () => {
    const A: CanonicalState[] = Array.from({ length: 200 }, (_, i) => (i % 4 === 0 ? "TANG" : i % 4 === 1 ? "GIAM" : i % 4 === 2 ? "TICH_LUY" : "PHAN_PHOI"));
    const B = A.slice(), C = A.slice(); C[3] = "TANG";
    const D: CanonicalState[] = A.map((_, i) => (i % 2 ? "TANG" : "GIAM"));
    const g = groupsByKappa(pairKappas({ weinstein: A, cong0: B, wyckoff: C, timeCycle: D }));
    expect(g).toEqual([["cong0", "weinstein", "wyckoff"]]);
  });
});
