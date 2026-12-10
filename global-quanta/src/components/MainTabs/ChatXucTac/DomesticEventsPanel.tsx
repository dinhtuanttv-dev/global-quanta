import type { DomesticEvent } from "../../../types/catalyst";
import { isTrustedUrl } from "../../../lib/urlSafety";

const TAG_LABEL: Record<string, string> = {
  NANG_HANG_THI_TRUONG: "NÂNG HẠNG THỊ TRƯỜNG",
  KY_REVIEW_CHI_SO: "KỲ REVIEW CHỈ SỐ",
  ROOM_NGOAI: "ROOM NGOẠI",
  IPO_NIEM_YET: "IPO / NIÊM YẾT",
  CHINH_SACH: "CHÍNH SÁCH",
};

function EventCard({ event }: { event: DomesticEvent }) {
  const totalStages = event.stages.length;
  const progressPct = ((event.activeStageIndex + 1) / totalStages) * 100;

  return (
    <div style={{
      // PR-5 (08/12): thẻ kính cấp 2 (nền phẳng, bo 14) thay nền gradient; thanh tiến trình trắng thay hổ phách (hổ phách chỉ cho cảnh báo).
      background: "var(--ta-glass-2, var(--bg-surface-2))",
      border: "1px solid var(--border)", borderRadius: 14, padding: 14, marginBottom: 10,
      position: "relative", overflow: "hidden",
    }}>
      <div style={{ position: "absolute", top: 0, left: 0, width: 3, height: "100%", background: "var(--q-accent-strong)" }} />

      <span style={{
        fontSize: 11, fontWeight: 600, color: "var(--q-text)", background: "rgba(255,255,255,0.06)",
        padding: "3px 8px", borderRadius: 5, display: "inline-block", marginBottom: 6,
      }}>{TAG_LABEL[event.tag] ?? event.tag}</span>

      <p style={{ fontSize: 13.5, fontWeight: 700, margin: "0 0 12px", lineHeight: 1.4 }}>{event.title}</p>

      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "var(--text-tertiary)", marginBottom: 6 }}>
        {event.stages.map((s, i) => (
          <span key={i} style={{
            color: i === event.activeStageIndex ? "var(--q-text)" : "var(--text-tertiary)",
            fontWeight: i === event.activeStageIndex ? 700 : 400,
            maxWidth: 90, textAlign: i === 0 ? "left" : i === event.stages.length - 1 ? "right" : "center",
          }}>{s.label}</span>
        ))}
      </div>
      <div style={{ height: 5, borderRadius: 3, background: "var(--bg-surface)", position: "relative", marginBottom: 10 }}>
        <div style={{
          position: "absolute", left: 0, top: 0, bottom: 0, borderRadius: 3, width: `${progressPct}%`,
          background: "rgba(242,245,247,0.82)",
        }} />
      </div>

      <div style={{
        display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center",
        paddingTop: 10, borderTop: "1px solid var(--border)",
      }}>
        <span style={{ fontSize: 10.5, color: "var(--text-secondary)" }}>{event.note}</span>
        <span style={{
          marginLeft: "auto", fontSize: 11, fontWeight: 700, color: "var(--q-text)",
          background: "rgba(251,191,36,0.08)", padding: "4px 10px", borderRadius: 6, whiteSpace: "nowrap",
        }}>
          {event.isPast ? "Đã có hiệu lực" : `Con ${event.daysUntil} ngay`}
        </span>
      </div>

      {isTrustedUrl(event.sourceUrl) ? (
        <a href={event.sourceUrl} target="_blank" rel="noopener noreferrer" style={{
          fontSize: 10, color: "var(--text-tertiary)", display: "block", marginTop: 6, textDecoration: "underline",
        }}>Nguon: {event.sourceName}</a>
      ) : (
        <span style={{ fontSize: 10, color: "var(--text-tertiary)", display: "block", marginTop: 6 }}>
          Nguồn: {event.sourceName} (URL chưa xác thực — đã ẩn liên kết)
        </span>
      )}
    </div>
  );
}

export default function DomesticEventsPanel({ events }: { events: DomesticEvent[] }) {
  if (events.length === 0) return null;

  return (
    <div style={{ marginTop: 16 }}>
      <p style={{ fontSize: 11, fontWeight: 700, color: "var(--text-secondary)", margin: "0 0 8px" }}>SỰ KIỆN CƠ CẤU THỊ TRƯỜNG TRONG NƯỚC</p>
      {events.map((ev) => <EventCard key={ev.id} event={ev} />)}
    </div>
  );
}
