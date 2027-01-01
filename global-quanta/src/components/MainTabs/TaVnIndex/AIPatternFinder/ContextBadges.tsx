import { useSectorRrg, useSectorTaxonomy } from "../../../../hooks/useSectorRotation";
import { useStructureSummary } from "../../../../hooks/useStructure";
import { QUADRANT_VI } from "../../LocNganh/timing/quadrant";
export default function ContextBadges({ symbol }: { symbol: string }) {
  const rrg = useSectorRrg().data;
  // The sector index may include only a subset of all classified tickers.
  const taxonomy = useSectorTaxonomy();
  const code = taxonomy?.[symbol]?.l2;
  const sector = rrg?.sectors?.find(
    (s) => s.level === 2 && (code ? s.code === code : s.constituents?.some((c) => c.ticker === symbol)),
  );
  const quadrant = sector && QUADRANT_VI[sector.quadrant];
  const row = useStructureSummary().byTicker.get(symbol);
  const aligned = row?.s3 && (row.s3.st === "S2" || row.s3.dow === "UP" || row.s3.dow === "BROKEN_DOWN");
  return (
    <div className="pf-row">
      <small title={sector?.name} data-testid="pf-sector">
        RRG ngành · {quadrant ?? "Chưa có"} {sector && rrg?.closedThrough}
        {sector && <span> · {sector.name}</span>}
      </small>
      <small className={aligned ? "pf-green" : ""}>
        {aligned ? "Thuận khung Ngày" : "Ngày · " + (row?.s3?.st ?? row?.st ?? "Chưa có")} {row?.asOf}
      </small>
    </div>
  );
}
