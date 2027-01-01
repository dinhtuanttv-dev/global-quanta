import { EXCHANGE_TRANSITIONS, historicalExchange } from "../exchangeOf.js";
// Intersection of the PF universe with VNDIRECT's published 299-name list.
// Independently confirmed with exchange snapshots on 23 and 30 December 2026.
const transition = EXCHANGE_TRANSITIONS.find((x) => x.effective === "2026-12-28");
const verified = new Map(
  "BVS C69 CEO CST DST DXP HDA HUT IDC KSF KSV L14 L40 LAS MBS MST NRC NTP NVB PCH PLC PVC PVS SCG SHS THD TIG TMB TNG VC3 VFS VGS VTZ"
    .split(" ")
    .map((code) => [code, transition]),
);
export function listing(symbol, exchange, calendar, pos, asOf) {
  const move = verified.get(symbol);
  if (!move || !["HOSE", "HNX"].includes(exchange)) return { pos, exchange, at: () => exchange };
  const at = (d) => historicalExchange(symbol, d, move.to, verified);
  const active = calendar.filter((d) => d < move.haltFrom || d > move.haltTo);
  const positions = new Map(active.map((d, i) => [d, i]));
  // No present-day match may use the last price during the two-day halt.
  return { pos: positions, exchange: at(asOf), at };
}
