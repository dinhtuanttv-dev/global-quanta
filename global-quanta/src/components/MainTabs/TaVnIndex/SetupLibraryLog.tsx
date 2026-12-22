"use client";
// Thư viện setup trong Nhật ký tín hiệu (T-206, đợt 2 T-207, khung T-208; FEATURE_TA_SETUP_LIBRARY, mặc định TẮT).
// Khung chữ cái của bảng Thời gian v2 trên chuẩn kính tối của tab Kỹ thuật (setupLibrary.css):
//   A Câu trả lời · B Dòng tín hiệu (gộp theo cây nến) · C Thư viện 28 setup (mã chuẩn, nến mẫu) · D Bản đồ kiểm định · E Sao thị trường Việt Nam · F Chưa mã hoá.
// Mặc định chỉ hiện dòng đã kiểm; ô bật để xem cả dòng chưa kiểm. Không điểm, không xác suất (luật R5). Sao = đủ 4 điều kiện, không nói setup có lãi.
// Tính ở trình duyệt từ engine pa-book-2 có sẵn + luật VSA, nến Nhật, Darvas theo trang sách.
import { useCallback, useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { usePriceAction, type RawBar } from "../../../hooks/usePriceAction";
import {
  EVIDENCE_LABEL_VI, FAMILY_LABEL_VI, SETUP_BACKLOG, SETUP_CODES, SETUP_LIBRARY, SETUP_LIBRARY_LABEL_VI, SETUP_LIBRARY_VERSION, VN_CHECK_LABEL_VI, VN_STAR_CRITERIA,
  citationVi, codeOfSetup, evidenceFor, familyOfCode, glyphFor, hasVnStar, scanSetupLibrary, setupById, setupCode, visibleHits, vnCriteria, vnStarSummary,
  type EvidenceStatus, type SetupDef, type SetupDirection, type SetupFamily, type SetupHit,
} from "../../../lib/setup-library/index.ts";
import "./setupLibrary.css";

export const SETUP_LOG_RECENT_BARS = 20;

const fmt = (x: number | null) => (x === null ? "—" : x.toLocaleString("vi-VN"));
const ROLE_VI = { reversal: "Đảo chiều", continuation: "Tiếp diễn" } as const;
const arrowOf = (d: SetupDirection) => (d === "bullish" ? "↑" : "↓");
const markOf = (s: "pass" | "fail" | "unmeasured") => (s === "pass" ? "✓" : s === "fail" ? "✗" : "○");

// ── Khối nhỏ dùng chung ────────────────────────────────────────────────────────────────────────────────────────────
const STAR_PATH = "M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3 6.1 20.6l1.3-6.6L2.5 9.4l6.6-.8z";
export function StarIcon({ on, size = 14 }: { on: boolean; size?: number }) {
  return (
    <svg className={`sl-star-icon${on ? " is-on" : ""}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d={STAR_PATH} strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

/** Nến mẫu của mã: nến cuối là nến tín hiệu (đậm), cột dưới là khối lượng khi luật dùng khối lượng. */
export function SetupGlyph({ code, direction, size = 52 }: { code: string; direction: SetupDirection; size?: number }) {
  const g = glyphFor(code, direction);
  if (!g) return null;
  const n = g.candles.length, step = 64 / (n + 0.6), cw = Math.min(8, step * 0.5);
  const y = (v: number) => 3 + (10 - v) * 2.9;
  return (
    <svg className="sl-glyph" width={size} height={Math.round((size * 48) / 64)} viewBox="0 0 64 48" aria-hidden="true" data-ui-exempt="chart">
      {g.box && <rect className="box" x="2" y={y(g.box[1])} width={step * (n - 1) + 2} height={y(g.box[0]) - y(g.box[1])} />}
      {g.candles.map(([o, h, l, c], i) => {
        const cx = step * (i + 0.8), cls = `${c >= o ? "up" : "down"}${i === n - 1 ? "" : " ctx"}`;
        return (
          <g key={i} className={cls}>
            <line x1={cx} x2={cx} y1={y(h)} y2={y(l)} strokeWidth="1.3" />
            <rect x={cx - cw / 2} y={y(Math.max(o, c))} width={cw} height={Math.max(1.4, Math.abs(y(o) - y(c)))} stroke="none" />
            {g.volume && <rect className={`vol${i === n - 1 ? " sig" : ""}`} x={cx - cw / 2} y={46 - g.volume[i] * 10} width={cw} height={g.volume[i] * 10} />}
          </g>
        );
      })}
      {g.avg !== undefined && <line className="avg" x1="1" x2="63" y1={46 - g.avg * 10} y2={46 - g.avg * 10} />}
    </svg>
  );
}

function EvidenceChip({ direction, status, test }: { direction: SetupDirection; status: EvidenceStatus; test: string | null }) {
  const label = status === "untested" ? EVIDENCE_LABEL_VI.untested : `${EVIDENCE_LABEL_VI[status]}${test ? ` (${test})` : ""}`;
  return (
    <span className="sl-chip" title="Nhãn kiểm định của đúng chiều setup này">
      <span className="sl-dot" data-ev={status} aria-hidden="true" />{arrowOf(direction)} {label}
    </span>
  );
}

function CodeBadge({ code, star }: { code: string; star: boolean }) {
  return (
    <span className={`sl-code${star ? " is-star" : ""}`} title={star ? "Có sao thị trường Việt Nam" : undefined}>
      {star && <StarIcon on size={12} />}{code}
    </span>
  );
}

function StarRow({ def }: { def: SetupDef }) {
  const cs = vnCriteria(def), on = cs.every((c) => c.status === "pass");
  return (
    <div className="sl-star" data-testid="setup-library-star" data-star={on ? "1" : "0"}>
      <StarIcon on={on} />
      <span>{on ? "Có sao VN" : "Chưa có sao VN"}</span>
      {cs.map((c, i) => (
        <span key={c.id} className="sl-mark" data-vn={c.status} title={`${VN_STAR_CRITERIA[i].titleVi}: ${VN_CHECK_LABEL_VI[c.status]}. ${c.noteVi}`}
          aria-label={`${VN_STAR_CRITERIA[i].titleVi}: ${VN_CHECK_LABEL_VI[c.status]}`}>
          {VN_STAR_CRITERIA[i].mark} {markOf(c.status)}
        </span>
      ))}
    </div>
  );
}

// ── B. Dòng tín hiệu ───────────────────────────────────────────────────────────────────────────────────────────────
/** Phần trình bày dòng nhật ký (thuần theo props, có test). Gộp các dòng cùng cây nến. */
export function SetupLibraryList({ hits, includeUntested, onToggle, onlyStar = false, onToggleStar, onJump }: {
  hits: readonly SetupHit[]; includeUntested: boolean; onToggle: (v: boolean) => void;
  onlyStar?: boolean; onToggleStar?: (v: boolean) => void; onJump?: (date: string) => void;
}) {
  const visible = visibleHits(hits, { includeUntested });
  const shown = onlyStar ? visible.filter((h) => h.vnStar) : visible;
  const untested = hits.length - visibleHits(hits).length;
  const starCount = hits.filter((h) => h.vnStar).length;
  const days: { date: string; rows: SetupHit[] }[] = [];
  for (const h of shown) {
    const last = days[days.length - 1];
    if (last && last.date === h.date) last.rows.push(h); else days.push({ date: h.date, rows: [h] });
  }
  return (
    <div className="sl-log" data-testid="setup-library-log">
      <div className="sl-toolbar">
        <label className="sl-check">
          <input type="checkbox" checked={includeUntested} onChange={(e) => onToggle(e.target.checked)} data-testid="setup-library-untested" />
          Hiện cả setup chưa kiểm ({untested})
        </label>
        {onToggleStar && (
          <label className="sl-check">
            <input type="checkbox" checked={onlyStar} onChange={(e) => onToggleStar(e.target.checked)} data-testid="setup-library-only-star" />
            Chỉ setup có sao VN ({starCount})
          </label>
        )}
      </div>
      <p className="sl-label" data-testid="setup-library-label">{SETUP_LIBRARY_LABEL_VI}</p>
      {days.length === 0 ? (
        <p className="sl-empty">
          {hits.length === 0 ? `Không có setup nào trong ${SETUP_LOG_RECENT_BARS} phiên gần nhất.`
            : onlyStar && visible.length > 0 ? "Chưa có setup nào có sao VN trong các dòng đang hiện."
              : "Chỉ có setup chưa kiểm định; bật ô bên trên để xem."}
        </p>
      ) : (
        <div className="sl-days" style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 10 }}>
          {days.map((d) => (
            <div key={d.date} className="sl-day" data-testid="setup-library-day">
              <div className="sl-day-head">
                <span className="sl-date num">{d.date}</span>
                {d.rows.length > 1 && <span className="sl-meta">1 nến khớp {d.rows.length} setup, không phải {d.rows.length} tín hiệu độc lập</span>}
                {onJump && <button type="button" className="sl-btn" onClick={() => onJump(d.date)}>Xem trên biểu đồ</button>}
              </div>
              {d.rows.map((h) => {
                const def = setupById(h.setupId);
                const base = codeOfSetup(h.setupId)?.code ?? h.setupId;
                return (
                  <div key={h.key} className="sl-row" data-testid="setup-library-row" data-setup={h.setupId} data-evidence={h.evidence} data-code={h.code}>
                    <SetupGlyph code={base} direction={h.direction} size={44} />
                    <div>
                      <div className="sl-row-title">
                        <CodeBadge code={h.code} star={h.vnStar} />
                        <p>{h.nameVi} {h.direction === "bullish" ? "tăng" : "giảm"}{h.stateVi ? <span className="sl-meta"> · {h.stateVi}</span> : null}</p>
                        {def && <EvidenceChip direction={h.direction} status={h.evidence} test={def.evidence.test} />}
                      </div>
                      <p className="sl-basis">{h.basisVi}</p>
                      <p className="sl-sub">Kích hoạt <span className="num">{fmt(h.trigger)}</span> · vô hiệu <span className="num">{fmt(h.invalidation)}</span> · {h.citationVi}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── A. Câu trả lời ─────────────────────────────────────────────────────────────────────────────────────────────────
function Answer({ q, n, children, chips }: { q: string; n: string; children: ReactNode; chips: readonly string[] }) {
  return (
    <article className="sl-card sl-answer">
      <div className="sl-card-top"><h4>{q}</h4><span className="sl-count num">{n}</span></div>
      <p className="sl-text">{children}</p>
      <div className="sl-chips">{chips.map((c) => <span key={c} className="sl-chip">{c}</span>)}</div>
    </article>
  );
}

function AnswersBlock({ hits }: { hits: readonly SetupHit[] }) {
  const latest = hits[0]?.date ?? null;
  const onLatest = latest ? hits.filter((h) => h.date === latest) : [];
  const tested = visibleHits(hits).length;
  let pairs = 0, failPairs = 0, passPairs = 0;
  for (const d of SETUP_LIBRARY) for (const dir of d.directions) {
    pairs++;
    const s = evidenceFor(d, dir);
    if (s === "fail") failPairs++; else if (s === "pass") passPairs++;
  }
  const vn = vnStarSummary();
  return (
    <div className="sl-grid" data-testid="setup-library-answers">
      <Answer q="Nến gần nhất có setup nào?" n={`n=${onLatest.length}`} chips={["Dữ liệu · Nến đã đóng", "Kiểm định · Mô tả"]}>
        {latest ? `Nến ${latest}: ${onLatest.map((h) => `${h.code} ${h.nameVi}`).join("; ")}.` : `Không có setup nào trong ${SETUP_LOG_RECENT_BARS} phiên gần nhất.`}
      </Answer>
      <Answer q="Setup nào đã có kiểm định?" n={`n=${pairs} chiều`} chips={[`Mẫu · ${failPairs + passPairs}/${pairs}`, "Kiểm định · PA-VOL-r1"]}>
        {passPairs === 0 ? `Chưa chiều nào Đạt. ${failPairs} chiều Không đạt, còn lại chưa kiểm.` : `${passPairs} chiều Đạt, ${failPairs} chiều Không đạt.`}
      </Answer>
      <Answer q={`${SETUP_LOG_RECENT_BARS} phiên gần nhất ra bao nhiêu dòng?`} n={`n=${hits.length}`} chips={[`Mẫu · ${SETUP_LOG_RECENT_BARS} phiên`, "Kiểm định · Mô tả"]}>
        {`${hits.length} dòng: ${tested} dòng đã kiểm, ${hits.length - tested} dòng chưa kiểm.`}
      </Answer>
      <Answer q="Setup nào hợp thị trường Việt Nam?" n={`n=${vn.star} sao`} chips={[`Mẫu · ${SETUP_LIBRARY.length} setup`, "Kiểm định · Mô tả"]}>
        {vn.star === 0 ? `Chưa setup nào có sao. ${vn.blocked} setup vướng ít nhất một điều kiện, ${vn.waiting} setup còn chờ đo.`
          : `${vn.star} setup có sao, ${vn.blocked} setup vướng điều kiện, ${vn.waiting} setup chờ đo.`}
      </Answer>
    </div>
  );
}

// ── C. Thư viện ────────────────────────────────────────────────────────────────────────────────────────────────────
function SetupCard({ def }: { def: SetupDef }) {
  const base = codeOfSetup(def.id)?.code ?? def.id;
  return (
    <article className="sl-card" data-testid="setup-library-card" data-setup={def.id}>
      <div className="sl-card-top">
        <CodeBadge code={setupCode(def.id)} star={hasVnStar(def)} />
        <SetupGlyph code={base} direction={def.directions[0]} />
      </div>
      <h4>{def.nameVi}</h4>
      <p className="sl-meta">{FAMILY_LABEL_VI[familyOfCode(base)]} · {ROLE_VI[def.role]} · {def.engine}</p>
      <p className="sl-rule">{def.ruleVi}</p>
      <div className="sl-chips">
        {def.directions.map((dir) => <EvidenceChip key={dir} direction={dir} status={evidenceFor(def, dir)} test={def.evidence.test} />)}
      </div>
      <StarRow def={def} />
      <p className="sl-foot">“{def.book.quote}” — {citationVi(def)} · Tự đặt {def.selfSetVi.length} · Chưa mã hoá {def.uncodedVi.length}</p>
    </article>
  );
}

const FAMILIES: readonly (SetupFamily | "all")[] = ["all", "PA", "VSA", "NN", "DV"];
function groupByFamily(): Map<SetupFamily, SetupDef[]> {
  const byFam = new Map<SetupFamily, SetupDef[]>();
  for (const c of SETUP_CODES) for (const s of c.setups) {
    const def = setupById(s.id);
    if (!def) continue;
    const f = familyOfCode(c.code);
    byFam.set(f, [...(byFam.get(f) ?? []), def]);
  }
  return byFam;
}
const GROUPS = groupByFamily();

function LibraryBlock() {
  const [fam, setFam] = useState<SetupFamily | "all">("all");
  const count = (f: SetupFamily | "all") => (f === "all" ? SETUP_LIBRARY.length : GROUPS.get(f)?.length ?? 0);
  return (
    <>
      <div className="sl-seg" role="group" aria-label="Lọc theo họ phương pháp">
        {FAMILIES.map((f) => (
          <button key={f} type="button" aria-pressed={fam === f} onClick={() => setFam(f)}>
            {f === "all" ? "Tất cả" : FAMILY_LABEL_VI[f]} {count(f)}
          </button>
        ))}
      </div>
      <p className="sl-meta">Mã HỌ-Rnn đảo chiều, HỌ-Cnn tiếp diễn; ↑ ↓ là chiều, cặp gương dùng chung số; ↕ là setup ra cả hai chiều. Nến đậm là nến tín hiệu.</p>
      <div data-testid="setup-library-defs" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {[...GROUPS.entries()].filter(([f]) => fam === "all" || fam === f).map(([f, defs]) => (
          <div key={f} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <h4 className="sl-summary">{FAMILY_LABEL_VI[f]} · {defs.length} setup</h4>
            <div className="sl-grid">{defs.map((d) => <SetupCard key={d.id} def={d} />)}</div>
          </div>
        ))}
      </div>
    </>
  );
}

// ── D. Bản đồ kiểm định ────────────────────────────────────────────────────────────────────────────────────────────
function EvidenceMap() {
  return (
    <>
      <div className="sl-table-wrap">
        <table className="sl-table" style={{ minWidth: 760 }} data-testid="setup-library-evidence-map">
          <thead><tr><th scope="col">Mã</th><th scope="col">Setup</th><th scope="col">Chiều tăng</th><th scope="col">Chiều giảm</th><th scope="col">Đã chạy</th><th scope="col">Ba rào chắn</th><th scope="col">Chế độ thị trường</th></tr></thead>
          <tbody>
            {SETUP_CODES.map((c) => {
              const defs = c.setups.map((s) => setupById(s.id)).filter((d): d is SetupDef => !!d);
              const pick = (dir: SetupDirection) => defs.find((d) => d.directions.includes(dir)) ?? null;
              const up = pick("bullish"), down = pick("bearish");
              const test = defs.find((d) => d.evidence.test)?.evidence.test ?? "—";
              return (
                <tr key={c.code}>
                  <th scope="row" className="num">{c.code}</th>
                  <td>{defs.map((d) => d.nameVi).join(" / ")}</td>
                  <td>{up ? <EvidenceChip direction="bullish" status={evidenceFor(up, "bullish")} test={null} /> : <span className="sl-meta">Không có chiều này</span>}</td>
                  <td>{down ? <EvidenceChip direction="bearish" status={evidenceFor(down, "bearish")} test={null} /> : <span className="sl-meta">Không có chiều này</span>}</td>
                  <td className="num">{test}</td>
                  <td className="sl-meta">—</td>
                  <td className="sl-meta">—</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="sl-meta">Hai cột cuối là chỗ cho kiểm định mới (ba rào chắn, chế độ thị trường). Một ô chỉ có số khi prereg được chốt và chạy ngoài mẫu.</p>
    </>
  );
}

// ── E. Sao thị trường Việt Nam ─────────────────────────────────────────────────────────────────────────────────────
function StarBlock() {
  const vn = vnStarSummary();
  return (
    <>
      <p className="sl-note">Sao nói một điều: setup hợp cách sàn Việt Nam vận hành và máy nhận dạng đúng như sách. Sao không nói setup có lãi; chuyện đó thuộc khối D. Thiếu một điều kiện là không có sao, không cộng điểm (luật R5).</p>
      <div className="sl-crit">
        {VN_STAR_CRITERIA.map((c) => (
          <article key={c.id}><h4>{c.mark} {c.titleVi}</h4><p>{c.ruleVi}</p><small>{c.howVi}</small></article>
        ))}
      </div>
      <p className="sl-summary" data-testid="setup-library-star-summary"><span className="num">{vn.star}/{SETUP_LIBRARY.length}</span> setup có sao · {vn.blocked} vướng ít nhất một điều kiện · {vn.waiting} chờ đo</p>
      <div className="sl-table-wrap">
        <table className="sl-table" style={{ minWidth: 900 }}>
          <thead><tr><th scope="col">Mã</th><th scope="col">Setup</th>{VN_STAR_CRITERIA.map((c) => <th key={c.id} scope="col">{c.mark} {c.titleVi}</th>)}<th scope="col">Sao</th></tr></thead>
          <tbody>
            {SETUP_CODES.flatMap((c) => c.setups).map(({ id }) => {
              const def = setupById(id);
              if (!def) return null;
              const cs = vnCriteria(def);
              return (
                <tr key={id}>
                  <th scope="row" className="num">{setupCode(id)}</th>
                  <td>{def.nameVi}</td>
                  {cs.map((s) => (
                    <td key={s.id}><span className="sl-mark" data-vn={s.status} aria-label={VN_CHECK_LABEL_VI[s.status]}>{markOf(s.status)}</span> {s.noteVi}</td>
                  ))}
                  <td><StarIcon on={cs.every((s) => s.status === "pass")} size={16} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="sl-meta">Ô “chưa đo” chỉ chuyển “đạt” khi kết quả đo được ghi vào thư viện kèm tài liệu (VN_MEASURED trong catalog.ts).</p>
    </>
  );
}

// ── Khung chữ cái ──────────────────────────────────────────────────────────────────────────────────────────────────
type SectionId = "A" | "B" | "C" | "D" | "E" | "F";
const SECTION_IDS: readonly SectionId[] = ["A", "B", "C", "D", "E", "F"];
const COLLAPSE_KEY = "gq.setup-log.collapsed.1";
function readCollapsed(): SectionId[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(COLLAPSE_KEY) ?? "[]");
    return Array.isArray(v) ? SECTION_IDS.filter((id) => v.includes(id)) : [];
  } catch { return []; }
}

/** Toàn bảng: thanh chữ cái + 6 khối thu gọn được (thuần theo props, có test). */
export function SetupLibraryPanel({ hits, onJump }: { hits: readonly SetupHit[]; onJump?: (date: string) => void }) {
  const prefix = useId();
  const [includeUntested, setIncludeUntested] = useState(false);
  const [onlyStar, setOnlyStar] = useState(false);
  const [collapsed, setCollapsed] = useState<SectionId[]>(readCollapsed);
  const [current, setCurrent] = useState<SectionId>("A");
  useEffect(() => { try { localStorage.setItem(COLLAPSE_KEY, JSON.stringify(collapsed)); } catch { /* trình duyệt có thể từ chối lưu */ } }, [collapsed]);
  const sid = useCallback((id: SectionId) => `${prefix}-sl-${id}`, [prefix]);
  const go = (id: SectionId) => {
    setCollapsed((c) => c.filter((x) => x !== id));
    setCurrent(id);
    requestAnimationFrame(() => document.getElementById(sid(id))?.scrollIntoView?.({ block: "start" }));
  };
  const sections: readonly [SectionId, string, string, ReactNode][] = [
    ["A", "Câu trả lời", "Bốn câu hỏi cần trước tiên, mỗi câu kèm chip chất lượng", <AnswersBlock hits={hits} />],
    ["B", "Dòng tín hiệu", `Gộp theo cây nến, mới nhất trước, ${SETUP_LOG_RECENT_BARS} phiên gần nhất`,
      <SetupLibraryList hits={hits} includeUntested={includeUntested} onToggle={setIncludeUntested} onlyStar={onlyStar} onToggleStar={setOnlyStar} onJump={onJump} />],
    ["C", `Thư viện ${SETUP_LIBRARY.length} setup`, "Một khuôn thẻ cho mọi setup: mã chuẩn, nến mẫu, luật, nhãn theo chiều, nguồn sách", <LibraryBlock />],
    ["D", "Bản đồ kiểm định", `${SETUP_CODES.length} mã × 2 chiều, nhãn lấy từ kết quả đã chạy`, <EvidenceMap />],
    ["E", "Sao thị trường Việt Nam", "Dấu sao cho setup đủ 4 điều kiện hợp sàn Việt Nam, không phải điểm", <StarBlock />],
    ["F", "Sách đã đọc nhưng chưa mã hoá", `${SETUP_BACKLOG.length} nhóm, kèm lý do`,
      <ul className="sl-backlog" data-testid="setup-library-backlog">
        {SETUP_BACKLOG.map((b) => <li key={b.nameVi}><b>Chưa vào thư viện: {b.nameVi}</b> · {b.source}<br />{b.reasonVi}</li>)}
      </ul>],
  ];
  return (
    <div className="sl-root" data-testid="setup-library-panel">
      <div className="sl-head">
        <div><h2>Thư viện setup theo sách</h2><p>{SETUP_LIBRARY.length} setup · {SETUP_LIBRARY_VERSION} · khung ngày</p></div>
        <span className="sl-badge">Thử nghiệm · Mô tả</span>
      </div>
      <nav className="sl-nav" aria-label="Điều hướng Nhật ký tín hiệu">
        {sections.map(([id, title]) => (
          <a key={id} href={`#${sid(id)}`} aria-current={current === id ? "location" : undefined} onClick={(e) => { e.preventDefault(); go(id); }}>
            <b>{id}</b><span>{title}</span>
          </a>
        ))}
      </nav>
      {sections.map(([id, title, sub, body]) => {
        const open = !collapsed.includes(id);
        return (
          <section key={id} id={sid(id)} className="sl-section" aria-labelledby={`${sid(id)}-h`} tabIndex={-1} data-section={id}>
            <div className="sl-section-head">
              <span className="sl-letter" aria-hidden="true">{id}</span>
              <div><h3 id={`${sid(id)}-h`}>{title}</h3><p>{sub}</p></div>
              <button type="button" className="sl-btn" aria-expanded={open} aria-controls={`${sid(id)}-b`}
                onClick={() => setCollapsed((c) => (open ? [...c, id] : c.filter((x) => x !== id)))}>
                {open ? "Thu gọn −" : "Mở +"}
              </button>
            </div>
            <div id={`${sid(id)}-b`} hidden={!open} style={open ? { display: "flex", flexDirection: "column", gap: 12 } : undefined}>{open && body}</div>
          </section>
        );
      })}
      <footer className="sl-foot-line"><span>Không có điểm tổng, độ tin cậy hay xác suất (luật R5).</span><span>{SETUP_LIBRARY_VERSION}</span><span>Dữ liệu · Mẫu · Kiểm định được đánh giá riêng.</span></footer>
    </div>
  );
}

/** Nối dữ liệu: chạy engine Price Action khung ngày (dùng chung hook với tab Price Action) và luật VSA, nến Nhật, Darvas trên cùng chuỗi nến. */
export default function SetupLibraryLog({ ticker, bars, priceBasis, onJump }: { ticker: string; bars: readonly RawBar[]; priceBasis: string | null; onJump?: (date: string) => void }) {
  const pa = usePriceAction({ ticker, rawBars: bars, priceBasis, timeframe: "D" });
  const hits = useMemo(() => (pa.isIndex || !pa.bars.length ? []
    : scanSetupLibrary({ bars: pa.bars, priceAction: pa.result, isClosed: pa.closed !== false }, { recentBars: SETUP_LOG_RECENT_BARS })), [pa.bars, pa.result, pa.closed, pa.isIndex]);
  return <SetupLibraryPanel hits={hits} onJump={onJump} />;
}
