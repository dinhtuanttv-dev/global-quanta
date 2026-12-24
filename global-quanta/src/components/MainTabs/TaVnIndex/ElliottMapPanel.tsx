// Elliott Pro v5 · EV2 + EV3 (24/12/2026, docs/elliott-pro-v5/04) — thẻ "Bản đồ cấu trúc sóng". Chỉ hiện khi cờ elliottMap bật.
//   Thư viện cách đếm có vòng đời (ghim 👁) · cây cấu trúc · sơ đồ mẫu hình (SVG) · vô hiệu cứng · kịch bản ew-scn-1.0 có kích hoạt ·
//   chiếu sóng có ràng buộc luật + dải VN đã kiểm độ phủ · "Tới một mức". MÔ TẢ · chưa kiểm định (SC-r1 / PJ-r1 chưa chạy).
//   Bản đồ dựng ở trình duyệt (~16 ms) trên lịch sử dài; thư viện engine của Gateway (sổ v5) làm "phiên trước" để giữ ổn định.
import { useCallback, useMemo, useState } from "react";
import useSWR from "swr";
import { fetchMarketJson, isMarketGatewayEnabled } from "../../../services/marketDataClient";
import { getAccessToken } from "../../../services/api";
import { STATE_LABEL, TEMPLATE_TITLE } from "../../../lib/quant-core/elliott/v3/scenarios";
import { DEGREE_VI } from "../../../lib/quant-core/elliott/v4/panelModel";
import { PATTERN_NAME } from "../../../lib/quant-core/elliott/patterns";
import {
  BAND_TITLE, BAND_ZONE_VI, bandZone, buildElliottMap, empiricalBands, nextWaveSpec, pointsOf, positionPath, projectBand, projectStep,
  reverseProject, type CountScenario, type StructNode, type WaveCount,
} from "../../../lib/quant-core/elliott/v5";

interface Bar { date: string; open: number; high: number; low: number; close: number; volume?: number }
interface UserMap { symbol: string; pins: string[]; projections: SavedProjection[]; updatedAt: string | null }
interface SavedProjection { id: string; countId: string; workStart: string; steps: { wave: string; form: string; price: number; ratio: number }[]; createdAt: string; visible: boolean; follow: boolean; note: string }
interface EngineResp { library: { counts: WaveCount[] } | null }
interface SummaryResp { closed: number; closedSymbols: number; enough: boolean; score: { random: { z: number | null; hitRate: number | null; expectedRate: number | null }; placebo: { z: number | null; placeboHit: number | null } } | null; projections: { closed: number; cover2575: number | null } }

const fmt = (v: number) => Math.round(v).toLocaleString("vi-VN");
const pct = (v: number | null | undefined) => (v == null ? "—" : `${(v * 100).toFixed(1).replace(".", ",")}%`);
const num2 = (v: number) => v.toFixed(2).replace(".", ",");
const STATUS_VI: Record<WaveCount["status"], string> = { developing: "ĐANG CHẠY", finished: "ĐÃ XONG", stretched: "KÉO GIÃN", invalidated: "VÔ HIỆU", archived: "LƯU TRỮ" };
const nodeTitle = (n: StructNode) => `${n.pattern ? PATTERN_NAME[n.pattern] : n.kind === "motive" ? "Sóng đẩy" : "Điều chỉnh"} ${(n.children[0]?.dir ?? n.dir) > 0 ? "↑" : "↓"} · ${DEGREE_VI[n.degree]}`;

async function authCall<T>(path: string, init?: RequestInit): Promise<T | null> {
  if (!isMarketGatewayEnabled()) return null;
  const token = await getAccessToken().catch(() => null);
  if (!token) return null;
  return fetchMarketJson<T>(path, {}, { ...init, headers: { ...(init?.headers ?? {}), authorization: `Bearer ${token}`, ...(init?.body ? { "content-type": "application/json" } : {}) } });
}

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

function Tree({ n, depth = 0 }: { n: StructNode; depth?: number }) {
  const kids = n.children.filter((c) => c.kind !== "leg");
  return (
    <li>
      <span>{n.label ? <b>{n.label} </b> : null}{nodeTitle(n)} · {n.start.time} → {n.end.time}{n.complete ? "" : " · đang chạy"}</span>
      {kids.length && depth < 3 ? <ul className="ew2-list">{kids.map((c, i) => <Tree key={i} n={c} depth={depth + 1} />)}</ul> : null}
    </li>
  );
}

export default function ElliottMapPanel({ ticker, bars }: { ticker: string; bars: Bar[] | null }) {
  const [tab, setTab] = useState<"lib" | "proj" | "rev">("lib");
  const gw = isMarketGatewayEnabled();
  const eng = useSWR<EngineResp | null>(gw ? ["ew5-engine", ticker] : null, () => fetchMarketJson<EngineResp>("/api/market/elliott/map/engine", { symbol: ticker }).catch(() => null), { revalidateOnFocus: false });
  const sum = useSWR<SummaryResp | null>(gw ? "ew5-summary" : null, () => fetchMarketJson<SummaryResp>("/api/market/elliott/map/summary").catch(() => null), { revalidateOnFocus: false });
  const user = useSWR<UserMap | null>(gw ? ["ew5-user", ticker] : null, () => authCall<UserMap>(`/api/market/elliott/map/library?symbol=${encodeURIComponent(ticker)}`).catch(() => null), { revalidateOnFocus: false });
  const pins = useMemo(() => user.data?.pins ?? [], [user.data]);
  const map = useMemo(() => {
    if (!bars || bars.length < 120) return null;
    const candles = bars.map((b) => ({ time: b.date, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume ?? 0 }));
    const prev = (Array.isArray(eng.data?.library?.counts) ? eng.data!.library!.counts : []).map((c) => ({ ...c, pinned: pins.includes(c.id) }));
    return buildElliottMap(candles, { symbol: ticker, prev });
  }, [bars, ticker, eng.data, pins]);
  const [pick, setPick] = useState<string | null>(null);
  const counts = map?.counts ?? [];
  const sel = counts.find((c) => c.id === pick) ?? counts.find((c) => c.id === map?.activeId) ?? counts[0] ?? null;
  const save = useCallback(async (next: Pick<UserMap, "pins" | "projections">) => {
    const r = await authCall<UserMap>(`/api/market/elliott/map/library?symbol=${encodeURIComponent(ticker)}`, { method: "PUT", body: JSON.stringify({ ...next, baseUpdatedAt: user.data?.updatedAt ?? null }) }).catch(() => null);
    if (r) await user.mutate(r, false); else await user.mutate();
  }, [ticker, user]);
  const togglePin = (id: string) => { const p = pins.includes(id) ? pins.filter((x) => x !== id) : [...pins, id]; void save({ pins: p, projections: user.data?.projections ?? [] }); };

  if (!map) return <p className="ew2-dim" data-testid="ew5-empty">Đang tải lịch sử dài để dựng bản đồ…</p>;
  if (map.error && !counts.length) return <p className="ew2-dim" data-testid="ew5-error">Chưa dựng được bản đồ: {map.error}</p>;
  const sc = sum.data?.score;
  return (
    <div data-testid="ew5-map">
      <p className="ew2-dim"><b>MÔ TẢ · chưa kiểm định.</b> Dải tỷ lệ theo dữ liệu VN trước 2025 (đã kiểm độ phủ 2020–2024); kịch bản dùng vòng đời ew-scn-1.0 (kích hoạt theo giá đóng cửa).</p>
      <div className="ew2-views" role="tablist" aria-label="Bản đồ cấu trúc sóng">
        {([["lib", "Thư viện"], ["proj", "Chiếu sóng"], ["rev", "Tới một mức"]] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} aria-pressed={tab === k} className="ew2-btn" onClick={() => setTab(k)} data-testid={`ew5-tab-${k}`}>{l}</button>
        ))}
      </div>
      {tab === "lib" ? <LibraryView counts={counts} sel={sel} pins={pins} onPick={setPick} onPin={user.data ? togglePin : null} scenarios={map.scenarios} /> : null}
      {tab === "proj" && sel ? <ProjectView count={sel} saved={(user.data?.projections ?? []).filter((p) => p.countId === sel.id)}
        onSave={user.data ? (p) => void save({ pins, projections: [...(user.data?.projections ?? []), p] }) : null}
        onDelete={user.data ? (id) => void save({ pins, projections: (user.data?.projections ?? []).filter((p) => p.id !== id) }) : null} /> : null}
      {tab === "rev" ? <ReverseView counts={counts} /> : null}
      <p className="ew2-dim" data-testid="ew5-ledger">Sổ ghi tiến ew-scn-v5: {sum.data && Number.isFinite(sum.data.closed) ? `${sum.data.closed} kịch bản đã đóng từ ${sum.data.closedSymbols} mã` : "chưa có"}
        {sc?.random?.z != null ? ` · đạt ${pct(sc.random.hitRate)} so với ngẫu nhiên ${pct(sc.random.expectedRate)} (z ${num2(sc.random.z)}) · so với chuẩn giả z ${sc.placebo?.z != null ? num2(sc.placebo.z) : "—"}` : ""}
        {sum.data && sum.data.enough === false ? " · chưa đủ mẫu cho SC-r1 (≥ 300 từ ≥ 30 mã)" : ""}. Kiểm ngược 2016–2024: hơn ngẫu nhiên (z 4,57) nhưng không hơn chuẩn giả (z 0,19).</p>
    </div>
  );
}

function LibraryView({ counts, sel, pins, onPick, onPin, scenarios }: { counts: WaveCount[]; sel: WaveCount | null; pins: string[]; onPick: (id: string) => void; onPin: ((id: string) => void) | null; scenarios: CountScenario[] }) {
  const work = sel ? positionPath(sel.structure) : [];
  const last = work[work.length - 1] ?? null;
  const pb = last ? projectBand(last) : null;
  return (
    <>
      <table className="ew2-table" data-testid="ew5-library">
        <caption>1. Thư viện cách đếm ({counts.length})</caption>
        <thead><tr><th scope="col">Cách đếm</th><th scope="col">Trạng thái</th><th scope="col">Nguồn · hạng</th><th scope="col">Từ · giữ tới</th><th scope="col">Theo dõi</th></tr></thead>
        <tbody>
          {counts.map((c) => (
            <tr key={c.id} aria-selected={sel?.id === c.id} data-testid="ew5-count">
              <td><button type="button" className="ew2-btn" aria-pressed={sel?.id === c.id} onClick={() => onPick(c.id)}>{c.title}</button></td>
              <td title={c.statusReason ?? ""}>{STATUS_VI[c.status]}{c.statusReason && c.status !== "finished" ? <span className="ew2-dim"> · {c.statusReason}</span> : null}</td>
              <td>{c.source === "engine" ? "máy" : "của tôi"} · {c.rank ?? "—"}</td>
              <td>{c.structure.start.time} · {c.keptAt}</td>
              <td>{onPin ? <button type="button" className="ew2-btn" aria-pressed={pins.includes(c.id)} onClick={() => onPin(c.id)} title="Ghim: cách đếm giữ vai 'đang theo dõi' cho tới khi bị vô hiệu thật">{pins.includes(c.id) ? "👁 Đang ghim" : "Ghim"}</button> : <span className="ew2-dim">đăng nhập để ghim</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {sel ? (
        <>
          <h4 className="ew2-q">2. Cây cấu trúc · {sel.title}</h4>
          <ul className="ew2-list" data-testid="ew5-tree"><Tree n={sel.structure} /></ul>
          {last ? (
            <>
              <h4 className="ew2-q">3. Sơ đồ mẫu hình · {nodeTitle(last)}</h4>
              <PatternSketch s={last} band={pb ? { p25: pb.p25, p75: pb.p75 } : null} />
              {pb ? <p className="ew2-dim">Sóng {pb.spec.token} {pb.spec.running ? "đang chạy" : "kế tiếp"}: dải 25–75% {fmt(pb.p25)} – {fmt(pb.p75)} ({BAND_TITLE[pb.band.kind]} {num2(pb.band.p25)}–{num2(pb.band.p75)}×, n = {pb.band.n}, độ phủ đã kiểm {pct(pb.band.coverage)}) · tâm sách {fmt(pb.book)} ({num2(pb.band.book)}×, {pb.band.page})</p> : null}
            </>
          ) : null}
          <p data-testid="ew5-hard-inv"><b>Vô hiệu cứng của cả cách đếm:</b> {sel.hardInvalidation ? `${sel.hardInvalidation.side === "below" ? "thủng" : "vượt"} ${fmt(sel.hardInvalidation.price)} — ${sel.hardInvalidation.text} (sách tr. 10–11)` : "—"}</p>
          <table className="ew2-table" data-testid="ew5-scenarios">
            <caption>Kịch bản có kích hoạt (ew-scn-1.0) · MÔ TẢ</caption>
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

function ProjectView({ count, saved, onSave, onDelete }: { count: WaveCount; saved: SavedProjection[]; onSave: ((p: SavedProjection) => void) | null; onDelete: ((id: string) => void) | null }) {
  const path = positionPath(count.structure);
  const [wi, setWi] = useState(path.length - 1);
  const work = path[Math.min(wi, path.length - 1)] ?? null;
  const spec = work ? nextWaveSpec(work) : null;
  const band = spec?.kind ? empiricalBands(spec.kind) : null;
  const [ratio, setRatio] = useState<string>("");
  const r = work && spec ? projectStep(work, { kind: "ratio", ratio: Number(ratio.replace(",", ".")) || band?.p50 || 1 }) : null;
  return (
    <div data-testid="ew5-project">
      <label>Sóng làm việc:{" "}
        <select value={wi} onChange={(e) => setWi(Number(e.target.value))} data-testid="ew5-work">
          {path.map((n, i) => <option key={i} value={i}>{nodeTitle(n)} · từ {n.start.time}</option>)}
        </select>
      </label>
      {!spec ? <p className="ew2-dim">Cấu trúc này đã đủ sóng: chọn bậc khác.</p> : (
        <>
          <p>Bước: sóng <b>{spec.token}</b> ({spec.running ? "đang chạy" : "kế tiếp"}) · đo từ {fmt(spec.from.price)} ({spec.from.time})</p>
          {band ? <p className="ew2-dim">Dải VN {BAND_TITLE[band.kind]}: p10 {num2(band.p10)} · p25 {num2(band.p25)} · p50 {num2(band.p50)} · p75 {num2(band.p75)} · p90 {num2(band.p90)} (n = {band.n}; độ phủ 25–75% đã kiểm {pct(band.coverage)}) · sách {num2(band.book)} ({band.page}). Sai số điển hình của một mức: khoảng −26% / +35%.</p> : <p className="ew2-dim">Không có dải VN cho bước này (mẫu không đủ hoặc loại không đo).</p>}
          <label>Tỷ lệ:{" "}<input inputMode="decimal" value={ratio} placeholder={band ? num2(band.p50) : "1,00"} onChange={(e) => setRatio(e.target.value)} data-testid="ew5-ratio" style={{ width: 72 }} /></label>
          {r?.step ? (
            <p data-testid="ew5-proj-result">Kết thúc ở <b>{fmt(r.step.price)}</b> ({num2(r.step.ratio)}×{band ? `, ${BAND_ZONE_VI[bandZone(band, r.step.ratio)]}` : ""})
              {r.trigger ? ` · kích hoạt khi ĐÓNG CỬA vượt ${fmt(r.trigger.price)}` : " · không có mốc kích hoạt (chỉ mô tả)"} · vô hiệu: {r.invalidation?.text}</p>
          ) : <p className="ew2-dim">{r?.reason}</p>}
          {r && r.violations.length ? <p role="alert" data-testid="ew5-reject">⚠ Từ chối: {r.violations.map((v) => v.text).join("; ")} (luật cứng của sách, tr. 10–33)</p> : null}
          {onSave && r?.ok && r.step && work ? (
            <button type="button" className="ew2-btn" data-testid="ew5-save" onClick={() => onSave({ id: `p${Date.now().toString(36)}`, countId: count.id, workStart: work.start.time,
              steps: [{ wave: r.step!.wave, form: r.step!.form, price: r.step!.price, ratio: r.step!.ratio }], createdAt: new Date().toISOString().slice(0, 10), visible: true, follow: false, note: "" })}>Lưu phương án</button>
          ) : null}
        </>
      )}
      {saved.length ? (
        <ul className="ew2-list" data-testid="ew5-saved">{saved.map((p) => (
          <li key={p.id}>{p.createdAt}: sóng {p.steps.map((s) => `${s.wave} = ${num2(s.ratio)}× → ${fmt(s.price)}`).join(", ")} {onDelete ? <button type="button" className="ew2-btn" onClick={() => onDelete(p.id)}>Xoá</button> : null}</li>
        ))}</ul>
      ) : null}
    </div>
  );
}

function ReverseView({ counts }: { counts: WaveCount[] }) {
  const [v, setV] = useState("");
  const price = Number(v.replace(/\./g, "").replace(",", "."));
  const hits = price > 0 ? reverseProject(price, counts) : [];
  return (
    <div data-testid="ew5-reverse">
      <label>Mức giá:{" "}<input inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} data-testid="ew5-price" style={{ width: 96 }} /></label>
      {price > 0 ? (
        hits.length ? (
          <table className="ew2-table"><thead><tr><th scope="col">Cách đếm</th><th scope="col">Bậc</th><th scope="col">Sóng · tỷ lệ cần</th><th scope="col">So với dải VN</th></tr></thead>
            <tbody>{hits.map((h, i) => (
              <tr key={i}><td>{h.title}</td><td>{nodeTitle(h.work)}</td><td>{h.token} = {num2(h.ratio)}×{h.violations.length ? " · ⚠ sai luật" : ""}</td><td>{h.zone ? `${BAND_ZONE_VI[h.zone as keyof typeof BAND_ZONE_VI]} (${h.bandTitle})` : "—"}</td></tr>
            ))}</tbody></table>
        ) : <p className="ew2-dim">Không cách đếm nào còn hiệu lực có sóng đi tới mức này.</p>
      ) : <p className="ew2-dim">Nhập một giá để xem cách đếm nào, bậc nào cần mức đó.</p>}
    </div>
  );
}
