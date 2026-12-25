// T-235 Bản tin tổng hợp — TẦNG 1: ba nhóm ĐÃ ĐO (docs/ta-brief-t235/bt/measure.mjs, README §5 + §7). Hàm thuần, không I/O.
// Luật phải KHỚP phép đo (chốt trước khi chạy, không chỉnh theo kết quả):
//   Cấu trúc  = context3At(analyze3(D), t).D.stage: S2 → lên, S4 → xuống, S1 / S3 → trung tính, NA → thiếu dữ liệu.
//   Pha Wyckoff = wyckoffProScreen(D).D: status ≠ failed và side long → lên, short → xuống; không cấu trúc / null / failed → trung tính.
//   Giá–KL    = close vs EMA50 ngày (MTF v3) và KL TB20 / TB60 ≥ 1: trên → lên, dưới → xuống; còn lại trung tính.
// Chỉ dùng NẾN NGÀY ĐÃ ĐÓNG (nơi gọi bỏ nến đang hình thành). Không điểm tổng, không nhãn "thuận tăng": chỉ đếm hướng.
// Đo 2018–2021: trung vị T+20 âm ở mọi tổ hợp, gộp nhóm không hơn một nhóm → "Mô tả, chưa kiểm định".
import type { Bar } from "../../quant-core/math";
import { analyze3, context3At, type Analysis3 } from "../../quant-core/mtf3/frame";
import type { DowState, Stage4 } from "../../quant-core/mtf3/structure";
import { wyckoffProScreen, type WyScreen } from "../../quant-core/wyckoffPro/screen";
import { vnDate } from "./wording";

export type Dir = "up" | "down" | "neutral" | "none";
export type GroupId = "structure" | "wyckoff" | "pricevol";
export interface GroupVerdict {
  id: GroupId; name: string; dir: Dir;
  /** Một dòng trạng thái (đã dịch, không viết tắt). */
  text: string;
  /** Tuổi trạng thái: "giữ 18 phiên" / "mới đổi (1 phiên)" / "cấu trúc từ 02/10/2026"; null khi không có. */
  age: string | null;
}
export interface Tier1 {
  asOf: string | null; bars: number;
  /** Giai đoạn khung D cục bộ (để so với Gateway ở PR 3); null khi thiếu nến. */
  dStage: Stage4 | null;
  /** Giá đóng nến D đã đóng cuối. */
  close: number | null;
  /** T-236 (L14): số điều kiện Trend Template đạt (0–7) ở nến cuối — chỉ để mô tả giai đoạn 1, không đổi luật. */
  templateScore: number | null;
  groups: GroupVerdict[];
  up: number; down: number; neutral: number; coverage: number;
  /** Dòng phụ khung Ngày (Dow D / W / tháng). */
  dowLine: string | null;
  /** Dòng phụ Wyckoff khung Tuần — CHƯA ĐO, không tính vào tầng 1. */
  wyWeekLine: string | null;
}

export const MIN_BARS = 60;
const STAGE_VI: Record<Stage4, string> = { S1: "giai đoạn 1 (Weinstein · nền)", S2: "giai đoạn 2 (Weinstein · tăng)", S3: "giai đoạn 3 (Weinstein · đỉnh)", S4: "giai đoạn 4 (Weinstein · giảm)", NA: "chưa đủ nến" };
const KIND_VI: Record<string, string> = { accumulation: "tích luỹ", "re-accumulation": "tái tích luỹ", distribution: "phân phối", "re-distribution": "tái phân phối", undetermined: "chưa rõ" };
/**
 * Chỉ UP / DOWN (đỉnh–đáy cùng chiều) có mũi tên. T-236 (L19): trạng thái chuyển tiếp ghi chữ ngắn thay vì ● chung
 * (trước đây "tăng suy yếu", "đã gãy", "đi ngang" đều là ●). Không tô hướng cho trạng thái chuyển tiếp.
 */
const DOW_SHORT: Record<DowState, string> = { UP: "▲", DOWN: "▼", UP_WEAK: "tăng yếu", BROKEN_UP: "tăng đã gãy", DOWN_WEAK: "giảm yếu", BROKEN_DOWN: "giảm đã gãy", RANGE: "đi ngang" };
export const DOW_ARROW = (s: DowState | undefined) => (!s ? "—" : DOW_SHORT[s] ?? "—");

export const stageDir = (s: Stage4): Dir => (s === "S2" ? "up" : s === "S4" ? "down" : s === "NA" ? "none" : "neutral");
export function wyDir(scr: WyScreen | null): Dir {
  const f = scr?.D;
  if (!f || f.status === "failed") return "neutral";
  return f.side === "long" ? "up" : f.side === "short" ? "down" : "neutral";
}

/** Trạng thái Giá–KL tại nến t (1 lên, −1 xuống, 0 trung tính, null thiếu dữ liệu) — đúng luật phép đo. */
export function priceVolAt(a: Analysis3, cs: number[], t: number): -1 | 0 | 1 | null {
  const e50 = a.D.r.ema50[t], c = a.D.r.bars[t]?.close;
  if (t + 1 < 60 || !Number.isFinite(e50) || !Number.isFinite(c)) return null;
  const avg = (k: number) => (cs[t + 1] - cs[t + 1 - k]) / k;
  const vr = avg(20) / avg(60);
  if (!Number.isFinite(vr)) return null;
  return vr >= 1 && c > e50 ? 1 : vr >= 1 && c < e50 ? -1 : 0;
}

const ageText = (n: number) => (n <= 1 ? "mới đổi (1 phiên)" : `giữ ${n} phiên`);

/** Tầng 1 trên chuỗi NẾN NGÀY ĐÃ ĐÓNG. `wy` truyền sẵn khi nơi gọi đã tính (khung D), không thì tính tại đây. */
export function computeTier1(closed: readonly Bar[], wy?: WyScreen | null): Tier1 {
  const asOf = closed.length ? closed[closed.length - 1].date.slice(0, 10) : null;
  const empty = (name: string, id: GroupId): GroupVerdict => ({ id, name, dir: "none", text: "chưa đủ nến", age: null });
  if (closed.length < MIN_BARS) {
    return { asOf, bars: closed.length, dStage: null, close: closed.length ? closed[closed.length - 1].close : null, templateScore: null, groups: [empty("Cấu trúc", "structure"), empty("Pha Wyckoff", "wyckoff"), empty("Giá–KL", "pricevol")], up: 0, down: 0, neutral: 0, coverage: 0, dowLine: null, wyWeekLine: null };
  }
  const bars = closed as Bar[];
  const a = analyze3(bars), t = bars.length - 1, ctx = context3At(a, t);
  const st = ctx.D.stage;
  // T-236 (L14): giai đoạn 1 là "phần còn lại" (chưa vào 2/3/4) — ghi rõ, kèm số điều kiện Trend Template đã đạt.
  const stText = st === "S1" ? `${STAGE_VI.S1} · chưa vào giai đoạn 2/3/4 (Trend Template ${ctx.D.templateScore}/7)` : STAGE_VI[st];
  const structure: GroupVerdict = { id: "structure", name: "Cấu trúc", dir: stageDir(st), text: stText, age: st === "NA" ? null : ageText(ctx.D.stageAge) };

  const scr = wy === undefined ? wyckoffProScreen(bars) : wy;
  const f = scr?.D ?? null;
  const wyckoff: GroupVerdict = {
    id: "wyckoff", name: "Pha Wyckoff", dir: wyDir(scr),
    text: !f ? "chưa có cấu trúc" : f.status === "failed" ? `${KIND_VI[f.kind] ?? f.kind} đã thất bại` : `${KIND_VI[f.kind] ?? f.kind} · Phase ${f.phase}${f.status === "done" ? " (đã kết thúc)" : ""}`,
    age: f ? `cấu trúc từ ${vnDate(f.start)}` : null,
  };

  const cs = [0]; for (const b of bars) cs.push(cs[cs.length - 1] + (Number(b.volume) || 0));
  const pv = priceVolAt(a, cs, t);
  let run = 0;
  if (pv !== null) for (let j = t; j >= 0 && priceVolAt(a, cs, j) === pv; j--) run++;
  const c = bars[t].close, e50 = a.D.r.ema50[t];
  const side = Number.isFinite(e50) ? (c > e50 ? "trên EMA50" : c < e50 ? "dưới EMA50" : "tại EMA50") : "EMA50 chưa đủ nến";
  const avg = (k: number) => (cs[t + 1] - cs[t + 1 - k]) / k;
  const volTxt = avg(20) / avg(60) >= 1 ? "KL 20 phiên ≥ TB 60 phiên" : "KL 20 phiên < TB 60 phiên";
  const pricevol: GroupVerdict = { id: "pricevol", name: "Giá–KL", dir: pv === null ? "none" : pv > 0 ? "up" : pv < 0 ? "down" : "neutral", text: pv === null ? "chưa đủ nến" : `${side} · ${volTxt}`, age: pv === null ? null : ageText(run) };

  const groups = [structure, wyckoff, pricevol];
  // T-236 (L13): chuỗi cục bộ 750 nến D chỉ có ~37 nến tháng (< 60) → không ghi khung tháng ở đây; khung tháng chỉ hiện từ Gateway.
  const dowLine = `Dow D ${DOW_ARROW(ctx.D.dow)} · W ${ctx.W.date ? DOW_ARROW(ctx.W.dow) : "—"}`;
  const wyWeekLine = scr && scr.W ? `Tuần (chưa đo): ${scr.dw === "opposite" ? "ngược chiều ngày" : scr.dw === "same" ? "cùng chiều ngày" : KIND_VI[scr.W.kind] ?? scr.W.kind}` : null;
  return {
    asOf, bars: bars.length, dStage: st, close: bars[t].close, templateScore: ctx.D.templateScore, groups,
    up: groups.filter((g) => g.dir === "up").length, down: groups.filter((g) => g.dir === "down").length,
    neutral: groups.filter((g) => g.dir === "neutral").length, coverage: groups.filter((g) => g.dir !== "none").length,
    dowLine, wyWeekLine,
  };
}

const ARROW_OF: Record<Dir, string> = { up: "▲", down: "▼", neutral: "●", none: "—" };
/** T-236 (L7): khi có cả nhóm hướng lên lẫn hướng xuống, nêu cặp lệch (đặc tả README §4). Không nhãn tổng; null khi không lệch. */
export function divergenceLine(t: Tier1): string | null {
  const up = t.groups.filter((g) => g.dir === "up"), down = t.groups.filter((g) => g.dir === "down");
  if (!up.length || !down.length) return null;
  const list = (gs: GroupVerdict[]) => gs.map((g) => `${g.name} ${ARROW_OF[g.dir]}`).join(", ");
  return `Lệch: ${list(up)} ngược ${list(down)}`;
}

/** T-236 (L21): độ phủ chỉ hiện khi thiếu nhóm, và nêu tên nhóm thiếu. */
export function coverageNote(t: Tier1): string | null {
  const miss = t.groups.filter((g) => g.dir === "none").map((g) => g.name);
  return miss.length && miss.length < t.groups.length ? `thiếu dữ liệu: ${miss.join(", ")}` : null;
}

/** Dòng đếm hướng (không nhãn tổng, không điểm). */
export function countLine(t: Tier1): string {
  if (!t.coverage) return "Chưa đủ nến ngày đã đóng để mô tả";
  return `${t.up} nhóm hướng lên · ${t.down} hướng xuống · ${t.neutral} trung tính`;
}
