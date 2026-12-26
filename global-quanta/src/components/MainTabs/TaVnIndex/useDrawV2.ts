// T-249 — nối bộ thao tác vẽ mới (lib/draw2) vào khung chart: sự kiện con trỏ, phím, lớp vẽ nét trắng. Tắt cờ -> hook không làm gì.
import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { futureDates } from "../../../lib/ta-command-center/chart/futureDates";
import { DrawEngine, clicksOf, isStroke, toolName, type DrawTool, type PointerIn } from "../../../lib/ta-command-center/draw2/engine";
import { inFrame, isStrokeShape } from "../../../lib/ta-command-center/draw2/frame";
import { buildDrawScene } from "../../../lib/ta-command-center/draw2/scene";
import { roundToTick, type MarketRule } from "../../../lib/ta-command-center/draw2/position";
import { SMART_NAME, simplify, straighten } from "../../../lib/ta-command-center/draw2/smart";
import { barOn, nextSnap, type SnapBar, type SnapMode } from "../../../lib/ta-command-center/draw2/snap";
import type { DomainPoint, DrawingManager, DrawnPrimitive } from "../../../lib/ta-command-center/DrawingManager";
import { compactStroke, thinPoints, type ShapeKind } from "../../../lib/ta-command-center/drawing/shapes";
import type { TVChartManager } from "../../../lib/ta-command-center/TVChartManager";

export const SNAP_KEY = "gq.ta.drawSnap.v1";
const loadSnap = (): SnapMode => { try { const v = window.localStorage.getItem(SNAP_KEY); return v === "off" || v === "strong" ? v : "weak"; } catch { return "weak"; } };

export interface DrawV2Input {
  on: boolean; tv: TVChartManager | null; el: () => HTMLElement | null; drawing: () => DrawingManager | null;
  bars: readonly SnapBar[]; digits: 0 | 2;
  /** Nến đang hiện trên chart (gồm nến cuối theo luồng giá): chỉ dùng để bám giá, đổi mỗi giây cũng không dựng lại lớp vẽ. */
  shown?: readonly SnapBar[];
  /** Chart đường / vùng / đường gốc: chỉ thấy giá đóng cửa nên chỉ bám giá đóng cửa. */
  closeOnly?: boolean;
  /** Thang giá logarit; trục giá lật ngược; khung đang xem. */
  log?: boolean; inverted?: boolean; tf: string;
  primitives: readonly DrawnPrimitive[]; selectedId: string | null; select: (id: string | null) => void;
  /** Luật thị trường của mã đang xem (đổi mã / khung thì đổi tham chiếu). */
  market: MarketRule; notify: (text: string) => void;
  /** Mã + khung đang xem: đổi giữa chừng thì bỏ cử chỉ và điểm đang đặt dở. */
  scope: string;
  /** Đang bật một công cụ còn vẽ bằng đường cũ. */
  legacyActive: boolean;
  fibExtension: boolean; shapeDraft: { kind: ShapeKind; points: DomainPoint[]; hover: DomainPoint | null } | null; elliottDraft: readonly DomainPoint[];
}
const NONE: readonly DrawnPrimitive[] = [];
type PE = React.PointerEvent<HTMLElement>;

export function useDrawV2(inp: DrawV2Input) {
  const { on, tv, bars, digits, primitives, selectedId, fibExtension, shapeDraft, elliottDraft } = inp;
  const [, bump] = useReducer((n: number) => n + 1, 0);
  const [snap, setSnap] = useState<SnapMode>(loadSnap);
  const dates = useMemo(() => { const d = bars.map((b) => b.date); return [...d, ...futureDates(d)]; }, [bars]);
  const sel = useRef(selectedId);
  sel.current = selectedId;
  /** Giá này đang trùng một giá thật của nến cùng ngày (vừa bám): không làm tròn theo bước giá nữa. */
  const onBar = (p: DomainPoint) => { const b = barOn(cur.current.shown ?? cur.current.bars, p.date); return !!b && [b.open, b.high, b.low, b.close].includes(p.price); };
  const cur = useRef({ ...inp, snap, dates });
  /** Danh sách hình như đang hiện: nét kéo tay của khung khác đã đặt lại (bấm trúng, điểm kéo khớp với nét nhìn thấy). Cùng đầu vào -> cùng mảng. */
  const view = useRef<{ list: readonly DrawnPrimitive[]; bars: readonly SnapBar[]; tf: string; out: readonly DrawnPrimitive[] } | null>(null);
  function framed(): readonly DrawnPrimitive[] {
    const { tf, bars: b } = cur.current, list = cur.current.drawing()?.getPrimitives() ?? NONE;
    if (view.current?.list !== list || view.current.bars !== b || view.current.tf !== tf) view.current = { list, bars: b, tf, out: list.some(isStrokeShape) ? list.map((p) => inFrame(p, tf, b)) : list };
    return view.current.out;
  }
  cur.current = { ...inp, snap, dates };
  const engineRef = useRef<DrawEngine | null>(null);
  engineRef.current ??= new DrawEngine({
    toPx: (p) => cur.current.tv?.domainToPixel(p.date, p.price, p.f) ?? null,
    toFine: (x, y) => { const m = cur.current.tv, p = m?.pixelToFraction(x) ?? null, price = m?.pixelToPrice(y) ?? null; return p === null || price === null ? null : { ...p, price }; },
    toDomain: (x, y) => {
      const m = cur.current.tv, date = m?.pixelToDate(x) ?? null, price = m?.pixelToPrice(y) ?? null;
      return date === null || price === null ? null : { date, price };
    },
    bars: () => cur.current.shown ?? cur.current.bars, closeOnly: () => !!cur.current.closeOnly, dates: () => cur.current.dates, size: () => cur.current.tv?.pricePaneSize() ?? { width: 0, height: 0 },
    primitives: () => framed(), selectedId: () => sel.current, snapMode: () => cur.current.snap,
    commit: (tool, pts) => {
      const d = cur.current.drawing();
      if (!d) return false;
      let made: DrawnPrimitive | null;
      if (tool === "trendline" || tool === "rectangle" || tool === "fibonacci") { d.startDraw(tool, pts[0]); made = d.finishDraw(pts[1]); }
      else made = d.createShape(tool, tool === "long" || tool === "short" ? roundToTick(pts, cur.current.market.tick, tool, onBar) : pts);
      if (made) { sel.current = made.id; cur.current.select(made.id); }
      return !!made;
    },
    commitStroke: (tool, px, pts) => {
      const d = cur.current.drawing(), host = engineRef.current;
      if (!d || !host) return;
      // Bỏ các điểm lệch dưới 1px: nét giữ nguyên hình dáng, nhẹ khi lưu.
      const made = d.createShape(tool === "highlighter" ? "highlighter" : "brush", thinPoints(compactStroke(simplify(px, 1).map((i) => pts[Math.min(i, pts.length - 1)]))));
      // Phần lẻ của nến chỉ đúng ở khung lúc vẽ: ghi khung lại để xem ở khung khác vẫn ra đúng nét (không thêm bước hoàn tác).
      d.updatePrimitive(made.id, { params: { step: cur.current.tf } }, { record: false });
      if (tool === "smart") {
        const s = straighten(px, host.mapper, cur.current.bars), { id, createdAt } = made;
        if (s) {
          const [p1, p2] = s.points;
          d.replacePrimitive(id, s.kind === "trendline" || s.kind === "rectangle" ? { id, createdAt, toolType: s.kind, p1, p2 } : { id, createdAt, toolType: "shape", kind: s.kind, points: s.points });
          cur.current.notify(`Đã nắn thành ${SMART_NAME[s.kind]}. Hoàn tác để giữ nét tay.`);
        } else cur.current.notify("Chưa nhận ra hình, giữ nguyên nét tay.");
      }
      sel.current = made.id; cur.current.select(made.id);
    },
    select: (id) => { sel.current = id; cur.current.select(id); },
    beginEdit: () => cur.current.drawing()?.beginEdit(), cancelEdit: () => cur.current.drawing()?.cancelEdit(),
    // Vị thế: nhích ít nhất một bước giá (lấy bước lớn nhất của ba mức), nếu không số bị làm tròn về chỗ cũ.
    step: (p) => { const t = cur.current.market.tick; return t && p.toolType === "shape" && (p.kind === "long" || p.kind === "short") ? Math.max(...p.points.map((x) => t(x.price, p.points[0].date))) : 0; },
    patch: (id, patch) => {
      const d = cur.current.drawing(), p = patch.points ? d?.getPrimitives().find((x) => x.id === id) : undefined;
      const side = p?.toolType === "shape" && (p.kind === "long" || p.kind === "short") ? p.kind : null;
      // Dời nét kéo tay ở khung khác: điểm mới tính theo khung đang xem nên khung ghi kèm cũng đổi theo.
      if (p && isStrokeShape(p) && p.params?.step !== undefined && p.params.step !== cur.current.tf) patch = { ...patch, params: { ...p.params, step: cur.current.tf } };
      // Người dùng vừa chỉnh giá của vị thế: từ lúc này ba mức theo giá đã điều chỉnh hiện tại (bỏ lời nhắc "kiểm lại ba mức").
      if (side && p?.toolType === "shape" && patch.points!.some((q, i) => q.price !== p.points[i]?.price)) patch = { ...patch, params: { ...p.params, pricedAt: Date.now() } };
      d?.updatePrimitive(id, side ? { ...patch, points: roundToTick(patch.points!, cur.current.market.tick, side, onBar) } : patch, { record: false });
    },
    lock: (v) => cur.current.tv?.setInteractionLocked(v || !!engineRef.current?.tool, !v),
    changed: () => {
      paint();
      // Rê chuột / kéo tâm ngắm chỉ vẽ lại lớp hình; cả khung chart (React) chỉ dựng lại khi đổi công cụ hoặc thêm điểm.
      const e = engineRef.current, s = `${e?.tool}|${e?.points.length}`;
      if (s !== sig.current) { sig.current = s; bump(); }
    },
  });
  const engine = engineRef.current;
  const sig = useRef("null|0");
  const drew = useRef(false);
  function paint(): void {
    const c = cur.current, e = engineRef.current;
    if (!c.on || !e || !c.tv) return;
    drew.current = true;
    c.tv.setDrawScene(buildDrawScene({ primitives: c.drawing()?.getPrimitives() ?? c.primitives, bars: c.bars, digits: c.digits, selectedId: sel.current, fibExtension: c.fibExtension, market: c.market, log: c.log, inverted: c.inverted, tf: c.tf, engine: e, shapeDraft: c.shapeDraft, elliottDraft: c.elliottDraft }));
    const el = c.el();
    if (el) el.style.cursor = cursorNow();
  }
  /** Công cụ còn vẽ bằng đường cũ giữ con trỏ chữ thập của khung chart. */
  const cursorNow = () => (cur.current.legacyActive ? "crosshair" : engineRef.current!.cursor);
  useEffect(() => {
    if (on) paint();
    else if (drew.current) { drew.current = false; tv?.setDrawScene(null); }
  }, [on, tv, primitives, bars, digits, selectedId, fibExtension, shapeDraft, elliottDraft, inp.legacyActive, inp.market, inp.log, inp.inverted, inp.tf]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => engine.abort(), [inp.scope, on, engine]);
  const tool = on ? engine.tool : null;

  const read = (e: PE): PointerIn | null => {
    const r = inp.el()?.getBoundingClientRect();
    return r ? { id: e.pointerId, type: e.pointerType, x: e.clientX - r.left, y: e.clientY - r.top, shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey, button: e.button, primary: e.isPrimary } : null;
  };
  const run = (fn: "pointerDown" | "pointerMove" | "pointerUp") => (e: PE): boolean => {
    const p = on ? read(e) : null;
    return p ? engine[fn](p) : false;
  };
  return {
    tool, snap, engine,
    pick: (t: DrawTool | null) => { sel.current = null; inp.select(null); engine.pick(t !== null && engine.tool === t ? null : t); },
    clear: () => { if (engine.tool || engine.overId) engine.pick(null); },
    cycleSnap: () => { const n = nextSnap[snap]; setSnap(n); try { window.localStorage.setItem(SNAP_KEY, n); } catch { /* riêng tư */ } return n; },
    down: (e: PE): boolean => {
      if (!run("pointerDown")(e)) return false;
      e.preventDefault(); e.stopPropagation();
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* không bắt được con trỏ */ }
      // Chặn pointerdown thì trình duyệt không tự đưa tiêu điểm vào chart -> phím mũi tên, Delete rơi vào nút vừa bấm trước đó.
      if (e.pointerType !== "touch" && document.activeElement !== e.currentTarget) e.currentTarget.focus?.({ preventScroll: true });
      return true;
    },
    move: (e: PE) => (inp.legacyActive ? false : run("pointerMove")(e)), up: run("pointerUp"),
    cancel: (e: PE) => { if (on) engine.pointerCancel(e.pointerId); },
    leave: () => { if (on) engine.pointerLeave(); },
    /** Esc / phím mũi tên. true = đã xử lý (chặn việc cũ). */
    key: (e: KeyboardEvent): boolean => on && (e.key === "Escape" ? engine.escape() : !e.ctrlKey && !e.metaKey && !e.altKey && engine.nudge(e.key, e.shiftKey)),
    cursor: cursorNow(),
    hint: isStroke(tool) ? `${toolName(tool)}: giữ và kéo${tool === "smart" ? ", nhả ra hình thẳng thớm" : ", nhả là xong"}` : tool ? `${toolName(tool)}: ${clicksOf(tool) === 1 ? "bấm một điểm" : `bấm ${clicksOf(tool)} điểm, hoặc giữ và kéo`} · điểm ${Math.min(engine.points.length + 1, clicksOf(tool))}/${clicksOf(tool)}` : null,
  };
}
