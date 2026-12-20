import type {
  Mtf3SpaceInput,
  PreparedBars,
  SpaceBar,
} from "./types";

/**
 * Chuẩn bị dữ liệu trước mọi phép tính MTF.
 * Không sửa mảng hoặc đối tượng nến của caller.
 *
 * dailyBars === undefined: cho phép phác khung từ snapshot phù hợp.
 * dailyBars === []: chuỗi ngày đã được cung cấp nhưng rỗng.
 * Không phục hồi dữ liệu từ snapshot cũ trong trường hợp thứ hai.
 */
export function prepareMtf3Bars(input: Mtf3SpaceInput): PreparedBars {
  const { doc, dailyBars, dailyPriceBasis, replayDate } = input;

  const basisMismatch =
    !!doc.priceBasis &&
    !!dailyPriceBasis &&
    doc.priceBasis !== dailyPriceBasis;

  const closedBars: SpaceBar[] = [];
  const notices: string[] = [];

  let partialBarDropped = false;
  let last = "";
  let invalidAtDoc = false;

  for (const b of dailyBars ?? []) {
    // Phải cắt trước cả việc ghi nhận trạng thái partial.
    // Nến tương lai không được làm thay đổi cảnh phát lại.
    if (replayDate != null && b.date > replayDate) continue;

    if (b.partial) partialBarDropped = true;

    if (
      b.partial ||
      !(b.close > 0 && b.high > 0 && b.low > 0) ||
      !Number.isFinite(b.close + b.high + b.low) ||
      !Number.isFinite(Date.parse(b.date))
    ) {
      if (b.date === doc.asOf) invalidAtDoc = true;
      continue;
    }

    if (b.date <= last) {
      throw new RangeError(
        "Nến ngày phải tăng dần và không trùng ngày",
      );
    }

    last = b.date;

    // min(closedLast, doc.asOf), không trộn hai cơ sở giá.
    if (!basisMismatch && b.date <= doc.asOf) {
      closedBars.push(b);
    }
  }

  if (partialBarDropped) {
    notices.push("Đã bỏ nến ngày chưa đóng");
  }

  if (last && last !== doc.asOf) {
    notices.push(
      "Nến ngày cuối: " + last +
      " · Tài liệu cấu trúc: " + doc.asOf,
    );
  }

  const degraded = !closedBars.length;

  // Snapshot có thể chứa stage, nền, mức giá và Elliott của tương lai.
  // Nếu ngày không khớp, chỉ sử dụng kết quả phân tích lại từ prefix.
  const canUseDoc =
    (!replayDate || doc.asOf <= replayDate) &&
    !invalidAtDoc &&
    (dailyBars == null || (!!last && doc.asOf <= last));

  const asOfUsed =
    closedBars[closedBars.length - 1]?.date ??
    (canUseDoc ? doc.asOf : null);

  const snapshot =
    canUseDoc && asOfUsed === doc.asOf ? doc : null;

  const degradedReason = degraded
    ? "Chưa có chuỗi ngày cùng cơ sở giá" +
      (basisMismatch ? " · Lệch cơ sở giá" : "")
    : null;

  // CLAUDE-KIỂM: TVChartPanel.tsx:678 còn nhận partialToday
  // từ provenance. Nếu caller không đánh dấu partial trên nến,
  // cần chuyển cờ đó sang bản sao nến cuối tại tầng tích hợp.

  return {
    closedBars,
    snapshot,
    replaying: replayDate != null,
    degraded,
    degradedReason,
    basisMismatch,
    partialBarDropped,
    asOfUsed,
    notices,
  };
}
