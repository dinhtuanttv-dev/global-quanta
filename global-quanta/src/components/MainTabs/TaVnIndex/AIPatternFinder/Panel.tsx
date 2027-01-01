import { useEffect, useRef, useState } from "react";
import { Bookmark, ScanLine, Share2, Undo2, Upload } from "lucide-react";
import { AUTH_SIGNOUT_EVENT, getAccessToken } from "../../../../services/api";
import { fetchMarketJson } from "../../../../services/marketDataClient";
import { useWatchlists } from "../../../../hooks/useWatchlists";
import { useEliteDecision } from "../../../../hooks/elite10/useEliteCenter";
import { eliteStripGroups } from "../EliteHlStrip";
import Catalog, { type Library } from "./Catalog";
import { ContextProvider } from "./ContextBadges";
import { Importer, Pad } from "./Editor";
import { day, fmt } from "./format";
import { line, resize, smooth } from "./geometry";
import Results from "./Results";
import Tomorrow from "./Tomorrow";
import { initial, labels, names, parseShared, type Props, type Query, type Result, type Saved } from "./types";
import "./finder.css";

const base = "/api/market/pattern-finder/";
async function call<T>(path: string, body?: unknown, signal?: AbortSignal) {
  const token = await getAccessToken();
  if (!token) throw Error("Đăng nhập để quét hoặc lưu mẫu.");
  return fetchMarketJson<T>(
    base + path,
    {},
    {
      signal,
      headers: { authorization: "Bearer " + token, "content-type": "application/json" },
      ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
    },
  );
}
const TABS = ["Mẫu có sẵn", "Tự thiết kế", "Đã lưu"];
const WINDOWS: [number, string, string][] = [
  [21, "1T", "1 tháng, 21 phiên"],
  [63, "3T", "3 tháng, 63 phiên"],
  [126, "6T", "6 tháng, 126 phiên"],
  [252, "1N", "1 năm, 252 phiên"],
];
const EVENTS: Record<string, string> = {
  NEW_MATCH: "khớp mới",
  MATCH_IMPROVED: "khớp tốt hơn",
  MATCH_WEAKENED: "khớp yếu đi",
  NO_LONGER_MATCHED: "không còn khớp",
};
const HAS_VOLUME = ["vcp", "cup", "breakout"];
const newOnes = (x: Saved) => x.events?.filter((e) => e.type === "NEW_MATCH").length ?? 0;

export default function Panel({ source, features: f, open, vision, visible }: Props) {
  const [q, update] = useState(initial),
    [tab, select] = useState(f.finderNext ? "Ngày mai" : "Tự thiết kế"),
    [templates, load] = useState<Record<string, number[]>>({});
  const [past, back] = useState<Query[]>([]),
    [future, next] = useState<Query[]>([]),
    [file, setFile] = useState<File>(),
    [busy, wait] = useState(false),
    [err, error] = useState(""),
    [note, say] = useState(""),
    [name, title] = useState(""),
    [watch, track] = useState(false);
  const [saved, list] = useState<Saved[]>(),
    [loadingSaved, setLoadingSaved] = useState(false),
    [result, show] = useState<{ id: number; key: string; query: Query; r: Result }>(),
    [scope, universe] = useState("all"),
    [custom, type] = useState("");
  const [context, setContext] = useState(false),
    [target, setTarget] = useState<string>(),
    [catalog, setCatalog] = useState<Library>(),
    [reload, refresh] = useState(0),
    [loadingRules, setLoading] = useState(false),
    [freeze, pin] = useState(true);
  const { active } = useWatchlists(),
    { data } = useEliteDecision(scope === "portfolio");
  const output = useRef<HTMLDivElement>(null),
    req = useRef<AbortController>(),
    input = useRef<HTMLInputElement>(null),
    generation = useRef(0),
    scans = useRef(0);
  const symbols =
    scope === "watch"
      ? active.tickers
      : scope === "portfolio"
        ? eliteStripGroups(data).portfolio.map((x) => x.ticker)
        : scope === "custom"
          ? custom
              .toUpperCase()
              .split(/[,;\s]+/)
              .filter(Boolean)
          : null;
  const scopeKey = JSON.stringify(symbols),
    payload = { ...q, scope: symbols },
    key = JSON.stringify(payload);
  const values = q.series ?? resize(templates[q.preset ?? ""] ?? [0.5, 0.5]);
  const unsupported =
    ((q.mode === "advanced" || !!q.proOptions) && !f.finderAdvanced) || (q.where === "history" && !f.finderHistory);
  const clearMessages = () => {
    error("");
    say("");
  };
  const notify = (e: unknown) => {
    say("");
    error(e instanceof Error && e.message ? e.message : "Không đọc được dữ liệu. Thử lại sau ít phút.");
  };
  const edit = (patch: Partial<Query>) => {
    update({ ...q, ...patch });
    clearMessages();
  };
  const pro = (patch: NonNullable<Query["proOptions"]>) => edit({ proOptions: { ...q.proOptions, ...patch } });
  /** Đổi hình: giữ bước trước để Hoàn tác, kể cả khi chuyển từ nét vẽ sang mã cổ phiếu. */
  function shaped(patch: Partial<Query>): Query {
    back([...past.slice(-29), q]);
    next([]);
    const query = { ...q, series: undefined, preset: undefined, symbol: undefined, from: undefined, to: undefined, ...patch };
    update(query);
    clearMessages();
    return query;
  }
  const redraw = ({ series, preset, symbol, from, to }: Query) => edit({ series, preset, symbol, from, to });
  function restore(x: Query) {
    req.current?.abort();
    show(undefined);
    wait(false);
    generation.current++;
    update(x);
    universe(x.scope ? "custom" : "all");
    type(x.scope?.join(", ") ?? "");
    select("Tự thiết kế");
    back([]);
    next([]);
    clearMessages();
    track(false);
    pin(true);
    setFile(undefined);
  }

  useEffect(() => {
    if (!f.finderNext && tab === "Ngày mai") select("Tự thiết kế");
  }, [f.finderNext, tab]);
  useEffect(() => {
    if (!visible || tab !== "Mẫu có sẵn" || file) return;
    const ac = new AbortController();
    setCatalog(undefined);
    setLoading(false);
    clearMessages();
    const scope = JSON.parse(scopeKey);
    if (scope && !scope.length) {
      error("Danh sách mã đang trống.");
      return;
    }
    setLoading(true);
    const timer = setTimeout(() => {
      void call<Library>("catalog", { scope }, ac.signal)
        .then((x) => !ac.signal.aborted && setCatalog(x))
        .catch((e) => !ac.signal.aborted && notify(e))
        .finally(() => !ac.signal.aborted && setLoading(false));
    }, 250);
    return () => {
      clearTimeout(timer);
      ac.abort();
    };
  }, [tab, scopeKey, visible, reload, file]);
  useEffect(() => {
    if (!visible) return;
    let abort: AbortController | undefined;
    function check() {
      abort?.abort();
      const request = new AbortController();
      abort = request;
      fetchMarketJson<{ templates: Record<string, number[]>; target?: string }>(base + "status", {}, { signal: request.signal })
        .then((x) => {
          if (request.signal.aborted) return;
          load(x.templates);
          setTarget(x.target);
        })
        .catch((e) => !request.signal.aborted && notify(e));
    }
    check();
    window.addEventListener("focus", check);
    return () => {
      abort?.abort();
      window.removeEventListener("focus", check);
    };
  }, [visible]);
  useEffect(() => {
    function clear() {
      setContext(false);
      setCatalog(undefined);
      list(undefined);
      restore(initial);
      title("");
    }
    window.addEventListener(AUTH_SIGNOUT_EVENT, clear);
    return () => {
      generation.current++;
      req.current?.abort();
      window.removeEventListener(AUTH_SIGNOUT_EVENT, clear);
    };
  }, []);
  // Mở từ nút "Tìm tương tự" trên biểu đồ: quét luôn, nét vẽ đang dở vẫn lấy lại được bằng Hoàn tác.
  useEffect(() => {
    if (!source) return;
    select("Tự thiết kế");
    setFile(undefined);
    void scan(shaped({ symbol: source.symbol, proOptions: f.finderAdvanced ? (q.proOptions ?? {}) : undefined }));
  }, [source]);
  useEffect(() => {
    if (!f.finderImage) {
      setFile(undefined);
      return;
    }
    if (!visible) return;
    const paste = (e: ClipboardEvent) => {
      const img = e.clipboardData?.files[0];
      if (img?.type.startsWith("image/")) {
        e.preventDefault();
        setFile(img);
      }
    };
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, [visible, f.finderImage]);

  async function scan(query: Query = q) {
    const body = { ...query, scope: symbols };
    clearMessages();
    if (query === q && unsupported) return error("Mẫu này dùng chế độ đang tắt. Chọn “Dùng chế độ cơ bản” trước khi quét.");
    if (symbols && !symbols.length) return error("Danh sách mã đang trống.");
    if (query.symbol != null && !/^[A-Z][A-Z0-9]{2}$/.test(query.symbol)) return error("Nhập mã cổ phiếu 3 ký tự, ví dụ FPT.");
    req.current?.abort();
    const ac = new AbortController();
    req.current = ac;
    wait(true);
    try {
      const r = await call<Result>("search", body, ac.signal);
      if (ac.signal.aborted) return;
      show({ id: ++scans.current, key: JSON.stringify(body), query, r });
      if (output.current && output.current.getBoundingClientRect().top > window.innerHeight * 0.6)
        output.current.scrollIntoView({ block: "start" });
    } catch (e) {
      if (!ac.signal.aborted) notify(e);
    } finally {
      if (req.current === ac) wait(false);
    }
  }
  async function importPattern() {
    try {
      restore(parseShared(await navigator.clipboard.readText(), f));
      say("Đã mở mẫu vừa dán.");
    } catch {
      notify(Error("Không đọc được mẫu. Hãy sao chép lại mẫu rồi cho phép trang đọc bộ nhớ tạm."));
    }
  }
  async function library(body?: unknown) {
    const id = ++generation.current;
    clearMessages();
    setLoadingSaved(true);
    try {
      const rows = await call<Saved[]>("saved", body);
      if (id !== generation.current) return;
      list(rows);
      if (body && typeof body === "object" && "query" in body) {
        select("Đã lưu");
        title("");
        say("Đã lưu mẫu.");
      }
    } catch (e) {
      if (id === generation.current) notify(e);
    } finally {
      if (id === generation.current) setLoadingSaved(false);
    }
  }

  const message = err ? (
    <p role="alert" className="pf-error">
      {err}
    </p>
  ) : note ? (
    <p role="status">{note}</p>
  ) : null;
  const scopeControls = (
    <>
      <select aria-label="Phạm vi" value={scope} onChange={(e) => universe(e.target.value)}>
        <option value="all">Toàn bộ kho quét</option>
        <option value="watch">Theo dõi · {active.name}</option>
        <option value="portfolio">Danh mục Elite HL</option>
        <option value="custom">Nhập danh sách</option>
      </select>
      {scope === "custom" && (
        <input aria-label="Danh sách mã" placeholder="FPT, MBB, HPG" value={custom} onChange={(e) => type(e.target.value)} />
      )}
    </>
  );
  const stale = !!result && result.key !== key;
  const savedTab = (
    <div className="pf-box">
      <h3>Mẫu đã lưu</h3>
      {message}
      {loadingSaved && !saved && <p role="status">Đang tải mẫu đã lưu…</p>}
      {!saved && !loadingSaved && (
        <button type="button" onClick={() => void library()}>
          Tải lại
        </button>
      )}
      {saved && !saved.length && <p>Chưa có mẫu nào. Vào “Tự thiết kế”, mở “Lưu, theo dõi và chia sẻ” để lưu mẫu đầu tiên.</p>}
      {saved?.map((x) => (
        <article key={x.id} aria-label={x.name}>
          <div className="pf-row">
            <strong>{x.name}</strong>
            <small>{x.watch ? (x.asOf ? "Đã quét phiên " + day(x.asOf) : "Chờ quét sau phiên tới") : "Không theo dõi"}</small>
            {x.pending ? <small>{x.pending} mã chưa có đủ nến</small> : null}
            {x.sourceEnd && <small>Đoạn mẫu đến {day(x.sourceEnd)}</small>}
          </div>
          {x.watch && x.baseline && <small>Lần quét đầu dùng làm mốc. Mã mới khớp sẽ báo từ phiên sau.</small>}
          {!!x.events?.length && <small>{x.events.map((e) => e.symbol + " " + (EVENTS[e.type] ?? "thay đổi")).join(" · ")}</small>}
          <div className="pf-row">
            <button type="button" onClick={() => restore(x.query)}>
              Mở mẫu
            </button>
            {f.finderWatch && x.query.where === "now" && (
              <button type="button" disabled={loadingSaved} onClick={() => void library({ toggle: x.id, enabled: !x.watch })}>
                {x.watch ? "Dừng theo dõi" : "Bật theo dõi"}
              </button>
            )}
            <button
              type="button"
              aria-label={"Xóa mẫu " + x.name}
              disabled={loadingSaved}
              onClick={() => {
                if (confirm("Xóa mẫu " + x.name + "? Không lấy lại được.")) void library({ remove: x.id });
              }}
            >
              Xóa
            </button>
          </div>
        </article>
      ))}
    </div>
  );
  const catalogTab = (
    <div className="pf-box">
      <div className="pf-row">
        <h3>15 mẫu theo quy tắc{catalog ? " · phiên " + day(catalog.asOf) : ""}</h3>
        {scopeControls}
        {f.finderAdvanced && (
          <label>
            <input type="checkbox" checked={context} onChange={(e) => setContext(e.target.checked)} />
            Hiện vòng quay ngành
          </label>
        )}
        <button type="button" disabled={loadingRules} onClick={() => refresh(reload + 1)}>
          Quét lại
        </button>
      </div>
      {message}
      {loadingRules && <p role="status">Đang kiểm tra 15 mẫu…</p>}
      {catalog && <Catalog context={context && !!f.finderAdvanced} data={catalog} open={open} />}
    </div>
  );
  const resultPane = (
    <div ref={output} className="pf-output" aria-busy={busy}>
      {busy && (
        <div className="pf-box pf-row" role="status">
          <span>Đang quét…</span>
          <button
            type="button"
            onClick={() => {
              req.current?.abort();
              wait(false);
            }}
          >
            Hủy
          </button>
        </div>
      )}
      {result && !busy && (stale || (target && result.r.asOf < target)) && (
        <p role="status" className="pf-note">
          {stale
            ? "Bạn đã đổi mẫu hoặc điều kiện. Kết quả bên dưới là của lần quét trước."
            : `Đây là kết quả phiên ${day(result.r.asOf)}. Dữ liệu phiên ${day(target)} đang về, quét lại sau ít phút.`}
        </p>
      )}
      {result ? (
        <Results
          key={result.id}
          r={result.r}
          preset={result.query.preset}
          symbol={result.query.symbol}
          stale={stale || busy}
          open={open}
          vision={vision}
        />
      ) : (
        !busy && (
          <div className="pf-box pf-empty">
            <h3>{q.symbol != null ? "Tìm biểu đồ giống " + (q.symbol || "một mã") : q.preset ? names[q.preset] : "Mẫu tự vẽ"}</h3>
            {q.symbol == null && (
              <svg viewBox="0 0 400 155" className="pf-mini" role="img" aria-label="Hình mẫu đang chọn">
                <polyline points={line(values, 400, 150)} className="pf-guide" />
              </svg>
            )}
            <p>Chọn mẫu hoặc vẽ đường giá, rồi bấm Quét mô hình.</p>
            <small>Độ khớp đo độ giống về hình dạng, không phải xác suất tăng giá.</small>
          </div>
        )
      )}
    </div>
  );
  const builder = (
    <aside className="pf-box">
      {unsupported && (
        <div role="alert" className="pf-note">
          Mẫu này dùng chế độ đang tắt.{" "}
          <button type="button" onClick={() => edit({ mode: "original", where: "now", proOptions: undefined })}>
            Dùng chế độ cơ bản
          </button>
        </div>
      )}
      <h3>Mẫu nhanh</h3>
      <div className="pf-presets">
        {Object.entries(templates).map(([k, v]) => (
          <button type="button" key={k} aria-pressed={q.preset === k} onClick={() => shaped({ preset: k })}>
            <svg viewBox="0 0 62 24" aria-hidden="true">
              <polyline points={line(v, 62, 21)} stroke="currentColor" strokeWidth="2" fill="none" />
            </svg>
            {names[k]}
          </button>
        ))}
      </div>
      <div className="pf-row">
        <h3>{q.symbol != null ? "Đoạn giá của mã" : "Hoặc tự vẽ"}</h3>
        {f.finderImage && (
          <>
            <input
              hidden
              ref={input}
              type="file"
              aria-label="Ảnh biểu đồ"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                setFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <button type="button" onClick={() => input.current?.click()}>
              <Upload size={15} aria-hidden="true" /> Tải ảnh
            </button>
          </>
        )}
      </div>
      {q.symbol != null ? (
        <>
          <label>
            Mã
            <input value={q.symbol} maxLength={3} placeholder="FPT" onChange={(e) => edit({ symbol: e.target.value.toUpperCase() })} />
          </label>
          <div className="pf-row">
            <label>
              Từ ngày
              <input type="date" value={q.from ?? ""} max={q.to ?? target} onChange={(e) => edit({ from: e.target.value || undefined })} />
            </label>
            <label>
              Đến ngày
              <input type="date" value={q.to ?? ""} min={q.from} max={target} onChange={(e) => edit({ to: e.target.value || undefined })} />
            </label>
          </div>
          <small>Bỏ trống ngày để lấy {q.window} phiên gần nhất.</small>
          <button type="button" onClick={() => shaped({ preset: "vcp" })}>
            Về bảng vẽ
          </button>
        </>
      ) : (
        <>
          <Pad values={values} change={(series) => shaped({ series })} />
          <div className="pf-row">
            <button type="button" onClick={() => shaped({ symbol: "" })}>
              Dùng mã
            </button>
            <button type="button" onClick={() => shaped({ series: Array(96).fill(0.5) })}>
              Xóa hết
            </button>
            <button type="button" onClick={() => shaped({ series: values.map((v) => 1 - v) })}>
              Đảo chiều
            </button>
            <button type="button" onClick={() => shaped({ series: smooth(values, 65) })}>
              Làm mượt
            </button>
          </div>
        </>
      )}
      <div className="pf-row">
        <button
          type="button"
          disabled={!past.length}
          onClick={() => {
            next([q, ...future]);
            redraw(past[past.length - 1]);
            back(past.slice(0, -1));
          }}
        >
          <Undo2 size={14} aria-hidden="true" />
          Hoàn tác
        </button>
        <button
          type="button"
          disabled={!future.length}
          onClick={() => {
            back([...past, q]);
            redraw(future[0]);
            next(future.slice(1));
          }}
        >
          Làm lại
        </button>
      </div>
      <h3>Phạm vi quét</h3>
      <div className="pf-row" role="group" aria-label="Độ dài mẫu">
        {WINDOWS.map(([n, l, full]) => (
          <button type="button" key={n} title={full} aria-pressed={q.window === n} onClick={() => edit({ window: n })}>
            {l}
          </button>
        ))}
      </div>
      <div className="pf-row" role="group" aria-label="Thời điểm">
        <button type="button" aria-pressed={q.where === "now"} onClick={() => edit({ where: "now" })}>
          Đang hình thành
        </button>
        {f.finderHistory && (
          <button type="button" aria-pressed={q.where === "history"} onClick={() => edit({ where: "history" })}>
            Trong năm qua
          </button>
        )}
      </div>
      {scopeControls}
      <label className="pf-stack">
        <span>Độ khớp từ {q.min}%</span>
        <input aria-label="Độ khớp tối thiểu" type="range" value={q.min} onChange={(e) => edit({ min: +e.target.value })} />
      </label>
      <details>
        <summary>Điều kiện kỹ thuật{q.filters.length ? " · đang chọn " + q.filters.length : ""}</summary>
        <select aria-label="Cách kết hợp điều kiện" value={q.logic} onChange={(e) => edit({ logic: e.target.value })}>
          <option value="all">Đạt tất cả điều kiện</option>
          <option value="any">Đạt ít nhất một điều kiện</option>
        </select>
        <div className="pf-presets">
          {Object.entries(labels).map(([id, l]) => (
            <button
              type="button"
              key={id}
              aria-pressed={q.filters.includes(id)}
              onClick={() => edit({ filters: q.filters.includes(id) ? q.filters.filter((k) => k !== id) : [...q.filters, id] })}
            >
              {l}
            </button>
          ))}
        </div>
      </details>
      {f.finderAdvanced && (
        <details>
          <summary>Nâng cao{q.proOptions || q.mode === "advanced" ? " · đang dùng" : ""}</summary>
          <label>
            <input type="checkbox" checked={q.mode === "advanced"} onChange={(e) => edit({ mode: e.target.checked ? "advanced" : "original" })} />
            Cho phép lệch nhịp (DTW)
          </label>
          <label>
            <input type="checkbox" checked={!!q.proOptions} onChange={(e) => edit({ proOptions: e.target.checked ? {} : undefined })} />
            Thêm vòng quay ngành và dải 20 phiên
          </label>
          {q.proOptions && (
            <>
              <label>
                <input
                  type="checkbox"
                  checked={!!q.proOptions.multiScale}
                  onChange={(e) =>
                    edit({
                      mode: e.target.checked ? "advanced" : q.mode,
                      proOptions: {
                        ...q.proOptions,
                        multiScale: e.target.checked,
                        volumeWeight: e.target.checked ? (q.proOptions?.volumeWeight ?? 0.2) : undefined,
                      },
                    })
                  }
                />
                Quét cả mẫu ngắn và dài hơn 25%
              </label>
              <label className="pf-stack">
                <span>Trọng số khối lượng {fmt((q.proOptions.volumeWeight ?? 0) * 100, 0)}%</span>
                <input
                  aria-label="Trọng số khối lượng"
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round((q.proOptions.volumeWeight ?? 0) * 100)}
                  onChange={(e) => pro({ volumeWeight: Number(e.target.value) / 100 })}
                />
              </label>
              {(q.proOptions.volumeWeight ?? 0) > 0 && q.symbol == null && !HAS_VOLUME.includes(q.preset ?? "") && (
                <small>Mẫu này không có đường khối lượng nên chỉ chấm theo giá.</small>
              )}
              {q.where === "now" && (
                <label>
                  <input type="checkbox" checked={!!q.proOptions.radar} onChange={(e) => pro({ radar: e.target.checked })} />
                  Chấm điểm nén sớm
                </label>
              )}
            </>
          )}
        </details>
      )}
      <div className="pf-action">
        {message}
        <button type="button" className="pf-primary" disabled={busy} onClick={() => void scan()}>
          <ScanLine size={17} aria-hidden="true" />
          {busy ? "Đang quét…" : "Quét mô hình"}
        </button>
      </div>
      <details>
        <summary>Lưu, theo dõi và chia sẻ</summary>
        <input aria-label="Tên mẫu" placeholder="Tên mẫu" maxLength={60} value={name} onChange={(e) => title(e.target.value)} />
        {q.symbol && !q.to && (
          <label>
            <input type="checkbox" checked={freeze} onChange={(e) => pin(e.target.checked)} />
            Giữ nguyên đoạn giá hôm nay làm mẫu
          </label>
        )}
        {f.finderWatch && q.where === "now" && (
          <label>
            <input type="checkbox" checked={watch} onChange={() => track(!watch)} />
            Quét lại sau mỗi phiên
          </label>
        )}
        <div className="pf-row">
          <button type="button" disabled={unsupported || !name.trim() || loadingSaved} onClick={() => void library({ name, watch, freeze, query: payload })}>
            <Bookmark size={15} aria-hidden="true" />
            Lưu mẫu
          </button>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(JSON.stringify({ ...payload, scope: null }));
                error("");
                say("Đã sao chép mẫu, không kèm danh sách mã.");
              } catch {
                notify(Error("Trình duyệt không cho sao chép."));
              }
            }}
          >
            <Share2 size={15} aria-hidden="true" />
            Sao chép
          </button>
          <button type="button" onClick={() => void importPattern()}>
            Dán mẫu
          </button>
        </div>
      </details>
    </aside>
  );
  return (
    <ContextProvider>
      <div className="tw-scope pf">
        <header className="pf-row">
          <h2>AI Pattern Finder</h2>
          <div className="q-subtabs" role="tablist" aria-label="AI Pattern Finder">
            {(f.finderNext ? ["Ngày mai", ...TABS] : TABS).map((t) => (
              <button
                type="button"
                role="tab"
                className="q-subtab"
                aria-selected={tab === t}
                key={t}
                onClick={() => {
                  setFile(undefined);
                  generation.current++;
                  clearMessages();
                  select(t);
                  if (t === "Đã lưu") void library();
                }}
              >
                {t}
                {t === "Đã lưu" && !!saved?.reduce((n, x) => n + newOnes(x), 0) && " · " + saved.reduce((n, x) => n + newOnes(x), 0) + " mới"}
              </button>
            ))}
          </div>
        </header>
        {file ? (
          <Importer
            key={file.name + file.lastModified + file.size}
            file={file}
            cancel={() => setFile(undefined)}
            accept={(a) => {
              shaped({ series: a });
              select("Tự thiết kế");
              setFile(undefined);
            }}
          />
        ) : tab === "Ngày mai" && f.finderNext ? (
          <Tomorrow load={call} visible={visible} open={open} />
        ) : tab === "Đã lưu" ? (
          savedTab
        ) : tab === "Mẫu có sẵn" ? (
          catalogTab
        ) : (
          <div className="pf-work">
            {resultPane}
            {builder}
          </div>
        )}
        <footer>Chỉ để nghiên cứu hình dạng giá. Kho mã hiện tại không có mã đã hủy niêm yết nên kết quả lịch sử có thể đẹp hơn thực tế.</footer>
      </div>
    </ContextProvider>
  );
}
