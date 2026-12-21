// Tài liệu dự án (T-101, FEATURE_BRAIN_DOCS): tải PDF / Excel / CSV lên bộ não Gateway; mỗi tệp thành thẻ 60-Tai-lieu cho agent đọc
// (brain_search, MCPVault sau khi đồng bộ). Ai đăng nhập cũng xem danh sách; chỉ chủ dự án tải lên, tải bản gốc, xoá.
import { useCallback, useEffect, useRef, useState } from "react";
import { Download, FileUp, ScanText, Trash2 } from "lucide-react";
import { useMarketFeatures } from "../../../../hooks/useMarketFeatures";
import Modal from "./Modal";
import {
  acceptFor, deleteBrainDoc, downloadBrainDoc, getBrainDocsMe, listBrainDocs, startBrainDocOcr, uploadBrainDoc,
  type BrainDoc, type BrainDocKind, type BrainDocsMe, type BrainDocsUsage,
} from "../../../../lib/obsidian/brainDocsApi";

const KIND_LABEL: Record<BrainDocKind, string> = { pdf: "PDF", csv: "CSV", xlsx: "Excel" };
const btn = "inline-flex min-h-[32px] items-center gap-1 rounded-md border border-white/20 px-2.5 text-[11px] text-slate-200 hover:bg-white/10 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-q-accent-strong";
const vnSize = (b: number) => (b >= 1048576 ? `${(b / 1048576).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(b / 1024)).toLocaleString("vi-VN")} KB`);
const vnDate = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "—");
const errText = (e: unknown) => {
  const s = (e as { status?: number })?.status;
  if (s === 404) return "Gateway chưa bật tài liệu dự án (FEATURE_BRAIN_DOCS).";
  if (s === 401) return "Cần đăng nhập để dùng tài liệu dự án.";
  return e instanceof Error ? e.message : "Lỗi không rõ.";
};
type Line = { name: string; tone: "ok" | "warn" | "error" | "busy"; text: string };

export default function ProjectDocs({ onClose }: { onClose: () => void }) {
  const [me, setMe] = useState<BrainDocsMe | null>(null);
  const [docs, setDocs] = useState<BrainDoc[]>([]);
  const [usage, setUsage] = useState<BrainDocsUsage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [ticker, setTicker] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [busy, setBusy] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { brainLibrary } = useMarketFeatures(); // T-130: nút Đọc chữ từ ảnh cho bản scan
  const [ocrMsg, setOcrMsg] = useState<Record<string, string>>({});

  const refresh = useCallback(async () => {
    try { const r = await listBrainDocs(); setDocs(r.docs); setUsage(r.usage); setError(null); } catch (e) { setError(errText(e)); }
  }, []);
  useEffect(() => {
    let live = true;
    getBrainDocsMe().then((m) => { if (live) setMe(m); }).catch((e) => { if (live) setError(errText(e)); });
    void refresh();
    return () => { live = false; };
  }, [refresh]);

  async function ocr(d: BrainDoc) {
    setOcrMsg((m) => ({ ...m, [d.id]: "đang gửi…" }));
    try { await startBrainDocOcr(d.id); setOcrMsg((m) => ({ ...m, [d.id]: "đang đọc chữ từ ảnh, mở lại danh sách sau vài phút." })); }
    catch (e) { setOcrMsg((m) => ({ ...m, [d.id]: e instanceof Error ? e.message : "Không bắt đầu được." })); }
  }
  const accept = me ? acceptFor(me.kinds) : "";
  async function onFiles(files: File[]) {
    if (!me?.canUpload || !files.length) return;
    setBusy(true);
    const exts = accept.split(",");
    for (const f of files) {
      const set = (l: Omit<Line, "name">) => setLines((cur) => [...cur.filter((x) => x.name !== f.name), { name: f.name, ...l }]);
      if (!exts.some((x) => f.name.toLowerCase().endsWith(x))) { set({ tone: "error", text: `không nhận loại tệp này (nhận ${accept}).` }); continue; }
      if (f.size > me.limits.maxBytes) { set({ tone: "error", text: `lớn hơn ${vnSize(me.limits.maxBytes)}.` }); continue; }
      set({ tone: "busy", text: "đang đọc…" });
      try {
        const r = await uploadBrainDoc(f, { title: files.length === 1 ? title : "", ticker });
        set(r.duplicate ? { tone: "warn", text: `đã có sẵn (“${r.doc.title}”), không tải lại.` }
          : r.doc.needsOcr ? { tone: "warn", text: "đã lưu, nhưng PDF gần như không có chữ (cần OCR)." }
          : { tone: "ok", text: `đã thành thẻ ${r.doc.notes.length > 1 ? `(${r.doc.notes.length} phần) ` : ""}trong 60-Tai-lieu.` });
      } catch (e) { set({ tone: "error", text: errText(e) }); }
    }
    setTitle(""); setBusy(false);
    if (input.current) input.current.value = "";
    await refresh();
  }

  async function remove(id: string) {
    setConfirmId(null);
    try { await deleteBrainDoc(id); await refresh(); } catch (e) { setError(errText(e)); }
  }
  async function download(d: BrainDoc) {
    try {
      const url = URL.createObjectURL(await downloadBrainDoc(d.id));
      const a = document.createElement("a");
      a.href = url; a.download = d.fileName || `${d.title}.${d.kind}`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch (e) { setError(errText(e)); }
  }

  const toneCls = { ok: "text-emerald-300", warn: "text-amber-200", error: "text-rose-300", busy: "text-slate-300" };
  return (
    <Modal title="Tài liệu dự án" onClose={onClose} testId="project-docs" wide>
      <p className="mb-2 text-[11.5px] text-slate-300">
        Tệp tải lên thành thẻ Markdown trong <b>Global Quanta/60-Tai-lieu</b> để agent đọc. Bản gốc lưu trên máy chủ. Nội dung là chữ trích tự động, chưa kiểm chứng.
      </p>
      {error && <p role="alert" className="mb-2 text-[11.5px] text-rose-300" data-testid="project-docs-error">{error}</p>}

      {me && (me.canUpload ? (
        <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); void onFiles([...e.dataTransfer.files]); }}
          className={`mb-3 rounded-md border border-dashed p-3 ${drag ? "border-q-accent-strong bg-white/5" : "border-white/20"}`} data-testid="project-docs-drop">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col text-[11px] text-slate-300">Tiêu đề (tuỳ chọn, khi tải một tệp)
              <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} data-testid="project-docs-title"
                className="mt-0.5 w-56 rounded border border-white/20 bg-transparent px-2 py-1 text-[12px] text-slate-100" />
            </label>
            <label className="flex flex-col text-[11px] text-slate-300">Mã cổ phiếu (tuỳ chọn)
              <input value={ticker} onChange={(e) => setTicker(e.target.value.toUpperCase())} maxLength={3} data-testid="project-docs-ticker"
                className="mt-0.5 w-20 rounded border border-white/20 bg-transparent px-2 py-1 text-[12px] uppercase text-slate-100" />
            </label>
            <button type="button" className={btn} disabled={busy} onClick={() => input.current?.click()} data-testid="project-docs-pick">
              <FileUp className="h-3.5 w-3.5" aria-hidden />{busy ? "Đang tải…" : "Chọn tệp"}
            </button>
            <input ref={input} type="file" multiple accept={accept} hidden onChange={(e) => void onFiles([...(e.target.files ?? [])])} data-testid="project-docs-input" />
          </div>
          <p className="mt-1.5 text-[11px] text-slate-400">Hoặc kéo thả tệp vào đây. Nhận {me.kinds.map((k) => KIND_LABEL[k]).join(", ")}, tối đa {vnSize(me.limits.maxBytes)} mỗi tệp; PDF đọc {me.limits.maxPdfPages} trang đầu.</p>
        </div>
      ) : (
        <p className="mb-3 text-[11.5px] text-slate-300" data-testid="project-docs-readonly">
          Chỉ chủ dự án tải lên hoặc xoá được tài liệu. Bạn vẫn xem được danh sách. Nếu bạn là chủ dự án, đặt mã tài khoản này vào biến <b>BRAIN_DOCS_OWNERS</b> của Gateway:{" "}
          <code className="select-all rounded bg-white/10 px-1 text-slate-100" data-testid="project-docs-userid">{me.userId}</code>
        </p>
      ))}

      {lines.length > 0 && (
        <ul aria-live="polite" className="mb-3 space-y-0.5 text-[11.5px]" data-testid="project-docs-progress">
          {lines.map((l) => <li key={l.name} className={toneCls[l.tone]}><b className="font-semibold">{l.name}</b>: {l.text}</li>)}
        </ul>
      )}

      {usage && (
        <p className={`mb-1.5 text-[11px] ${usage.warn ? "text-amber-200" : "text-slate-400"}`} data-testid="project-docs-usage">
          {usage.docs.toLocaleString("vi-VN")} tài liệu · {vnSize(usage.bytes)} / {vnSize(usage.maxTotalBytes)}{usage.warn ? " · kho sắp đầy" : ""}
        </p>
      )}
      {docs.length === 0 ? (
        <p className="text-[11.5px] text-slate-400" data-testid="project-docs-empty">Chưa có tài liệu nào.</p>
      ) : (
        <ul className="divide-y divide-white/10" data-testid="project-docs-list">
          {docs.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-[11.5px]" data-testid="project-docs-item">
              <span className="min-w-0 flex-1">
                <b className="font-semibold text-slate-100">{d.title}</b>
                <span className="text-slate-400"> · {KIND_LABEL[d.kind] ?? d.kind} · {d.pages ? `${d.pages} trang · ` : d.rows != null ? `${d.rows.toLocaleString("vi-VN")} dòng · ` : ""}{vnSize(d.bytes)} · {vnDate(d.uploadedAt)}{d.ticker ? ` · ${d.ticker}` : ""}</span>
                {d.needsOcr && <span className="ml-1.5 rounded border border-amber-300/40 px-1 text-amber-100">Cần OCR</span>}
                {d.source === "library" && <span className="ml-1.5 text-slate-400">· nạp từ thư viện{d.volume ? ` (tập ${d.volume.k}/${d.volume.n})` : ""}</span>}
                {d.source === "ocr" && <span className="ml-1.5 text-slate-400">· chữ đọc từ ảnh</span>}
                {ocrMsg[d.id] && <span className="ml-1.5 text-slate-300" data-testid="project-docs-ocr-msg">{ocrMsg[d.id]}</span>}
                {d.warnings.length > 0 && !d.needsOcr && <span className="ml-1.5 text-amber-200" title={d.warnings.join(" ")}>{d.warnings[0]}</span>}
              </span>
              {me?.canUpload && (
                <span className="flex items-center gap-1.5">
                  {brainLibrary && d.needsOcr && d.kind === "pdf" && <button type="button" className={btn} onClick={() => void ocr(d)} disabled={ocrMsg[d.id] === "đang gửi…"} data-testid="project-docs-ocr" title="Gemini đọc chữ của bản scan (tốn phí, tối đa vài cuốn mỗi ngày)"><ScanText className="h-3.5 w-3.5" aria-hidden />Đọc chữ từ ảnh</button>}
                  <button type="button" className={btn} onClick={() => void download(d)} aria-label={`Tải bản gốc ${d.title}`}><Download className="h-3.5 w-3.5" aria-hidden />Bản gốc</button>
                  {confirmId === d.id ? (
                    <>
                      <button type="button" className={`${btn} border-rose-300/50 text-rose-200`} onClick={() => void remove(d.id)} data-testid="project-docs-confirm-delete">Xoá hẳn</button>
                      <button type="button" className={btn} onClick={() => setConfirmId(null)}>Giữ lại</button>
                    </>
                  ) : (
                    <button type="button" className={btn} onClick={() => setConfirmId(d.id)} aria-label={`Xoá ${d.title}`} data-testid="project-docs-delete"><Trash2 className="h-3.5 w-3.5" aria-hidden />Xoá</button>
                  )}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
