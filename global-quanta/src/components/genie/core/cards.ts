// AI Thần đèn hội thoại — hợp đồng thẻ dữ liệu "genie-card-1" (A1, 16/12/2026, docs/than-den/07 §3).
// Gateway dựng thẻ từ dữ liệu có cấu trúc (R43); trình duyệt chỉ KIỂM và HIỂN THỊ, không tính lại số.
// Thẻ sai dạng bị bỏ qua từng cái một: không làm hỏng câu trả lời, không hiện số chưa kiểm.
import { z } from "zod";
import type { EvidenceKind } from "./types";

export const CARD_VERSION = "genie-card-1";
export const MAX_CARDS = 4;
export const MAX_ROWS = 8;

/** Bảng nhãn bằng chứng duy nhất của AI Thần đèn (C4, R44). Mỗi loại một chữ riêng — không gộp heuristic / failed vào THĂM DÒ. */
export const EVIDENCE_VI: Readonly<Record<EvidenceKind, string>> = Object.freeze({
  evidence: "DỮ KIỆN",
  descriptive: "MÔ TẢ",
  exploratory: "THĂM DÒ",
  heuristic: "QUY TẮC KINH NGHIỆM",
  failed: "KHÔNG ĐẠT",
});
const KINDS = Object.keys(EVIDENCE_VI) as [EvidenceKind, ...EvidenceKind[]];
export const evidenceVi = (k: EvidenceKind): string => EVIDENCE_VI[k];

const text = (max: number) => z.string().trim().min(1).max(max);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}/);
const tabSlug = z.string().regex(/^[a-z0-9-]{1,40}$/);
const tickerCode = z.string().regex(/^[A-Z0-9]{3}$/);

const rowSchema = z.object({
  id: text(40),
  labelVi: text(60),
  valueVi: text(120),
  evidence: z.enum(KINDS),
  noteVi: z.string().max(200).nullish(),
});
const sourceSchema = z.object({ id: text(120), labelVi: text(120), asOf: isoDate.nullable() });
const focusSchema = z.object({ tab: tabSlug.optional(), ticker: tickerCode.optional() }).nullable();

const tickerCardSchema = z.object({
  kind: z.literal("ticker"),
  version: z.literal(CARD_VERSION),
  ticker: tickerCode,
  asOf: isoDate.nullable(),
  sessionsBehind: z.number().int().min(0).max(400).nullable(),
  placeVi: text(60),
  close: z.number().finite().positive().nullable(),
  rows: z.array(rowSchema).min(1).max(MAX_ROWS),
  risk: z.object({ kind: z.enum(["legal", "warning", "stop"]), textVi: text(240) }).nullable(),
  sources: z.array(sourceSchema).min(1).max(6),
  focus: focusSchema,
});
const marketCardSchema = z.object({
  kind: z.literal("market"),
  version: z.literal(CARD_VERSION),
  asOf: z.string().min(10).max(40).nullable(),
  rows: z.array(rowSchema).min(1).max(MAX_ROWS),
  sources: z.array(sourceSchema).min(1).max(6),
  focus: z.object({ tab: tabSlug.optional() }).nullable(),
});
const cardSchema = z.discriminatedUnion("kind", [tickerCardSchema, marketCardSchema]);

export type CardRow = z.infer<typeof rowSchema>;
export type CardSource = z.infer<typeof sourceSchema>;
export type TickerCard = z.infer<typeof tickerCardSchema>;
export type MarketCard = z.infer<typeof marketCardSchema>;
export type GenieCard = z.infer<typeof cardSchema>;

/** Đọc trường `cards` của /ask: không phải mảng → []; thẻ sai dạng → bỏ; tối đa MAX_CARDS. Không ném lỗi. */
export function parseCards(raw: unknown): GenieCard[] {
  if (!Array.isArray(raw)) return [];
  const out: GenieCard[] = [];
  for (const x of raw) {
    if (out.length >= MAX_CARDS) break;
    const r = cardSchema.safeParse(x);
    if (r.success) out.push(r.data);
  }
  return out;
}

/** Độ mới trên thẻ (R48): "Đóng cửa phiên dd/mm", thêm "chậm N phiên" khi tài liệu chậm. */
export function freshnessVi(asOf: string | null, sessionsBehind: number | null): { textVi: string; stale: boolean } {
  if (!asOf || !/^\d{4}-\d{2}-\d{2}/.test(asOf)) return { textVi: "Chưa rõ phiên dữ liệu", stale: true };
  const d = `${asOf.slice(8, 10)}/${asOf.slice(5, 7)}`;
  const behind = sessionsBehind ?? 0;
  return behind > 0 ? { textVi: `Đóng cửa phiên ${d} · chậm ${behind} phiên`, stale: true } : { textVi: `Đóng cửa phiên ${d}`, stale: false };
}
