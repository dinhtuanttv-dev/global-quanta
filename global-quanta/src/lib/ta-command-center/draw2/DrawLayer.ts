// T-249 — LỚP VẼ RIÊNG của người dùng: cùng bộ chiếu toạ độ và bộ vẽ với lớp phủ phân tích, nhưng nằm TRÊN mọi lớp và có nhãn trên trục giá / trục
// thời gian như TradingView.
import type { ISeriesPrimitiveAxisView } from "lightweight-charts-v5";
import { OverlayPrimitive } from "../chart/OverlayPrimitive";
import type { AxisMark, DrawScene } from "./scene";

export class DrawLayer extends OverlayPrimitive {
  private priceViews: ISeriesPrimitiveAxisView[] = [];
  private timeViews: ISeriesPrimitiveAxisView[] = [];
  constructor() { super("top"); }
  setDrawing(s: DrawScene): void {
    const view = (m: AxisMark, at: () => number | null, shown: (v: number | null) => boolean = (v) => v !== null): ISeriesPrimitiveAxisView => ({
      coordinate: () => at() ?? -1000, text: () => (m.price === undefined ? null : this.scaledPrice(m.price)) ?? m.text, textColor: () => "#0b0f17", backColor: () => m.color, visible: () => shown(at()), tickVisible: () => true,
    });
    this.priceViews = s.axis.filter((m) => m.price !== undefined).map((m) => view(m, () => this.y(m.price!)));
    this.timeViews = s.axis.filter((m) => m.date !== undefined).map((m) => view(m, () => this.x(m.date!), (x) => x !== null && x >= 0 && x <= this.width())); // điểm neo đã kéo ra ngoài: không ghim nhãn ở mép
    this.setScene({ items: s.items });
  }
  priceAxisViews() { return this.priceViews; }
  timeAxisViews() { return this.timeViews; }
}
