// T-135: gọi /api/brain/study trên Gateway — trắc nghiệm và thẻ ôn từ thẻ kiến thức đã duyệt. Chỉ chủ dự án.
import { getAccessToken } from "../../services/api";
import { marketUrl, MarketApiError } from "../../services/marketDataClient";

export interface QuizQuestion { q: string; options: string[] }
export interface Quiz { id: string; topic: string; questions: QuizQuestion[] }
export interface StudyCard { rel: string; concept: string; statement: string; conditions: string | null; book: string; pages: number[]; box?: number }
export interface QuizResult { score: number; total: number; results: (StudyCard & { right: boolean; picked: number | null; answer: number })[]; reread: { book: string; pages: number[]; concept: string }[] }
export interface DueDoc { today: string; due: number; unseen: number; cards: StudyCard[] }

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getAccessToken();
  if (!token) throw new MarketApiError("Cần đăng nhập để học.", 401, {});
  const res = await fetch(marketUrl(`/api/brain/study${path}`), { cache: "no-store", signal: AbortSignal.timeout(15_000), ...init, headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...(init.headers ?? {}) } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new MarketApiError(body?.error ?? `Lỗi ${res.status}`, res.status, body ?? {});
  return body as T;
}
export const newQuiz = (topic: string, n = 5) => call<Quiz>("/quiz", { method: "POST", body: JSON.stringify({ topic, n }) });
export const answerQuiz = (id: string, answers: (number | null)[]) => call<QuizResult>(`/quiz/${encodeURIComponent(id)}`, { method: "POST", body: JSON.stringify({ answers }) });
export const getDue = (limit = 10) => call<DueDoc>(`/due?limit=${limit}`);
export const reviewCard = (rel: string, remembered: boolean) => call<{ ok: boolean; box: number; due: string }>("/review", { method: "POST", body: JSON.stringify({ rel, remembered }) });
