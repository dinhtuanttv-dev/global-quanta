// Pring Insight PI-1: đồng thuận giữa các bộ lọc của tab Kỹ thuật cho một mã. Hàm thuần, đầu vào là models của Smart Note.
// Các bộ lọc dùng CHUNG dữ liệu giá, pivot và khối lượng nên KHÔNG độc lập. Vì vậy điểm được tính theo NHÓM PHỤ THUỘC: nguồn cùng
// một bộ nhận diện hoặc cùng một ý tưởng chỉ tính một phiếu. Ví dụ:
//   • CAN SLIM và Cốc tay cầm của Pring (họ cup) cùng là mô hình cốc;
//   • IHS và vai-đầu-vai ngược của Pring (họ hs) cùng là mô hình vai-đầu-vai;
//   • SEPA và Base Breakout cùng là nền trong xu hướng tăng.
// Kết quả là MÔ TẢ, chưa kiểm định: không có bằng chứng rằng nhiều nhóm đồng thuận thì lợi suất cao hơn
// (T-047: hợp lưu ≥ 2 engine +0,14%, KTC chứa 0).

export const CONSENSUS_ENGINE = "pring-consensus/PI-1";
export const CONSENSUS_LABEL = "Mô tả, chưa kiểm định";

/** Trạng thái coi là "không còn hiệu lực": không tính phiếu. */
const INACTIVE = /FAIL|EXPIRED|INVALID|TARGET/i;

/** Nhóm phụ thuộc của một mô hình Smart Note. */
export function dependencyGroup(m) {
  if (m.source === "camslim") return "cup";
  if (m.source === "ihs") return "hs";
  if (m.source === "sepa" || m.source === "base-breakout") return "trend-base";
  if (m.source === "convergence") return "confluence";
  if (m.source === "patterns") {
    const fam = String(m.family ?? "").toLowerCase();
    if (/cup|round|cốc|tròn/.test(fam)) return "cup";
    if (/hs|vai/.test(fam)) return "hs";
    return "pring";
  }
  return m.source ?? "other";
}

export const GROUP_LABEL = Object.freeze({
  cup: "Mô hình cốc", hs: "Vai đầu vai", "trend-base": "Nền trong xu hướng", confluence: "Hợp lưu Wyckoff", pring: "Mô hình Pring",
});

/**
 * @param models mảng NoteModel (buildPatternNotes().models): cần source, sourceLabel, dir, status, timeframe, family?, title.
 * @returns { bull, bear, net, groups[], label } — bull / bear = số NHÓM độc lập đang cùng hướng; votes = số nguồn thô.
 */
export function filterConsensus(models = []) {
  const groups = new Map();
  for (const m of models) {
    if (!m || (m.dir !== "bull" && m.dir !== "bear")) continue;
    if (m.status && INACTIVE.test(String(m.status))) continue;
    const g = dependencyGroup(m);
    const x = groups.get(g) ?? { group: g, label: GROUP_LABEL[g] ?? g, bull: 0, bear: 0, sources: new Set(), items: [] };
    x[m.dir]++;
    x.sources.add(m.sourceLabel ?? m.source);
    x.items.push({ source: m.source, title: m.title, dir: m.dir, timeframe: m.timeframe, status: m.statusLabel ?? m.status });
    groups.set(g, x);
  }
  const list = [...groups.values()].map((x) => ({
    group: x.group, label: x.label, dir: x.bull && x.bear ? "mixed" : x.bull ? "bull" : "bear",
    votes: x.bull + x.bear, sources: [...x.sources], items: x.items.slice(0, 4),
  }));
  const bull = list.filter((g) => g.dir === "bull").length, bear = list.filter((g) => g.dir === "bear").length;
  const votes = list.reduce((s, g) => s + g.votes, 0);
  return {
    engine: CONSENSUS_ENGINE, label: CONSENSUS_LABEL,
    bull, bear, mixed: list.filter((g) => g.dir === "mixed").length, net: bull - bear, votes, groups: list,
    note: "Đếm theo nhóm phụ thuộc: các nguồn chung bộ nhận diện chỉ tính một phiếu. Hợp lưu ≥ 2 engine chưa cho thấy lợi thế (T-047).",
  };
}
