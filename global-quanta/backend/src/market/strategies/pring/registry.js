// T-047 L4 / T-051: registry challenger Pring — khoá bằng băm (PRING_REG_HASH, test giữ). Sửa luật -> id mới, suất mới.
//   Chỉ chấm sự kiện của sổ PRL-v1 có tDetect > registeredAt. Điểm = hạng r20 của sự kiện so với 10 giả dược (eprocess.rankScore).
//   Trạng thái REGISTERED -> SHADOW (merge registry) -> CANDIDATE (tự động, chỉ nhãn nội bộ) -> CHAMPION (câu cho phép đích danh
//   "thăng hạng PRING-Cx" của người dùng) -> DEMOTED (e-detector ≥ 120, tự động về "Mô tả, chưa kiểm định").
//   Luật tiến (docs/pring/t050/prereg-BT-BR.md mục 6): 3 giải pháp T-046 ở suất 1–3 của e-LOND; BT-1/BT-2/BR-1 KHÔNG ĐẠT (T-050)
//   nên không được cấp suất 4–6.
import { createHash } from "node:crypto";
import { challengerState, monthlyBlocks, rankScore } from "./eprocess.js";

export const HNX_HOSE_WINDOW = Object.freeze({ from: "2026-12-22", to: "2027-01-15" });

export const PRING_REGISTRY = Object.freeze([
  Object.freeze({
    id: "PRING-C1", slot: 1, source: "T-046 giải pháp 1 (docs/pring/nang-cap-pring.md)", registeredAt: "2026-12-21",
    rule: "Tín hiệu mua CONFIRMED khi VN-Index trên EMA21 (marketContextM) và RS Rating SEPA ≥ 70 tại tDetect",
    select: Object.freeze({ kind: "CONFIRMED", dir: "bull", marketUp: true, rsMin: 70 }), side: "long", horizon: 20, scorable: true,
  }),
  Object.freeze({
    id: "PRING-C2", slot: 2, source: "T-046 giải pháp 2 (vào lại khi kiểm tra đường phá vỡ)", registeredAt: "2026-12-21",
    rule: "Theo dõi 10 phiên sau CONFIRMED, vào lệnh LO khi giá kiểm tra rồi đóng cửa lấy lại đường phá vỡ",
    select: Object.freeze({ kind: "CONFIRMED", dir: "bull" }), side: "long", horizon: 20, scorable: false,
    note: "Chưa chấm: cần mô phỏng lệnh LO reclaim trên sổ (PRL L2b). Sổ đã lưu hình học đóng băng nên tính lại được sau.",
  }),
  Object.freeze({
    id: "PRING-C3", slot: 3, source: "T-046 giải pháp 3 (bẫy giảm: mô hình giảm đã xác nhận rồi thất bại)", registeredAt: "2026-12-21",
    rule: "Mô hình giảm đã CONFIRMED rồi FAILED vì quay lại ≥ 50% thân -> mua",
    select: Object.freeze({ kind: "FAILED", dir: "bear", afterConfirm: true, reason: "Quay lại ≥ 50% thân" }), side: "long", horizon: 20, scorable: true,
  }),
]);

/** Băm khoá registry — đổi bất kỳ chữ nào của luật thì test PRING_REG_HASH đỏ. */
export const registryHash = (reg = PRING_REGISTRY) => createHash("sha256").update(JSON.stringify(reg)).digest("hex");
export const PRING_REG_HASH = "3cd679961e187daade6e7ee0109dd4056c530fa9b40d2696c813bb7b42e2064f"; // khoá 18/12/2026 (T-051)

/** Sự kiện có thuộc challenger không (chỉ dùng thông tin tại tDetect). */
export function matches(ch, e) {
  const s = ch.select;
  if (e.tDetect <= ch.registeredAt) return false;
  if (s.kind && e.kind !== s.kind) return false;
  if (s.dir && e.dir !== s.dir) return false;
  if (s.marketUp != null && e.features?.marketUp !== s.marketUp) return false;
  if (s.rsMin != null && !(e.features?.rs >= s.rsMin)) return false;
  if (s.afterConfirm != null && e.afterConfirm !== s.afterConfirm) return false;
  if (s.reason && !String(e.failReason ?? "").startsWith(s.reason)) return false;
  return true;
}

/**
 * Trạng thái mọi challenger từ các cặp (tài liệu sổ ngày, kết quả ngày).
 * @param pairs [{ ev: pring:ev:<d>, out: pring:out:<d> }]
 */
export function evaluateRegistry(pairs, reg = PRING_REGISTRY) {
  return reg.map((ch) => {
    const rows = [];
    let inWindow = 0;
    for (const { ev, out } of pairs) {
      const byId = new Map((out?.events ?? []).map((o) => [o.id, o]));
      for (const e of ev?.events ?? []) {
        if (!matches(ch, e)) continue;
        const o = byId.get(`${e.symbol}|${e.key}|${e.kind}`);
        const v = o?.r?.[ch.horizon];
        const ps = Object.values(o?.placebo ?? {}).map((r) => r?.[ch.horizon]);
        const sc = rankScore(ch.side === "short" ? -v : v, ch.side === "short" ? ps.map((p) => -p) : ps);
        if (sc == null) continue;
        rows.push({ date: e.tDetect, score: sc });
        if (e.tDetect >= HNX_HOSE_WINDOW.from && e.tDetect <= HNX_HOSE_WINDOW.to) inWindow++;
      }
    }
    const base = { id: ch.id, slot: ch.slot, rule: ch.rule, source: ch.source, registeredAt: ch.registeredAt, scorable: ch.scorable, note: ch.note ?? null };
    if (!ch.scorable) return { ...base, state: "REGISTERED", events: 0 };
    const st = challengerState(monthlyBlocks(rows), ch.slot);
    const onlyWindow = rows.length > 0 && inWindow === rows.length;
    const state = st.state === "CANDIDATE" && onlyWindow ? "SHADOW" : rows.length ? st.state : "SHADOW";
    return { ...base, ...st, state, events: rows.length, hnxHoseWindowShare: rows.length ? inWindow / rows.length : null,
      pendingGates: ["PF danh mục ≥ 1,1 (chưa tính trên sổ tiến)"] };
  });
}
