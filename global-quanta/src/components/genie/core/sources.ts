// T-106 (docs/than-den/08 mục 11): nguồn hai loại của câu trả lời bậc D — ghi chú / tài liệu / thẻ sách (mở bằng Obsidian trên máy có Obsidian)
// và dữ liệu tab (mở đúng tab trên web). Thuần, có test.
import { MAIN_TABS } from "../../../lib/mainNav";
import type { AskSource } from "./types";

/** Thư mục gốc của kho trên Gateway (backend brain/md.js BRAIN_ROOT); ghi chú trong Obsidian nằm dưới thư mục này. */
export const BRAIN_ROOT = "Global Quanta";
/** Tên kho Obsidian trên máy (đặt một lần, lưu ở máy). Mặc định là tên repo bộ não khi clone về. */
export const VAULT_KEY = "gq:genie:obsidian-vault";
export const DEFAULT_VAULT = "global-quanta-brain";

export function readVault(store: Pick<Storage, "getItem"> | null = typeof localStorage !== "undefined" ? localStorage : null): string {
  try { const v = store?.getItem(VAULT_KEY)?.trim(); return v ? v.slice(0, 120) : DEFAULT_VAULT; } catch { return DEFAULT_VAULT; }
}
export function saveVault(name: string, store: Pick<Storage, "setItem" | "removeItem"> | null = typeof localStorage !== "undefined" ? localStorage : null): string {
  const v = name.trim().slice(0, 120);
  try { if (v) store?.setItem(VAULT_KEY, v); else store?.removeItem(VAULT_KEY); } catch { /* chế độ riêng tư: bỏ qua */ }
  return v || DEFAULT_VAULT;
}

/**
 * obsidian://open?vault=…&file=… cho một ghi chú của kho (đường dẫn như Gateway trả: "60-Tai-lieu/2026/Sách (abc).md").
 * Đường dẫn lạ (tuyệt đối, "..", không phải .md) → null: không dựng liên kết.
 */
export function obsidianUrl(vault: string, path: string | undefined | null): string | null {
  const p = String(path ?? "").replace(/^Global Quanta\//, "");
  if (!vault || !p.endsWith(".md") || p.startsWith("/") || p.split("/").some((s) => !s || s === "." || s === "..")) return null;
  return `obsidian://open?vault=${encodeURIComponent(vault)}&file=${encodeURIComponent(`${BRAIN_ROOT}/${p.replace(/\.md$/, "")}`)}`;
}

const ddmm = (iso: string | null | undefined) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : null);
const tabLabel = (slug: string | null | undefined) => MAIN_TABS.find((t) => t.slug === slug)?.label ?? null;

export interface SourceItem { n: number; kind: "note" | "tab"; labelVi: string; metaVi: string | null; href: string | null; tab: string | null; book: boolean }

/** Danh sách nguồn có số [n] để hiện dưới câu trả lời bậc D. Nguồn bản cũ (không kind) → loại "note" không liên kết. */
export function sourceItems(sources: readonly AskSource[] | undefined, vault: string): SourceItem[] {
  return (sources ?? []).map((s, i) => {
    const kind = s.kind === "tab" ? "tab" : "note";
    const book = kind === "note" && /^(60-Tai-lieu|85-Kien-thuc)\//.test(s.path ?? "");
    const meta = [s.evidence ?? null, ddmm(s.asOf) ? `dữ liệu ${ddmm(s.asOf)}` : null].filter(Boolean).join(", ") || null;
    if (kind === "tab") return { n: s.n ?? i + 1, kind, labelVi: tabLabel(s.tab) ? `Tab ${tabLabel(s.tab)}${s.tool ? ` · ${s.tool}` : ""}` : s.labelVi, metaVi: meta, href: null, tab: s.tab ?? null, book: false };
    return { n: s.n ?? i + 1, kind, labelVi: s.labelVi, metaVi: meta, href: s.path ? obsidianUrl(vault, s.path) : null, tab: null, book };
  });
}

/** Chữ nhỏ dưới câu: bậc và model đã trả lời (bằng chữ, không biểu tượng). */
export const tierModelVi = (tier: string | undefined, model: string | null | undefined) => (tier === "D" ? `Bậc D${model ? ` · ${model}` : ""}` : null);
