// Elite 10 E1 (2026-10-17) — SỔ ĐĂNG KÝ TÍN HIỆU: chuẩn hoá đầu ra của mọi tab thành một hợp đồng chung theo mã × phiên.
//
// Mỗi tín hiệu có: id ổn định, tab nguồn, ý nghĩa, chiều (giá trị lớn = nghiêng TĂNG so với thị trường), bậc bằng chứng ban đầu
// (từ các kiểm định đặt trước đã có trong dự án) và ghi chú nguồn. Bậc chỉ là ĐIỂM XUẤT PHÁT: engine bằng chứng (E2) đo lại IC
// trên dữ liệu thật và thăng/giáng bậc theo tiêu chí đăng ký trước. Hàm ở đây là hàm THUẦN (không gọi mạng, không đọc KV) để
// kiểm thử được; việc gom nguồn nằm ở elitePanel.js.
//
// Quy ước giá trị: số thực hoặc null (không có dữ liệu cho mã đó — KHÔNG điền 0 giả). Tín hiệu trạng thái (bộ lọc) mã hoá thành
// thang thứ bậc nhỏ (VD −1…+3) và chỉ có giá trị với mã nằm trong danh sách quét của bộ lọc; mã được quét mà không đạt -> 0.

export const ELITE_PANEL_VERSION = "E1 (2026-10-17)";

/** Bậc bằng chứng: A đạt kiểm định đặt trước · B có lợi thế một phần / mẫu mỏng · C thăm dò / chưa kiểm định. */
export const SIGNAL_SPECS = [
  { id: "ws_sector_alpha", tab: "Kết nối thế giới", labelVi: "α ngắn hạn của ngành (WS-v1)", unit: "đcb/phiên", level: "sector", tier: "A",
    evidenceVi: "WS-v1 đăng ký trước: IC hạng ngành 0,0203, t 2,53, 942 phiên — CHỈ cho phiên VN kế tiếp lúc ATO; từ đóng cửa phiên đó trở đi ≈ 0 (khám phá 11/11/2026), WS-r2 H5/H6/H7 KHÔNG ĐẠT -> tiên nghiệm 0 trong Điểm Elite." },
  { id: "stealth20", tab: "Siêu quét AI", labelVi: "Stealth 20 (dòng tiền ẩn 20 phiên, z)", unit: "z", level: "stock", tier: "A",
    evidenceVi: "Sổ cái nghiên cứu: tỷ lệ đúng 51,9% vs nền 47,7% (T+3, n≈2.200, z cụm 2,05)." },
  { id: "stealth5", tab: "Siêu quét AI", labelVi: "Stealth 5 (dòng tiền ẩn 5 phiên, z)", unit: "z", level: "stock", tier: "A",
    evidenceVi: "Sổ cái nghiên cứu: 51,8% vs 47,8% (T+3), 54,9% vs 48,4% (T+10), z cụm 2,0–2,2." },
  // E2-v1 sửa đổi 27/11/2026 (chủ dự án): hạ B -> C — T3 FAIL tổng thể (lợi nhuận Top 20 sau phí âm), E2 đo IC kỳ hạn chính âm. Không còn trọng số Điểm Elite.
  { id: "top20_alpha", tab: "Lọc ngành", labelVi: "Điểm alpha M1 (Top 20)", unit: "điểm", level: "stock", tier: "C",
    evidenceVi: "T3 ngoài mẫu: IC hạng 0,037 [0,0015; 0,076]; lợi nhuận Top 20 sau phí âm (FAIL tổng thể). Hạ B → C ngày 27/11/2026 (sửa đổi E2-v1)." },
  { id: "sepa_s2", tab: "TA VN-Index", labelVi: "SEPA phá vỡ đạt chuẩn (S2)", unit: "cờ", level: "stock", tier: "B",
    evidenceVi: "SP3: OOS n 37, +3,66%/20 phiên nhưng trong mẫu âm." },
  { id: "net_intent", tab: "Siêu quét AI", labelVi: "Ý đồ dòng tiền IFE (tích luỹ − phân phối)", unit: "xác suất", level: "stock", tier: "C",
    evidenceVi: "Sổ cái: không có lợi thế (tỷ lệ đúng ≈ nền)." },
  { id: "ls_v1", tab: "Siêu quét AI", labelVi: "Điểm dẫn dắt LS-v1 (RS, động lượng riêng, đỉnh 52 tuần, chống chịu, xu hướng)", unit: "z", level: "stock", tier: "C",
    evidenceVi: "LS-r1 (11/11/2026): bằng chứng hồi cứu từ giá 2021–2026; vào Điểm Elite chỉ khi đạt bậc A/B và cổng H4." },
  { id: "smart_score", tab: "Siêu quét AI", labelVi: "Smart Score", unit: "0–100", level: "stock", tier: "C", evidenceVi: "Chưa có kiểm định đặt trước." },
  { id: "rs_rating", tab: "Siêu quét AI", labelVi: "Sức mạnh giá RS", unit: "0–100", level: "stock", tier: "C", evidenceVi: "Chưa có kiểm định đặt trước." },
  { id: "ta_score", tab: "Siêu quét AI", labelVi: "Điểm kỹ thuật", unit: "0–100", level: "stock", tier: "C", evidenceVi: "Chưa có kiểm định đặt trước." },
  { id: "fa_score", tab: "Siêu quét AI", labelVi: "Điểm cơ bản", unit: "0–100", level: "stock", tier: "C", evidenceVi: "Chưa có kiểm định đặt trước." },
  { id: "risk_adj_mom", tab: "Siêu quét AI", labelVi: "Động lượng điều chỉnh rủi ro", unit: "tỷ lệ", level: "stock", tier: "C", evidenceVi: "Chưa có kiểm định đặt trước." },
  { id: "foreign_net_buy", tab: "Siêu quét AI", labelVi: "Khối ngoại mua ròng", unit: "cờ", level: "stock", tier: "C", evidenceVi: "Chưa có kiểm định đặt trước." },
  { id: "mom5_atr", tab: "Siêu quét AI", labelVi: "Động lượng 5 phiên / ATR", unit: "z", level: "stock", tier: "C", evidenceVi: "Đặc trưng mô hình, chưa kiểm định riêng." },
  // E2-v1 sửa đổi 27/11/2026 (chủ dự án): KQKD thay "Khối lượng tương đối (log)" trong bảng bằng chứng. log_rvol vẫn có giá trị trong bảng E1
  // (Bộ lọc, Hồ sơ) và chuỗi IC hồi cứu vẫn được đo, lưu trong elite:ic — chỉ không còn trong bảng E2.
  { id: "kq_nowcast", tab: "Cơ bản", labelVi: "KQKD — tăng trưởng LNST cả năm ước tính (nowcast)", unit: "tỷ lệ", level: "stock", tier: "B",
    evidenceVi: "KQ-r1 (06/11/2026): IC ngoài mẫu 0,047, p 0,0005, 19 lứa — ĐẠT nhưng mẫu chọn theo mã hiện tại (thiên lệch sống sót, chờ KQ-r2). Bậc B theo quyết định chủ dự án 27/11/2026; E2 giáng khi IC âm có ý nghĩa." },
  { id: "sepa_state", tab: "TA VN-Index", labelVi: "Trạng thái SEPA", unit: "bậc", level: "stock", tier: "C", evidenceVi: "SP3: thứ bậc danh sách không đạt." },
  { id: "pattern_state", tab: "TA VN-Index", labelVi: "Mô hình giá Pring", unit: "bậc", level: "stock", tier: "C", evidenceVi: "P3: không nhóm nào đạt (PF OOS 0,41)." },
  { id: "convergence", tab: "TA VN-Index", labelVi: "Hợp lưu v2", unit: "bậc", level: "stock", tier: "C", evidenceVi: "H1–H4: EXPERIMENTAL." },
  { id: "base_breakout", tab: "TA VN-Index", labelVi: "Base Breakout v2", unit: "bậc", level: "stock", tier: "C", evidenceVi: "Sổ theo dõi chưa đủ mẫu." },
  { id: "rrg_quadrant", tab: "Lọc ngành", labelVi: "Góc phần tư RRG của ngành", unit: "bậc", level: "sector", tier: "C", evidenceVi: "L3: không đạt." },
  { id: "catalyst_impact", tab: "Chất xúc tác", labelVi: "Tác động chất xúc tác", unit: "điểm", level: "stock", tier: "C",
    evidenceVi: "X6: mẫu sạch dưới ngưỡng đăng ký; chiều tác động chưa kiểm chứng." },
  { id: "cotuc_decision", tab: "Cổ tức", labelVi: "Quyết định Cổ tức (thuận / theo dõi / tránh)", unit: "bậc", level: "stock", tier: "C",
    evidenceVi: "Có sổ theo dõi Brier/CUSUM; chưa có kiểm định đặt trước cho xếp hạng." },
];

// T7 (2026-10-21): Cấu trúc thị trường đa khung — bậc C (chỉ đo IC, không vào điểm Elite cho tới khi engine bằng chứng thăng bậc).
SIGNAL_SPECS.push(
  // E2-v1 sửa đổi 27/11/2026 (chủ dự án): CAN SLIM Cốc tay cầm thay "Giai đoạn Minervini khung Ngày" trong bảng bằng chứng. structure_stage
  // VẪN có giá trị trong bảng E1 vì là 1 trong 7 mô hình TA của quy tắc Elite HL (confluence.js) — không đổi Elite HL.
  { id: "camslim_cup", tab: "TA VN-Index", labelVi: "CAN SLIM Cốc tay cầm (2 = phá vỡ, 1 = sẵn sàng)", unit: "bậc", level: "stock", tier: "B",
    evidenceVi: "Bộ lọc CAN SLIM v2 (O'Neil): kiểm định của bộ lọc EXPERIMENTAL — ngoài mẫu từ 25/04/2026 chỉ 10 lệnh, KTC lợi suất −7,6% … −1,5%. Bậc B theo quyết định chủ dự án 27/11/2026; E2 giáng khi IC âm có ý nghĩa." },
  { id: "structure_score", tab: "TA VN-Index", labelVi: "Trend Template (7 điều kiện, MTF v3)", unit: "0–7", level: "stock", tier: "C", evidenceVi: "Từ 30/10/2026: số điều kiện Trend Template đạt (EMA21/50/100 + MA200, 52 tuần); trước đó bảng kiểm v2 0–8. Chưa có lợi thế kiểm định." },
  { id: "structure_verdict", tab: "TA VN-Index", labelVi: "Cấu trúc Dow khung Ngày (MTF v3)", unit: "bậc", level: "stock", tier: "C", evidenceVi: "Từ 30/10/2026: trạng thái Dow (đáy bảo vệ / đỉnh hồi, 3 tiêu chí gãy xu hướng) thay kết luận đa khung v2. MTF-v3 H2 không đạt; chỉ mô tả." },
);

export const SPEC_BY_ID = new Map(SIGNAL_SPECS.map((s) => [s.id, s]));

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const r4 = (v) => (v == null ? null : Math.round(v * 1e4) / 1e4);

const SEPA_STATUS = { BREAKOUT: 2, NEAR_PIVOT: 1, FORMING: 0.5, SQUAT: -0.5, FAILED: -1 };
const PATTERN_STATUS = { BREAKOUT: 1, CONFIRMED: 1, TARGET1: 0.5, PULLBACK: 0.5, FORMING: 0.25 };
const GRADE = { A: 3, B: 2, C: 1 };
const QUADRANT = { LEADING: 2, IMPROVING: 1, WEAKENING: -1, LAGGING: -2 };
const COTUC = { FAVORABLE: 1, WATCH: 0, AVOID: -1 };
// v2 (24/10/2026): B = tái tích lũy trong xu hướng tăng (trước đây "quá mua") -> xếp giữa UP và A.
// MTF v3 (30/10/2026): giai đoạn Minervini S1–S4 và trạng thái Dow khung Ngày (trường `s3` của structure-summary).
const STRUCT_STAGE = { S2: 2, S1: 0, S3: -1, S4: -2 };
const STRUCT_DOW = { UP: 2, UP_WEAK: 1, BROKEN_DOWN: 1, RANGE: 0, DOWN_WEAK: -1, BROKEN_UP: -1, DOWN: -2 };

/** Ngành ICB cụ thể nhất có trong tập `codes` cho một mã (l3 -> l2 -> l1). */
export function icbFor(symbolsMap, ticker, codes) {
  const m = symbolsMap?.[ticker];
  if (!m) return null;
  for (const k of ["l3", "l2", "l1"]) if (m[k] && codes.has(m[k])) return m[k];
  return null;
}

/**
 * Dựng các dòng của bảng tín hiệu (mã × tín hiệu) từ tài liệu các tab. Tất cả tham số đều có thể null (nguồn lỗi -> cột null +
 * ghi trong `missingSources`). Trả { rows, coverage, missingSources }.
 * @param {object} src
 * @param {{ items: any[], dataAsOf?: string } | null} src.scanner          KV scanner latest (Siêu quét)
 * @param {Map<string, any> | null} src.features                            mã -> features ngày gần nhất (market_flow_daily)
 * @param {{ top20: any[], others: any[] } | null} src.top20                KV alpha:top20
 * @param {Record<string, { results: any[] } | null>} src.strategies       KV strategies:<id>
 * @param {{ short: { rows: any[] } } | null} src.wsStrategy               /api/world-sectors/strategy
 * @param {{ sectors: any[] } | null} src.rrg                              KV sectors:rrg
 * @param {{ symbols: Record<string, {l1?: string, l2?: string, l3?: string}> } | null} src.taxonomy
 * @param {{ tickerImpacts?: Record<string, { direction: string, compositeScore: number }> } | null} src.catalyst
 * @param {{ states?: any[] } | null} src.cotuc                            Project A /api/cotuc/decision-states
 * @param {{ rows: any[] } | null} [src.structure]                          Gateway structure-summary (T4, job 15:47)
 */
export function buildSignalRows(src) {
  const missingSources = [];
  const items = src.scanner?.items ?? [];
  if (!src.scanner) missingSources.push("scanner");
  const itemBy = new Map(items.map((it) => [String(it.ticker).toUpperCase(), it]));
  const tickers = [...itemBy.keys()].sort();

  const top20 = new Map();
  if (src.top20) for (const r of [...(src.top20.top20 ?? []), ...(src.top20.others ?? [])]) top20.set(r.ticker, num(r.score));
  else missingSources.push("top20");

  const stratMap = (id, f) => {
    const doc = src.strategies?.[id];
    if (!doc) { missingSources.push(`strategies:${id}`); return null; }
    const m = new Map();
    for (const r of doc.results ?? []) m.set(String(r.ticker).toUpperCase(), f(r));
    return m;
  };
  const sepa = stratMap("sepa", (r) => SEPA_STATUS[r.status] ?? 0);
  const sepaS2 = src.strategies?.sepa ? new Map((src.strategies.sepa.results ?? []).map((r) => [String(r.ticker).toUpperCase(), r.list === "SẴN SÀNG MUA" && r.status === "BREAKOUT" ? 1 : 0])) : null;
  const patterns = stratMap("patterns", (r) => (PATTERN_STATUS[r.status] ?? 0) * (r.dir === "bear" ? -1 : 1));
  const convergence = stratMap("convergence", (r) => (GRADE[r.grade] ?? 1) * (r.side === "sell" ? -1 : 1));
  const breakout = stratMap("base-breakout", (r) => GRADE[r.grade] ?? 1);
  // E2-v1 sửa đổi 27/11/2026: CAN SLIM Cốc tay cầm — 2 = phá vỡ pivot (còn trong vùng mua), 1 = sẵn sàng (tay cầm hợp lệ, cách pivot ≤ 5%),
  // mã được quét mà không đạt mẫu hình -> 0.
  // CH1 (05/12/2026): đọc trạng thái v1 (doc.v1Signals) — engine cốc tay cầm v2 chưa qua CH-r1 nên không đổi đầu vào Elite.
  const csLevel = (s) => (s === "BREAKOUT" ? 2 : s === "SETUP" ? 1 : 0);
  const csDoc = src.strategies?.camslim;
  const camslim = csDoc?.v1Signals
    ? new Map(Object.entries(csDoc.v1Signals).map(([t, s]) => [t.toUpperCase(), csLevel(s)]))
    : stratMap("camslim", (r) => csLevel(r.status));

  const symbols = src.taxonomy?.symbols ?? null;
  if (!symbols) missingSources.push("taxonomy");
  const wsRows = src.wsStrategy?.short?.rows ?? null;
  if (!wsRows) missingSources.push("worldStrategy");
  const wsAlpha = new Map((wsRows ?? []).map((r) => [r.icb, num(r.alphaBps)]));
  const rrgSectors = src.rrg?.sectors ?? null;
  if (!rrgSectors) missingSources.push("rrg");
  const rrg = new Map((rrgSectors ?? []).map((s) => [s.code, QUADRANT[s.liveQuadrant ?? s.quadrant] ?? null]));

  const impacts = src.catalyst?.tickerImpacts ?? null;
  if (!impacts) missingSources.push("catalyst");
  const cotuc = new Map();
  if (src.cotuc?.states) {
    for (const s of src.cotuc.states) if (s?.ticker) cotuc.set(String(s.ticker).toUpperCase(), COTUC[s.decision?.level] ?? null);
  } else {
    missingSources.push("cotuc");
  }
  if (!src.features) missingSources.push("researchFeatures");
  // KQKD (Gateway, VNDirect): chỉ nhận quý có ngày công bố ≤ phiên của bảng (không nhìn trước khi dựng bù phiên cũ).
  const kqRows = src.kqkd?.rows ?? null;
  if (!kqRows) missingSources.push("kqkd");
  const kq = new Map((kqRows ?? []).filter((r) => r?.t && (!src.kqkdDate || !r.created || r.created <= src.kqkdDate)).map((r) => [String(r.t).toUpperCase(), num(r.nowcast?.growth ?? r.fyActual?.growth)])); // T-272: đủ 4 quý -> tăng trưởng thật (fyActual chỉ có khi cờ kqSeasonTurn bật)
  // LS-r1: điểm dẫn dắt của CÙNG phiên (giá ngày Gateway) — khác phiên thì để trống.
  const lsRows = src.leadership?.rows ?? null;
  if (!lsRows) missingSources.push("leadership");
  const structure = src.structure?.rows ? new Map(src.structure.rows.map((r) => [String(r.t).toUpperCase(), r])) : null;
  if (!structure) missingSources.push("structure");

  const rows = tickers.map((ticker) => {
    const it = itemBy.get(ticker) ?? {};
    const f = src.features?.get(ticker) ?? null;
    const wsIcb = symbols ? icbFor(symbols, ticker, new Set(wsAlpha.keys())) : null;
    const rrgIcb = symbols ? icbFor(symbols, ticker, new Set(rrg.keys())) : null;
    const imp = impacts?.[ticker];
    const values = {
      ws_sector_alpha: wsIcb ? wsAlpha.get(wsIcb) ?? null : null,
      stealth20: num(f?.stealth20),
      stealth5: num(f?.stealth5),
      top20_alpha: top20.get(ticker) ?? null,
      sepa_s2: sepaS2 ? sepaS2.get(ticker) ?? 0 : null,
      net_intent: num(f?.netIntent),
      ls_v1: lsRows ? num(lsRows[ticker]?.ls) : null,
      smart_score: num(it.smartScore),
      rs_rating: num(it.rsRating),
      ta_score: num(it.taScore),
      fa_score: num(it.faScore),
      risk_adj_mom: num(it.riskAdjustedMomentum),
      foreign_net_buy: typeof it.foreignNetBuyFlag === "boolean" ? (it.foreignNetBuyFlag ? 1 : 0) : null,
      mom5_atr: num(f?.mom5Atr),
      log_rvol: num(f?.logRvol),
      sepa_state: sepa ? sepa.get(ticker) ?? 0 : null,
      pattern_state: patterns ? patterns.get(ticker) ?? 0 : null,
      convergence: convergence ? convergence.get(ticker) ?? 0 : null,
      base_breakout: breakout ? breakout.get(ticker) ?? 0 : null,
      rrg_quadrant: rrgIcb ? rrg.get(rrgIcb) ?? null : null,
      catalyst_impact: impacts ? (imp && imp.direction !== "none" ? (imp.direction === "harm" ? -1 : 1) * (num(imp.compositeScore) ?? 0) : 0) : null,
      cotuc_decision: cotuc.size ? cotuc.get(ticker) ?? null : null,
      structure_stage: structure ? STRUCT_STAGE[structure.get(ticker)?.s3?.st] ?? null : null,
      structure_score: structure ? num(structure.get(ticker)?.s3?.tpl) : null,
      structure_verdict: structure ? STRUCT_DOW[structure.get(ticker)?.s3?.dow] ?? null : null,
      camslim_cup: camslim ? camslim.get(ticker) ?? 0 : null,
      kq_nowcast: kqRows ? kq.get(ticker) ?? null : null,
    };
    for (const k of Object.keys(values)) values[k] = r4(values[k]);
    return { ticker, icb: symbols?.[ticker] ?? null, sector: it.industry ?? it.sector ?? null, values };
  });

  const coverage = Object.fromEntries(SIGNAL_SPECS.map((s) => [s.id, rows.filter((r) => r.values[s.id] != null).length]));
  return { rows, coverage, missingSources: [...new Set(missingSources)] };
}
