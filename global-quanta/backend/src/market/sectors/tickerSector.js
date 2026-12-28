// T-293 (FEATURE_TA_TIME_CONTEXT): bối cảnh ngành của MỘT mã cho chỉ báo "Thời điểm và sự kiện". Hàm thuần, ghép từ ba bản đã có trong kho:
// phân ngành ICB, vùng giá ngành SZ-v1 và trọng số rổ chỉ số ngành. Không tính gì mới. MÔ TẢ: không đổi trạng thái hay lệnh nào.
/** Một mã chiếm từ 50% rổ thì "đà ngành" thật ra là đà của chính mã đó: không hiện. */
export const CONTEXT_RULES = Object.freeze({ maxWeight: 0.5, minMembers: 3, zones: 20 });

export function tickerSector({ ticker, icb, zonesDoc, history, rules = CONTEXT_RULES }) {
  const code = icb?.symbols?.[ticker]?.l2 ?? null;
  const base = { ticker, engine: zonesDoc?.engine ?? null, dataAsOf: zonesDoc?.dataAsOf ?? null, sector: null, state: null, since: null, sessions: null, zones: [], top: null, hidden: null };
  if (!code) return { ...base, hidden: "Mã chưa được xếp ngành" };
  const name = icb.levels?.[2]?.find((x) => x.code === code)?.name ?? code, sector = { code, name };
  const z = zonesDoc?.sectors?.[code];
  if (!z) return { ...base, sector, hidden: "Ngành chưa đủ mã có thanh khoản để đo đà" };
  const w = Object.entries(history?.sectors?.[code]?.rebalances?.at(-1)?.weights ?? {}).sort((a, b) => b[1] - a[1]), top = w[0] ? { ticker: w[0][0], weight: w[0][1] } : null;
  if (!top) return { ...base, sector, hidden: "Chưa có tỷ trọng rổ ngành nên chưa biết rổ có bị một mã chi phối không" };
  if (w.length < rules.minMembers) return { ...base, sector, top, hidden: `Rổ ngành chỉ có ${w.length} mã` };
  if (top.weight >= rules.maxWeight) return { ...base, sector, top, hidden: `${top.ticker} chiếm ${Math.round(top.weight * 100)}% rổ ngành, không đại diện cho ngành` };
  if (z.state === "missing") return { ...base, sector, top, hidden: "Phiên gần nhất thiếu dữ liệu ngành" };
  return { ...base, sector, top, state: z.state, since: z.since ?? null, sessions: z.sessions ?? null, zones: (z.zones ?? []).slice(-rules.zones).map(({ kind, from, to }) => ({ kind, from, to })) };
}
