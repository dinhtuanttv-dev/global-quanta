import EliteCommandRadar from './EliteCommandRadar';
import ActionCenter from './ActionCenter';
import NewsFeed from './NewsFeed';
import '../../styles/q-glass.css';
import '../../styles/insight-glass.css';

/** Cột phải — QUANTA UI v2 (U2) + chuẩn kính dùng chung (.q-glass, RD-R1 06/12/2026): cùng token với tab Tổng quan / Kỹ thuật; vàng chỉ cho cảnh báo. */
export default function InsightPanel() {
  return (
    <div className="insight tw-scope q-ui">
      <div className="q-glass insight-glass flex flex-col gap-3" data-testid="insight-glass">
        <EliteCommandRadar />
        <ActionCenter />
        <NewsFeed />
        <p className="text-[11px] text-q-text-3 px-1 pb-2">
          Thông tin mang tính tham khảo, không phải khuyến nghị đầu tư. Dữ liệu cập nhật theo thời gian thực, có thể trễ.
        </p>
      </div>
    </div>
  );
}
