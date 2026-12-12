// Cổng 0 v0.4 · thẻ chi tiết một mã ở phần 1 Bộ Lọc — mục "Đa khung" (đặc tả 7A.7): hướng, độ dốc, trên / dưới MA20 từng khung Tháng · Tuần · Ngày,
// nhãn đồng thuận và dòng "chỉ mô tả cho tới khi qua H-MTF"; kèm pha, giai đoạn mtf3, mức phù hợp và vùng điều chỉnh của bản ghi mục 13.
// Nguồn: /api/market/cong0/:symbol (cùng nguồn nến với bảng phần 1). Không chặn, không ẩn, không đổi mức phù hợp (AC-29).
import { useCong0Detail } from "../../../hooks/useCong0";
import type { Cong0Record } from "../../../lib/quant-core/cong0/output";
import { AGREE_VI, PHASE_VI, TREND_VI, ZONE_VI } from "../../../lib/quant-core/cong0/labels";

type Frame = Cong0Record["khung"]["thang"];
const FRAMES: [keyof Pick<Cong0Record["khung"], "thang" | "tuan" | "ngay">, string][] = [["thang", "Tháng"], ["tuan", "Tuần"], ["ngay", "Ngày"]];
const DIR_TONE: Record<string, string> = { TANG: "text-emerald-300", GIAM: "text-rose-300", NGANG: "text-slate-300" };
const KIND_VI: Record<string, string> = { T: "thường", H: "hồi quy", E: "ngoại lệ", INIT: "khởi đầu" };
const fmt = (x: number | null, d = 2) => (x == null || !Number.isFinite(x) ? "—" : x.toFixed(d));

export function Cong0FramesBlock({ rec }: { rec: Cong0Record }) {
  const k = rec.khung;
  const cell = (f: Frame) => (
    <>
      <td className={`py-0.5 font-semibold ${f.huong ? DIR_TONE[f.huong] : "text-slate-500"}`}>{f.huong ? TREND_VI[f.huong] : "Chưa đủ dữ liệu"}</td>
      <td className="py-0.5 font-mono text-slate-300">{fmt(f.do_doc)}</td>
      <td className="py-0.5 text-slate-300">{f.tren_ma == null ? "—" : f.tren_ma ? "trên MA20" : "dưới MA20"}</td>
    </>
  );
  return (
    <div data-testid="cong0-frames-block">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-bold text-slate-200">Đa khung</span>
        <span className="text-[11px] text-slate-300">{AGREE_VI[k.dong_thuan]}</span>
        <span className="text-[11px] text-slate-500">· giữ {k.tuoi_phien} phiên</span>
      </div>
      <table className="mt-1 text-[11px] border-collapse" data-testid="cong0-frames-table">
        <thead><tr className="text-slate-500"><th className="pr-3 text-left font-normal">Khung</th><th className="pr-3 text-left font-normal">Hướng</th><th className="pr-3 text-left font-normal">Độ dốc</th><th className="text-left font-normal">So với MA20</th></tr></thead>
        <tbody>{FRAMES.map(([key, vi]) => <tr key={key}><td className="pr-3 py-0.5 text-slate-400">{vi}</td>{cell(k[key])}</tr>)}</tbody>
      </table>
      <p className="mt-1 text-[11px] text-slate-500">Tuần và Tháng là kỳ đã đóng gần nhất trước phiên đang xét. Chỉ mô tả cho tới khi qua H-MTF: nhãn không chặn, không ẩn, không đổi mức phù hợp.</p>
    </div>
  );
}

export default function Cong0DetailCard({ ma }: { ma: string }) {
  const { data, error, isLoading } = useCong0Detail(ma);
  if (isLoading) return <p className="text-[11px] text-slate-500 p-2">Đang tải chi tiết {ma}…</p>;
  if (error || !data) return <p className="text-[11px] text-amber-300 p-2">Chưa tải được chi tiết {ma}{error ? ` (${error.message})` : ""}.</p>;
  const r = data.record, ch = r.pha.chuyen_gan_nhat, z = r.vung_dieu_chinh, s = r.muc_phu_hop;
  return (
    <div className="grid gap-3 p-2 sm:grid-cols-2 bg-q-surface rounded border border-slate-800/60" data-testid="cong0-detail">
      <Cong0FramesBlock rec={r} />
      <div className="space-y-1 text-[11px] text-slate-300">
        <p><span className="text-slate-500">Pha W1 · </span>{PHASE_VI[r.pha.ma]} · {r.pha.so_nen_o_pha} nến
          {r.pha.pha_tam && r.pha.pha_tam !== r.pha.ma ? <span className="text-slate-400"> · tuần đang chạy tạm {r.pha.pha_tam}</span> : null}
          {r.pha.bat_thuong ? <span className="text-rose-300"> · có chuyển pha bất thường</span> : null}</p>
        {ch && <p><span className="text-slate-500">Chuyển gần nhất · </span>{ch.tu} → {r.pha.ma} ({KIND_VI[ch.kieu] ?? ch.kieu}) ngày {ch.ngay}</p>}
        <p><span className="text-slate-500">Giai đoạn mtf3 · </span>{r.weinstein.giai_doan ? `S${r.weinstein.giai_doan}` : "chưa đủ dữ liệu"}{r.weinstein.pha_lech ? " · lệch pha (chỉ gắn cờ)" : ""}</p>
        <p><span className="text-slate-500">Tín hiệu Granville · </span>{r.tin_hieu.nhan ?? "—"}{r.tin_hieu.su_kien ? " · sự kiện" : ""}{r.tin_hieu.xung_dot ? " · xung đột" : ""}</p>
        <p><span className="text-slate-500">Mức phù hợp · </span>{s ? (s.goc === s.cuoi ? s.cuoi : `${s.goc} → ${s.cuoi}`) : "—"}
          {r.co.nz.length ? <span className="text-slate-400"> · cờ {r.co.nz.join(", ")} (chỉ gắn cờ)</span> : null}</p>
        {z && <p data-testid="cong0-detail-zone"><span className="text-slate-500">Vùng điều chỉnh · </span>{ZONE_VI[z.muc]} {fmt(z.do_sau, 1)} ATR · gốc {Math.round(z.goc).toLocaleString("vi-VN")} ngày {z.goc_ngay}{z.tam ? " (gốc tạm)" : ""} · {z.tuoi} phiên</p>}
        <p className="text-slate-500">Bằng chứng: MÔ TẢ · quy tắc {data.ruleVersion}</p>
      </div>
    </div>
  );
}
