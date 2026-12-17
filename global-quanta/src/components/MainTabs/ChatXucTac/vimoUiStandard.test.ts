// T-039 (docs/vi-mo-giao-dien/00_KE_HOACH.md): tệp nào đã chuyển chuẩn kính thì không được lùi lại.
// PR-02 thêm cụm Tác động + Hỏi đáp; các PR sau thêm cụm khác vào CONVERTED.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DIR = join(process.cwd(), "src/components/MainTabs/ChatXucTac");
const CONVERTED = [
  "ImpactWorkspace.tsx", "ImpactTables.tsx", "ImpactBoard.tsx", "CatalystCardRow.tsx", "CatalystHeatmap.tsx", "MoversList.tsx",
  "TopBeneficiariesPanel.tsx", "UnmappedSectorsPanel.tsx", "SectorCard.tsx", "CascadeGroupList.tsx", "ScoreExplanationPanel.tsx",
  "TrustScoreBadge.tsx", "ForensicScoreBadge.tsx", "CatalystChatPanel.tsx", "CatalystChatCards.tsx",
];
const SMALL = /text-\[(?:[0-9]|10)(?:\.[0-9])?px\]|fontSize:\s*(?:[0-9]|10)(?:\.[0-9])?(?=[,\s}])|fontSize="(?:[0-9]|10)(?:\.[0-9])?"/g;
// Nút nền trắng chói: --q-accent / --q-accent-strong trong kính đều là #f2f5f7.
const WHITE_BTN = /background:\s*"var\(--q-accent(?:-strong)?(?:,[^)]*)?\)"/g;

describe("chuẩn kính tab Vĩ mô — cụm đã chuyển", () => {
  for (const f of CONVERTED) {
    const src = readFileSync(join(DIR, f), "utf8");
    it(`${f}: chữ ≥ 11px`, () => { expect(src.match(SMALL) ?? []).toEqual([]); });
    it(`${f}: không nút nền --q-accent trắng`, () => { expect(src.match(WHITE_BTN) ?? []).toEqual([]); });
  }
});
