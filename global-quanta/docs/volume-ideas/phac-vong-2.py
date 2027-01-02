# Dựng bản phác 3 ý vòng 2 (dữ liệu GIẢ, cố định): python -I phac-vong-2.py > phac-vong-2.html
import random, sys
sys.stdout.reconfigure(encoding="utf-8")
GREY, HOT, DIM, TXT, UP, DOWN = "#4a5563", "#38bdf8", "#94a3b8", "#e5e7eb", "#26a69a", "#ef5350"

def t(x, y, s, c=TXT, size=11, anchor="start"):
    return f'<text x="{x:.1f}" y="{y:.1f}" fill="{c}" font-size="{size}" text-anchor="{anchor}">{s}</text>'

def data(kind, n):
    random.seed(11); bars = []; p = 20.0
    for i in range(n):
        o = p; k = n - i; v = random.lognormvariate(0, .2); d = random.uniform(-.4, .42)
        if kind == "K" and 10 <= k <= 13: v, d = 2.6 + random.random() * .5, random.uniform(-.06, .06)
        if kind == "K" and 27 <= k <= 29: v, d = .35, .75
        if kind == "L":
            if k > 30: d = .22 + random.uniform(-.2, .2)
            elif k > 8: d = -.16 + random.uniform(-.2, .2)
            else: d = .36
            if k == 30: v = 3.2
            if k == 1: v = 1.9
        p = max(15, p + d)
        bars.append((o, max(o, p) + .12, min(o, p) - .12, p, v))
    return bars

def chart(kind, W, H=300):
    n = 90 if W > 800 else 45; bars = data(kind, n); m = 6; step = (W - 2 * m) / n; top, mid, base = 46, 184, H - 26
    lo = min(b[2] for b in bars); hi = max(b[1] for b in bars)
    Y = lambda v: top + (hi - v) / (hi - lo) * (mid - top)
    vmax = max(b[4] for b in bars); V = lambda v: v / vmax * (base - mid - 12)
    X = lambda i: m + i * step
    o = [f'<svg viewBox="0 0 {W} {H}" width="{W}" height="{H}"><rect width="{W}" height="{H}" fill="#0b1017"/>']
    for i, (op, h, l, c, v) in enumerate(bars):
        x = X(i); bw = max(2, step * .66); cx = x + bw / 2; col = UP if c >= op else DOWN
        o.append(f'<line x1="{cx:.1f}" x2="{cx:.1f}" y1="{Y(h):.1f}" y2="{Y(l):.1f}" stroke="{col}"/><rect x="{x:.1f}" y="{Y(max(op,c)):.1f}" width="{bw:.1f}" height="{max(1,abs(Y(op)-Y(c))):.1f}" fill="{col}"/>')
        o.append(f'<rect x="{x:.1f}" y="{base-V(v):.1f}" width="{bw:.1f}" height="{max(1,V(v)):.1f}" fill="{HOT if v > 2 else GREY}"/>')
    def box(a, b, fill, dash):
        s = bars[a:b]; y1 = Y(max(x[1] for x in s)); y2 = Y(min(x[2] for x in s))
        o.append(f'<rect x="{X(a)-2:.1f}" y="{y1:.1f}" width="{X(b)-X(a)+2:.1f}" height="{y2-y1:.1f}" fill="{fill}" fill-opacity=".14" stroke="{TXT}" {dash}/>')
        return y1, y2
    if kind == "K":
        y1, y2 = box(n - 13, n - 9, HOT, "")
        o.append(f'<path d="M{X(n-9):.1f} {y1:.1f} H{W-m} M{X(n-9):.1f} {y2:.1f} H{W-m}" stroke="{TXT}" stroke-opacity=".45" stroke-dasharray="2 4" fill="none"/>')
        o.append(t(X(n - 11), y1 - 5, "chưa ngã ngũ", TXT, 10, "middle"))
        a, b = box(n - 29, n - 26, "none", 'stroke-dasharray="4 3"')
        o.append(t(X(n - 28), b + 12, "đi mà nhẹ", DIM, 10, "middle"))
    if kind == "L":
        a = n - 30; last = n - 1; bw = max(2, step * .66)
        peak = max(x[1] for x in bars[a - 3:a + 4])
        o.append(f'<line x1="{X(a):.1f}" x2="{W-m}" y1="{Y(peak):.1f}" y2="{Y(peak):.1f}" stroke="{TXT}" stroke-dasharray="3 3" stroke-opacity=".7"/>')
        ref = bars[a][4]
        o.append(f'<rect x="{X(last)-1:.1f}" y="{base-V(ref):.1f}" width="{bw+2:.1f}" height="{V(ref):.1f}" fill="none" stroke="{TXT}" stroke-width="1.5"/>')
        o.append(t(W - m, base - V(ref) - 6, f"{bars[last][4]/ref*100:.0f}% lần đầu", TXT, 11, "end"))
        o.append(t(X(a), Y(peak) - 5, "đỉnh cũ", DIM, 10, "middle"))
    if kind == "M":
        random.seed(3)
        for i, b in enumerate(bars):
            tide = .95 + .35 * random.random() + (1.0 if i in (n - 20, n - 19) else 0)
            o.append(f'<line x1="{X(i)-1:.1f}" x2="{X(i)+step*.8:.1f}" y1="{base-V(min(tide,vmax)):.1f}" y2="{base-V(min(tide,vmax)):.1f}" stroke="{TXT}" stroke-width="1.5"/>')
        for i in (n - 20, n - 8):
            o.append(t(X(i) + 2, base + 11, "▼" if i == n - 20 else "▲", DIM, 9, "middle"))
    title, sub, foot = {
        "K": ("K · Hộp chưa ngã ngũ", "Hộp đặc: khối lượng lớn, giá đứng · Hộp đứt: giá đi, khối lượng cạn", "Chạm hộp: khối lượng gấp 2,8 lần · giá đi 0,2 lần biên thường · chưa rõ bên thắng"),
        "L": ("L · Bóng khối lượng", "Giá quay lại đỉnh cũ: khung trắng là mức của lần đầu", "So với mức thường của từng thời điểm · mô tả, không kết luận"),
        "M": ("M · Thủy triều", "Vạch trắng: mức đáng có khi cả sàn sôi như hôm đó", "▲▼: ngày gần cả sàn cùng tăng hoặc cùng giảm"),
    }[kind]
    o.append(t(m, 15, title, TXT, 12)); o.append(t(m, 30, sub if W > 800 else sub.replace("khối lượng", "KL"), DIM, 10.5)); o.append(t(m, H - 5, foot if W > 800 else foot.replace("Chạm hộp: khối lượng", "KL").replace("giá đi 0,2 lần biên thường", "giá đi 0,2×"), DIM, 10))
    o.append("</svg>")
    return "".join(o)

print('<!doctype html><meta charset="utf-8"><body style="margin:0;background:#06090e;color:#e5e7eb;font:13px system-ui,sans-serif">')
print('<p style="margin:8px">Bản phác vòng 2, dữ liệu giả. Mô tả, chưa kiểm định.</p>')
for W, cls in ((1424, "wide"), (378, "narrow")):
    print(f'<div class="{cls}">' + "".join(f'<div style="margin:6px">{chart(k, W)}</div>' for k in "KLM") + "</div>")
print('<style>.narrow{display:none}@media(max-width:800px){.wide{display:none}.narrow{display:block}}</style>')
