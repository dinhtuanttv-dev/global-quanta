import { useEffect, useSyncExternalStore } from "react";
import { watchlistUndo } from "../../../hooks/useWatchlists";

/** Giữ thông báo "Hoàn tác" trong 6 giây sau khi bỏ một mã khỏi danh mục. */
export const UNDO_MS = 6_000;

/** Thông báo sau khi bỏ mã khỏi danh mục, có nút Hoàn tác (đưa mã về đúng vị trí, ghim và ghi chú cũ). */
export default function WatchlistUndoToast() {
  const u = useSyncExternalStore(watchlistUndo.subscribe, watchlistUndo.get, watchlistUndo.get);
  useEffect(() => {
    if (!u) return;
    const id = setTimeout(() => { if (watchlistUndo.get() === u) watchlistUndo.clear(); }, UNDO_MS);
    return () => clearTimeout(id);
  }, [u]);
  return (
    <div className="wl-toast-slot" role="status" aria-live="polite">
      {u && (
        <div className="wl-toast scan-pop" data-testid="watchlist-undo">
          <span>Đã bỏ <b>{u.ticker}</b> khỏi ★ {u.listName}.</span>
          <button type="button" className="wl-toast-undo" onClick={() => watchlistUndo.undo()}>Hoàn tác</button>
          <button type="button" className="wl-toast-close" aria-label="Đóng thông báo" onClick={() => watchlistUndo.clear()}>×</button>
        </div>
      )}
    </div>
  );
}
