// T-096: khối "engine sách (GET)" dùng chung cho hai chế độ Elliott Pro. Ở v4 không hiện lại dòng cây v3 (tránh lẫn hai engine).
import { createContext } from "react";
export type ElliottBookView = "v3" | "v4";
export const ElliottBookViewContext = createContext<ElliottBookView>("v3");
