// Lớp tương thích mỏng cho test Trung tâm Thời gian: dự án không cài @testing-library/react, nên dựng lại đúng các API đã dùng
// (findBy*, getByRole/LabelText/Text, within, waitFor) trên nền src/test/rtl-lite (react-dom + happy-dom).
import { act } from "react";
import { cleanup, fireEvent as liteFire, render, screen as lite } from "../../src/test/rtl-lite";

export { cleanup, render };
export const fireEvent = {
  ...liteFire,
  keyDown: (el: Element, init: KeyboardEventInit = {}) => act(() => { el.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init })); }),
};
type Name = string | RegExp;
const textOf = (el: Element) => (el.textContent ?? "").replace(/\s+/g, " ").trim();
const nameOk = (actual: string, want?: Name) => want === undefined || (typeof want === "string" ? actual === want : want.test(actual));
const IMPLICIT: Record<string, string> = { BUTTON: "button", TABLE: "table", H1: "heading", H2: "heading", H3: "heading", H4: "heading", TH: "columnheader" };
function roleOf(el: Element): string {
  const r = el.getAttribute("role");
  if (r) return r;
  if (el.tagName === "TH" && (el.getAttribute("scope") === "row")) return "rowheader";
  return IMPLICIT[el.tagName] ?? "";
}
function accName(el: Element): string {
  const al = el.getAttribute("aria-label");
  if (al) return al;
  const lb = el.getAttribute("aria-labelledby");
  if (lb) return lb.split(/\s+/).map((id) => { const t = document.getElementById(id); return t ? textOf(t) : ""; }).join(" ").trim();
  if (el.tagName === "TABLE") { const c = el.querySelector("caption"); if (c) return textOf(c); }
  return textOf(el);
}
function byRole(root: ParentNode, role: string, name?: Name): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>("*")).filter((el) => roleOf(el) === role && nameOk(accName(el), name));
}
function byLabel(root: ParentNode, label: Name): HTMLElement[] {
  const out: HTMLElement[] = [];
  for (const el of Array.from(root.querySelectorAll<HTMLElement>("input,select,textarea,button"))) {
    const al = el.getAttribute("aria-label");
    let ok = al != null && nameOk(al, label);
    if (!ok && el.id) { const l = (root as Document | HTMLElement).querySelector?.(`label[for="${el.id}"]`); ok = !!l && nameOk(textOf(l), label); }
    if (!ok) { const p = el.closest("label"); ok = !!p && nameOk(textOf(p), label); }
    if (ok) out.push(el);
  }
  return out;
}
const one = <T,>(list: T[], what: string): T => { if (list.length !== 1) throw new Error(`${what}: tìm thấy ${list.length} phần tử`); return list[0]; };

export async function waitFor<T>(fn: () => T, timeoutMs = 3000): Promise<T> {
  const t0 = Date.now();
  let last: unknown;
  for (;;) {
    try { return fn(); } catch (e) { last = e; }
    if (Date.now() - t0 > timeoutMs) throw last;
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
  }
}
function api(root: ParentNode) {
  return {
    getByRole: (role: string, o: { name?: Name } = {}) => one(byRole(root, role, o.name), `getByRole(${role})`),
    queryByRole: (role: string, o: { name?: Name } = {}) => byRole(root, role, o.name)[0] ?? null,
    getByLabelText: (l: Name) => one(byLabel(root, l), `getByLabelText(${String(l)})`),
    queryByLabelText: (l: Name) => byLabel(root, l)[0] ?? null,
    getByText: (t: Name) => one(Array.from(root.querySelectorAll<HTMLElement>("*")).filter((el) => nameOk(textOf(el), t) && !Array.from(el.children).some((c) => nameOk(textOf(c), t))), `getByText(${String(t)})`),
  };
}
export const within = (el: ParentNode) => api(el);
export const screen = {
  ...lite,
  ...api(document.body),
  getAllByText: (t: Name) => Array.from(document.body.querySelectorAll<HTMLElement>("*")).filter((el) => nameOk(textOf(el), t) && !Array.from(el.children).some((c) => nameOk(textOf(c), t))).length
    ? Array.from(document.body.querySelectorAll<HTMLElement>("*")).filter((el) => nameOk(textOf(el), t) && !Array.from(el.children).some((c) => nameOk(textOf(c), t)))
    : (() => { throw new Error(`getAllByText(${String(t)}): không có`); })(),
  queryByText: (t: Name) => { const l = Array.from(document.body.querySelectorAll<HTMLElement>("*")).filter((el) => nameOk(textOf(el), t) && !Array.from(el.children).some((c) => nameOk(textOf(c), t))); return l[0] ?? null; },
  findByTestId: (id: string) => waitFor(() => lite.getByTestId(id)),
  findByRole: (role: string, o: { name?: Name } = {}) => waitFor(() => one(byRole(document.body, role, o.name), `findByRole(${role})`)),
};
