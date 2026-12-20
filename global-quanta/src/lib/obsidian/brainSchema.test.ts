// T-080 (FEATURE_BRAIN_SCHEMA): bản xuất trình duyệt dùng chung lược đồ và tên nút ngành với kho bộ não Gateway.
import { describe, expect, it } from "vitest";
// Hợp đồng chéo: bảng tên ngành của giao diện phải trùng VN_SECTORS của Gateway (một ngành = một nút trên đồ thị Obsidian).
// @ts-expect-error — mô-đun JS của Gateway, không có khai báo kiểu
import { VN_SECTORS } from "../../../backend/src/market/worldSectors/catalog.js";
// @ts-expect-error — mô-đun JS của Gateway
import { sectorName } from "../../../backend/src/market/brain/notes.js";
import { BRAIN_SECTOR_NAMES } from "./brainSchema";
import { buildDebateNote, buildBriefNote } from "./note";
import { sectorNode } from "./entities";
import { buildVaultKit } from "./vaultKit";
import { DECISION_DATA, lane, parseFrontmatter, TICKER_DATA, tool } from "./testUtil";
import { OBSIDIAN_BRAIN_FOLDER, OBSIDIAN_DEFAULT_FOLDER } from "./types";

const NOW = Date.parse("2026-11-21T07:30:05Z");
const bull = lane({ provider: "claude", text: "Mua.", tools: [tool("t1", "elite_ticker", TICKER_DATA)] });
const bear = lane({ provider: "gemini", text: "Bán.", tools: [tool("t3", "elite_decision", DECISION_DATA)] });

describe("Lược đồ chung với kho bộ não", () => {
  it("bảng tên ngành trùng VN_SECTORS của Gateway; tên nút ngành giống hệt ghi chú Gateway", () => {
    expect(BRAIN_SECTOR_NAMES).toEqual(Object.fromEntries((VN_SECTORS as { icb: string; nameVi: string }[]).map((s) => [s.icb, s.nameVi])));
    for (const icb of Object.keys(BRAIN_SECTOR_NAMES)) expect(sectorNode(icb, BRAIN_SECTOR_NAMES)).toBe((sectorName as (k: string) => string)(icb));
  });

  it("tắt (mặc định): ghi chú y như main — không có asOf/evidence/sector, liên kết ngành chỉ mã ICB", () => {
    const n = buildDebateNote({ subject: "HPG", bull, bear, judge: null, now: NOW, suffix: "ab12" });
    const { data } = parseFrontmatter(n.markdown);
    expect(data.asOf).toBeUndefined(); expect(data.evidence).toBeUndefined(); expect(data.sector).toBeUndefined();
    expect(n.markdown).toContain("[[ICB 1750]]");
  });

  it("bật: thêm asOf / evidence THĂM DÒ / sector, giữ khoá snake_case cũ; liên kết ngành 'ICB 1750 · Kim loại công nghiệp'", () => {
    const n = buildDebateNote({ subject: "HPG", bull, bear, judge: null, now: NOW, suffix: "ab12", brain: true });
    const { data } = parseFrontmatter(n.markdown);
    expect(data).toMatchObject({ asOf: "2026-11-20", evidence: "THĂM DÒ", sector: "1750", data_as_of: "2026-11-20", sector_icb: "1750", ticker: "HPG" });
    expect(n.markdown).toContain(`[[${(sectorName as (k: string) => string)("1750")}]]`);
    expect(n.markdown).not.toContain("[[ICB 1750]]");
    const b = parseFrontmatter(buildBriefNote({ brief: bear, now: NOW, suffix: "cd34", brain: true }).markdown).data;
    expect(b.evidence).toBe("THĂM DÒ");
  });

  it("bộ khởi tạo: tắt không nhắc tới bộ não; bật thêm bảng Dataview đọc 50-Phong-hop và 40-So", () => {
    expect(buildVaultKit(OBSIDIAN_DEFAULT_FOLDER).markdown).not.toContain("50-Phong-hop");
    const kit = buildVaultKit(OBSIDIAN_BRAIN_FOLDER, { brain: true }).markdown;
    expect(kit).toContain('FROM "50-Phong-hop"'); expect(kit).toContain('FROM "40-So"');
    expect(kit).toContain(`"${OBSIDIAN_BRAIN_FOLDER}"`);
  });
});
