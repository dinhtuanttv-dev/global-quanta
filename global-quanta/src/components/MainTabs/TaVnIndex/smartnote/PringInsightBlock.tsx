// Pring Insight PI-1 (T-049, 18/12/2026, docs/pring/t049) — khối trong Smart Note, CHỈ hiện khi Gateway bật FEATURE_PRING_INSIGHT.
// Năm phần, phần nào cũng ghi rõ mức bằng chứng:
//   1. Cảnh báo bẫy tăng.
//   2. Bối cảnh: bẫy giảm, giằng co hai chiều.
//   3. Dự báo mô hình kế tiếp: mô hình đang hình thành + bảng chuyển tiếp PCF-1 so với tỷ lệ nền.
//   4. Đồng thuận bộ lọc theo nhóm phụ thuộc.
//   5. Vùng OB gần giá với xác suất OBP.
// Thêm: chuỗi sự kiện và nút "Hiện trên chart".
// Không phải tín hiệu mua / bán. Tắt cờ -> trả null, không gọi mạng: Smart Note y như main.
import { useEffect, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronRight, Eye, EyeOff, GitBranch, Layers, Sparkles } from "lucide-react";
import { useMarketFeatures } from "../../../../hooks/useMarketFeatures";
import { usePringInsight, type Breadth, type ChainKind, type NextForecast, type PringInsightDoc } from "../../../../hooks/usePringInsight";

const pct = (x: number | null | undefined, d = 0) => (x == null || !Number.isFinite(x) ? "—" : `${(x * 100).toFixed(d)}%`);
const num = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? "—" : Math.round(x).toLocaleString("vi-VN"));
const sgn = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? "—" : `${x > 0 ? "+" : ""}${x.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}%`);
const GROUP_VI: Record<string, string> = { G1: "đảo chiều cổ điển", G2: "tam giác / chữ nhật", G3: "nêm / mở rộng", G4: "cờ / tròn / cốc" };
const KIND_VI: Record<ChainKind, string> = { BULL_CONFIRMED: "Mua xác nhận", BEAR_CONFIRMED: "Bán xác nhận", BULL_TRAP: "Bẫy tăng", BEAR_FAILED: "Bán thất bại", TARGET1: "Đạt T1" };
const KIND_TONE: Record<ChainKind, string> = { BULL_CONFIRMED: "text-emerald-300", BEAR_CONFIRMED: "text-rose-300", BULL_TRAP: "text-amber-300", BEAR_FAILED: "text-violet-300", TARGET1: "text-violet-300" };

function Section({ icon, title, tag, children, defaultOpen = true, testId }: { icon: React.ReactNode; title: string; tag?: string; children: React.ReactNode; defaultOpen?: boolean; testId: string }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-md" style={{ background: "var(--q-surface-2)", border: "1px solid var(--q-line-2)" }} data-testid={testId}>
      <button type="button" className="w-full flex items-center gap-1 px-1.5 py-1 text-[11px] text-slate-200" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}{icon}<span className="font-medium">{title}</span>
        {tag && <span className="ml-auto text-[10px] text-slate-400">{tag}</span>}
      </button>
      {open && <div className="px-1.5 pb-1.5 space-y-1 text-[11px] text-slate-300">{children}</div>}
    </div>
  );
}

/** Thanh xác suất so với tỷ lệ nền (vạch mảnh = tỷ lệ nền). */
function ProbBar({ label, p, base, tone }: { label: string; p: number; base: number; tone: string }) {
  return (
    <div className="flex items-center gap-1" title={`${label}: ${pct(p, 1)} · tỷ lệ nền ${pct(base, 1)}`}>
      <span className="w-20 shrink-0 truncate">{label}</span>
      <span className="relative flex-1 h-2 rounded" style={{ background: "var(--q-line-2)" }}>
        <span className={`absolute inset-y-0 left-0 rounded ${tone}`} style={{ width: `${Math.min(100, p * 100)}%` }} />
        <span className="absolute inset-y-[-2px] w-px bg-slate-200" style={{ left: `${Math.min(100, base * 100)}%` }} />
      </span>
      <span className="w-20 text-right tabular-nums">{pct(p, 0)} <span className="text-slate-500">/ {pct(base, 0)}</span></span>
    </div>
  );
}

/** Dự báo kế tiếp (dùng chung cho khung ngày và tuần). */
function NextView({ next, horizon, unit }: { next: NextForecast | null; horizon: number; unit: string }) {
  if (!next) return <p className="text-slate-400">Chưa có mô hình xác nhận trong {horizon} {unit} gần nhất để làm mốc.</p>;
  return (
    <div className="space-y-0.5">
      <p>Sau <b>{next.from.label}</b> ({next.from.cat.startsWith("bull") ? "tăng" : "giảm"}, {next.from.date}, {next.from.barsAgo} {unit} trước) — trong {next.horizonLeft} {unit} còn lại, mô hình xác nhận kế tiếp:</p>
      <ProbBar label="Tăng" p={next.pBull} base={next.baseBull} tone="bg-emerald-400/70" />
      <ProbBar label="Giảm" p={next.pBear} base={next.baseBear} tone="bg-rose-400/70" />
      <ProbBar label="Chưa có" p={next.pNone} base={next.baseNone} tone="bg-slate-400/60" />
      <p className="text-slate-400">Hay gặp nhất: {next.top.slice(0, 3).map((x) => `${x.dir === "bull" ? "tăng" : "giảm"} ${GROUP_VI[x.group] ?? x.group} ${pct(x.p, 0)}`).join(" · ")} (mẫu {next.sample}).</p>
    </div>
  );
}

/** PI-2: độ rộng thị trường (bộ lọc loại trừ mô tả của T-047, đang ghi trước BR-1). */
function BreadthView({ b }: { b: Breadth }) {
  const down = b.state === "DOWN";
  return (
    <div className="space-y-0.5" data-testid="pring-breadth">
      <p>
        {b.br != null ? `${pct(b.br, 0)} mã đủ điều kiện trên MA50` : "—"}{b.chg10 != null ? ` · 10 phiên ${b.chg10 > 0 ? "+" : ""}${(b.chg10 * 100).toFixed(1)} điểm %` : ""}
        <span className="text-slate-500"> ({b.n} mã, {b.dataAsOf ?? "—"}{b.stale ? ", chưa cập nhật phiên mới" : ""})</span>
      </p>
      {b.state && (
        <p className={down ? "text-amber-300" : "text-emerald-300"} data-testid="pring-breadth-state">
          {down ? "Độ rộng đang giảm: tín hiệu mua Pring lúc này lịch sử kém" : "Độ rộng đang tăng"} — {down ? `${sgn(b.stats.down.excessPct)}, PF ${b.stats.down.pf}` : sgn(b.stats.up.excessPct)} ({down ? b.stats.down.note : b.stats.up.note}).
        </p>
      )}
      <p className="text-slate-400">Chỉ để tham khảo: đang ghi trước {b.stats.prereg}. {b.label}.</p>
    </div>
  );
}

export function PringInsightView({ doc, onShow, shown, onJump }: { doc: PringInsightDoc; onShow?: (on: boolean) => void; shown?: boolean; onJump?: (date: string) => void }) {
  const { bullTrap, bearTrap, whipsaw, chain } = doc.context;
  const { forming, next, model } = doc.forecast;
  const c = doc.consensus;
  const jump = (d: string) => (onJump ? <button type="button" className="underline decoration-dotted" onClick={() => onJump(d)}>{d}</button> : <span>{d}</span>);
  return (
    <div className="space-y-1" data-testid="pring-insight">
      <div className="flex items-center gap-1 text-[11px]">
        <Sparkles className="w-3.5 h-3.5 text-amber-300" /><span className="font-semibold text-slate-100">Pring Insight</span>
        <span className="text-slate-400">· {doc.label} · dữ liệu {doc.dataAsOf}{doc.eligibleNow === false ? " · dưới ngưỡng thanh khoản nghiên cứu (GTGD TB20 < 5 tỷ hoặc giá < 5.000)" : ""}</span>
        {onShow && (
          <button type="button" className="ws-btn ml-auto" aria-pressed={!!shown} onClick={() => onShow(!shown)} data-testid="pring-insight-show">
            {shown ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}{shown ? "Tắt trên chart" : "Hiện trên chart"}
          </button>
        )}
      </div>

      {bullTrap && (
        <div className="rounded-md p-1.5 text-[11px]" style={{ background: "rgba(245,158,11,0.10)", border: "1px solid rgba(245,158,11,0.45)" }} data-testid="pring-bull-trap" role="status">
          <p className="flex items-center gap-1 text-amber-200 font-medium"><AlertTriangle className="w-3.5 h-3.5" /> Bẫy tăng: phá vỡ {bullTrap.label ?? ""} đã thất bại</p>
          <p className="text-slate-300">Ngày {jump(bullTrap.date)} ({bullTrap.daysAgo} phiên trước) đóng cửa dưới mức thất bại {num(bullTrap.failLevel)}; mức phá vỡ {num(bullTrap.breakoutLevel)}.
            Giá hiện {num(bullTrap.closeNow)} ({sgn(bullTrap.belowFailPct)} so với mức thất bại){bullTrap.recovered ? " — đã đóng lại trên mức phá vỡ." : "."}</p>
          <p className="text-slate-400">{bullTrap.stats.note}</p>
        </div>
      )}

      <Section icon={<GitBranch className="w-3.5 h-3.5 text-violet-300" />} title="Bối cảnh mô hình trước" tag="mô tả 2022–2024" testId="pring-context">
        {!bearTrap && !whipsaw && <p className="text-slate-400">Không có bẫy giảm hay giằng co trong 20 phiên gần nhất.</p>}
        {bearTrap && (
          <div data-testid="pring-bear-trap">
            <p className="text-emerald-200 font-medium">Bẫy giảm{bearTrap.fast ? " nhanh" : ""}: bán xác nhận rồi mua xác nhận sau {bearTrap.lag} phiên</p>
            <p>Bán: {bearTrap.sell.label} ({jump(bearTrap.sell.date)}) → Mua: {bearTrap.buy.label} ({jump(bearTrap.buy.date)}), mức phá vỡ {num(bearTrap.buy.level)}.</p>
            <p className="text-slate-400">Lịch sử: TB vượt trội T+20 ròng {sgn(bearTrap.stats.excessPct)} (n {bearTrap.stats.n}{bearTrap.stats.pf != null ? `, PF ${bearTrap.stats.pf}` : ""}) so với mọi tín hiệu Pring {sgn(doc.baseline.excessPct)}. {bearTrap.stats.note}</p>
          </div>
        )}
        {whipsaw && (
          <div data-testid="pring-whipsaw">
            <p className="text-violet-200 font-medium">Giằng co hai chiều</p>
            <p>{whipsaw.steps.map((s) => `${KIND_VI[s.kind as ChainKind] ?? s.kind} ${s.date}`).join(" → ")}</p>
            <p className="text-slate-400">Lịch sử: {sgn(whipsaw.stats.excessPct)} (n {whipsaw.stats.n}). {whipsaw.stats.note}</p>
          </div>
        )}
        {chain.length > 0 && (
          <ol className="mt-1 space-y-0.5 border-l pl-2" style={{ borderColor: "var(--q-line-2)" }} data-testid="pring-chain">
            {chain.map((e, i) => (
              <li key={`${e.date}-${e.kind}-${i}`} className={`flex gap-1${e.eligible === false ? " opacity-50" : ""}`} title={e.eligible === false ? "Phiên dưới ngưỡng thanh khoản của nghiên cứu: chỉ hiện, không tính vào bối cảnh và dự báo" : undefined}>
                <span className="tabular-nums text-slate-400 w-[74px] shrink-0">{jump(e.date)}</span>
                <span className={KIND_TONE[e.kind]}>{KIND_VI[e.kind]}</span>
                <span className="truncate text-slate-300">{e.label ?? ""}{e.price != null ? ` · ${num(e.price)}` : ""}{e.eligible === false ? " · thanh khoản thấp" : ""}</span>
              </li>
            ))}
          </ol>
        )}
      </Section>

      <Section icon={<Sparkles className="w-3.5 h-3.5 text-amber-300" />} title="Dự báo mô hình kế tiếp" tag={model.engine} testId="pring-forecast">
        {forming.length > 0 && (
          <div data-testid="pring-forming">
            <p className="text-slate-200">Đang hình thành gần điểm phá vỡ:</p>
            {forming.slice(0, 3).map((f) => (
              <p key={`${f.type}-${f.startDate}`}>• {f.label} ({f.dir === "bull" ? "tăng" : "giảm"}{f.group ? `, ${GROUP_VI[f.group] ?? f.group}` : ""}) — cách đường phá vỡ {num(f.levelNow)} {sgn(f.distancePct)}{f.apexBarsAhead != null && f.apexBarsAhead > 0 ? `, đỉnh tam giác sau ${f.apexBarsAhead} phiên` : ""}</p>
            ))}
          </div>
        )}
        <div data-testid="pring-next"><NextView next={next} horizon={model.horizon} unit="phiên" /></div>
        <p className="text-slate-400" data-testid="pring-forecast-skill">
          Kỹ năng ngoài mẫu ({model.skill.holdout}, {model.skill.nTest} sự kiện, chấm tại phiên xác nhận): Brier skill {pct(model.skill.brierSkill9, 1)} so với tỷ lệ nền, theo hướng {pct(model.skill.brierSkillDir, 1)} — rất thấp, gần tỷ lệ nền. {model.label}.
        </p>
      </Section>

      {doc.weekly && (
        <Section icon={<Sparkles className="w-3.5 h-3.5 text-amber-300" />} title="Dự báo khung tuần" tag={doc.weekly.forecast.model.engine} testId="pring-weekly" defaultOpen={false}>
          {doc.weekly.forecast.forming.length > 0 && (
            <p>Đang hình thành (tuần): {doc.weekly.forecast.forming.slice(0, 2).map((f) => `${f.label} (${f.dir === "bull" ? "tăng" : "giảm"}) ${sgn(f.distancePct)}`).join(" · ")}</p>
          )}
          {doc.weekly.backtest && doc.weekly.backtest.brierSkillDir <= 0 && (
            <p className="text-amber-300" data-testid="pring-weekly-warn"><AlertTriangle className="inline w-3 h-3 mr-0.5" />{doc.weekly.backtest.note} (backtest {doc.weekly.backtest.forecasts} lần: hướng {pct(doc.weekly.backtest.brierSkillDir, 1)} so với nền)</p>
          )}
          <NextView next={doc.weekly.forecast.next} horizon={doc.weekly.forecast.model.horizon} unit="tuần" />
          <p className="text-slate-400">
            Nến tuần tới {doc.weekly.dataAsOf}{doc.weekly.partialDropped ? " (bỏ tuần đang dở)" : ""}. Kỹ năng ngoài mẫu ({doc.weekly.forecast.model.skill.holdout}, {doc.weekly.forecast.model.skill.nTest} sự kiện, chấm tại tuần xác nhận): Brier skill {pct(doc.weekly.forecast.model.skill.brierSkill9, 1)}, theo hướng {pct(doc.weekly.forecast.model.skill.brierSkillDir, 1)}. {doc.weekly.forecast.model.label}.
          </p>
        </Section>
      )}

      {doc.breadth && (
        <Section icon={<Layers className="w-3.5 h-3.5 text-violet-300" />} title="Độ rộng thị trường" tag={doc.breadth.state === "DOWN" ? "đang giảm" : doc.breadth.state === "UP" ? "đang tăng" : "—"} testId="pring-breadth-section">
          <BreadthView b={doc.breadth} />
        </Section>
      )}

      {c && (
        <Section icon={<Layers className="w-3.5 h-3.5 text-emerald-300" />} title="Đồng thuận bộ lọc" tag={`${c.bull} tăng · ${c.bear} giảm (nhóm độc lập)`} testId="pring-consensus" defaultOpen={false}>
          {c.groups.length === 0 ? <p className="text-slate-400">Chưa bộ lọc nào đang có mô hình còn hiệu lực.</p> : c.groups.map((g) => (
            <p key={g.group}><span className={g.dir === "bull" ? "text-emerald-300" : g.dir === "bear" ? "text-rose-300" : "text-amber-300"}>{g.dir === "bull" ? "▲" : g.dir === "bear" ? "▼" : "◆"}</span> {g.label}: {g.sources.join(", ")} ({g.votes} nguồn = 1 phiếu)</p>
          ))}
          <p className="text-slate-400">Điểm ròng {c.net > 0 ? "+" : ""}{c.net} trên {c.votes} nguồn. {c.note} {c.label}.</p>
        </Section>
      )}

      <Section icon={<Layers className="w-3.5 h-3.5 text-violet-300" />} title="Vùng Order Block gần giá" tag={doc.ob.verdict ? (doc.ob.verdict.pass ? "OBP-r1 đạt" : "OBP-r1 KHÔNG ĐẠT") : "OBP-r1 chưa có"} testId="pring-ob" defaultOpen={false}>
        {doc.ob.zones.length === 0 ? <p className="text-slate-400">Không có OB còn hiệu lực trong ±8% quanh giá.</p> : doc.ob.zones.map((z) => (
          <p key={`${z.dir}-${z.date}`}>
            <span className={z.dir === "bull" ? "text-emerald-300" : "text-rose-300"}>{z.dir === "bull" ? "OB cầu" : "OB cung"}</span> {num(z.bottom)}–{num(z.top)} ({sgn(z.distancePct)}, từ {z.date}{z.touched ? ", đã chạm" : ""})
            {z.p != null ? ` · xác suất giữ vùng ${pct(z.p, 0)} (nền ${pct(z.prior, 0)})` : ""}
            {z.matches.length > 0 && <span className="text-amber-200"> · trùng {z.matches.join(", ")}</span>}
          </p>
        ))}
        <p className="text-slate-400">Xác suất OBP chỉ mô tả: kiểm định OBP-r1 {doc.ob.verdict?.pass ? "đạt" : "không đạt"} (Brier skill {doc.ob.verdict?.skill ?? "—"}).</p>
      </Section>

      <p className="text-[10px] text-slate-500">Pring Insight đọc lại kết quả của engine Pring, không đổi trạng thái, mức dừng hay điểm của bộ lọc nào. Không phải khuyến nghị mua / bán.</p>
    </div>
  );
}

/** Khối trong Smart Note: tự kiểm cờ; tắt cờ -> null (không gọi mạng). */
/**
 * `shown` + `onShownChange` (tuỳ chọn): trạng thái "Hiện trên chart" do cha giữ, dùng chung cho nhiều bản khối cùng lúc
 * (inspector, cổ điển, sheet Thêm) -> các bản ghi cùng một giá trị, bản unmount không xoá mốc. Không truyền -> tự giữ.
 */
export default function PringInsightBlock({ ticker, shown: shownProp, onShownChange, onMarkers, onJump }: {
  ticker: string; shown?: boolean; onShownChange?: (v: boolean) => void; onMarkers?: (doc: PringInsightDoc | null) => void; onJump?: (date: string) => void;
}) {
  const features = useMarketFeatures();
  const on = features.pringInsight === true;
  const { data, error, isLoading } = usePringInsight(ticker, on);
  const controlled = shownProp !== undefined;
  const [shownLocal, setShownLocal] = useState(false);
  const shown = controlled ? shownProp : shownLocal;
  const setShown = controlled ? (v: boolean) => onShownChange?.(v) : setShownLocal;
  useEffect(() => { if (!controlled) setShownLocal(false); }, [ticker, controlled]);
  useEffect(() => { if (on) onMarkers?.(shown && data ? data : null); }, [on, shown, data]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (!controlled) onMarkers?.(null); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!on) return null;
  if (isLoading) return <p className="text-[11px] text-slate-400" data-testid="pring-insight-loading">Đang tính Pring Insight…</p>;
  if (error || !data) return <p className="text-[11px] text-slate-500" data-testid="pring-insight-error">Pring Insight: {error?.message ?? "chưa có dữ liệu"}</p>;
  return <PringInsightView doc={data} shown={shown} onShow={onMarkers ? setShown : undefined} onJump={onJump} />;
}
