import { useRef, useState, useEffect } from "react";
import { line, stroke, norm, extract, smooth } from "./geometry";
export function Pad({
  values,
  change,
  photo,
  overlay,
}: {
  values: number[];
  change: (values: number[]) => void;
  photo?: string;
  overlay?: string;
}) {
  const state = useRef<{ a: number[]; i?: number; id: number }>();
  const [preview, set] = useState<number[]>(),
    [erase, toggle] = useState(false),
    [cursor, point] = useState<number>();
  const a = preview ?? values;
  const draw = (e: React.PointerEvent<SVGSVGElement>) => {
    const s = state.current;
    if (!s || s.id !== e.pointerId) return;
    const r = e.currentTarget.getBoundingClientRect(),
      x = Math.max(0, Math.min(a.length - 1, Math.round(((e.clientX - r.left) / r.width) * (a.length - 1))));
    const y = erase ? 0.5 : Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height));
    s.a = stroke(s.a, x, y, s.i);
    s.i = x;
    set(s.a);
  };
  return (
    <>
      <svg
        className="pf-pad"
        viewBox="0 0 400 200"
        preserveAspectRatio="none"
        aria-label={
          "Bảng vẽ đường giá. Mũi tên trái phải chọn điểm, lên xuống đổi độ cao." +
          (cursor == null ? "" : ` Điểm ${cursor + 1}/${a.length}, cao ${Math.round(a[cursor] * 100)}%.`)
        }
        role="application"
        tabIndex={0}
        onFocus={() => point((c) => c ?? 0)}
        onBlur={() => point(undefined)}
        onKeyDown={(e) => {
          const i = Math.min(a.length - 1, cursor ?? 0),
            step = Math.max(1, Math.round((a.length - 1) / 24));
          const dx = e.key === "ArrowRight" ? step : e.key === "ArrowLeft" ? -step : 0,
            dy = e.key === "ArrowUp" ? 0.05 : e.key === "ArrowDown" ? -0.05 : 0;
          if (!dx && !dy) return;
          e.preventDefault();
          if (dx) return point(Math.max(0, Math.min(a.length - 1, i + dx)));
          // Kéo cả đoạn lân cận để đường không gãy thành một chấm.
          change(values.map((v, k) => Math.max(0, Math.min(1, v + dy * Math.max(0, 1 - Math.abs(k - i) / (step * 2))))));
        }}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          state.current = { a: values, id: e.pointerId };
          draw(e);
        }}
        onPointerMove={draw}
        onPointerUp={(e) => {
          if (state.current?.id !== e.pointerId) return;
          draw(e);
          change(state.current.a);
          state.current = undefined;
          set(undefined);
        }}
        onPointerCancel={() => {
          state.current = undefined;
          set(undefined);
        }}
      >
        {photo && <image href={photo} width="400" height="200" preserveAspectRatio="none" />}
        {overlay && (
          <polyline points={overlay} className="pf-guide" />
        )}
        {[50, 100, 150].map((y) => (
          <line key={y} x1="0" x2="400" y1={y} y2={y} stroke="var(--q-line)" />
        ))}
        <polyline points={line(a)} fill="none" stroke="var(--q-accent)" strokeWidth="2" />
        {cursor != null && a[cursor] != null && (
          <line x1={(400 * cursor) / (a.length - 1)} x2={(400 * cursor) / (a.length - 1)} y1="0" y2="200" stroke="var(--q-accent-line)" />
        )}
        {a.map((v, i) =>
          i % 10 === 0 ? (
            <circle
              key={i}
              cx={(400 * i) / (a.length - 1)}
              cy={200 * (1 - v)}
              r="3"
              fill="var(--q-surface)"
              stroke="var(--q-text-2)"
            />
          ) : null,
        )}
      </svg>
      <div className="pf-row">
        <button type="button" aria-pressed={!erase} onClick={() => toggle(false)}>
          Vẽ / sửa
        </button>
        <button type="button" aria-pressed={erase} onClick={() => toggle(true)}>
          Xóa nét
        </button>
      </div>
    </>
  );
}
export function Importer({
  file,
  accept,
  cancel,
}: {
  file: File;
  accept: (a: number[]) => void;
  cancel: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    [image, ready] = useState<ImageBitmap>(),
    [err, error] = useState("");
  const [crop, set] = useState([0, 0, 100, 100]),
    [candle, mode] = useState(true),
    [swap, flip] = useState(false),
    [color, pick] = useState(0);
  const [draft, put] = useState<number[]>(),
    [pic, show] = useState(""),
    [review, check] = useState(false),
    [msg, info] = useState(""),
    [amount, level] = useState(0);
  useEffect(() => {
    let live = true,
      bitmap: ImageBitmap | undefined;
    (async () => {
      if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 15 * 1024 ** 2)
        throw Error("Chọn PNG, JPEG hoặc WebP tối đa 15 MB");
      const b = await createImageBitmap(file);
      bitmap = b;
      if (!live || b.width * b.height > 24e6) {
        b.close();
        throw Error("Ảnh quá 24 triệu điểm ảnh");
      }
      ready(b);
    })().catch((e) => {
      if (live) error(e.message);
    });
    return () => {
      live = false;
      bitmap?.close();
    };
  }, [file]);
  useEffect(() => {
    if (!image || !ref.current) return;
    const c = ref.current,
      s = Math.min(1, 1300 / image.width, 800 / image.height);
    c.width = Math.round(image.width * s);
    c.height = Math.round(image.height * s);
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(image, 0, 0, c.width, c.height);
    const [x, y, r, b] = crop.map((p, i) => Math.round((p * (i % 2 ? c.height : c.width)) / 100));
    ctx.strokeStyle = "#2de1ef";
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, r - x, b - y);
  }, [image, crop, draft]);
  function run() {
    if (!ref.current || !image) return;
    const c = ref.current,
      ctx = c.getContext("2d")!;
    const [x, y, r, b] = crop.map((p, i) => Math.round((p * (i % 2 ? c.height : c.width)) / 100));
    try {
      if (r - x < 40 || b - y < 30) throw Error("Vùng chọn quá nhỏ");
      const raw = ctx.getImageData(x + 2, y + 2, r - x - 4, b - y - 4);
      const out = extract(raw, candle, swap, color);
      const tmp = document.createElement("canvas");
      tmp.width = raw.width;
      tmp.height = raw.height;
      tmp.getContext("2d")!.putImageData(raw, 0, 0);
      const first = out.points[0].x,
        last = out.points[out.points.length - 1].x;
      const aligned = document.createElement("canvas");
      aligned.width = last - first + 1;
      aligned.height = raw.height;
      aligned.getContext("2d")!.drawImage(tmp, -first, 0);
      show(aligned.toDataURL());
      level(0);
      put(out.series);
      error("");
      check(false);
      info(out.points.length + " điểm · " + out.gaps + " khoảng đứt lớn");
    } catch (e) {
      error((e as Error).message);
    }
  }
  const result = draft && smooth(draft, amount);
  return (
    <div className="pf-work">
      <div className="pf-box">
        <h3>Ảnh biểu đồ gốc · {file.name}</h3>
        <canvas ref={ref} hidden={!!draft} style={{ width: "100%" }} />
        {draft && result && (
          <>
            <Pad
              photo={pic}
              values={draft}
              change={(a) => {
                put(a);
                check(false);
              }}
            />
            <h3>Đường giá sau chuẩn hóa</h3>
            <svg viewBox="0 0 400 95" className="pf-mini">
              <polyline points={line(norm(result), 400, 90)} stroke="var(--q-accent)" strokeWidth="2" fill="none" />
            </svg>
          </>
        )}
      </div>
      <aside className="pf-box">
        <h3>Thiết lập nhận dạng</h3>
        {!draft ? (
          <>
            <select
              aria-label="Loại biểu đồ"
              value={candle ? "c" : "l"}
              onChange={(e) => mode(e.target.value === "c")}
            >
              <option value="c">Nến Nhật xanh / đỏ</option>
              <option value="l">Đường giá</option>
            </select>
            {candle ? (
              <label>
                <input type="checkbox" checked={swap} onChange={() => flip(!swap)} /> Đỏ là tăng
              </label>
            ) : (
              <select aria-label="Màu đường giá" value={color} onChange={(e) => pick(+e.target.value)}>
                {["Tự chọn", "Xanh lá", "Đỏ", "Xanh dương"].map((x, i) => (
                  <option key={x} value={i}>
                    {x}
                  </option>
                ))}
              </select>
            )}
            <p>Khoanh riêng vùng giá. Bỏ trục, chú thích và cột khối lượng.</p>
            {crop.map((v, i) => (
              <label key={i}>
                {["Trái", "Trên", "Phải", "Dưới"][i]} · {v}%
                <input
                  type="range"
                  value={v}
                  min={i < 2 ? 0 : crop[i - 2] + 4}
                  max={i < 2 ? crop[i + 2] - 4 : 100}
                  onChange={(e) => set(crop.map((a, k) => (k === i ? +e.target.value : a)))}
                />
              </label>
            ))}
            <button type="button" disabled={!image} className="pf-primary" onClick={run}>
              Trích xuất đường giá
            </button>
          </>
        ) : (
          <>
            <b>{msg}</b>
            <p>Đường xanh được đọc theo màu trên ảnh. Đường EMA, chữ hoặc nến bị che có thể làm lệch. Hãy so với ảnh và sửa trước khi dùng.</p>
            <label>
              Làm mượt {amount}%
              <input
                type="range"
                value={amount}
                onChange={(e) => {
                  level(+e.target.value);
                  check(false);
                }}
              />
            </label>
            <label>
              <input type="checkbox" checked={review} onChange={() => check(!review)} /> Đã kiểm tra đường giá
            </label>
            <button type="button" onClick={() => put(undefined)}>Khoanh lại</button>
            <button type="button" className="pf-primary" disabled={!review || !result} onClick={() => result && accept(result)}>
              Xác nhận và dùng mẫu
            </button>
          </>
        )}
        {err && <p role="alert" className="pf-error">{err}</p>}
        <button type="button" onClick={cancel}>Quay lại</button>
        <small>Ảnh được xử lý trên thiết bị. Chỉ đường mẫu được gửi khi quét.</small>
      </aside>
    </div>
  );
}
