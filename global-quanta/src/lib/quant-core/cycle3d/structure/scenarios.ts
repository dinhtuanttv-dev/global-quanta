// @gq/quant-core · Chu kỳ 3D v1.2 — kịch bản dự phóng ba nhánh tại điểm kiểm tra (bảng "Kịch bản dự phóng" của đặc tả).
// Nhánh thuận = nơi đặt lệnh chờ; điều kiện vô hiệu = nơi đặt dừng lỗ; nhánh ngược = điều kiện thoát. Xác suất chỉ gắn khi có mô hình;
// xác suất của nhánh = P(kết cục tương ứng trong H tuần) với UP = đóng tuần > đỉnh hộp × (1 + margin).
import type { Cycle3dParams } from "./params";
import type { Scenario, ScenarioBranch, WeekRow, Zone, ZoneOutcome } from "./types";

type Probs = Partial<Record<ZoneOutcome, number>>;
const r2 = (x: number) => Math.round(x * 100) / 100;

export function zoneScenario(zone: Zone, x: WeekRow, p: Cycle3dParams, probs?: Probs): Scenario & { pSuspend?: number } {
  const up = zone.top * (1 + p.zoneMargin), dn = zone.bottom * (1 - p.zoneMargin);
  const pr = (o: ZoneOutcome) => (probs ? probs[o] : undefined);
  let branches: ScenarioBranch[];
  switch (zone.type) {
    case "A":
      branches = [
        { name: "Spring rồi bứt nền", kind: "forward", transition: "1C → 2A",
          trigger: ["Đóng cửa lại trong nền ≤ 3 phiên sau khi thủng", "Tuần vượt đỉnh nền với VR tuần ≥ 2", "RS cắt lên 0"],
          invalidation: ["Tuần đóng dưới đáy spring"], triggerPrice: r2(up), invalidationPrice: r2(dn), probability: pr("UP") },
        { name: "Nền kéo dài", kind: "extend", transition: "Giữ 1B",
          trigger: ["S30 trong khoảng ±0,5", "Chưa có tuần VR ≥ 2"], invalidation: ["Một nhánh khác kích hoạt"], probability: pr("HOLD") },
        { name: "Nền thất bại", kind: "reverse", transition: "1 → 4",
          trigger: ["Tuần đóng dưới đáy nền, không lấy lại trong 3 phiên", "RS lập đáy mới"],
          invalidation: ["Đóng cửa trở lại trong nền với VR ≥ 1,5"], triggerPrice: r2(dn), probability: pr("DN") },
      ];
      break;
    case "R":
      branches = [
        { name: "VCP bứt pivot", kind: "forward", transition: "Giữ 2B",
          trigger: ["Mỗi nhịp điều chỉnh nông hơn", "Tuần vượt pivot với VR ≥ 1,5", "Trend Template 7/7"],
          invalidation: ["Tuần đóng dưới đáy nhịp co hẹp cuối"], triggerPrice: r2(zone.pivot), invalidationPrice: r2(dn), probability: pr("UP") },
        { name: "Cốc tay cầm, nền sâu", kind: "extend", transition: "Giữ 2B",
          trigger: ["Điều chỉnh 12–20%, giữ trên MA30w", "Tay cầm ở nửa trên cốc, khối lượng thấp"],
          invalidation: ["Đóng dưới MA30w hai tuần liền"], invalidationPrice: Number.isFinite(x.ma30w) ? r2(x.ma30w) : undefined, probability: pr("HOLD") },
        { name: "Gãy nền, phân phối sớm", kind: "reverse", transition: "2 → 3",
          trigger: ["Tuần đóng dưới MA10w", "S30 giảm 3 tuần", "RS giảm 4 tuần"],
          invalidation: ["Lấy lại đỉnh nền với VR ≥ 2"], triggerPrice: r2(dn), probability: pr("DN") },
      ];
      break;
    case "T":
      branches = [
        { name: "UTAD rồi thủng vùng đỉnh", kind: "forward", transition: "3B → 4A",
          trigger: ["Vượt đỉnh rồi đóng lại dưới đỉnh", "Tuần đóng dưới đáy vùng với VR ≥ 2"],
          invalidation: ["Tuần đóng trên đỉnh UTAD"], triggerPrice: r2(dn), invalidationPrice: r2(up), probability: pr("DN") },
        { name: "Đi ngang mở rộng", kind: "extend", transition: "Giữ 3B",
          trigger: ["C cắt MA30w ≥ 2 lần trong 10 tuần", "S30 quanh 0"], invalidation: ["Một nhánh khác kích hoạt"], probability: pr("HOLD") },
        { name: "Tái tích luỹ, tăng tiếp", kind: "reverse", transition: "3 → 2",
          trigger: ["Tuần vượt đỉnh vùng với VR ≥ 2", "S30 tăng lại", "RS > 0"],
          invalidation: ["Đóng lại dưới đỉnh vùng trong 2 tuần"], triggerPrice: r2(up), probability: pr("UP") },
      ];
      break;
    default:
      branches = [
        { name: "Gãy cờ, giảm tiếp", kind: "forward", transition: "Giữ 4B",
          trigger: ["Tuần đóng dưới đáy cờ", "C < MA10w < MA30w"], invalidation: ["Tuần đóng trên MA30w"],
          triggerPrice: r2(dn), invalidationPrice: Number.isFinite(x.ma30w) ? r2(x.ma30w) : undefined, probability: pr("DN") },
        { name: "Cờ kéo dài", kind: "extend", transition: "Giữ 4B",
          trigger: ["Giá đi trong kênh hồi nhẹ dưới MA30w"], invalidation: ["Một nhánh khác kích hoạt"], probability: pr("HOLD") },
        { name: "Hồi chữ V", kind: "reverse", transition: "4 → 1",
          trigger: ["C vượt MA30w nhưng S30 < 0 và MA xếp giảm"], invalidation: ["Giá quay lại dưới đáy chữ V"], triggerPrice: r2(up), probability: pr("UP") },
        { name: "Kiệt sức, bán tháo cao trào (sự kiện, không có xác suất riêng)", kind: "forward", transition: "4C → 1A",
          trigger: ["C cách MA30w > 25% phía dưới", "Phiên VR ≥ 3", "S30 bớt âm 3 tuần"], invalidation: ["Đáy cao trào bị thủng với khối lượng lớn hơn"] },
      ];
  }
  return { checkpoint: `${zone.type === "A" ? "Nền tích luỹ 1B–1C" : zone.type === "R" ? "Nền tái tích luỹ 2B" : zone.type === "T" ? "Vùng đỉnh 3A–3B" : "Cờ giảm 4B"} · ${x.date.slice(0, 10)}`,
    zoneId: zone.id, branches, pSuspend: probs?.D };
}
