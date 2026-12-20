// "Mẫu Wyckoff" (docs/wyckoff-pro/30) — bộ lọc + cột + khối mô tả Wyckoff Pro trong Bộ lọc Hợp lưu và Smart Note.
// THỬ NGHIỆM · MÔ TẢ: WY-r1 không đạt → không cộng điểm, không xếp hạng, không lời lẽ dự báo.
import type { WyScreen, WyScreenFrame } from "../../../../lib/quant-core/wyckoffPro/screen";
import { WYCKOFF_SCHEMATICS } from "../../../../lib/quant-core/wyckoffPro/schematics";

export const WY_KIND_VI: Record<string, string> = {
  accumulation: "Tích luỹ", "re-accumulation": "Tái tích luỹ", distribution: "Phân phối", "re-distribution": "Tái phân phối", undetermined: "Chưa rõ phía",
};
const DW_VI: Record<WyScreen["dw"], string> = { same: "Tuần cùng phía", opposite: "Tuần NGƯỢC phía", open: "Ngày hoặc Tuần chưa rõ phía", none: "không có cấu trúc Tuần chứa" };
const STATUS_VI: Record<string, string> = { active: "", done: " · vừa xong", failed: " · vừa thất bại" };

export interface WyProFilter {
  /** Khung để lọc. */
  tf: "D" | "W";
  /** "all" | "any" (có mẫu) | id mẫu. */
  schematic: string;
  /** "all" | A–E. */
  phase: string;
  /** "all" | same | opposite | open | none — quan hệ cấu trúc Ngày ↔ Tuần chứa nó; không phụ thuộc "Khung" đang chọn. */
  dw: string;
  /** Tỉ lệ khớp tối thiểu (0 = không lọc). */
  minFit: number;
}
export const WY_FILTER_ALL: WyProFilter = { tf: "D", schematic: "all", phase: "all", dw: "all", minFit: 0 };
export const wyFilterActive = (f: WyProFilter) => f.schematic !== "all" || f.phase !== "all" || f.dw !== "all" || f.minFit > 0;

/** Lọc thuần (không đổi thứ tự, không chấm điểm). Dòng không có dữ liệu Wyckoff Pro bị loại khi bộ lọc đang bật. */
export function wyProMatches(s: WyScreen | null | undefined, f: WyProFilter): boolean {
  if (!wyFilterActive(f)) return true;
  if (!s) return false;
  const fr = s[f.tf];
  // Chỉ đòi có cấu trúc ở khung đang chọn khi lọc theo pha / mẫu / độ khớp; lọc Ngày↔Tuần đứng riêng (sửa T-010: khung Tuần + "Không có").
  if (!fr && (f.phase !== "all" || f.schematic !== "all" || f.minFit > 0)) return false;
  if (f.phase !== "all" && fr!.phase !== f.phase) return false;
  if (f.schematic === "any" && !fr!.match) return false;
  if (f.schematic !== "all" && f.schematic !== "any" && fr!.match?.id !== f.schematic) return false;
  if (f.minFit > 0 && (!fr!.match || fr!.match.matched / fr!.match.total < f.minFit)) return false;
  if (f.dw !== "all" && s.dw !== f.dw) return false;
  return true;
}

/** Một dòng ngắn: "Tích luỹ #1 · C · 4/6" hoặc "Chưa rõ phía · Phase B". */
export function wyFrameText(fr: WyScreenFrame | null): string {
  if (!fr) return "—";
  const base = fr.match ? `${fr.match.short} · ${fr.phase} · ${fr.match.matched}/${fr.match.total}` : `${WY_KIND_VI[fr.kind] ?? fr.kind} · Phase ${fr.phase}`;
  return base + (STATUS_VI[fr.status] ?? "");
}

const sideCls = (fr: WyScreenFrame | null) => (fr?.side === "long" ? "text-emerald-300" : fr?.side === "short" ? "text-rose-300" : "text-slate-400");

export function WyProCell({ s }: { s: WyScreen | null | undefined }) {
  if (!s) return <span className="text-slate-600">—</span>;
  return (
    <span data-testid="wypro-cell" title={`Wyckoff Pro (thử nghiệm · mô tả, không tính điểm)\nNgày: ${wyFrameText(s.D)}\nTuần: ${wyFrameText(s.W)}\n${DW_VI[s.dw]}`}>
      <span className={`block ${sideCls(s.D)}`}>N: {wyFrameText(s.D)}</span>
      <span className={`block text-[10px] ${sideCls(s.W)}`}>T: {wyFrameText(s.W)}{s.dw === "opposite" ? " · ngược" : s.dw === "same" ? " · cùng" : ""}</span>
    </span>
  );
}

function Sel({ label, value, onChange, children, testId }: { label: string; value: string; onChange: (v: string) => void; children: React.ReactNode; testId: string }) {
  return (
    <label className="inline-flex items-center gap-1 text-[10px] text-slate-400">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)} data-testid={testId}
        className="border rounded px-1 py-0.5 text-[10px] text-slate-200" style={{ background: "var(--q-surface-2)", borderColor: "var(--q-line-2)" }}>
        {children}
      </select>
    </label>
  );
}

/** Thanh lọc "Mẫu Wyckoff · thử nghiệm". */
export function WyProFilterBar({ f, onChange, count }: { f: WyProFilter; onChange: (f: WyProFilter) => void; count: number }) {
  const set = (k: keyof WyProFilter) => (v: string) => onChange({ ...f, [k]: k === "minFit" ? Number(v) : v });
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-violet-900/40 bg-violet-950/10 px-2 py-1" data-testid="wypro-filters">
      <span className="text-[10px] font-semibold text-violet-300">Mẫu Wyckoff <span className="font-normal text-slate-500">· thử nghiệm · mô tả, không tính điểm</span></span>
      <Sel label="Khung" value={f.tf} onChange={set("tf")} testId="wypro-tf"><option value="D">Ngày</option><option value="W">Tuần</option></Sel>
      <Sel label="Mẫu" value={f.schematic} onChange={set("schematic")} testId="wypro-schematic">
        <option value="all">Tất cả</option>
        <option value="any">Đã gán mẫu</option>
        {WYCKOFF_SCHEMATICS.map((t) => <option key={t.id} value={t.id}>{t.short}</option>)}
      </Sel>
      <Sel label="Pha" value={f.phase} onChange={set("phase")} testId="wypro-phase">
        <option value="all">Mọi pha</option>{["A", "B", "C", "D", "E"].map((p) => <option key={p} value={p}>Phase {p}</option>)}
      </Sel>
      <Sel label="Ngày↔Tuần" value={f.dw} onChange={set("dw")} testId="wypro-dw">
        <option value="all">Tất cả</option><option value="same">Cùng phía</option><option value="opposite">Ngược phía</option><option value="open">Một bên chưa rõ phía</option><option value="none">Không có</option>
      </Sel>
      <Sel label="Khớp ≥" value={String(f.minFit)} onChange={set("minFit")} testId="wypro-fit">
        <option value="0">—</option><option value="0.5">50%</option><option value="0.75">75%</option><option value="1">100%</option>
      </Sel>
      {wyFilterActive(f) && (
        <>
          <span className="text-[10px] text-slate-400" data-testid="wypro-count">{count} mã</span>
          <button type="button" className="text-[10px] text-slate-400 underline hover:text-slate-200" onClick={() => onChange(WY_FILTER_ALL)}>Bỏ lọc</button>
        </>
      )}
    </div>
  );
}

export function FrameBlock({ name, fr }: { name: string; fr: WyScreenFrame | null }) {
  if (!fr) return <p className="text-[10px] text-slate-500">{name}: không có cấu trúc đang hoạt động hoặc vừa kết thúc.</p>;
  return (
    <div className="text-[10px] text-slate-300 space-y-0.5">
      <p><span className="text-slate-500">{name}:</span> <span className={sideCls(fr)}>{WY_KIND_VI[fr.kind] ?? fr.kind}</span> · Phase {fr.phase}{STATUS_VI[fr.status]} · từ {fr.start.split("-").reverse().join("/")}
        {" "}· range {Math.round(fr.support).toLocaleString("vi-VN")}–{Math.round(fr.resistance).toLocaleString("vi-VN")}</p>
      {fr.match
        ? <p>Gần mẫu <b>{fr.match.short}</b>, khớp {fr.match.matched}/{fr.match.total} bước{fr.match.next ? <> · bước tiếp theo trong sơ đồ: <b>{fr.match.next}</b></> : fr.match.matched < fr.match.total ? ` · đã qua bước bắt buộc cuối của sơ đồ (bỏ qua ${fr.match.total - fr.match.matched} bước giữa)` : " · đã đủ các bước bắt buộc"}</p>
        : <p className="text-slate-500">Chưa gán mẫu: cấu trúc còn ở Phase A/B (chưa có bước Phase C/D để phân biệt tích luỹ hay phân phối).</p>}
      {fr.last && <p className="text-slate-500">Sự kiện gần nhất: {fr.last.type} ({fr.last.date.split("-").reverse().join("/")})</p>}
    </div>
  );
}

/** Khối mô tả cho bảng chuyên sâu Hợp lưu và Smart Note. */
export function WyProDeepBlock({ s, where }: { s: WyScreen | null | undefined; where: "hopluu" | "smartnote" }) {
  return (
    <section className="rounded-lg border border-violet-900/40 p-2 space-y-1" style={{ background: "var(--q-surface-2)" }} data-testid="wypro-deep">
      <h4 className="text-[10px] font-bold text-violet-300">Mẫu Wyckoff (Wyckoff Pro) <span className="font-normal text-slate-500">· thử nghiệm · mô tả</span></h4>
      {!s ? <p className="text-[10px] text-slate-500">Chưa có dữ liệu (cần ≥ 60 phiên).</p> : (
        <>
          <FrameBlock name="Ngày" fr={s.D} />
          <FrameBlock name="Tuần" fr={s.W} />
          <p className="text-[10px] text-slate-400">Ngày ↔ Tuần: {DW_VI[s.dw]}.</p>
          <p className="text-[10px] text-slate-500 leading-relaxed">
            Engine {s.engine}, phiên {s.asOf.split("-").reverse().join("/")}; khung Tuần gộp từ {s.weeks} tuần đã đóng của dữ liệu Ngày (lớp chart dùng lịch sử dài hơn nên có thể khác).
            Kiểm định WY-r1 KHÔNG ĐẠT — đây là mô tả hình thái, không phải tín hiệu, không cộng vào điểm{where === "hopluu" ? " Hợp lưu" : ""}.
            {where === "hopluu" && " Cột \"Phía · pha (v2)\" là Wyckoff v2 (vùng nén) mà điểm Hợp lưu đang dùng; Wyckoff Pro tìm cấu trúc theo SC/BC → AR → ST nên hai bên có thể khác nhau."}
          </p>
        </>
      )}
    </section>
  );
}
