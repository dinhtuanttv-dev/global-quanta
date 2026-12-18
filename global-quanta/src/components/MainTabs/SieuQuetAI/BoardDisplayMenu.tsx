import { useEffect, useRef, useState, type ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";
import { DEFAULT_VIEW, type ViewPrefs } from "./scannerView";

/**
 * Nút "Hiển thị" của bảng Tổng quan (PR-1 tinh chỉnh bảng giá, 18/12/2026): gom 4 nút Gọn/Thoáng · 3 bước/1 bước · Độ sâu · Tập trung
 * vào một menu. Cài đặt vẫn lưu theo tài khoản như cũ (useViewPrefs). Chấm trên nút = đang khác mặc định.
 * Mục không áp dụng (bước giá / độ sâu ở Siêu Quét, mật độ trên màn hình hẹp) bị khoá kèm lý do, không ẩn.
 * Điện thoại: menu là tấm ở đáy, nằm trên đèn nổi (CSS .disp-pop).
 */
export function isDefaultView(v: ViewPrefs): boolean {
  return v.focus === DEFAULT_VIEW.focus && v.density === DEFAULT_VIEW.density && v.levels === DEFAULT_VIEW.levels && v.depth === DEFAULT_VIEW.depth;
}

function Seg<T extends string | number>({ label, value, options, onChange, disabled, note }: {
  label: string; value: T; options: readonly (readonly [T, string, string])[]; onChange: (v: T) => void; disabled?: boolean; note?: string;
}) {
  return (
    <div className="disp-row" aria-disabled={disabled || undefined}>
      <span className="disp-label">{label}{note && <span className="disp-note">{note}</span>}</span>
      <div className="scan-seg" role="group" aria-label={label}>
        {options.map(([v, text, title]) => (
          <button key={String(v)} type="button" aria-pressed={value === v} disabled={disabled} title={title} onClick={() => onChange(v)}>{text}</button>
        ))}
      </div>
    </div>
  );
}

function Switch({ label, checked, onChange, disabled, note, title, testId }: {
  label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; note?: string; title?: string; testId?: string;
}) {
  return (
    <div className="disp-row" aria-disabled={disabled || undefined}>
      <span className="disp-label">{label}{note && <span className="disp-note">{note}</span>}</span>
      <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} title={title} data-testid={testId}
        className="disp-switch" onClick={() => onChange(!checked)}><i aria-hidden /></button>
    </div>
  );
}

/** Màu bảng điện VN — trùng COLOR trong PricingBoard (tím trần, xanh lơ sàn, vàng TC, xanh lá tăng, đỏ giảm). */
const LEGEND = [["#e879f9", "Trần"], ["#22d3ee", "Sàn"], ["#facc15", "TC"], ["#22c55e", "Tăng"], ["#f43f5e", "Giảm"]] as const;

/**
 * PR-3 (18/12/2026): đơn vị + chú giải màu của Bảng giá — trước nằm trên dòng trạng thái (luôn chiếm chỗ), nay ở cuối menu Hiển thị.
 * Ý nghĩa giá trị (148.70 = 148.700đ…) vẫn có đủ ở "Nguồn và cách đọc"; rê chuột vào ô KL / GT vẫn thấy số đầy đủ kèm đơn vị.
 */
export function BoardLegend() {
  return (
    <div className="disp-legend" data-testid="board-legend">
      <div className="disp-legend-title">Cách đọc bảng giá</div>
      <div className="scan-unit" data-testid="board-units">Giá: nghìn đ · KL: cổ phiếu · GT: tỷ đ</div>
      <div className="scan-legend" role="list" aria-label="Chú giải màu">
        {LEGEND.map(([c, t]) => <span key={t} role="listitem"><i style={{ background: c }} aria-hidden />{t}</span>)}
      </div>
    </div>
  );
}

export default function BoardDisplayMenu({ view, setView, board, narrow, footer }: {
  view: ViewPrefs; setView: (patch: Partial<ViewPrefs>) => void;
  /** Đang ở Bảng giá (bước giá / độ sâu chỉ áp dụng cho Bảng giá). */
  board: boolean; narrow: boolean;
  /** Phần cuối menu (PR-3: đơn vị và chú giải màu). */
  footer?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement | null>(null);
  const btn = useRef<HTMLButtonElement | null>(null);
  const changed = !isDefaultView(view);

  useEffect(() => {
    if (!open) return;
    wrap.current?.querySelector<HTMLElement>(".disp-pop button:not([disabled])")?.focus({ preventScroll: true });
    const onDown = (e: MouseEvent) => { if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); btn.current?.focus(); } };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey, true); };
  }, [open]);

  const boardNote = board ? undefined : "chỉ cho Bảng giá";
  return (
    <div className="disp-wrap" ref={wrap}>
      <button ref={btn} type="button" className={`scan-tool${open ? " is-on" : ""}`} aria-haspopup="dialog" aria-expanded={open}
        aria-controls={open ? "board-display-pop" : undefined} data-testid="board-display"
        aria-label={changed ? "Hiển thị (đang có tuỳ chỉnh)" : "Hiển thị"} title="Mật độ dòng, bước giá, độ sâu, chế độ tập trung"
        onClick={() => setOpen((v) => !v)}>
        <SlidersHorizontal aria-hidden /><span className="disp-text">Hiển thị</span>{changed && <span className="disp-dot" data-testid="board-display-dot" aria-hidden />}
      </button>
      {open && (
        <div id="board-display-pop" role="dialog" aria-label="Tuỳ chọn hiển thị bảng" className="scan-pop disp-pop" data-testid="board-display-pop">
          <Seg label="Mật độ dòng" value={view.density} onChange={(density) => setView({ density })} disabled={narrow} note={narrow ? "màn hình rộng" : undefined}
            options={[["compact", "Gọn", "Dòng thấp, xem được nhiều mã"], ["comfortable", "Thoáng", "Dòng cao, dễ đọc"]] as const} />
          <Seg label="Bước giá" value={view.levels} onChange={(levels) => setView({ levels })} disabled={!board || narrow} note={narrow ? "màn hình rộng" : boardNote}
            options={[[3, "3 bước", "Hiện đủ 3 bước giá mua và bán"], [1, "1 bước", "Chỉ hiện bước giá tốt nhất"]] as const} />
          <Switch label="Độ sâu KL" checked={view.depth} onChange={(depth) => setView({ depth })} disabled={!board || narrow} note={narrow ? "màn hình rộng" : boardNote} testId="board-depth"
            title="Thanh nền trong ô KL so sánh độ sâu các bước giá trong cùng một dòng (bảng điện chuẩn không có — mặc định tắt)" />
          <Switch label="Tập trung" checked={view.focus} onChange={(focus) => setView({ focus })} testId="scan-focus"
            title="Thu dải VN-Index để bảng chiếm gần hết màn hình" />
          <div className="disp-foot">
            {footer}
            <button type="button" className="disp-reset" disabled={!changed} onClick={() => setView({ ...DEFAULT_VIEW })} data-testid="board-display-reset">Đặt lại mặc định</button>
          </div>
        </div>
      )}
    </div>
  );
}
