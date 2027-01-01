// Elliott Pro v5 · EV2 + EV3 (24/12/2026, docs/elliott-pro-v5/04) — thẻ "Bản đồ cấu trúc sóng". Chỉ hiện khi cờ elliottMap bật.
//   Thư viện cách đếm có vòng đời (ghim 👁) · cây cấu trúc · sơ đồ mẫu hình (SVG) · vô hiệu cứng · kịch bản ew-scn-1.0 có kích hoạt ·
//   chiếu sóng có ràng buộc luật + dải VN đã kiểm độ phủ · "Tới một mức". MÔ TẢ · chưa kiểm định (SC-r1 / PJ-r1 chưa chạy).
//   Bản đồ dựng ở trình duyệt (~16 ms) trên lịch sử dài; thư viện engine của Gateway (sổ v5) làm "phiên trước" để giữ ổn định.
//   T-227: thẻ "Hiển thị" (4 lớp chart, mặc định tắt) · 13 sơ đồ mẫu của sách · 👁 + "Theo dõi" (cảnh báo) cho từng phương án đã lưu.
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Bell, BellRing, Eye, EyeOff } from "lucide-react";
import useSWR from "swr";
import { fetchMarketJson, isMarketGatewayEnabled } from "../../../services/marketDataClient";
import { authCall, useElliottMapUser, type SavedProjection, type UserMap } from "../../../hooks/useElliottMapUser";
import { STATE_LABEL, TEMPLATE_TITLE } from "../../../lib/quant-core/elliott/v3/scenarios";
import { DEGREE_VI } from "../../../lib/quant-core/elliott/v4/panelModel";
import { PATTERN_NAME } from "../../../lib/quant-core/elliott/patterns";
import {
  BAND_TITLE, BAND_ZONE_VI, bandZone, buildElliottMap, empiricalBands, nextWaveSpec, pointsOf, positionPath, projectBand, projectStep,
  reverseProject, BOOK_TEMPLATES, BOOK_TEMPLATE_ORDER, templateProgress, type BookTemplate, type CountScenario, type StructNode, type WaveCount,
} from "../../../lib/quant-core/elliott/v5";
import { MAP_LAYER_LABEL, MAP_LAYER_TITLE, MAP_LAYERS_OFF, mapLayersAny, type MapLayerShow, type MapOverlay } from "../../../lib/ta-command-center/chart/elliottMapScene";
import { degreeNotation, type Token } from "../../../lib/quant-core/elliott/eval/gold";
import { v4PriceUnit } from "../../../lib/ta-command-center/chart/elliottV4Extras";
import { useElliottAlerts, type ElliottAlert } from "./ElliottAlertsPanel";

import { buildElliottMap52, legacy } from "../../../lib/quant-core/elliott/v52/map";
import { levels52, type Level52 } from "../../../lib/quant-core/elliott/v52/levels";
import type { ElliottHistory } from "../../../hooks/useElliottHistory";
import { readNumber } from "../../../lib/quant-core/elliott/v51/geometry";
import { officialOf, setElliottPick, useElliottPick } from "../../../hooks/useElliottV4";
import { pinNote, useElliottPin } from "./ElliottCountPicker";
import { waveText } from "../../../lib/quant-core/elliott/waveStyle";
import { token55 } from "../../../lib/quant-core/elliott/v52/official";
import { useMarketFeatures } from "../../../hooks/useMarketFeatures";
import { fmtPrice, readPrice } from "../../../lib/quant-core/elliott/price";
const Study = lazy(() => import("./WaveStudy"));

interface Bar { date: string; open: number; high: number; low: number; close: number; volume?: number }
interface EngineResp { library: { counts: WaveCount[] } | null }
interface SummaryResp { closed: number; closedSymbols: number; enough: boolean; score: { random: { z: number | null; hitRate: number | null; expectedRate: number | null }; placebo: { z: number | null; placeboHit: number | null } } | null; projections: { closed: number; cover2575: number | null } }

const fmt = fmtPrice;
const pct = (v: number | null | undefined) => (v == null ? "—" : `${(v * 100).toFixed(1).replace(".", ",")}%`);
const num2 = (v: number) => v.toFixed(2).replace(".", ",");
const STATUS_VI: Record<WaveCount["status"], string> = { developing: "ĐANG CHẠY", finished: "ĐÃ XONG", stretched: "KÉO GIÃN", invalidated: "VÔ HIỆU", archived: "LƯU TRỮ" };
/** W-X-Y dùng chung dải của A-B-C: gọi đúng tên sóng của nó. */
const wxyName = (t: string) => t.replace(/\b[ABC]\b/g, (k) => token55("D3", k));
const bandTitle = (n: StructNode | null, k: keyof typeof BAND_TITLE) => (n?.pattern === "D3" ? wxyName(BAND_TITLE[k]) : BAND_TITLE[k]);
const nodeTitle = (n: StructNode) => `${n.pattern ? PATTERN_NAME[n.pattern] : n.kind === "motive" ? "Sóng đẩy" : "Điều chỉnh"} ${(n.children[0]?.dir ?? n.dir) > 0 ? "↑" : "↓"} · ${DEGREE_VI[n.degree]}`;

/** Sơ đồ mẫu hình của cấu trúc: các điểm 0..k chuẩn hoá vào khung, sóng đang chạy vẽ đứt nét, có dải chiếu (nếu có). */
export function PatternSketch({ s, band }: { s: StructNode; band: { p25: number; p75: number } | null }) {
  const pts = pointsOf(s);
  const ys = [...pts.map((p) => p.price), ...(band ? [band.p25, band.p75] : [])];
  const lo = Math.min(...ys), hi = Math.max(...ys), W = 300, H = 120, n = pts.length + (band ? 1 : 0);
  const X = (i: number) => 12 + (i * (W - 24)) / Math.max(1, n - 1), Y = (v: number) => H - 14 - ((v - lo) / (hi - lo || 1)) * (H - 28);
  const running = s.children.length > 0 && !s.children[s.children.length - 1].complete;
  const solid = pts.slice(0, running ? -1 : undefined).map((p, i) => `${X(i)},${Y(p.price)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" aria-label={`Sơ đồ ${nodeTitle(s)}`} data-testid="ew5-sketch">
      <polyline points={solid} fill="none" stroke="var(--q-text-2)" strokeWidth={1.6} />
      {running && pts.length >= 2 ? <line x1={X(pts.length - 2)} y1={Y(pts[pts.length - 2].price)} x2={X(pts.length - 1)} y2={Y(pts[pts.length - 1].price)} stroke="var(--q-accent)" strokeDasharray="4 3" strokeWidth={1.6} /> : null}
      {band ? <rect x={X(n - 1) - 10} y={Y(band.p75)} width={20} height={Math.max(2, Y(band.p25) - Y(band.p75))} fill="var(--q-accent)" opacity={0.25} /> : null}
      {pts.map((p, i) => (
        <text key={i} x={X(i)} y={Y(p.price) + (i % 2 ? 12 : -5)} fontSize={11} textAnchor="middle" fill="var(--q-text)">{i === 0 ? "0" : s.children[i - 1]?.token ?? s.children[i - 1]?.label ?? i}</text>
      ))}
    </svg>
  );
}

/** Số phiên giữa hai ngày (chỉ mô tả độ dài sóng, không phải chu kỳ). */
const sessions = (days: readonly string[], a: string, b: string) => { const i = days.indexOf(a), j = days.indexOf(b); return i < 0 || j < 0 ? null : j - i; };
/** "34 phiên · 0,62 lần sóng 1": sóng 2, 3, 5 so với 1; 4 so với 2; B, C so với A. Đo cho thấy tỉ số này KHÔNG tụ quanh Fibonacci, nên không tô đậm mức nào. */
function waveTime(n: StructNode, kids: readonly StructNode[], days: readonly string[]): string {
  const len = (x: StructNode) => sessions(days, x.start.time, x.complete ? x.end.time : days[days.length - 1]), s = len(n);
  const ref = kids.find((x) => x.complete && x.token === ({ "2": "1", "3": "1", "4": "2", "5": "1", B: "A", C: "A", D: "B", E: "C", X: "W", Y: "W" } as Record<string, string>)[n.token ?? ""]), r = ref ? len(ref) : null;
  return s == null ? "" : ` · ${n.complete ? "" : "đã chạy "}${s} phiên${r && s && n.complete ? `, ${num2(s / r)} lần sóng ${ref!.token}` : ""}`;
}

function Tree({ n, depth = 0, official = false, days = null, kin = [] }: { /** EW-56: có = ký hiệu theo quy chuẩn chung và số phiên mỗi sóng. */ days?: readonly string[] | null; kin?: readonly StructNode[]; n: StructNode; depth?: number; official?: boolean }) {
  const name = official && n.token && depth ? (days ? waveText : degreeNotation)(n.degree, n.token as Token) : n.label; // cùng ký hiệu bậc với câu trả lời và nhãn biểu đồ
  const kids = n.children.filter((c) => c.kind !== "leg");
  return (
    <li>
      <span>{name ? <b>{name} </b> : null}{nodeTitle(n)} · {n.start.time} → {n.end.time}{n.complete ? "" : " · đang chạy"}{days ? waveTime(n, kin, days) : ""}</span>
      {kids.length && depth < 3 ? <ul className="ew2-list">{kids.map((c, i) => <Tree key={i} n={c} depth={depth + 1} official={official} days={days} kin={n.children} />)}</ul> : null}
    </li>
  );
}

/** Một sơ đồ mẫu của sách: chặng đã xong nét liền, sóng đang chạy (hoặc kế tiếp) tô màu nhấn, chặng sau mờ đứt nét. */
export function BookSchematic({ t, done = null, current = null, running = false, flip = false, small = false }: { t: BookTemplate; done?: number | null; current?: number | null; running?: boolean; flip?: boolean; small?: boolean }) {
  const W = small ? 120 : 300, H = small ? 64 : 120, pad = small ? 8 : 14;
  const X = (x: number) => pad + x * (W - 2 * pad), Y = (y: number) => pad + (flip ? y : 1 - y) * (H - 2 * pad);
  const segs = t.pts.slice(1).map((p, i) => ({ a: t.pts[i], b: p, i: i + 1 }));
  const style = (i: number) => (current === i ? { stroke: "var(--q-accent)", width: 2.4, dash: running ? undefined : "4 3" }
    : done != null && i <= done ? { stroke: "var(--q-text-2)", width: 1.6, dash: undefined } : { stroke: "var(--q-text-3, var(--q-text-2))", width: 1, dash: done == null ? undefined : "2 3" });
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={small ? W : "100%"} height={H} role="img" aria-label={`Mẫu sách: ${PATTERN_NAME[t.tag]}`} data-testid={small ? "ew5-book-mini" : "ew5-book"} data-current={current ?? ""}>
      {t.detail ? <polyline points={t.detail.map(([x, y]) => `${X(x)},${Y(y)}`).join(" ")} fill="none" stroke="var(--q-text-2)" strokeWidth={0.8} opacity={0.5} /> : null}
      {segs.map((g) => { const st = style(g.i); return <line key={g.i} x1={X(g.a[0])} y1={Y(g.a[1])} x2={X(g.b[0])} y2={Y(g.b[1])} stroke={st.stroke} strokeWidth={st.width} strokeDasharray={st.dash} data-seg={g.i} />; })}
      {small ? null : t.pts.map(([x, y], i) => (
        <text key={i} x={X(x)} y={Y(y) + ((flip ? y < 0.5 : y > 0.5) ? -5 : 12)} fontSize={11} textAnchor="middle" fill={current === i ? "var(--q-accent)" : "var(--q-text)"}>{t.labels[i]}</text>
      ))}
    </svg>
  );
}

/** Khối 3: mẫu của sách cạnh sơ đồ thật, kèm "đang ở sóng nào"; bộ 13 mẫu trong phần mở rộng. */
function BookBlock({ s }: { s: StructNode }) {
  const tp = templateProgress(s);
  if (!tp) return null;
  const { template: t } = tp;
  const where = tp.current == null ? "mẫu đã đủ sóng" : `${tp.running ? "đang chạy" : "kế tiếp"}: sóng ${t.labels[tp.current]}`;
  return (
    <div data-testid="ew5-bookblock">
      <p className="ew2-dim">Mẫu của sách: <b>{PATTERN_NAME[t.tag]}</b>{tp.inferred ? " (engine chưa gán mẫu, lấy mẫu mặc định theo loại sóng)" : ""} · {where} · {t.note} (sách tr. 14–33; hình minh hoạ, không phải tỷ lệ đo được).</p>
      <BookSchematic t={t} done={tp.done} current={tp.current} running={tp.running} flip={tp.flip} />
      <details className="ew2-details" data-testid="ew5-book-gallery">
        <summary>Xem 13 mẫu của sách</summary>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {BOOK_TEMPLATE_ORDER.map((k) => (
            <figure key={k} style={{ margin: 0 }} aria-current={k === t.tag ? "true" : undefined}>
              <BookSchematic t={BOOK_TEMPLATES[k]} small current={k === t.tag ? tp.current : null} done={k === t.tag ? tp.done : null} running={tp.running} />
              <figcaption className="ew2-dim">{k === t.tag ? <b>{PATTERN_NAME[k]}</b> : PATTERN_NAME[k]}</figcaption>
            </figure>
          ))}
        </div>
      </details>
    </div>
  );
}

const round2 = (v: number) => Math.round(v * 100) / 100;
type AlertDraft = Omit<ElliottAlert, "id" | "createdAt" | "lastFiredAt" | "firedCount">;

/**
 * Cảnh báo cho một phương án chiếu đã lưu (cùng kho cảnh báo Elliott, máy chủ kiểm mỗi phút trong phiên):
 * kích hoạt (ĐÓNG CỬA vượt mốc, nếu bước có mốc) · mục tiêu (mức cuối của phương án) · vô hiệu (gốc sóng chiếu).
 * Giá của bản đồ theo lịch sử dài -> nhân `px` sang đơn vị giá quote (như kịch bản v3). Không dựng được -> [] (không hiện nút).
 */
export function alertsForProjection(count: WaveCount, p: SavedProjection, ticker: string, px: number): AlertDraft[] {
  const work = positionPath(count.structure).find((n) => n.start.time === p.workStart) ?? null;
  const first = p.steps[0], last = p.steps[p.steps.length - 1];
  if (!work || !first || !(px > 0)) return [];
  const r = projectStep(work, { kind: "price", price: first.price });
  if (!r.step || !r.spec || !r.invalidation) return [];
  const up = r.spec.dir > 0;
  const tag = `Elliott v5 · chiếu sóng ${p.steps.map((s) => s.wave).join("→")}`;
  const base = { symbol: ticker, timeframe: "D", source: "auto" as const, channels: { telegram: false }, enabled: true, oneShot: true, cooldownMin: 240 };
  const out: AlertDraft[] = [];
  if (r.trigger) out.push({ ...base, kind: "channel", label: `${tag}: kích hoạt — đóng cửa ${up ? "vượt" : "thủng"} ${fmt(r.trigger.price * px)}`, condition: { type: "level", price: round2(r.trigger.price * px), side: up ? "above" : "below", close: true } as ElliottAlert["condition"] });
  out.push({ ...base, kind: "target", label: `${tag}: tới mức chiếu ${fmt(last.price * px)}`, condition: { type: "level", price: round2(last.price * px), side: up ? "above" : "below" } as ElliottAlert["condition"] });
  out.push({ ...base, kind: "invalidation", label: `${tag}: vô hiệu — ${r.invalidation.side === "below" ? "thủng" : "vượt"} gốc sóng ${fmt(r.invalidation.price * px)}`, condition: { type: "level", price: round2(r.invalidation.price * px), side: r.invalidation.side } as ElliottAlert["condition"] });
  return out;
}

/** EW-55: báo khi giá phá mốc vô hiệu của một bậc sóng. Chỉ tạo khi người dùng bấm; giá lưu theo đồng như giá khớp lệnh. */
function LevelAlert({ level, ticker, px }: { level: Level52; ticker: string; px: number }) {
  const { data, save } = useElliottAlerts();
  if (!data) return null;
  const at = level.at[0], condition = { type: "level" as const, price: round2(level.price * px), side: level.side }, key = JSON.stringify(condition);
  const on = data.alerts.find((a) => a.symbol === ticker && a.enabled && JSON.stringify(a.condition) === key);
  const name = `${DEGREE_VI[at.degree as keyof typeof DEGREE_VI] ?? at.degree} ${at.token}`;
  const toggle = () => void save((on ? data.alerts.filter((a) => a.id !== on.id) : [...data.alerts, { id: `v55${Date.now().toString(36)}`, symbol: ticker, timeframe: "D", kind: "invalidation",
    label: `Elliott v5.3 · ${name}: cách đếm ${level.root ? "chính" : "bậc này"} sai (${fmt(condition.price)})`, condition, source: "auto", channels: { telegram: false }, enabled: true, oneShot: true, cooldownMin: 240,
    createdAt: new Date().toISOString(), lastFiredAt: null, firedCount: 0 }]) as ElliottAlert[]);
  return <>{" "}<button type="button" className="ew2-btn" aria-pressed={!!on} onClick={toggle} data-testid="ew55-level-alert" aria-label={`${on ? "Bỏ báo" : "Báo"} khi mốc ${name} bị phá`} title="Báo khi giá phá mốc này (máy chủ kiểm mỗi phút trong phiên)">
    {on ? <BellRing className="ew2-ico" aria-hidden="true" /> : <Bell className="ew2-ico" aria-hidden="true" />}{on ? "Đang báo" : "Báo"}</button></>;
}

function ProjectionFollow({ count, p, ticker, px }: { count: WaveCount; p: SavedProjection; ticker: string; px: number | null }) {
  const { data, save } = useElliottAlerts();
  const want = px ? alertsForProjection(count, p, ticker, px) : [];
  if (!data || !want.length) return null;
  const same = (a: ElliottAlert, w: AlertDraft) => a.symbol === ticker && JSON.stringify(a.condition) === JSON.stringify(w.condition);
  const following = want.every((w) => data.alerts.some((a) => a.enabled && same(a, w)));
  const toggle = () => {
    const next = following ? data.alerts.filter((a) => !want.some((w) => same(a, w)))
      : [...data.alerts, ...want.filter((w) => !data.alerts.some((a) => same(a, w))).map((w, k) => ({ ...w, id: `v5f${Date.now().toString(36)}${k}`, createdAt: new Date().toISOString(), lastFiredAt: null, firedCount: 0 }))];
    void save(next as ElliottAlert[]);
  };
  return (
    <button type="button" className="ew2-btn" onClick={toggle} aria-pressed={following} data-testid="ew5-follow" title={`Tạo một lần ${want.length} cảnh báo: ${want.map((w) => w.kind === "channel" ? "kích hoạt (đóng cửa)" : w.kind === "target" ? "mục tiêu" : "vô hiệu").join(" · ")} — máy chủ kiểm mỗi phút trong phiên`}>
      {following ? <BellRing className="ew2-ico" aria-hidden="true" /> : <Bell className="ew2-ico" aria-hidden="true" />}{following ? "Đang theo dõi" : "Theo dõi"}
    </button>
  );
}

export default function ElliottMapPanel({ ticker, history, bars, chartClose = null, onOverlay, study, v52, v53, levels, official }: { /** EW-55; bỏ trống = theo cờ elliottOfficial. */ official?: boolean; /** EW-54: mốc vô hiệu theo từng bậc; bỏ trống = theo cờ elliottLevels. Chỉ có tác dụng khi dùng bộ v5.2. */ levels?: boolean; /** EW-53; bỏ trống = theo cờ elliottV53. Chỉ có tác dụng khi dùng bộ v5.2. */ v53?: boolean; /** Dùng bộ đếm v5.2; bỏ trống = theo cờ elliottV52. */ v52?: boolean; /** Bật thẻ Nghiên cứu v5.1; bỏ trống = theo cờ elliottStudy. */ study?: boolean; history?: ElliottHistory | null; ticker: string; bars: Bar[] | null; chartClose?: number | null; onOverlay?: (o: MapOverlay | null) => void }) {
  const [tab, setTab] = useState<"lib" | "proj" | "rev" | "show" | "study">("lib");
  const [show, setShow] = useState<MapLayerShow>(MAP_LAYERS_OFF);
  const features = useMarketFeatures();
  const studyOn = study ?? features.elliottStudy;
  const strict = v52 ?? features.elliottV52, capY = strict && (v53 ?? features.elliottV53), full = capY && (official ?? features.elliottOfficial), byDegree = strict && (full || (levels ?? features.elliottLevels));
  // Mở rồi thì giữ nguyên trạng thái nghiên cứu khi qua lại thẻ khác.
  const [opened, setOpened] = useState(false);
  const gw = isMarketGatewayEnabled();
  const eng = useSWR<EngineResp | null>(gw ? ["ew5-engine", ticker] : null, () => fetchMarketJson<EngineResp>("/api/market/elliott/map/engine", { symbol: ticker }).catch(() => null), { revalidateOnFocus: false });
  const sum = useSWR<SummaryResp | null>(gw ? "ew5-summary" : null, () => fetchMarketJson<SummaryResp>("/api/market/elliott/map/summary").catch(() => null), { revalidateOnFocus: false });
  const user = useElliottMapUser(ticker);
  const pins = useMemo(() => user.data?.pins ?? [], [user.data]);
  const std = full && features.elliottStyle, snap = (std && user.data?.snap) || null, pin = useElliottPin(ticker), shared = useElliottPick(std ? ticker : null);
  const map = useMemo(() => {
    if (!bars || bars.length < 120) return null;
    const candles = bars.map((b) => ({ time: b.date, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume ?? 0 }));
    const prev = (Array.isArray(eng.data?.library?.counts) ? eng.data!.library!.counts : []).map((c) => ({ ...c, pinned: pins.includes(c.id) }));
    return strict ? buildElliottMap52(candles, { symbol: ticker, prev, pins, ...(capY ? { capY } : {}), ...(full ? { official: true, closeOnlyUntil: history?.closeOnlyUntil ?? null, snap } : {}) }) : buildElliottMap(candles, { symbol: ticker, prev });
  }, [bars, ticker, eng.data, pins, strict, capY, full, history, snap]);
  // Dòng "so với phiên trước" tính cùng chỗ với các thẻ khác nên không đếm thêm lần nào.
  const same = useMemo(() => (full && history ? officialOf(history, pins, { std, snap, pick: shared, clear: std && features.elliottClear, read: std && features.elliottClear && features.elliottRead }) : null), [full, history, pins, std, snap, shared, features.elliottClear, features.elliottRead]);
  const change = same?.change ?? null;
  // EW-56: chọn ở đây, trên biểu đồ hay ở thẻ Kịch bản là cùng một trạng thái.
  const [own, setOwn] = useState<string | null>(null), pick = std ? shared : own, setPick = (id: string) => (std ? setElliottPick(ticker, id) : setOwn(id));
  const counts = map?.counts ?? [];
  const sel = counts.find((c) => c.id === pick) ?? counts.find((c) => c.id === map?.activeId) ?? counts[0] ?? null;
  const save = useCallback(async (next: Pick<UserMap, "pins" | "projections">) => {
    const r = await authCall<UserMap>(`/api/market/elliott/map/library?symbol=${encodeURIComponent(ticker)}`, { method: "PUT", body: JSON.stringify({ ...next, ...(user.data?.snap ? { snap: user.data.snap } : {}), baseUpdatedAt: user.data?.updatedAt ?? null }) }).catch(() => null);
    if (r) await user.mutate(r, false); else await user.mutate();
  }, [ticker, user]);
  const togglePin = (id: string) => { if (std) { const c = counts.find((x) => x.id === id); if (c && map) void pin.write(c.pinned ? null : c, map.asOf); return; } const p = pins.includes(id) ? pins.filter((x) => x !== id) : [...pins, id]; void save({ pins: p, projections: user.data?.projections ?? [] }); };
  const toggleVisible = (id: string) => void save({ pins, projections: (user.data?.projections ?? []).map((p) => (p.id === id ? { ...p, visible: !p.visible } : p)) });
  // Đơn vị giá: lịch sử dài (bản đồ) so với biểu đồ / giá quote; không khớp -> không vẽ, không đặt cảnh báo.
  const px = useMemo(() => v4PriceUnit(bars?.[bars.length - 1]?.close, chartClose), [bars, chartClose]);
  // Lớp chart: chỉ đẩy lên khi có ít nhất một lớp bật (mặc định tắt); rời thẻ / đổi chế độ -> gỡ.
  const overlay = useMemo<MapOverlay | null>(() => (sel && px && mapLayersAny(show)
    ? { count: sel, show, px, ...(std ? { std: true as const } : {}), projections: (user.data?.projections ?? []).filter((p) => p.countId === sel.id && p.visible).map((p) => ({ id: p.id, workStart: p.workStart, steps: p.steps })) }
    : null), [sel, show, px, user.data, std]);
  useEffect(() => { onOverlay?.(overlay); }, [overlay, onOverlay]);
  useEffect(() => () => onOverlay?.(null), [onOverlay]);

  if (!map) return <p className="ew2-dim" data-testid="ew5-empty">Đang tải lịch sử dài để dựng bản đồ…</p>;
  if (map.error && !counts.length) return <p className="ew2-dim" data-testid="ew5-error">Chưa dựng được bản đồ: {map.error}</p>;
  const sc = sum.data?.score;
  return (
    <div data-testid="ew5-map">
      <p className="ew2-dim"><b>MÔ TẢ · chưa kiểm định.</b> Dải tỷ lệ theo dữ liệu VN trước 2025 (đã kiểm độ phủ 2020–2024); kịch bản kích hoạt theo giá đóng cửa.{strict ? ` Bộ đếm ${capY ? "v5.3" : "v5.2"}: sóng con sai loại thì loại cả cách đếm; hợp luật không có nghĩa là dự báo đúng.${px === 1000 ? " Giá trong thẻ này tính bằng nghìn đồng." : ""}` : ""}</p>
      {map.error && counts.length ? <p className="ew2-dim" role="status" data-testid="ew5-nocount">{map.error} Danh sách dưới là cách đếm đã lưu.</p> : null}
      <div className="ew2-views" role="tablist" aria-label="Bản đồ cấu trúc sóng">
        {([["lib", "Thư viện"], ["proj", "Chiếu sóng"], ["rev", "Tới một mức"], ["show", "Hiển thị"], ...(studyOn ? [["study", full ? "Nghiên cứu" : "Nghiên cứu v5.1"]] : [])] as [typeof tab, string][]).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} aria-pressed={tab === k} className="ew2-btn" onClick={() => { setTab(k); if (k === "study") setOpened(true); }} data-testid={`ew5-tab-${k}`}>{l}</button>
        ))}
      </div>
      {studyOn && opened && bars && <div hidden={tab !== "study"}><Suspense fallback={<p>Đang tải công cụ nghiên cứu…</p>}>
        {history && history.symbol !== ticker ? <p>Đang đồng bộ lịch sử {ticker}…</p> :
          <Study key={ticker} ticker={ticker} history={history} bars={bars} counts={counts} selected={sel?.id} v52={strict} v53={capY} levels={byDegree} official={full} />}
      </Suspense></div>}
      {tab === "lib" ? <LibraryView counts={counts} sel={sel} pins={pins} onPick={setPick} onPin={user.data ? togglePin : null} scenarios={map.scenarios} bars={byDegree ? bars : null} strict={strict} official={full} change={[std ? pin.error : null, std ? pinNote(same) : null, change].filter(Boolean).join(" ") || null} days={std && bars ? bars.map((b) => b.date) : null} ticker={ticker} px={px} /> : null}
      {tab === "proj" && sel ? <ProjectView count={sel} saved={(user.data?.projections ?? []).filter((p) => p.countId === sel.id)}
        onSave={user.data ? (p) => void save({ pins, projections: [...(user.data?.projections ?? []), p] }) : null}
        onDelete={user.data ? (id) => void save({ pins, projections: (user.data?.projections ?? []).filter((p) => p.id !== id) }) : null}
        onToggleVisible={user.data ? toggleVisible : null} ticker={ticker} px={px} /> : null}
      {tab === "rev" ? <ReverseView counts={counts} close={bars?.[bars.length - 1]?.close ?? null} px={px} /> : null}
      {tab === "show" ? (
        <div data-testid="ew5-show" role="group" aria-label="Lớp của Bản đồ trên biểu đồ">
          {(Object.keys(MAP_LAYER_LABEL) as (keyof MapLayerShow)[]).map((k) => (
            <button key={k} type="button" className="ew2-btn" aria-pressed={show[k]} title={MAP_LAYER_TITLE[k]} data-testid={`ew5-layer-${k}`} onClick={() => setShow((s) => ({ ...s, [k]: !s[k] }))}>
              {show[k] ? <Eye className="ew2-ico" aria-hidden="true" /> : <EyeOff className="ew2-ico" aria-hidden="true" />}{MAP_LAYER_LABEL[k]}
            </button>
          ))}
          <p className="ew2-dim">Vẽ cho cách đếm đang chọn{sel ? ` (${sel.title})` : ""}; đường chiếu lấy các phương án đang bật 👁. Chỉ ở khung Ngày / Tuần; mặc định tắt mỗi lần mở; neo theo nến khi cuộn / thu phóng.
            {px == null ? " · Chưa khớp được đơn vị giá giữa lịch sử dài và biểu đồ: lớp sẽ không vẽ." : ""}</p>
        </div>
      ) : null}
      <p className="ew2-dim" data-testid="ew5-ledger">{strict ? "Các số dưới đây đo bộ đếm cũ (v5.0), không phải bộ đang dùng. " : ""}Sổ ghi tiến ew-scn-v5: {sum.data && Number.isFinite(sum.data.closed) ? `${sum.data.closed} kịch bản đã đóng từ ${sum.data.closedSymbols} mã` : "chưa có"}
        {sc?.random?.z != null ? ` · đạt ${pct(sc.random.hitRate)} so với ngẫu nhiên ${pct(sc.random.expectedRate)} (z ${num2(sc.random.z)}) · so với chuẩn giả z ${sc.placebo?.z != null ? num2(sc.placebo.z) : "—"}` : ""}
        {sum.data && sum.data.enough === false ? " · chưa đủ mẫu cho SC-r1 (≥ 300 từ ≥ 30 mã)" : ""}. Kiểm ngược 2016–2024: hơn ngẫu nhiên (z 4,57) nhưng không hơn chuẩn giả (z 0,19).</p>
    </div>
  );
}

function LibraryView({ counts, sel, pins, onPick, onPin, scenarios, bars, strict, official, change, ticker, px, days }: { days: readonly string[] | null; strict: boolean; official: boolean; change: string | null; ticker: string; px: number | null; /** Có nến = hiện bảng mốc vô hiệu theo bậc (EW-54). */ bars: Bar[] | null; counts: WaveCount[]; sel: WaveCount | null; pins: string[]; onPick: (id: string) => void; onPin: ((id: string) => void) | null; scenarios: CountScenario[] }) {
  const steps = useMemo(() => (sel && bars ? levels52(sel.structure, bars.map((b) => ({ time: b.date, high: b.high, low: b.low, close: b.close })), official) : []), [sel, bars, official]);
  const work = sel ? positionPath(sel.structure) : [];
  const last = work[work.length - 1] ?? null;
  const pb = last ? projectBand(last) : null;
  return (
    <>
      {change ? <p data-testid="ew55-change">{change}</p> : null}
      <table className="ew2-table" data-testid="ew5-library">
        <caption>1. Thư viện cách đếm ({counts.length})</caption>
        <thead><tr><th scope="col">Cách đếm</th><th scope="col">Trạng thái</th><th scope="col">Nguồn · hạng</th><th scope="col">Từ · giữ tới</th><th scope="col">Theo dõi</th></tr></thead>
        <tbody>
          {counts.map((c) => (
            <tr key={c.id} aria-selected={sel?.id === c.id} data-testid="ew5-count">
              <td><button type="button" className="ew2-btn" aria-pressed={sel?.id === c.id} onClick={() => onPick(c.id)}>{c.title}</button></td>
              <td title={c.statusReason ?? ""}>{STATUS_VI[c.status]}{c.statusReason && c.status !== "finished" ? <span className="ew2-dim"> · {c.statusReason}</span> : null}</td>
              <td>{c.source === "engine" ? "máy" : "của tôi"}{strict && legacy(c) ? " (bộ cũ)" : ""} · {c.rank ?? "—"}</td>
              <td>{c.structure.start.time} · {c.keptAt}</td>
              <td>{onPin ? <button type="button" className="ew2-btn" aria-pressed={days ? c.pinned : pins.includes(c.id)} onClick={() => onPin(c.id)} title="Ghim: cách đếm giữ vai 'đang theo dõi' cho tới khi bị vô hiệu thật">{days ? (c.pinned ? "Bỏ ghim" : "Ghim") : pins.includes(c.id) ? "👁 Đang ghim" : "Ghim"}</button> : <span className="ew2-dim">đăng nhập để ghim</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {sel ? (
        <>
          <h4 className="ew2-q">2. Cây cấu trúc · {sel.title}</h4>
          <ul className="ew2-list" data-testid="ew5-tree"><Tree n={sel.structure} official={official} days={days} /></ul>
          {last ? (
            <>
              <h4 className="ew2-q">3. Sơ đồ mẫu hình · {nodeTitle(last)}</h4>
              <PatternSketch s={last} band={pb ? { p25: pb.p25, p75: pb.p75 } : null} />
              <BookBlock s={last} />
              {pb ? <p className="ew2-dim">Sóng {official && last ? token55(last.pattern, pb.spec.token) : pb.spec.token} {pb.spec.running ? "đang chạy" : "kế tiếp"}: dải 25–75% {fmt(pb.p25)} – {fmt(pb.p75)} ({bandTitle(last, pb.band.kind)} {num2(pb.band.p25)}–{num2(pb.band.p75)}×, n = {pb.band.n}, độ phủ đã kiểm {pct(pb.band.coverage)}) · tâm sách {fmt(pb.book)} ({num2(pb.band.book)}×, {pb.band.page})</p> : null}
            </>
          ) : null}
          <p data-testid="ew5-hard-inv"><b>Vô hiệu cứng của cả cách đếm:</b> {sel.hardInvalidation ? `${sel.hardInvalidation.side === "below" ? "thủng" : "vượt"} ${fmt(sel.hardInvalidation.price)} — ${sel.hardInvalidation.text} (sách tr. 10–11)` : "—"}</p>
          {steps.length > 0 && (
            <table className="ew2-table" data-testid="ew54-levels">
              <caption>Mốc vô hiệu theo bậc · phá bậc nào thì đếm lại bậc đó</caption>
              <thead><tr><th scope="col">Bậc · sóng đang chạy</th><th scope="col">Mức</th><th scope="col">Cách giá</th><th scope="col">Trạng thái</th></tr></thead>
              <tbody>
                {steps.map((l) => (
                  <tr key={l.side + l.price}><td>{l.at.map((a) => `${official ? DEGREE_VI[a.degree as keyof typeof DEGREE_VI] ?? a.degree : a.degree} · ${a.token}`).join(", ")}{l.root ? " (cả cách đếm)" : ""}<br /><span className="ew2-dim">{l.text}</span></td><td>{l.side === "below" ? "thủng" : "vượt"} {fmt(l.price)}</td>
                    <td>{l.gap > 0 ? "+" : ""}{num2(l.gap)}%</td><td>{l.broken ? `đã phá ${l.broken}` : l.passed ? `đã xuyên ${l.passed}, mẫu cho phép` : "còn nguyên"}{official && px && !l.broken && !l.passed ? <LevelAlert level={l} ticker={ticker} px={px} /> : null}</td></tr>
                ))}
              </tbody>
            </table>
          )}
          {official && steps.length > 0 && <p className="ew2-dim">Mốc này chỉ cho biết khi nào cách đếm sai, không phải mức dừng lỗ hay điểm mua bán.</p>}
          <table className="ew2-table" data-testid="ew5-scenarios">
            <caption>Kịch bản có mốc kích hoạt · MÔ TẢ</caption>
            <thead><tr><th scope="col">Mẫu</th><th scope="col">Trạng thái</th><th scope="col">Kích hoạt (đóng cửa)</th><th scope="col">Mục tiêu 1</th><th scope="col">Vô hiệu</th></tr></thead>
            <tbody>
              {scenarios.filter((s) => s.countId === sel.id).map((s) => (
                <tr key={s.scenario.id}><td>{TEMPLATE_TITLE[s.scenario.template]}</td><td>{STATE_LABEL[s.state]}</td><td>{s.scenario.trigger.text}</td>
                  <td>{fmt(s.scenario.targets[0].price)} ({s.scenario.targets[0].label})</td><td>{s.scenario.invalidation.text}</td></tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}
    </>
  );
}

function ProjectView({ count, saved, onSave, onDelete, onToggleVisible, ticker, px }: { count: WaveCount; saved: SavedProjection[]; onSave: ((p: SavedProjection) => void) | null; onDelete: ((id: string) => void) | null; onToggleVisible: ((id: string) => void) | null; ticker: string; px: number | null }) {
  const path = positionPath(count.structure);
  const [wi, setWi] = useState(path.length - 1);
  const work = path[Math.min(wi, path.length - 1)] ?? null;
  const spec = work ? nextWaveSpec(work) : null;
  const band = spec?.kind ? empiricalBands(spec.kind) : null;
  const [ratio, setRatio] = useState<string>("");
  const parsedRatio = readNumber(ratio, band?.p50 ?? 1);
  const r = work && spec && parsedRatio != null ? projectStep(work, { kind: "ratio", ratio: parsedRatio }) : null;
  return (
    <div data-testid="ew5-project">
      <label>Sóng làm việc:{" "}
        <select value={wi} onChange={(e) => setWi(Number(e.target.value))} data-testid="ew5-work">
          {path.map((n, i) => <option key={i} value={i}>{nodeTitle(n)} · từ {n.start.time}</option>)}
        </select>
      </label>
      {!spec ? <p className="ew2-dim">Cấu trúc này đã đủ sóng: chọn bậc khác.</p> : (
        <>
          <p>Bước: sóng <b>{work ? token55(work.pattern, spec.token) : spec.token}</b> ({spec.running ? "đang chạy" : "kế tiếp"}) · đo từ {fmt(spec.from.price)} ({spec.from.time})</p>
          {band ? <p className="ew2-dim">Dải VN {bandTitle(work, band.kind)}: p10 {num2(band.p10)} · p25 {num2(band.p25)} · p50 {num2(band.p50)} · p75 {num2(band.p75)} · p90 {num2(band.p90)} (n = {band.n}; độ phủ 25–75% đã kiểm {pct(band.coverage)}) · sách {num2(band.book)} ({band.page}). Sai số điển hình của một mức: khoảng −26% / +35%.</p> : <p className="ew2-dim">Không có dải VN cho bước này (mẫu không đủ hoặc loại không đo).</p>}
          <label>Tỷ lệ:{" "}<input inputMode="decimal" value={ratio} placeholder={band ? num2(band.p50) : "1,00"} onChange={(e) => setRatio(e.target.value)} data-testid="ew5-ratio" style={{ width: 72 }} /></label>
          {r?.step ? (
            <p data-testid="ew5-proj-result">Kết thúc ở <b>{fmt(r.step.price)}</b> ({num2(r.step.ratio)}×{band ? `, ${BAND_ZONE_VI[bandZone(band, r.step.ratio)]}` : ""})
              {r.trigger ? ` · kích hoạt khi ĐÓNG CỬA vượt ${fmt(r.trigger.price)}` : " · không có mốc kích hoạt (chỉ mô tả)"} · vô hiệu: {r.invalidation?.text}</p>
          ) : <p className="ew2-dim">{parsedRatio == null ? "Tỷ lệ phải là số dương hữu hạn." : r?.reason}</p>}
          {r && r.violations.length ? <p role="alert" data-testid="ew5-reject">⚠ Từ chối: {r.violations.map((v) => v.text).join("; ")} (luật cứng của sách, tr. 10–33)</p> : null}
          {onSave && r?.ok && r.step && work ? (
            <button type="button" className="ew2-btn" data-testid="ew5-save" onClick={() => onSave({ id: `p${Date.now().toString(36)}`, countId: count.id, workStart: work.start.time,
              steps: [{ wave: r.step!.wave, form: r.step!.form, price: r.step!.price, ratio: r.step!.ratio }], createdAt: new Date().toISOString().slice(0, 10), visible: true, follow: false, note: "" })}>Lưu phương án</button>
          ) : null}
        </>
      )}
      {saved.length ? (
        <ul className="ew2-list" data-testid="ew5-saved">{saved.map((p) => (
          <li key={p.id} data-testid="ew5-saved-item">{p.createdAt}: sóng {p.steps.map((s) => `${s.wave} = ${num2(s.ratio)}× → ${fmt(s.price)}`).join(", ")}{" "}
            {onToggleVisible ? <button type="button" className="ew2-btn" aria-pressed={p.visible} data-testid="ew5-visible" onClick={() => onToggleVisible(p.id)} title="Bật/tắt đường chiếu của phương án này trên biểu đồ (thẻ Hiển thị → Đường chiếu)">{p.visible ? <Eye className="ew2-ico" aria-hidden="true" /> : <EyeOff className="ew2-ico" aria-hidden="true" />}{p.visible ? "Đang hiện" : "Ẩn"}</button> : null}{" "}
            <ProjectionFollow count={count} p={p} ticker={ticker} px={px} />{" "}
            {onDelete ? <button type="button" className="ew2-btn" onClick={() => onDelete(p.id)}>Xoá</button> : null}</li>
        ))}</ul>
      ) : null}
    </div>
  );
}

function ReverseView({ counts, close, px }: { counts: WaveCount[]; close: number | null; px: number | null }) {
  const [v, setV] = useState("");
  const price = readPrice(v, close, px) ?? 0;
  const hits = price > 0 ? reverseProject(price, counts) : [];
  return (
    <div data-testid="ew5-reverse">
      <label>Mức giá:{" "}<input inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} data-testid="ew5-price" style={{ width: 96 }} /></label>
      {price > 0 ? <span className="ew2-dim"> đọc là {fmt(price)}{px === 1000 ? " nghìn đồng" : ""}</span> : null}
      {price > 0 ? (
        hits.length ? (
          <table className="ew2-table"><thead><tr><th scope="col">Cách đếm</th><th scope="col">Bậc</th><th scope="col">Sóng · tỷ lệ cần</th><th scope="col">So với dải VN</th></tr></thead>
            <tbody>{hits.map((h, i) => (
              <tr key={i}><td>{h.title}</td><td>{nodeTitle(h.work)}</td><td>{token55(h.work.pattern, h.token)} = {num2(h.ratio)}×{h.violations.length ? " · ⚠ sai luật" : ""}</td><td>{h.zone ? `${BAND_ZONE_VI[h.zone as keyof typeof BAND_ZONE_VI]} (${h.work.pattern === "D3" ? wxyName(h.bandTitle ?? "") : h.bandTitle})` : "—"}</td></tr>
            ))}</tbody></table>
        ) : <p className="ew2-dim">Không cách đếm nào còn hiệu lực có sóng đi tới mức này.</p>
      ) : <p className="ew2-dim">Nhập một giá để xem cách đếm nào, bậc nào cần mức đó.</p>}
    </div>
  );
}
