// T-039 PR-04: Tổng quan không còn hai lịch đầy đủ; lịch đầy đủ duy nhất nằm ở Event Radar (MacroCalendarFull).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(join(process.cwd(), "src/components/MainTabs/ChatXucTac", f), "utf8");

describe("một lịch vĩ mô đầy đủ (T-039 PR-04)", () => {
  it("MacroHub chỉ dùng bản xem trước (limit), không gắn CatalystMacroCalendar", () => {
    const hub = read("macroHub/MacroHub.tsx");
    expect(hub).not.toMatch(/<CatalystMacroCalendar\b/);
    expect(hub).toMatch(/<MacroUpcoming limit=\{\d+\}/);
    expect(hub).not.toMatch(/<MacroUpcoming \/>/);
  });
  it("Event Radar có lịch đầy đủ (MacroCalendarFull) cạnh sự kiện trong nước", () => {
    expect(read("ChatXucTacTab.tsx")).toMatch(/radarExtra=\{<><MacroCalendarFull \/>/);
  });
});
