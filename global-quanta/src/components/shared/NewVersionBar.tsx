// T-267: thanh nhắc khi web đã có bản mới mà thẻ này còn chạy bản cũ. Không có bản mới thì không vẽ gì.
import { useEffect, useState } from "react";
import type { Watcher } from "../../services/newVersion";
import "./newVersionBar.css";

export default function NewVersionBar({ watcher, reload = () => window.location.reload() }: { watcher: Watcher; reload?: () => void }) {
  const [on, setOn] = useState(() => watcher.state() === "new"), [later, setLater] = useState(false);
  useEffect(() => watcher.onChange((s) => setOn(s === "new")), [watcher]);
  if (!on || later) return null;
  return (
    <div className="q-ui nv-bar" role="status" data-testid="new-version">
      <span>Web đã có bản mới. Tải lại để thấy bảng mới nhất.</span>
      <button type="button" className="nv-go" onClick={reload}>Tải lại</button>
      <button type="button" onClick={() => setLater(true)}>Để sau</button>
    </div>
  );
}
