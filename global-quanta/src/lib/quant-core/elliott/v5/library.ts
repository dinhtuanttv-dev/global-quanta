// Elliott Pro v5 · EV1 — thư viện cách đếm có vòng đời (Y-1, Y-2, Y-7).
//   Cách đếm của engine và của người dùng nằm chung một danh sách. Engine xếp hạng lại chỉ đổi `rank`; một cách đếm chỉ rời trạng
//   thái "đang chạy" khi giá PHÁ mức vô hiệu cứng thật (P3: 96% cách đếm kế tiếp đã có sẵn trong bộ 3 -> ổn định hiển thị).
import type { ElliottCandle } from "../elliottGet.js";
import { PATTERN_NAME } from "../patterns";
import { DEGREE_VI } from "../v4/panelModel";
import type { ScaleTree } from "../v4/scaleTree";
import { empiricalBands } from "./bands";
import { hardInvalidation, waveSpec } from "./rules";
import { degreeFn, isStructNode, lastTime, lenOf, positionPath, toStruct } from "./structure";
import type { CountStatus, StructNode, WaveCount } from "./types";
import { fmtPrice } from "../price";

export const LIBRARY_MAX = 20;
const day = (t: string | number) => String(t).slice(0, 10);
const arrow = (d: number) => (d > 0 ? "↑" : "↓");
const fmt = fmtPrice;

export function countTitle(s: StructNode): string {
  const name = s.pattern ? PATTERN_NAME[s.pattern] : s.kind === "motive" ? "Sóng đẩy" : "Sóng điều chỉnh";
  return `${name} ${arrow(s.children[0]?.dir ?? s.dir)} · ${DEGREE_VI[s.degree]}`;
}
/** Mã ổn định của cách đếm engine: bậc tuyệt đối + mô hình + ngày điểm đầu (không phụ thuộc chỉ số nến hay cửa sổ). */
export const engineCountId = (symbol: string, s: StructNode) => `${symbol}|eng|${s.degree}|${s.pattern ?? s.kind}|${s.start.time}`;

/** Bộ ≤ 3 cách đếm của engine từ cây ew-v4.2 (chung Tuần -> Ngày): cấu trúc bậc cao nhất + tối đa 2 phương án thay thế cùng bậc. */
export function engineCounts(t: ScaleTree | null, symbol: string): WaveCount[] {
  if (!t) return [];
  const deg = degreeFn(t.kMin);
  const top = t.position.filter((n) => n.level >= 1 && (n.kind === "motive" || n.kind === "corrective") && n.children.length);
  if (!top.length) return [];
  const root = top[0];
  const alts = t.alternates.filter((a) => a.level === root.level && (a.node.kind === "motive" || a.node.kind === "corrective") && a.node.children.length)
    .slice(0, 2).map((a) => a.node);
  const nodes = [root, ...alts];
  const asOf = day(t.asOf);
  const seen = new Set<string>();
  const out: WaveCount[] = [];
  nodes.forEach((n, k) => {
    const s = toStruct(n, deg);
    const id = engineCountId(symbol, s);
    if (seen.has(id)) return;
    seen.add(id);
    const c: WaveCount = { id, symbol, frame: "D", source: "engine", title: countTitle(s), rootDegree: s.degree, structure: s,
      createdAt: asOf, keptAt: asOf, status: "developing", rank: k + 1, pinned: false, hardInvalidation: null, projections: [] };
    c.hardInvalidation = hardInvalidation(c);
    out.push(c);
  });
  return out;
}

/** Sóng con cuối đang chạy dài bao nhiêu lần độ dài tham chiếu (đo tới cực trị của giá SAU điểm đầu sóng). */
export function runningRatio(s: StructNode, bars: ElliottCandle[]): { ratio: number; kind: string; p90: number; token: string } | null {
  const k = s.children.length;
  if (k < 2) return null;
  const spec = waveSpec(s, k, true);
  if (!spec?.kind || !(spec.refLen > 0)) return null;
  const b = empiricalBands(spec.kind);
  if (!b) return null;
  let ext = s.children[k - 1].end.price;
  for (const x of bars) if (day(x.time) > spec.from.time) ext = spec.dir > 0 ? Math.max(ext, x.high) : Math.min(ext, x.low);
  const ratio = lenOf(spec.from, { time: "", price: ext }) / spec.refLen;
  return { ratio, kind: spec.kind, p90: b.p90, token: spec.token };
}

const FULL = (s: StructNode) => (s.kind === "motive" ? s.children.length === 5 : s.pattern === "TR" || s.pattern === "RTR" || s.pattern === "ETR" ? s.children.length === 5 : s.children.length >= 3);

/**
 * Trạng thái vòng đời (04 §4): invalidated (giá phá vô hiệu cứng SAU pivot cuối của cấu trúc) > finished (đủ sóng, đã xong)
 * > stretched (sóng đang chạy vượt p90 dải VN cùng loại) > developing. "archived" giữ nguyên.
 */
export function countStatus(c: WaveCount, bars: ElliottCandle[]): { status: CountStatus; reason?: string } {
  if (c.status === "archived") return { status: "archived", reason: c.statusReason };
  // Đã đủ sóng và đã xong: mốc vô hiệu không còn ý nghĩa (cấu trúc đã kết thúc) -> "đã xong", không xét vô hiệu nữa.
  if (c.structure.complete && FULL(c.structure)) return { status: "finished", reason: "Cấu trúc đã đủ sóng" };
  const hl = c.hardInvalidation, after = lastTime(c.structure);
  if (hl) for (const x of bars) {
    if (day(x.time) <= after) continue;
    const at = hl.side === "below" ? x.low : x.high, broke = (hl.side === "below" ? at < hl.price : at > hl.price) || (hl.touch === true && at === hl.price);
    if (broke) return { status: "invalidated", reason: `${day(x.time)}: giá ${hl.side === "below" ? "thủng" : "vượt"} ${fmt(hl.price)} (${hl.text})` };
  }
  for (const n of positionPath(c.structure)) {
    if (!isStructNode(n)) continue;
    const r = runningRatio(n, bars);
    if (r && r.ratio > r.p90) {
      return { status: "stretched", reason: `${DEGREE_VI[n.degree]}: sóng ${r.token} dài ${r.ratio.toFixed(2).replace(".", ",")}× (p90 VN ${r.p90.toFixed(2).replace(".", ",")}×, ${r.kind})` };
    }
  }
  return { status: "developing" };
}

/**
 * Gộp bộ cách đếm mới của engine vào thư viện cũ. Cách đếm đã có: cập nhật cấu trúc / hạng / keptAt, GIỮ ghim + phương án chiếu +
 * createdAt. Cách đếm engine không còn trong bộ mới: rank = null, giữ nguyên cấu trúc. Cách đếm người dùng: chỉ tính lại trạng thái.
 * Quá LIBRARY_MAX: bỏ cách đếm engine cũ nhất không ghim, ưu tiên bỏ cái đã vô hiệu.
 */
export function syncLibrary(prev: WaveCount[], fresh: WaveCount[], bars: ElliottCandle[], asOf: string): WaveCount[] {
  const byId = new Map(prev.map((c) => [c.id, { ...c }]));
  const freshIds = new Set(fresh.map((c) => c.id));
  for (const c of byId.values()) if (c.source === "engine" && !freshIds.has(c.id)) c.rank = null;
  for (const f of fresh) {
    const old = byId.get(f.id);
    byId.set(f.id, old ? { ...old, structure: f.structure, title: f.title, rank: f.rank, keptAt: asOf, hardInvalidation: f.hardInvalidation,
      status: old.status === "archived" ? "archived" : "developing" } : { ...f, keptAt: asOf });
  }
  let all = [...byId.values()].map((c) => { const s = countStatus(c, bars); return { ...c, status: s.status, statusReason: s.reason }; });
  if (all.length > LIBRARY_MAX) {
    const drop = all.filter((c) => !c.pinned && c.source === "engine" && c.rank == null)
      .sort((a, b) => Number(b.status === "invalidated") - Number(a.status === "invalidated") || a.keptAt.localeCompare(b.keptAt));
    const kill = new Set(drop.slice(0, all.length - LIBRARY_MAX).map((c) => c.id));
    all = all.filter((c) => !kill.has(c.id));
  }
  const ord = (c: WaveCount) => (c.status === "invalidated" || c.status === "archived" ? 2 : 0) + (c.pinned ? -1 : 0);
  return all.sort((a, b) => ord(a) - ord(b) || (a.rank ?? 99) - (b.rank ?? 99) || b.keptAt.localeCompare(a.keptAt));
}

/** Cách đếm còn "đang chạy" (câu chuyện hiện tại): đang phát triển hoặc kéo giãn. Đã xong / vô hiệu / lưu trữ là lịch sử. */
export const isLiveCount = (c: WaveCount) => c.status === "developing" || c.status === "stretched";

/**
 * Cách đếm đang theo dõi: ghim còn chạy > hạng 1 còn chạy > bất kỳ cái nào còn chạy > hạng 1 của engine (VD vừa xong, chờ cấu trúc
 * mới). Cách đếm ghim đã xong / vô hiệu KHÔNG giữ vai "đang theo dõi" (lỗi đã gặp khi kiểm ngược: cấu trúc 2009→2018 vẫn là
 * câu chuyện chính tới 2024).
 */
export function activeCount(lib: WaveCount[]): WaveCount | null {
  return lib.find((c) => c.pinned && isLiveCount(c)) ?? lib.find((c) => c.rank === 1 && isLiveCount(c)) ?? lib.find(isLiveCount)
    ?? lib.find((c) => c.rank === 1 && c.status !== "invalidated" && c.status !== "archived") ?? null;
}
