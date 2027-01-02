# Dựng bản phác 3 ý (dữ liệu GIẢ, cố định): python -I phac-man-hinh.py > phac-man-hinh.html
import math, random, sys
sys.stdout.reconfigure(encoding="utf-8")
GREY, HOT, DIM, TXT, UP, DOWN = "#4a5563", "#38bdf8", "#94a3b8", "#e5e7eb", "#26a69a", "#ef5350"

def data(n):
    random.seed(7); p = 20.0; bars = []
    for i in range(n):
        o = p; p = max(15, p + random.uniform(-.45, .48)); v = random.lognormvariate(0, .22)
        k = n - i
        if k == 14: v = 4.3; p = o + .9
        if k == 26: v = 2.4
        if k == 33: v = .12; p = o * 1.069          # phiên khoá trần
        bars.append((p, p, p, p, .35, 0, True) if k == 33 else (o, max(o, p) + .15, min(o, p) - .15, p, v, {19: .9, 41: 1.6}.get(k, 0), k == 33))
    return bars

def t(x, y, s, c=TXT, size=11, anchor="start"):
    return f'<text x="{x:.1f}" y="{y:.1f}" fill="{c}" font-size="{size}" text-anchor="{anchor}">{s}</text>'

def chart(kind, W, H=300):
    n = 90 if W > 800 else 45; bars = data(n); m = 6; step = (W - 2 * m - (60 if kind == "B" else 0)) / n
    top, mid, base = 34, 180, H - 22
    lo = min(b[2] for b in bars); hi = max(b[1] for b in bars)
    Y = lambda v: top + (hi - v) / (hi - lo) * (mid - top)
    vmax = max(b[4] + b[5] for b in bars); V = lambda v: v / vmax * (base - mid - 14)
    o = [f'<svg viewBox="0 0 {W} {H}" width="{W}" height="{H}"><rect width="{W}" height="{H}" fill="#0b1017"/>',
         '<defs><pattern id="x" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M0 4L4 0" stroke="#e5e7eb" stroke-width="1"/></pattern></defs>']
    for i, (op, h, l, c, v, deal, lock) in enumerate(bars):
        x = m + i * step; bw = max(2, step * .66); cx = x + bw / 2; col = UP if c >= op else DOWN
        o.append(f'<line x1="{cx:.1f}" x2="{cx:.1f}" y1="{Y(h):.1f}" y2="{Y(l):.1f}" stroke="{col}"/><rect x="{x:.1f}" y="{Y(max(op,c)):.1f}" width="{bw:.1f}" height="{max(1,abs(Y(op)-Y(c))):.1f}" fill="{col}"/>')
        last = i == n - 1
        rect = lambda yy, hh, fill, extra="": o.append(f'<rect x="{x:.1f}" y="{yy:.1f}" width="{bw:.1f}" height="{max(1,hh):.1f}" fill="{fill}" {extra}/>')
        if kind == "A":
            rect(base - V(v), V(v), GREY)
            if deal: rect(base - V(v) - V(deal), V(deal), "none", f'stroke="{DIM}"')
            if lock:
                rect(base - max(18, V(v)), max(18, V(v)), "url(#x)")
                o.append(f'<circle cx="{cx:.1f}" cy="{base - max(18, V(v)) - 6:.1f}" r="3" fill="{TXT}"/>')
        elif kind == "B":
            usual = 1.0
            rect(base - V(min(v, usual)), V(min(v, usual)), GREY)
            if v > usual * 1.6: rect(base - V(v), V(v - usual), HOT if v >= 3 else "#1d6f99")
        else:
            if last:
                rect(base - V(1.0), V(1.0), "none", f'stroke="{TXT}" stroke-dasharray="3 2"')
                rect(base - V(.70), V(.70), HOT)
                o.append(f'<line x1="{x-5:.1f}" x2="{x+bw+5:.1f}" y1="{base-V(.5):.1f}" y2="{base-V(.5):.1f}" stroke="{TXT}" stroke-width="2"/>')
            else: rect(base - V(v), V(v), GREY)
    head = {"A": "A · Khối lượng trung thực", "B": "B · Độ bất thường", "C": "E · Nhịp cùng giờ"}[kind]
    o.append(t(m, 14, head, TXT, 12))
    sub = {"A": "Đặc: khớp lệnh · Rỗng: thoả thuận · Chấm: khoá trần/sàn",
           "B": "Xám: mức thường · Xanh: phần vượt (không nói chiều)",
           "C": "10:30 · gấp 1,4 lần cùng giờ · đạt 70% mức cả ngày"}[kind]
    o.append(t(m, 28, sub, DIM, 11))
    if kind == "B":
        i = n - 14; x0 = m + i * step
        o.append(f'<path d="M{x0:.1f} {mid+4} v-5 h{step*5:.1f} v5" fill="none" stroke="{HOT}"/>')
        o.append(t(x0 + step * 2.5, mid - 5, "5 phiên", HOT, 10, "middle"))
        o.append(t(W - m, base - V(1.0) + 4, "thường", DIM, 10, "end"))
    o.append(t(m, H - 6, {"A": "Chạm cột: khớp 1,2 tr · thoả thuận 0,9 tr · trần 21,4", "B": "Chạm cột: gấp 4,3 lần thường (z 4,6) · chưa rõ chiều", "C": "Khung nét đứt: cả ngày thường · vạch: thường tới giờ này"}[kind], DIM, 10))
    o.append("</svg>")
    return "".join(o)

print('<!doctype html><meta charset="utf-8"><body style="margin:0;background:#06090e;color:#e5e7eb;font:13px system-ui,sans-serif">')
print('<p style="margin:8px">Bản phác, dữ liệu giả. Mô tả, chưa kiểm định.</p>')
for W, cls in ((1424, "wide"), (378, "narrow")):
    print(f'<div class="{cls}">' + "".join(f'<div style="margin:6px">{chart(k, W)}</div>' for k in "ABC") + "</div>")
print('<style>.narrow{display:none}@media(max-width:800px){.wide{display:none}.narrow{display:block}}</style>')
