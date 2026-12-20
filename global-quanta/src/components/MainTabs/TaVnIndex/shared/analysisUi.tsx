// T-093 — bộ thành phần giao diện CHUNG cho các bảng phân tích (bắt chước khung Trung tâm Thời gian v2, mã ĐỘC LẬP:
// không import / không sửa timeCenter/). Tiền tố lớp .qa-*, chỉ dùng token --q-*; chữ ≥ 11px; không dùng lớp bị lint:ui giới hạn.
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import "./analysisUi.css";

export const dateVi = (d?: string | null): string => (d && /^\d{4}-\d{2}-\d{2}/.test(d) ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "—");
export const numVi = (x: number | null | undefined, digits = 2): string =>
  x == null || !Number.isFinite(x) ? "—" : x.toLocaleString("vi-VN", { minimumFractionDigits: 0, maximumFractionDigits: digits }).replace("-", "−");
export const pctVi = (x: number | null | undefined, digits = 1): string =>
  x == null || !Number.isFinite(x) ? "—" : `${x >= 0 ? "+" : "−"}${Math.abs(x).toLocaleString("vi-VN", { minimumFractionDigits: 0, maximumFractionDigits: digits })}%`;

export type QaLevel = "ok" | "partial" | "na";
const LEVEL_TEXT: Record<QaLevel, string> = { ok: "Đủ", partial: "Hạn chế", na: "Chưa có" };

/** Một chip chất lượng (một trục). Tooltip mở khi rê / focus, đóng bằng Esc. Không chỉ dựa vào màu: có chữ + biểu tượng. */
export function QualityPill({ axis, level, reason }: { axis: "Dữ liệu" | "Mẫu" | "Kiểm định"; level: QaLevel; reason: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const icon = level === "ok" ? "●" : level === "partial" ? "◐" : "○";
  return (
    <span className="qa-pill-wrap" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button type="button" className="qa-pill" data-level={level} aria-describedby={open ? id : undefined}
        aria-label={`${axis}: ${LEVEL_TEXT[level]}. ${reason}`}
        onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
        onKeyDown={(e) => { if (e.key === "Escape") { setOpen(false); e.stopPropagation(); } }}>
        <span aria-hidden="true">{icon}</span> {axis} · {LEVEL_TEXT[level]}
      </button>
      {open && <span role="tooltip" id={id} className="qa-tip">{reason}</span>}
    </span>
  );
}

export function QualityChips({ axes }: { axes: { data: QaLevel; sample: QaLevel; validation: QaLevel; dataReason: string; sampleReason: string; validationReason: string } }) {
  return (
    <span className="qa-chips" data-testid="qa-chips">
      <QualityPill axis="Dữ liệu" level={axes.data} reason={axes.dataReason} />
      <QualityPill axis="Mẫu" level={axes.sample} reason={axes.sampleReason} />
      <QualityPill axis="Kiểm định" level={axes.validation} reason={axes.validationReason} />
    </span>
  );
}

export function StatTile({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return <div className="qa-stat"><span className="qa-stat-label">{label}</span><strong className="qa-stat-value">{value}</strong>{note ? <span className="qa-stat-note">{note}</span> : null}</div>;
}

export function MissingNote({ children }: { children: ReactNode }) {
  return <p className="qa-missing" role="note">{children}</p>;
}

export function SmallTable({ caption, headings, children, testId }: { caption: string; headings: readonly string[]; children: ReactNode; testId?: string }) {
  return (
    <div className="qa-table-wrap">
      <table className="qa-table" data-testid={testId}>
        <caption>{caption}</caption>
        <thead><tr>{headings.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

// ---- thanh neo + khối thu gọn có nhớ ----
export interface QaSection { id: string; nav: string; title: string }

export function useCollapsed(storageKey: string): [ReadonlySet<string>, (id: string, open?: boolean) => void] {
  const [set, setSet] = useState<ReadonlySet<string>>(() => {
    try { const raw = localStorage.getItem(storageKey); const arr = raw ? JSON.parse(raw) : []; return new Set(Array.isArray(arr) ? arr.filter((x) => typeof x === "string") : []); } catch { return new Set(); }
  });
  const toggle = useCallback((id: string, open?: boolean) => {
    setSet((prev) => {
      const next = new Set(prev);
      const shouldClose = open === undefined ? !next.has(id) : !open;
      if (shouldClose) next.add(id); else next.delete(id);
      try { localStorage.setItem(storageKey, JSON.stringify([...next])); } catch { /* bỏ qua */ }
      return next;
    });
  }, [storageKey]);
  return [set, toggle];
}

/** Khối có tiêu đề, nút thu gọn (aria-expanded/controls). Khối thu gọn ẩn bằng `hidden` (in thì CSS mở hết). */
export function QaBlock({ id, title, badge, collapsed, onToggle, children }: { id: string; title: string; badge?: ReactNode; collapsed: boolean; onToggle: () => void; children: ReactNode }) {
  const bodyId = `${id}-body`;
  return (
    <section id={id} className="qa-block" data-testid={`qa-block-${id}`} aria-labelledby={`${id}-h`}>
      <header className="qa-block-head">
        <h3 id={`${id}-h`} className="qa-block-title">{title}</h3>
        {badge ? <span className="qa-block-badge">{badge}</span> : null}
        <button type="button" className="qa-collapse" aria-expanded={!collapsed} aria-controls={bodyId} onClick={onToggle}>{collapsed ? "Mở" : "Thu gọn"}</button>
      </header>
      <div id={bodyId} className="qa-block-body" hidden={collapsed}>{children}</div>
    </section>
  );
}

/** Thanh neo dính: bấm → cuộn tới khối (mở lại nếu đang thu gọn); scroll-spy đặt aria-current="location". */
export function SectionNav({ sections, collapsed, onOpen, root }: { sections: readonly QaSection[]; collapsed: ReadonlySet<string>; onOpen: (id: string) => void; root: React.RefObject<HTMLElement | null> }) {
  const [active, setActive] = useState<string>(sections[0]?.id ?? "");
  const ids = sections.map((s) => s.id).join("|");
  useEffect(() => {
    const host = root.current;
    if (!host || typeof IntersectionObserver === "undefined") return;
    const seen = new Map<string, number>();
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) seen.set((e.target as HTMLElement).id, e.isIntersecting ? e.boundingClientRect.top : Infinity);
      let best = "", bestTop = Infinity;
      for (const [k, v] of seen) if (v !== Infinity && Math.abs(v) < bestTop) { best = k; bestTop = Math.abs(v); }
      if (best) setActive(best);
    }, { rootMargin: "-10% 0px -70% 0px" });
    for (const id of ids.split("|")) { const el = host.querySelector(`#${CSS.escape(id)}`); if (el) io.observe(el); }
    return () => io.disconnect();
  }, [ids, root]);
  return (
    <nav className="qa-nav" aria-label="Điều hướng các khối phân tích" data-testid="qa-nav">
      {sections.map((s) => (
        <button key={s.id} type="button" className="qa-nav-btn" aria-current={active === s.id ? "location" : undefined} aria-label={`${s.nav} — ${s.title}`}
          onClick={() => {
            if (collapsed.has(s.id)) onOpen(s.id);
            setActive(s.id);
            const el = root.current?.querySelector(`#${CSS.escape(s.id)}`) as HTMLElement | null;
            const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
            el?.scrollIntoView?.({ behavior: reduce ? "auto" : "smooth", block: "start" });
          }}>
          <span className="qa-nav-key">{s.id.slice(-1).toUpperCase()}</span><span className="qa-nav-text">{s.nav}</span>
        </button>
      ))}
    </nav>
  );
}

export function useNavRoot() { return useRef<HTMLDivElement | null>(null); }
