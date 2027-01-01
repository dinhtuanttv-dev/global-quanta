import { createContext, useContext, useMemo } from "react";
import type { ReactNode } from "react";
import { useSectorRrg, useSectorTaxonomy } from "../../../../hooks/useSectorRotation";
import { useStructureSummary } from "../../../../hooks/useStructure";
import { QUADRANT_VI } from "../../LocNganh/timing/quadrant";
import { day } from "./format";

export type SymbolContext = {
  sector?: string;
  quadrant?: string;
  rrgWeek?: string;
  stage?: string;
  /** Chỉ "UP" khi giai đoạn 2 VÀ cấu trúc Dow tăng; "DOWN" khi giai đoạn 4 VÀ Dow giảm. */
  side?: "UP" | "DOWN";
  asOf?: string;
};
const STAGE: Record<string, string> = { S1: "Giai đoạn 1 · tích lũy", S2: "Giai đoạn 2 · tăng", S3: "Giai đoạn 3 · phân phối", S4: "Giai đoạn 4 · giảm" };
export function contextSide(stage?: string | null, dow?: string | null): "UP" | "DOWN" | undefined {
  if (stage === "S2" && dow === "UP") return "UP";
  if (stage === "S4" && dow === "DOWN") return "DOWN";
  return undefined;
}
const Ctx = createContext<((symbol: string) => SymbolContext) | null>(null);

/** Đọc RRG, phân ngành và cấu trúc MỘT lần cho cả danh sách thẻ (trước: mỗi thẻ tự dựng lại Map toàn bộ mã ở mỗi lần render). */
export function ContextProvider({ children }: { children: ReactNode }) {
  const rrg = useSectorRrg().data;
  const taxonomy = useSectorTaxonomy();
  const structure = useStructureSummary();
  const rows = structure.byTicker,
    stamp = structure.data;
  const read = useMemo(
    () =>
      (symbol: string): SymbolContext => {
        // Rổ đại diện của chỉ số ngành có thể thiếu mã, nên ưu tiên bảng phân ngành.
        const code = taxonomy?.[symbol]?.l2;
        const sector = rrg?.sectors?.find(
          (s) => s.level === 2 && (code ? s.code === code : s.constituents?.some((c) => c.ticker === symbol)),
        );
        const row = rows.get(symbol),
          stage = row?.s3?.st ?? row?.st;
        return {
          sector: sector?.name ?? undefined,
          quadrant: sector ? QUADRANT_VI[sector.quadrant] : undefined,
          rrgWeek: sector ? (rrg?.closedThrough ?? undefined) : undefined,
          stage: stage ? (STAGE[stage] ?? undefined) : undefined,
          side: contextSide(stage, row?.s3?.dow),
          asOf: row?.asOf ?? undefined,
        };
      },
    [rrg, taxonomy, stamp], // eslint-disable-line react-hooks/exhaustive-deps
  );
  return <Ctx.Provider value={read}>{children}</Ctx.Provider>;
}

export default function ContextBadges({ symbol, bear }: { symbol: string; bear?: boolean }) {
  const c = useContext(Ctx)?.(symbol);
  if (!c) return null;
  const aligned = c.side && (c.side === "DOWN") === !!bear;
  return (
    <div className="pf-tags">
      <span className="pf-tag" data-testid="pf-sector" title={c.rrgWeek ? "Vòng quay ngành, tuần đã đóng " + day(c.rrgWeek) : undefined}>
        {c.quadrant ? "Ngành " + c.sector + " · " + c.quadrant : "Ngành · chưa có vòng quay"}
      </span>
      <span className={"pf-tag" + (aligned ? (bear ? " pf-red" : " pf-green") : "")} title={c.asOf ? "Cấu trúc khung ngày, " + day(c.asOf) : undefined}>
        {aligned ? "Thuận khung ngày" : (c.stage ?? "Khung ngày · chưa có")}
      </span>
    </div>
  );
}
