// @gq/quant-core · Cổng 0 v0.4 — điểm vào cho giao diện và kiểm thử: lõi phân tích (analyze.ts, không zod) + lược đồ JSON zod (output.ts).
// Gateway chỉ nhập analyze.ts để gói quantCore.mjs không kéo theo zod.
import { Cong0RecordSchema } from "./output";

export * from "./analyze";
export { Cong0RecordSchema, Cong0SummaryRowSchema, cong0JsonSchema } from "./output";
export const validateRecord = (r: unknown) => Cong0RecordSchema.safeParse(r);
