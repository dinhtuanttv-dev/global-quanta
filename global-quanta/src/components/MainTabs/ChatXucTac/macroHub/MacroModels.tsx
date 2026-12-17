import { MacroCenterTab } from "../../../../macro-center/src/ui/MacroCenterTab";
import { getMarketGateway } from "../../../../config/marketGateway";

/**
 * T-039 PR-05 — tab con "Mô hình và giả thuyết": phần phân tích định lượng có sẵn (nhiệt kế, ma trận tác động, chế độ, kịch bản,
 * báo cáo tháng, nguồn dữ liệu), trước nằm cuối Tổng quan sau thanh neo 10 mục. Chỉ chuyển chỗ, không đổi công thức / API.
 */
export default function MacroModels() {
  return (
    <div data-testid="macro-models">
      <MacroCenterTab baseUrl={getMarketGateway().baseUrl} embedded />
    </div>
  );
}
