// A1 (17/12/2026, docs/vi-mo-tac-dong/01 L1): trước đây gọi /api/catalysts/unmapped-sectors — route của Project A, không còn
// trên Gateway lẫn Vercel (404) nên khối luôn ẩn. Engine trên Gateway chỉ lưu SỐ ĐẾM trong snapshot.ingestResult, không lưu
// danh sách khoá ngành — khối đọc số đó và ghi rõ giới hạn, không bịa danh sách.
import type { CatalystIngestResult } from "../../../types/catalyst";

export default function UnmappedSectorsPanel({ ingest }: { ingest?: CatalystIngestResult | null }) {
  if (!ingest || !(ingest.unmappedSectorCount > 0)) return null;
  const n = (v: number | undefined) => (Number.isFinite(v) ? Number(v).toLocaleString("vi-VN") : "—");
  return (
    <div data-testid="catalyst-unmapped" role="note" style={{
      background: "rgba(251,191,36,0.06)", border: "1px solid rgba(251,191,36,0.25)",
      borderRadius: 8, padding: "8px 10px", marginTop: 16, fontSize: 10.5,
    }}>
      <p style={{ fontWeight: 700, color: "var(--q-warn)", margin: "0 0 4px" }}>
        ⚠ {n(ingest.unmappedSectorCount)} nhãn ngành trong tin chưa được ánh xạ ở lượt quét gần nhất
      </p>
      <p style={{ margin: 0, color: "var(--text-secondary)" }}>
        Lượt quét: {n(ingest.convertedCount)} sự kiện đưa vào đồ thị, {n(ingest.skippedCount)} sự kiện bỏ qua. Engine chỉ lưu số đếm — chưa có danh sách nhãn để rà soát.
      </p>
    </div>
  );
}
