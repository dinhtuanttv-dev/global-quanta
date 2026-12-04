// Wyckoff Pro (wy-pro) — lớp chart "Wyckoff Pro" (mặc định TẮT, ghim vào nến). THỬ NGHIỆM · MÔ TẢ: WY-r1 không đạt
//   (docs/wyckoff-pro/18) → không phải tín hiệu. Engine chạy trên lịch sử dài Gateway (giá điều chỉnh, nến Tuần mang ngày
//   phiên cuối tuần); lớp này quy về nến của chart: ngày → nến chart chứa ngày đó, giá → nhân hệ số close_chart / close_lịch_sử
//   tại đúng nến đó (chart và lịch sử dài có thể điều chỉnh giá khác nhau).
// G1 (docs/wyckoff-pro/19) — vẽ KIỂU SƠ ĐỒ cho cấu trúc hiện tại: đường dọc nét đứt chia pha A|B|C|D|E + nhãn pha bên dưới,
//   đường Kháng cự / Hỗ trợ, đường biên mở rộng (ST trong B / UT trong B vượt biên), điểm đánh dấu tại đỉnh/đáy sự kiện,
//   nhãn sơ đồ #1/#2 + mẫu gần nhất (thư viện cấu trúc mẫu). Cấu trúc THẤT BẠI ẩn mặc định (lớp "wyckoffProFailed").
import type { ProKind, ProResult, ProStructure } from "../../quant-core/wyckoffPro/engine";
import { ANN_DISPLAY, type ProAnnotations } from "../../quant-core/wyckoffPro/annotate";
import type { DWLink } from "../../quant-core/wyckoffPro/dw";
import { matchSchematic } from "../../quant-core/wyckoffPro/schematics";
import { structureShape } from "../../quant-core/wyckoffPro/shape";
import type { OhlcvBar } from "../types";
import { barDateAt } from "./elliottV4Scene";
import { rgba, type SceneItem } from "./scene";

export interface WyckoffProSceneInput {
  result: ProResult;
  hist: { date: string; close: number }[];
  /** G2: chú thích nhân quả (Creek/ICE, JAC/phá ICE, LPS/LPSY) — vẽ nhạt hơn sự kiện engine, chỉ cấu trúc hiện tại. */
  ann?: ProAnnotations | null;
  /** Liên hệ Ngày ↔ Tuần (chỉ khi chart khung Ngày): cấu trúc Tuần chứa mỗi cấu trúc Ngày (docs/wyckoff-pro/22). */
  links?: DWLink[] | null;
}
const REL_VI: Record<DWLink["relation"], string> = { same: "cùng phía", opposite: "NGƯỢC phía", open: "chưa rõ phía", none: "" };
export interface WyckoffProSceneOptions { /** Hiện cả cấu trúc đã thất bại (mặc định ẩn). */ showFailed?: boolean }

const KIND_VI: Record<ProKind, string> = {
  accumulation: "Tích luỹ", "re-accumulation": "Tái tích luỹ", distribution: "Phân phối", "re-distribution": "Tái phân phối", undetermined: "Range chưa rõ phía",
};
const COLOR = { long: "#34d399", short: "#f87171", none: "#a78bfa" } as const;
/** Số cấu trúc tối đa vẽ (cấu trúc hiện tại + gần nhất), tránh rối chart. */
export const WYCKOFF_PRO_MAX_STRUCTURES = 3;
/** Sự kiện nằm DƯỚI giá (nhãn đặt dưới điểm). */
const BELOW = new Set(["SC", "ST", "Spring", "LPS", "Test", "ST-B", "SOW", "Spring-fail", "SOS-fail"]);

function scaler(bars: OhlcvBar[], hist: { date: string; close: number }[]) {
  const hd = hist.map((h) => h.date);
  const histAt = (d: string) => { let lo = 0, hi = hd.length - 1, k = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (hd[m] <= d) { k = m; lo = m + 1; } else hi = m - 1; } return k >= 0 ? hist[k].close : null; };
  const chartAt = (d: string) => { const t = barDateAt(bars, d); if (!t) return null; let lo = 0, hi = bars.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (bars[m].date === t) return bars[m].close; if (bars[m].date < t) lo = m + 1; else hi = m - 1; } return null; };
  // Hệ số giá tại ngày `d`, kẹp vào vùng nến của chart (cấu trúc bắt đầu trước nến đầu tiên → dùng nến đầu tiên).
  // Không đối chiếu được → hệ số của nến cuối (không bao giờ trả 1 mù: chart cổ phiếu tính bằng đồng, lịch sử dài bằng nghìn đồng).
  const lastK = (() => { const a = bars[bars.length - 1].close, b = histAt(bars[bars.length - 1].date); return a && b ? a / b : 1; })();
  return (d: string) => { const dd = d < bars[0].date ? bars[0].date : d; const a = chartAt(dd), b = histAt(dd); return a && b ? a / b : lastK; };
}

/** Vị trí nến (chỉ số) của ngày `t` trên chart; -1 nếu không có. */
const idxOf = (bars: OhlcvBar[], t: string) => { let lo = 0, hi = bars.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (bars[m].date === t) return m; if (bars[m].date < t) lo = m + 1; else hi = m - 1; } return -1; };

const ORDER = "ABCDE";
/**
 * Ranh giới pha kiểu sơ đồ: chỉ giữ lần ĐẦU vào mỗi pha mới (A → B → C → D → E, không lùi). Nếu engine đã lùi pha
 * (VD SOS thất bại → về B), thêm một mốc cuối là pha hiện tại, đánh dấu `back`.
 */
export function schematicPhases(s: Pick<ProStructure, "phases" | "phase">): { phase: string; from: string; back?: boolean }[] {
  const out: { phase: string; from: string; back?: boolean }[] = [];
  for (const p of s.phases) if (!out.length || ORDER.indexOf(p.phase) > ORDER.indexOf(out[out.length - 1].phase)) out.push({ phase: p.phase, from: p.from });
  const lastMark = s.phases[s.phases.length - 1];
  if (lastMark && out.length && lastMark.phase !== out[out.length - 1].phase) out.push({ phase: lastMark.phase, from: lastMark.from, back: true });
  return out;
}

/** Gộp sự kiện CÙNG LOẠI liền nhau (VD UA ×7): giữ điểm cực trị (cao nhất với UA/UT/SOS/BC/AR-đỉnh, thấp nhất với loại còn lại). */
function collapseRuns(events: ProStructure["events"]): (ProStructure["events"][number] & { n: number })[] {
  const out: (ProStructure["events"][number] & { n: number })[] = [];
  const HIGH = new Set(["UA", "UT", "UTAD", "SOS", "BC", "LPSY"]);
  for (const e of [...events].sort((x, y) => x.index - y.index)) {
    const prev = out[out.length - 1];
    if (prev && prev.type === e.type) {
      const better = HIGH.has(e.type) ? e.price > prev.price : e.price < prev.price;
      out[out.length - 1] = { ...(better ? e : prev), n: prev.n + 1 };
    } else out.push({ ...e, n: 1 });
  }
  return out;
}

export function wyckoffProItems(inp: WyckoffProSceneInput | null, bars: OhlcvBar[], opts: WyckoffProSceneOptions = {}): SceneItem[] {
  if (!inp || bars.length < 2) return [];
  const first = bars[0].date, last = bars[bars.length - 1].date;
  const k = scaler(bars, inp.hist);
  const { result } = inp;
  const shown: ProStructure[] = result.structures
    .filter((s) => (s.end ?? "9999") >= first && (opts.showFailed || s.status !== "failed" || s === result.current))
    .slice(-WYCKOFF_PRO_MAX_STRUCTURES);
  const out: SceneItem[] = [];
  for (const s of shown) {
    const current = s === result.current;
    const col = s.side === "long" ? COLOR.long : s.side === "short" ? COLOR.short : COLOR.none;
    const a = current ? 1 : 0.45;
    const t1 = barDateAt(bars, s.start) ?? first;
    const t2 = current ? null : s.end ? barDateAt(bars, s.end) ?? last : last;
    const f = k(s.start);
    const top = s.resistance * f, bottom = s.support * f, h = top - bottom;
    const schem = s.schematic ? ` #${s.schematic}` : "";
    const tag = s.status === "failed" ? " · thất bại" : current ? ` · Phase ${s.phase}` : "";
    const m = current ? matchSchematic(s) : null;
    const mt = m ? ` · gần mẫu ${m.short} ${m.matched}/${m.total}` : "";
    const link = current ? inp.links?.find((l) => l.dayId === s.id) ?? null : null;
    const wt = link?.week ? ` · Tuần ${REL_VI[link.relation]}` : "";
    out.push({ kind: "zone", t1, t2, top, bottom, fill: rgba(col, 0.04 * a), stroke: rgba(col, 0.55 * a), dash: current ? [5, 3] : [2, 4],
      label: { text: `Wyckoff Pro · ${KIND_VI[s.kind]}${schem}${tag}${mt}${wt} (thử nghiệm)`, color: col, priority: 46 } });
    for (const e of collapseRuns(s.events)) {
      if (e.date < first) continue;
      const t = barDateAt(bars, e.date);
      if (!t) continue;
      const below = BELOW.has(e.type) && !(s.side === "short" && (e.type === "ST" || e.type === "Test"));
      const price = e.price * k(e.date);
      const ec = rgba(col, current ? 1 : 0.6);
      if (current) out.push({ kind: "ring", t, price, color: ec, r: 3, width: 1.5 });
      out.push({ kind: "text", t, price, dy: below ? 14 : -14, label: { text: e.n > 1 ? `${e.type} ×${e.n}` : e.type, color: ec, priority: current ? 44 : 30 } });
    }
    if (!current) continue;

    // G6: độ giống hình (đường giá so với đường lý tưởng của mẫu) — người dùng yêu cầu hiện dù đo trên bộ nhãn là âm tính
    //   (tệp 23: trước Phase D đoán phía kém cả đoán theo phía đa số) → nhãn luôn ghi "không dự báo phía".
    const sh = structureShape(s, inp.hist);
    if (sh) {
      const pct = (m: { short: string; similarity: number } | null) => (m ? `${m.short} ${Math.round(m.similarity * 100)}%` : null);
      const parts = sh.side ? [pct(sh.side === "long" ? sh.long : sh.short)] : [pct(sh.long), pct(sh.short)];
      const txt = parts.filter(Boolean).join(" · ");
      if (txt) out.push({ kind: "text", t: t1, price: top, dy: -16,
        label: { text: `Giống hình: ${txt} (chỉ hình dạng, không dự báo phía)`, color: rgba(col, 0.75), priority: 29 } });
    }

    // Ngày ↔ Tuần: range của cấu trúc Tuần chứa cấu trúc Ngày hiện tại — vùng rất mờ, nét chấm, nhãn pha Tuần hiện tại.
    if (link?.week) {
      const w = link.week;
      const wc = w.side === "long" ? COLOR.long : w.side === "short" ? COLOR.short : COLOR.none;
      const kw = k(w.start);
      out.push({ kind: "zone", t1: barDateAt(bars, w.start) ?? first, t2: w.end ? barDateAt(bars, w.end) ?? last : null, top: w.resistance * kw, bottom: w.support * kw,
        fill: rgba(wc, 0.025), stroke: rgba(wc, 0.35), dash: [1, 4],
        label: { text: `Tuần: ${KIND_VI[w.kind]} · Phase ${w.phaseNow}${w.status === "active" ? "" : w.status === "failed" ? " · thất bại" : " · đã xong"}`, color: wc, priority: 24 } });
    }

    // Kháng cự / Hỗ trợ (biên gốc của range) — như hai đường ngang của sơ đồ.
    out.push({ kind: "hline", t1, t2: null, price: top, color: rgba(col, 0.55), width: 1, label: { text: "Kháng cự", color: col, priority: 28 } });
    out.push({ kind: "hline", t1, t2: null, price: bottom, color: rgba(col, 0.55), width: 1, label: { text: "Hỗ trợ", color: col, priority: 28 } });
    // Biên mở rộng: ST trong B / UT (UA) trong B vượt biên gốc → đường thứ hai nét đứt (như sơ đồ #2).
    const lowB = s.events.filter((e) => e.type === "ST-B").reduce<{ p: number; d: string } | null>((acc, e) => (e.price * k(e.date) < (acc?.p ?? bottom) ? { p: e.price * k(e.date), d: e.date } : acc), null);
    const highB = s.events.filter((e) => e.type === "UA" || e.type === "UT").reduce<{ p: number; d: string } | null>((acc, e) => (e.price * k(e.date) > (acc?.p ?? top) ? { p: e.price * k(e.date), d: e.date } : acc), null);
    if (lowB) out.push({ kind: "hline", t1: barDateAt(bars, lowB.d) ?? t1, t2: null, price: lowB.p, color: rgba(col, 0.45), dash: [3, 3], width: 1, label: { text: "biên mở rộng (ST trong B)", color: col, priority: 26 } });
    if (highB) out.push({ kind: "hline", t1: barDateAt(bars, highB.d) ?? t1, t2: null, price: highB.p, color: rgba(col, 0.45), dash: [3, 3], width: 1, label: { text: s.stopped === "up" ? "biên mở rộng (UT trong B)" : "biên mở rộng (UA trong B)", color: col, priority: 26 } });

    // G2: chú thích nhân quả (nhạt hơn, nét chấm) — Creek / ICE theo phía (chưa rõ phía → cả hai), JAC / phá ICE, LPS / LPSY.
    if (inp.ann) {
      for (const L of inp.ann.levels) {
        if (L.structureId !== s.id || (L.kind === "creek" && s.side === "short") || (L.kind === "ice" && s.side === "long")) continue;
        const from = barDateAt(bars, L.from) ?? (L.from < first ? first : null);
        if (!from) continue;
        out.push({ kind: "hline", t1: from, t2: null, price: L.price * k(L.from), color: rgba(col, 0.6), dash: [1, 3], width: 1,
          label: { text: L.kind === "creek" ? "Creek (chú thích)" : "ICE (chú thích)", color: col, priority: 27 } });
      }
      for (const e of inp.ann.events) {
        if (e.structureId !== s.id || !ANN_DISPLAY.has(e.type) || e.date < first) continue;
        const t = barDateAt(bars, e.date);
        if (!t) continue;
        const below = e.type === "LPS" || e.type === "ICE-break";
        const price = e.price * k(e.date);
        out.push({ kind: "ring", t, price, color: rgba(col, 0.6), r: 2.5, width: 1 });
        out.push({ kind: "text", t, price, dy: below ? 14 : -14, label: { text: `${e.type}·`, color: rgba(col, 0.7), priority: 35 } });
      }
    }

    // Ranh giới pha: đường dọc nét đứt (cao hơn range một chút) + nhãn "Phase X" ở giữa mỗi pha, bên dưới range.
    const hi = Math.max(top, highB?.p ?? top) + 0.12 * h, lo = Math.min(bottom, lowB?.p ?? bottom) - 0.12 * h;
    const marks = schematicPhases(s);
    for (const [i, p] of marks.entries()) {
      const from = barDateAt(bars, p.from) ?? (p.from < first ? first : null);
      if (!from) continue;
      const next = marks[i + 1];
      const to = next ? barDateAt(bars, next.from) ?? last : last;
      if (i > 0) out.push({ kind: "segment", a: { t: from, price: hi }, b: { t: from, price: lo - 0.1 * h }, color: rgba(col, 0.5), width: 1, dash: [4, 4] });
      const i1 = idxOf(bars, from), i2 = idxOf(bars, to);
      const mid = i1 >= 0 && i2 >= 0 ? bars[Math.floor((i1 + i2) / 2)].date : from;
      const text = next ? `Phase ${p.phase}` : p.back ? `Phase ${p.phase} (hiện tại · quay lại sau phá vỡ thất bại)` : `Phase ${p.phase} (hiện tại)`;
      out.push({ kind: "text", t: mid, price: lo, dy: 10, label: { text, color: rgba(col, next ? 0.75 : 1), priority: next ? 25 : 43 } });
    }
  }
  return out;
}
