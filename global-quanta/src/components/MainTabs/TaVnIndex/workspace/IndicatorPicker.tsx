"use client";
// TA-T5 (28/11/2026, docs/ta-tradingview §T5) — hộp "Chỉ báo" như TradingView: ô tìm (theo tên + từ khoá tiếng Việt / tiếng Anh),
// nhóm, Yêu thích (★, nhớ theo trình duyệt), bật / tắt từng lớp và chỉnh tham số ngay trong hộp (cột phải).
// Chỉ là một lối vào khác của cùng LayerManager + IndicatorSettings: menu "Lớp & pane" cũ giữ nguyên (hợp đồng E2E data-layer).
import { useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import { Search, Settings2, Star } from "lucide-react";
import type { LayerKey, LayerState } from "../../../../lib/ta-command-center/LayerManager";
import { Modal } from "./ui";
import { LAYER_LABEL } from "./LayerMenu";
import IndicatorSettingsForm, { type Section } from "./IndicatorSettingsForm";
import PlotStyleForm from "./PlotStyleForm";
import StudyForm from "./StudyForm";
import { STUDY_OF_LAYER, V2_INFO, type Study, type StudyType } from "../../../../lib/ta-command-center/chart/studies";
import { PLOT_SPEC, type PlotStyles } from "../../../../lib/ta-command-center/chart/plotStyles";

type Group = "fav" | "trend" | "momentum" | "volume" | "volatility" | "method" | "elliott" | "drawing";
const GROUPS: { id: Group | "all"; label: string }[] = [
  { id: "all", label: "Tất cả" }, { id: "fav", label: "Yêu thích" }, { id: "trend", label: "Xu hướng" }, { id: "momentum", label: "Động lượng" },
  { id: "volume", label: "Khối lượng & dòng tiền" }, { id: "volatility", label: "Biến động" }, { id: "method", label: "Phương pháp" },
  { id: "elliott", label: "Elliott" }, { id: "drawing", label: "Hình vẽ tay" },
];

/** Danh mục: nhóm · mô tả ngắn · từ khoá tìm (có cả tên tiếng Anh như TradingView) · mục tham số (nếu có). */
export const CATALOG: { key: LayerKey; group: Exclude<Group, "fav">; desc: string; kw: string; settings?: Section }[] = [
  { key: "maSet", group: "trend", desc: "Bốn đường trung bình động, chỉnh chu kỳ / EMA–SMA–WMA", kw: "ma ema sma wma moving average weighted đường trung bình", settings: "ma" },
  { key: "ichimoku", group: "trend", desc: "Mây Ichimoku (mặc định 9 / 26 / 52, dịch 26)", kw: "ichimoku cloud mây kinko hyo", settings: "ichimoku" },
  { key: "supertrend", group: "trend", desc: "Xu hướng theo ATR", kw: "supertrend", settings: "supertrend" },
  { key: "psar", group: "trend", desc: "Điểm dừng và đảo chiều", kw: "parabolic sar psar", settings: "psar" },
  { key: "adx", group: "trend", desc: "Sức mạnh xu hướng + DI±", kw: "adx dmi directional movement", settings: "adx" },
  { key: "rsi", group: "momentum", desc: "Chỉ số sức mạnh tương đối", kw: "rsi relative strength", settings: "rsi" },
  { key: "macd", group: "momentum", desc: "Hội tụ / phân kỳ trung bình động", kw: "macd convergence divergence", settings: "macd" },
  { key: "stoch", group: "momentum", desc: "Dao động ngẫu nhiên %K / %D", kw: "stochastic stoch oscillator", settings: "stoch" },
  { key: "stochRsi", group: "momentum", desc: "Stochastic của RSI", kw: "stoch rsi stochastic", settings: "stochRsi" },
  { key: "cci", group: "momentum", desc: "Chỉ số kênh hàng hoá (±100)", kw: "cci commodity channel index", settings: "cci" },
  { key: "willr", group: "momentum", desc: "Williams %R (−20 / −80)", kw: "williams %r willr percent range", settings: "willr" },
  { key: "mfi", group: "volume", desc: "Chỉ số dòng tiền (RSI có khối lượng)", kw: "mfi money flow dòng tiền", settings: "mfi" },
  { key: "volume", group: "volume", desc: "Khối lượng (pane riêng / chồng giá)", kw: "volume khối lượng kl vol" },
  { key: "volMa", group: "volume", desc: "Đường TB khối lượng trên pane KL (cần bật Khối lượng)", kw: "volume ma vol ma20 trung bình khối lượng", settings: "volMa" },
  { key: "obv", group: "volume", desc: "Khối lượng cân bằng", kw: "obv on balance volume" },
  { key: "vprofile", group: "volume", desc: "Phân bổ khối lượng theo giá", kw: "volume profile vpvr poc", settings: "vprofile" },
  { key: "avwap", group: "volume", desc: "VWAP neo theo mốc", kw: "vwap anchored avwap", settings: "avwap" },
  { key: "orderflow", group: "volume", desc: "Delta + CVD (ước lượng)", kw: "order flow delta cvd" },
  { key: "foreign", group: "volume", desc: "Khối ngoại ròng + luỹ kế", kw: "khối ngoại foreign nước ngoài" },
  { key: "bollinger", group: "volatility", desc: "Dải Bollinger", kw: "bollinger bands bb", settings: "bollinger" },
  { key: "atr", group: "volatility", desc: "Biên độ thực trung bình", kw: "atr average true range biến động", settings: "atr" },
  { key: "msgarch", group: "volatility", desc: "Dải rủi ro MS-GARCH 20 phiên", kw: "msgarch garch rủi ro risk" },
  { key: "smcMsb", group: "method", desc: "Cấu trúc thị trường — đoạn MSB / CHoCH từ đỉnh–đáy bị phá tới nến phá", kw: "msb bos choch market structure break cấu trúc smc" },
  { key: "smcOb", group: "method", desc: "Order Block — vùng + vòng tròn nến gốc (mô tả; OBP-r1 không đạt nên không ghi %)", kw: "order block ob smc khối lệnh" },
  { key: "smcObHist", group: "method", desc: "Order Block đã thủng / hết hạn — vẽ mờ (cần bật Order Block)", kw: "order block thủng breaker lịch sử" },
  { key: "smcObStats", group: "method", desc: "Thẻ Thống kê OB — kết quả kiểm định OBP-r1 + OB của mã", kw: "thống kê order block obp xác suất" },
  { key: "smc", group: "method", desc: "Smart Money Concepts", kw: "smc order block fvg bos choch" },
  { key: "vsa", group: "method", desc: "Phân tích giá – khối lượng", kw: "vsa volume spread" },
  { key: "wyckoff", group: "method", desc: "Wyckoff vùng nén (v2, mặc định) — range theo độ nén giá, chỉ vẽ nhánh khớp pha", kw: "wyckoff vung nen v2" },
  { key: "wyckoffPro", group: "method", desc: "Wyckoff Pro — range, sự kiện, pha A–E · khung Ngày/Tuần (thử nghiệm · mô tả, WY-r1 không đạt)", kw: "wyckoff pro range spring sos phase pha so do mau" },
  { key: "wyckoffProFailed", group: "method", desc: "Wyckoff Pro — hiện cả cấu trúc đã thất bại (cần bật Wyckoff Pro)", kw: "wyckoff pro that bai failed" },
  { key: "pring", group: "method", desc: "Mô hình giá (Pattern Scanner v2)", kw: "pring pattern mô hình" },
  { key: "structure", group: "method", desc: "Cấu trúc thị trường đa khung", kw: "mtf structure cấu trúc" },
  { key: "priceAction", group: "method", desc: "Price Action (pa-book-2) — vùng hỗ trợ / kháng cự theo biên từng phiên, HH/HL/LH/LL, mẫu nến tại vùng, setup kích hoạt / cắt lỗ / mục tiêu · khung Ngày/Tuần (mô tả, PA-VOL-r1 không đạt)", kw: "price action pa pin bar inside bar hỗ trợ kháng cự setup vùng" },
  { key: "corporate", group: "method", desc: "Sự kiện quyền trên chart", kw: "corporate sự kiện quyền cổ tức" },
  { key: "elliottPro", group: "elliott", desc: "Elliott Pro (cây sóng + kịch bản)", kw: "elliott pro wave sóng" },
  { key: "elliottV4", group: "elliott", desc: "Nhãn sóng theo bậc, vô hiệu, vùng mục tiêu (thử nghiệm)", kw: "elliott v4 bậc degree wave sóng" },
  { key: "elliottMine", group: "elliott", desc: "Cách đếm sóng của tôi", kw: "elliott mine của tôi" },
  { key: "elliottOsc", group: "elliott", desc: "Elliott Oscillator 5 / 35", kw: "elliott oscillator eo" },
  { key: "trendline", group: "drawing", desc: "Hiện / ẩn trendline đã vẽ", kw: "trendline đường xu hướng" },
  { key: "demandzone", group: "drawing", desc: "Hiện / ẩn vùng đã vẽ", kw: "zone demand vùng" },
  { key: "elliott", group: "drawing", desc: "Hiện / ẩn sóng vẽ tay", kw: "elliott vẽ tay" },
];
/** T-238 (cờ mtfBaseMap): lớp Nền giá, đặt ngay sau Cấu trúc MTF. Cờ tắt -> đúng CATALOG của main. */
const CATALOG_BASE_MAP: typeof CATALOG = CATALOG.flatMap((c) => (c.key === "structure" ? [c, { key: "baseMap" as const, group: "method" as const, desc: "Nền giá — mọi nền đã qua, pivot, phá vỡ, mốc +20% / +30%, cắt lỗ tham chiếu, giai đoạn theo MA150 (mô tả, chưa kiểm định)", kw: "nền giá base pivot breakout phá vỡ vcp giai đoạn stage" }] : [c]));
/** T-253 (cờ taSeason): pane Mùa vụ, đặt cuối nhóm xu hướng. */
const SEASON_ROW: (typeof CATALOG)[number] = { key: "season", group: "trend", desc: "Mùa vụ — đường giá từng năm trong 5 hoặc 10 năm trước, chồng theo lịch; làm nổi khoảng thời gian các năm đi giống nhau (mô tả quá khứ, không phải tín hiệu)", kw: "mùa vụ thời vụ seasonality seasonal seasonals tháng 5 năm 10 năm" };
const withSeason = (rows: typeof CATALOG): typeof CATALOG => rows.flatMap((c) => (c.key === "adx" ? [c, SEASON_ROW] : [c]));
/** T-292 (cờ taTimeEvents): đặt ngay sau ADX / Mùa vụ. */
const TIME_ROW: (typeof CATALOG)[number] = { key: "timeEvents", group: "trend", desc: "Thời điểm và sự kiện — ngày công bố, phiên cuối còn quyền, GDKHQ, tiền về, KQKD dự kiến; mua phiên nào thì hàng về phiên nào (mô tả, không phải tín hiệu)", kw: "thời điểm sự kiện cổ tức gdkhq quyền kqkd kết quả kinh doanh t+2 hàng về event dividend earnings" };
const CATALOG_SEASON = withSeason(CATALOG), CATALOG_BASE_MAP_SEASON = withSeason(CATALOG_BASE_MAP);
/** T-330 (cờ taVolumeSmart): đặt ngay sau TB khối lượng. */
const VOL_SMART_ROW: (typeof CATALOG)[number] = { key: "volSmart", group: "volume", desc: "Độ bất thường, thoả thuận, khoá trần / sàn, khối lượng lớn mà giá đứng, thử lại đỉnh / đáy, nhịp cùng giờ — tất cả trong khung khối lượng, khung Ngày (mô tả, chưa kiểm định)", kw: "khối lượng thông minh smart volume bất thường rvol đột biến cạn kiệt thoả thuận" };
/** T-150 (C6, cờ taStudiesV2): 10 chỉ báo chỉ có dạng "bản" (không có lớp gốc) — chọn để thêm / chỉnh bản ở cột phải. */
export const V2_CATALOG: { type: StudyType; group: Exclude<Group, "fav"> }[] = [
  { type: "keltner", group: "volatility" }, { type: "donchian", group: "volatility" }, { type: "vwap", group: "volume" }, { type: "ad", group: "volume" },
  { type: "roc", group: "momentum" }, { type: "trix", group: "momentum" }, { type: "aroon", group: "trend" }, { type: "linreg", group: "trend" },
  { type: "pivot", group: "method" }, { type: "fractals", group: "method" },
];
const FAV_KEY = "gq.ta.indicatorFav.v1";
const norm = (x: string) => x.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");

export default function IndicatorPicker({ open, onClose, state, onToggle, settings, focus, plotStyle, studies, studiesV2, baseMap = false, drawV2 = false, season = false, timeEvents = false, volSmart = false }: {
  /** T-238: cờ mtfBaseMap — có lớp Nền giá trong danh sách. */ baseMap?: boolean;
  /** T-249: cờ taDrawV2 — hình vẽ tay không còn là lớp bật / tắt. */ drawV2?: boolean;
  /** T-253: cờ taSeason — có Mùa vụ trong danh sách. */ season?: boolean;
  /** T-292: cờ taTimeEvents. */ timeEvents?: boolean;
  /** T-330: cờ taVolumeSmart. */ volSmart?: boolean;
  open: boolean; onClose: () => void; state: LayerState; onToggle: (k: LayerKey) => void;
  settings: Omit<ComponentProps<typeof IndicatorSettingsForm>, "initial" | "only">;
  /** Mở thẳng tới chỉ báo này (nút ⚙ trên chú giải). */
  focus?: LayerKey | null;
  /** T-143 (cờ taIndicatorStyle): có -> thêm tab "Kiểu dáng" (màu, độ dày, nét, hiện / ẩn). Không có -> hộp y như trước. */
  plotStyle?: { styles: PlotStyles; onChange: (next: PlotStyles) => void; labels?: Partial<Record<LayerKey, Record<string, string>>> };
  /** T-147 (cờ taMultiStudy): có -> mục "Bản thêm" ở chỉ báo hỗ trợ (MA, BB, RSI, CCI, MFI, Williams %R, ATR, Stoch). Không có -> y như trước. */
  studies?: { list: Study[]; onChange: (next: Study[]) => void };
  /** T-150 (cờ taStudiesV2, cần `studies`): có -> thêm 10 chỉ báo mới vào danh sách; `focus` = mở thẳng tới loại này (⚙ chú giải). Không có -> y như trước. */
  studiesV2?: { focus?: StudyType | null };
}) {
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<Group | "all">("all");
  const [sel, setSel] = useState<LayerKey | null>(null);
  const [tab, setTab] = useState<"inputs" | "style">("inputs");
  // C2: chỉ báo không có tham số (VD OBV) -> mở thẳng tab Kiểu dáng.
  useEffect(() => { const c = CATALOG.find((x) => x.key === sel); setTab(c && !c.settings && PLOT_SPEC[c.key] ? "style" : "inputs"); }, [sel]);
  const [fav, setFav] = useState<Set<LayerKey>>(() => { try { return new Set(JSON.parse(localStorage.getItem(FAV_KEY) ?? "[]")); } catch { return new Set(); } });
  const [selV2, setSelV2] = useState<StudyType | null>(null);
  const v2 = studies && studiesV2 ? studiesV2 : null;
  const pick = (k: LayerKey) => { setSelV2(null); setSel(k); };
  const input = useRef<HTMLInputElement>(null);
  const v2Focus = v2?.focus ?? null;
  useEffect(() => { if (open) { setSel(focus ?? null); setSelV2(v2Focus); if (!focus && !v2Focus) setQ(""); setTimeout(() => input.current?.focus(), 30); } }, [open, focus, v2Focus]);
  const toggleFav = (k: LayerKey) => setFav((f) => {
    const n = new Set(f); if (n.has(k)) n.delete(k); else n.add(k);
    try { localStorage.setItem(FAV_KEY, JSON.stringify([...n])); } catch { /* bộ nhớ bị chặn */ }
    return n;
  });
  const listed = season ? (baseMap ? CATALOG_BASE_MAP_SEASON : CATALOG_SEASON) : baseMap ? CATALOG_BASE_MAP : CATALOG;
  const catalog = useMemo(() => {
    const c1 = timeEvents ? listed.flatMap((c) => (c.key === "adx" ? [c, TIME_ROW] : [c])) : listed;
    return volSmart ? c1.flatMap((c) => (c.key === "volMa" ? [c, VOL_SMART_ROW] : [c])) : c1;
  }, [timeEvents, listed, volSmart]);
  const rows = useMemo(() => {
    const t = norm(q.trim());
    return catalog.filter((c) => !(drawV2 && c.group === "drawing") && (group === "all" || (group === "fav" ? fav.has(c.key) : c.group === group))
      && (!t || norm(`${LAYER_LABEL[c.key]} ${c.desc} ${c.kw}`).includes(t)));
  }, [q, group, fav, catalog, drawV2]);
  const rowsV2 = useMemo(() => {
    if (!v2 || group === "fav") return [];
    const t = norm(q.trim());
    return V2_CATALOG.filter((c) => (group === "all" || c.group === group) && (!t || norm(`${V2_INFO[c.type].name} ${V2_INFO[c.type].desc} ${V2_INFO[c.type].kw}`).includes(t)));
  }, [v2, q, group]);
  const cur = selV2 ? null : catalog.find((c) => c.key === sel) ?? null;
  return (
    <Modal open={open} onClose={onClose} title="Chỉ báo" testid="indicator-picker" wide>
      <div className="ws-picker">
        <div className="ws-picker-search">
          <Search className="w-4 h-4" aria-hidden />
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm chỉ báo: RSI, MACD, Stoch, ATR, Ichimoku…" aria-label="Tìm chỉ báo" data-testid="indicator-search" />
        </div>
        <div className="ws-picker-body">
          <nav className="ws-picker-groups" aria-label="Nhóm chỉ báo">
            {GROUPS.map((g) => (
              <button key={g.id} type="button" aria-pressed={group === g.id} onClick={() => setGroup(g.id)} data-picker-group={g.id}>{g.label}
                {g.id === "fav" && fav.size > 0 && <span className="ws-tf-code"> {fav.size}</span>}</button>
            ))}
          </nav>
          <ul className="ws-picker-list" data-testid="indicator-list">
            {rows.length === 0 && rowsV2.length === 0 && <li className="ws-picker-empty">Không có chỉ báo khớp “{q}”.</li>}
            {rows.map((c) => (
              <li key={c.key} className={sel === c.key ? "is-selected" : ""}>
                <button type="button" className="ws-picker-star" aria-pressed={fav.has(c.key)} aria-label={`${fav.has(c.key) ? "Bỏ" : "Thêm"} ${LAYER_LABEL[c.key]} vào Yêu thích`} onClick={() => toggleFav(c.key)}>
                  <Star className="w-3.5 h-3.5" fill={fav.has(c.key) ? "currentColor" : "none"} />
                </button>
                <button type="button" className="ws-picker-name" onClick={() => pick(c.key)} data-picker-item={c.key}>
                  <b>{LAYER_LABEL[c.key]}</b><span>{c.desc}</span>
                </button>
                {c.settings && <button type="button" className="ws-picker-gear" aria-label={`Cài đặt ${LAYER_LABEL[c.key]}`} onClick={() => pick(c.key)}><Settings2 className="w-3.5 h-3.5" /></button>}
                <button type="button" className={`ws-toggle ${state[c.key] ? "ws-toggle-on" : ""}`} aria-pressed={state[c.key]} onClick={() => onToggle(c.key)} data-picker-layer={c.key}
                  aria-label={`${state[c.key] ? "Tắt" : "Bật"} ${LAYER_LABEL[c.key]}`}>
                  <span className="ws-switch" aria-hidden><span /></span>
                </button>
              </li>
            ))}
            {studies && rowsV2.map((c) => {
              const n = studies.list.filter((s) => s.type === c.type).length;
              return (
                <li key={c.type} className={selV2 === c.type ? "is-selected" : ""}>
                  <span className="ws-picker-star" aria-hidden />
                  <button type="button" className="ws-picker-name" onClick={() => setSelV2(c.type)} data-picker-study={c.type}>
                    <b>{V2_INFO[c.type].name}</b><span>{V2_INFO[c.type].desc}</span>
                  </button>
                  <span className="ws-tf-code" data-testid={`picker-study-count-${c.type}`}>{n ? `${n} bản` : ""}</span>
                </li>
              );
            })}
          </ul>
          <aside className="ws-picker-detail" aria-label="Chi tiết chỉ báo">
            {cur ? <>
              <p className="ws-picker-title">{LAYER_LABEL[cur.key]}</p>
              <p className="ws-picker-desc">{cur.desc}</p>
              <button type="button" className={`ws-btn ${state[cur.key] ? "ws-btn-on" : ""}`} onClick={() => onToggle(cur.key)} data-testid="picker-detail-toggle">{state[cur.key] ? "Đang bật — bấm để tắt" : "Bật trên chart"}</button>
              {plotStyle && PLOT_SPEC[cur.key] && (
                <div className="ws-picker-tabs mt-2" role="tablist" aria-label="Cài đặt chỉ báo">
                  <button type="button" role="tab" aria-selected={tab === "inputs"} onClick={() => setTab("inputs")} data-testid="picker-tab-inputs">Đầu vào</button>
                  <button type="button" role="tab" aria-selected={tab === "style"} onClick={() => setTab("style")} data-testid="picker-tab-style">Kiểu dáng</button>
                </div>
              )}
              {plotStyle && PLOT_SPEC[cur.key] && tab === "style"
                ? <div className="mt-2"><PlotStyleForm layer={cur.key} styles={plotStyle.styles} onChange={plotStyle.onChange} labels={plotStyle.labels?.[cur.key]} /></div>
                : cur.settings
                ? <div className="mt-2"><IndicatorSettingsForm {...settings} initial={cur.settings} only /></div>
                : <p className="ws-picker-desc mt-2">Chỉ báo này không có tham số chỉnh được.</p>}
              {studies && STUDY_OF_LAYER[cur.key] && <div className="mt-3"><StudyForm type={STUDY_OF_LAYER[cur.key]!} list={studies.list} onChange={studies.onChange} /></div>}
            </> : selV2 && studies && v2 ? <>
              <p className="ws-picker-title">{V2_INFO[selV2].name}</p>
              <p className="ws-picker-desc">{V2_INFO[selV2].desc}. Thêm bằng nút “Thêm bản”; mỗi bản có tham số và màu riêng (tối đa 6 bản cả biểu đồ).</p>
              <div className="mt-3"><StudyForm type={selV2} list={studies.list} onChange={studies.onChange} /></div>
            </> : <p className="ws-picker-desc">Chọn một chỉ báo để xem mô tả và chỉnh tham số. Bật / tắt bằng công tắc ở cuối dòng.</p>}
          </aside>
        </div>
      </div>
    </Modal>
  );
}
