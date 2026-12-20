
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";

export const TIME_SECTIONS = [
  ["A", "Câu trả lời"],
  ["B", "Nhịp"],
  ["C", "Stage"],
  ["D", "Chu kỳ"],
  ["E", "Mùa vụ"],
  ["F", "Sự kiện"],
  ["G", "Phiên"],
  ["H", "Thị trường"],
] as const;

export type TimeSectionId = typeof TIME_SECTIONS[number][0];

const STORAGE_KEY = "gq.time-center.v2.collapsed.1";

function readCollapsed(): TimeSectionId[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];

    return Array.isArray(parsed)
      ? TIME_SECTIONS
          .map(([id]) => id)
          .filter(id => parsed.includes(id))
      : [];
  } catch {
    return [];
  }
}

function scrollParent(element: HTMLElement): HTMLElement | null {
  let parent = element.parentElement;

  while (parent && parent !== document.body) {
    const style = getComputedStyle(parent);

    if (
      /(auto|scroll|overlay)/.test(style.overflowY) &&
      parent.scrollHeight > parent.clientHeight
    ) return parent;

    parent = parent.parentElement;
  }

  return null;
}

export function TimeNav({
  blocks,
}: {
  blocks: Record<TimeSectionId, ReactNode>;
}) {
  const prefix = useId();
  const root = useRef<HTMLDivElement>(null);
  const nav = useRef<HTMLElement>(null);

  const [current, setCurrent] = useState<TimeSectionId>("A");
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [printing, setPrinting] = useState(false);

  const ids = useCallback(
    (id: TimeSectionId) => `${prefix}-tc-${id}`,
    [prefix],
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(collapsed));
    } catch {
      // Trình duyệt có thể từ chối lưu trữ.
    }
  }, [collapsed]);

  useEffect(() => {
    const before = () => setPrinting(true);
    const after = () => setPrinting(false);

    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);

    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);

  useEffect(() => {
    const element = root.current;

    if (!element) return;

    let frame = 0;

    const update = () => {
      frame = 0;

      const top = (nav.current?.getBoundingClientRect().bottom ?? 0) + 16;

      let active: TimeSectionId = "A";

      for (const [id] of TIME_SECTIONS) {
        const block = document.getElementById(ids(id));

        if (block && block.getBoundingClientRect().top <= top) {
          active = id;
        }
      }

      const parent = scrollParent(element);

      if (
        parent &&
        parent.scrollHeight > parent.clientHeight &&
        parent.scrollTop + parent.clientHeight >= parent.scrollHeight - 2
      ) active = "H";

      setCurrent(active);
    };

    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);

    const observer = typeof ResizeObserver === "function"
      ? new ResizeObserver(schedule)
      : null;

    observer?.observe(element);

    schedule();

    return () => {
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      observer?.disconnect();

      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [ids, collapsed]);

  const go = (id: TimeSectionId) => {
    setCollapsed(previous => previous.filter(item => item !== id));
    setCurrent(id);

    window.requestAnimationFrame(() => {
      const block = document.getElementById(ids(id));

      if (!block) return;

      const parent = scrollParent(block);
      const gap = (nav.current?.offsetHeight ?? 48) + 8;

      if (parent) {
        parent.scrollTop +=
          block.getBoundingClientRect().top -
          parent.getBoundingClientRect().top -
          gap;
      } else {
        block.scrollIntoView?.({ block: "start", behavior: "auto" });
      }

      block.focus({ preventScroll: true });
    });
  };

  return (
    <div ref={root} className="tv2-layout">
      <nav
        ref={nav}
        className="tv2-nav"
        aria-label="Điều hướng Trung tâm Thời gian"
        data-testid="time-v2-nav"
      >
        {TIME_SECTIONS.map(([id, title]) => (
          <a
            key={id}
            href={`#${ids(id)}`}
            aria-label={`${id}. ${title}`}
            aria-current={current === id ? "location" : undefined}
            onClick={event => {
              event.preventDefault();
              go(id);
            }}
          >
            <b>{id}</b>
            <span>{title}</span>
          </a>
        ))}
      </nav>

      {TIME_SECTIONS.map(([id, title]) => {
        const closed = !printing && collapsed.includes(id);
        const bodyId = `${ids(id)}-body`;

        return (
          <div
            key={id}
            className="tv2-section"
            id={ids(id)}
            tabIndex={-1}
            data-section={id}
          >
            <div className="tv2-section-control">
              {closed && <strong>{id} · {title}</strong>}

              <button
                type="button"
                aria-expanded={!closed}
                aria-controls={bodyId}
                aria-label={`${closed ? "Mở" : "Thu gọn"} ${id}. ${title}`}
                onClick={() => {
                  setCollapsed(previous => previous.includes(id)
                    ? previous.filter(item => item !== id)
                    : [...previous, id],
                  );
                }}
              >
                <span aria-hidden="true">{closed ? "+" : "−"}</span>
                {closed ? "Mở" : "Thu gọn"}
              </button>
            </div>

            <div id={bodyId} hidden={closed}>
              {blocks[id]}
            </div>
          </div>
        );
      })}
    </div>
  );
}
