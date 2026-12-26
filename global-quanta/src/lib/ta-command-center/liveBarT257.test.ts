// T-257: giá buổi chiều không dán vào nến 4 giờ buổi sáng.
import { describe, expect, it } from "vitest";
import { applyLiveToFrame } from "./liveBar";

const bar = (date: string) => ({ date, open: 10, high: 11, low: 9, close: 10, volume: 1 });
const live = { date: "2026-12-28", open: 10, high: 13, low: 10, close: 13, volume: 0 };
const at = (hhmm: string) => Date.parse(`2026-12-28T${hhmm}:00+07:00`);

describe("T-257: nến 4 giờ với giá trực tiếp", () => {
  const am = [bar("2026-12-28T09:00:00+07:00")];
  it("13:05 chưa có nến chiều: nến sáng giữ nguyên", () => expect(applyLiveToFrame("4H", am, [], live, at("13:05"))).toEqual(am));
  it("10:00: nến sáng nhận giá", () => expect(applyLiveToFrame("4H", am, [], live, at("10:00"))[0].close).toBe(13));
  it("13:05 đã có nến chiều: nến chiều nhận giá", () => expect(applyLiveToFrame("4H", [...am, bar("2026-12-28T13:00:00+07:00")], [], live, at("13:05")).map((b) => b.close)).toEqual([10, 13]));
});
