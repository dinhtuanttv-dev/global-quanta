// Nhóm cổ phiếu NG-v1 (17/12/2026, docs/nhom-co-phieu) — định nghĩa CỐ ĐỊNH theo prereg NG-r1. Không tinh chỉnh; đổi luật = NG-r2 mới.
import { createHash } from "node:crypto";

export const GROUPS_ENGINE = "groups-ng-1.0.0";
export const GROUPS_KV = "groups:latest";
export const GROUPS_LEDGER_KV = "groups:ledger";
export const GROUPS_INDEX_ARCHIVE_KV = "groups:index-archive";
export const EVIDENCE_LABEL = "Mô tả, chưa kiểm định";

export const NG = Object.freeze({
  windowSessions: 330,          // số phiên market_daily đọc (kho chỉ có từ 09/2025)
  pennyBelow: 10_000,           // giá danh nghĩa (đồng)
  capRanks: Object.freeze([30, 100, 300]), // Lớn 1–30, Vừa 31–100, Nhỏ 101–300, Siêu nhỏ > 300
  liqBandsBn: Object.freeze([50, 10, 5, 1]), // ≥50 / 10–50 / 5–10 / 1–5 / <1 tỷ (trung vị 20 phiên)
  nearRoomPct: 0.02,            // room / số cổ phiếu < 2 %
  tradable: Object.freeze({ med20Bn: 5, tradedOf20: 15, minHistory: 60 }),
  minMembers: 5,
  maxAbsDailyRet: 0.5,          // |r| > 50 % = lỗi dữ liệu, bỏ phiên đó khỏi chỉ số nhóm
  flowSpike: 1.5,               // FlowBreadth: GTGD > 1,5 × trung vị 20 phiên và giá tăng
  exitBn: 10, participation: 0.2,
  week52: 250,
  horizons: Object.freeze([5, 20, 65, 130]),
});

/** Luật room (sửa 17/12 sau dữ liệu thật; ngoài băm prereg vì họ room không vào sổ): SSI trả foreignRoom = 0 cho mã không có số liệu ->
 *  chỉ tính "hết room" khi có giao dịch khối ngoại (mua − bán ≠ 0) trong `activitySessions` phiên gần nhất. */
export const ROOM_RULE = Object.freeze({ activitySessions: 60 });

/** Sáu giả thuyết prereg NG-r1 (nTrials = 6). */
export const HYPOTHESES = Object.freeze([
  Object.freeze({ id: "H1", name: "Quán tính nhóm", rule: "RS t−130→t−5, chọn 3 nhóm cao nhất", h: 20 }),
  Object.freeze({ id: "H2", name: "Đảo chiều ngắn", rule: "Lợi suất 5 phiên, chọn 3 nhóm thấp nhất", h: 5 }),
  Object.freeze({ id: "H3", name: "Lực đẩy độ rộng", rule: "% trên MA50 từ < 40 % (t−10..t−1) lên ≥ 60 %", h: 20 }),
  Object.freeze({ id: "H4", name: "Xoay vòng quy mô", rule: "dấu(RS20 Nhỏ − RS20 Lớn) → chọn Nhỏ hoặc Lớn", h: 20 }),
  Object.freeze({ id: "H5", name: "Cụm trần", rule: "Tỷ lệ chạm trần ≥ 5 % và ≥ 2 × trung vị 60 phiên", h: 5 }),
  Object.freeze({ id: "H6", name: "Độ rộng dòng tiền", rule: "FlowBreadth, chọn 3 nhóm cao nhất", h: 5 }),
]);
export const PREREG = Object.freeze({
  id: "NG-r1", registered: "2026-12-17", nTrials: 6, tMin: 2.0, dsrProb: 0.95, holmAlpha: 0.05,
  earliest: Object.freeze({ 5: "2027-09-30", 20: "2027-12-31" }), minWindows: Object.freeze({ 5: 30, 20: 12 }),
});
export const NG_PREREG_HASH = createHash("sha256").update(JSON.stringify({ NG, HYPOTHESES, PREREG })).digest("hex").slice(0, 16);

export const FAMILIES = Object.freeze([
  Object.freeze({ id: "index", label: "Rổ chỉ số" }),
  Object.freeze({ id: "cap", label: "Quy mô (ước tính)" }),
  Object.freeze({ id: "price", label: "Giá" }),
  Object.freeze({ id: "liquidity", label: "Thanh khoản" }),
  Object.freeze({ id: "exchange", label: "Sàn" }),
  Object.freeze({ id: "leader", label: "Nhóm dẫn dắt" }),
  Object.freeze({ id: "room", label: "Room ngoại" }),
]);
/** Họ vào sổ giả thuyết (room quá ít nhóm / ít mã). */
export const LEDGER_FAMILIES = new Set(["index", "cap", "price", "liquidity", "exchange", "leader"]);

export const GROUPS = Object.freeze([
  { id: "VN30", family: "index", label: "VN30" },
  { id: "VNMIDCAP", family: "index", label: "VNMidCap" },
  { id: "VNSMALLCAP", family: "index", label: "VNSmallCap" },
  { id: "CAP_LON", family: "cap", label: "Vốn hoá lớn (1–30)" },
  { id: "CAP_VUA", family: "cap", label: "Vốn hoá vừa (31–100)" },
  { id: "CAP_NHO", family: "cap", label: "Vốn hoá nhỏ (101–300)" },
  { id: "CAP_SIEUNHO", family: "cap", label: "Siêu nhỏ (> 300)" },
  { id: "PENNY", family: "price", label: "Penny (< 10.000 đ)" },
  { id: "LIQ_50", family: "liquidity", label: "GTGD ≥ 50 tỷ" },
  { id: "LIQ_10", family: "liquidity", label: "GTGD 10–50 tỷ" },
  { id: "LIQ_5", family: "liquidity", label: "GTGD 5–10 tỷ" },
  { id: "LIQ_1", family: "liquidity", label: "GTGD 1–5 tỷ" },
  { id: "LIQ_0", family: "liquidity", label: "GTGD < 1 tỷ" },
  { id: "EX_HOSE", family: "exchange", label: "HOSE" },
  { id: "EX_HNX", family: "exchange", label: "HNX" },
  { id: "EX_UPCOM", family: "exchange", label: "UPCoM" },
  { id: "EX_GOC_HNX", family: "exchange", label: "Gốc HNX (đã sang HOSE)" },
  { id: "BANKS", family: "leader", label: "Ngân hàng (nhóm vua)" },
  { id: "ROOM_HET", family: "room", label: "Hết room ngoại" },
  { id: "ROOM_GAN_HET", family: "room", label: "Gần hết room (< 2 %)" },
].map((g) => Object.freeze(g)));

/** Mã sàn nén trong panel. */
export const EXCHANGE_CODE = Object.freeze({ HOSE: 1, HNX: 2, UPCOM: 3 });
export const EXCHANGE_NAME = Object.freeze(["", "HOSE", "HNX", "UPCOM"]);
/** Mã thử khi lấy thành phần rổ (SSI dùng tên ngắn cho MidCap / SmallCap). */
export const INDEX_CODES = Object.freeze({ VN30: ["VN30"], VNMIDCAP: ["VNMID", "VNMIDCAP"], VNSMALLCAP: ["VNSML", "VNSMALLCAP"] });
