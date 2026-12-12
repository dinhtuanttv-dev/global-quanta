# Xuat du lieu chuan tu CongBo_Cong0_v0.4.xlsx sang JSON cho kiem thu Vitest (chi doc gia tri da tinh).
import sys, json, datetime, openpyxl
src, out = sys.argv[1], sys.argv[2]
wb = openpyxl.load_workbook(src, data_only=True)
def d(x): return x.strftime('%Y-%m-%d') if isinstance(x, (datetime.date, datetime.datetime)) else x
def num(x): return None if x is None or x == '' else float(x)
TR = {'TĂNG': 'TANG', 'GIẢM': 'GIAM', 'NGANG': 'NGANG', None: None, '': None}
ch = {}
ws = wb['CauHinh']
for r in range(5, ws.max_row + 1):
    k, v = ws.cell(r, 1).value, ws.cell(r, 2).value
    if isinstance(k, str) and k.isupper(): ch[k] = d(v)
ws = wb['Chuan_D1']; d1 = []
for r in range(6, ws.max_row + 1):
    row = [ws.cell(r, c).value for c in range(1, 41)]
    if row[0] is None: break
    d1.append(dict(t=row[0], date=d(row[1]), open=row[2], high=row[3], low=row[4], close=row[5], atr=num(row[9]), ma=num(row[10]),
                   slope=num(row[11]), trend=TR[row[12]], dev=num(row[13]), raw=dict(zip(['M1','M2','M3','M4','B1','B2','B3','B4'], [int(x or 0) for x in row[16:24]])),
                   label=row[26] or None, event=row[37] or None))
def frame(name):
    ws = wb[name]; out = []
    for r in range(6, ws.max_row + 1):
        row = [ws.cell(r, c).value for c in range(1, 14)]
        if row[0] is None: break
        out.append(dict(t=row[0], key=d(row[1]), open=row[2], high=row[3], low=row[4], close=row[5], n=row[6], atr=num(row[8]), ma=num(row[9]), slope=num(row[10]), trend=TR[row[11]], dev=num(row[12])))
    return out
ws = wb['DaKhung_D1']; dk = []
for r in range(6, ws.max_row + 1):
    row = [ws.cell(r, c).value for c in range(1, 10)]
    if row[0] is None: break
    dk.append(dict(t=row[0], d=TR[row[2]], wIdx=row[3], w=TR[row[4]], mIdx=row[5], m=TR[row[6]], label=row[8]))
ws = wb['BangDongThuan']; bd = []
for r in range(6, 33):
    row = [ws.cell(r, c).value for c in range(1, 7)]
    bd.append(dict(m=TR[row[0]], w=TR[row[1]], d=TR[row[2]], label=row[4], code=row[5]))
ws = wb['VectorKiemThu']; vec = []; cool = []
for r in range(5, ws.max_row + 1):
    row = [ws.cell(r, c).value for c in range(1, 9)]
    if row[0] in ('M1','M2','M3','M4','B1','B2','B3','B4') and isinstance(row[1], int):
        if row[4] == 'Bị chặn bởi COOLDOWN': cool.append(dict(signal=row[0], t=row[1], date=row[2]))
        else: vec.append(dict(signal=row[0], t=row[1], date=row[2], expected=int(row[3]), missing=None if row[5] in (None, '—') else row[5]))
json.dump(dict(source='CongBo_Cong0_v0.4.xlsx (du lieu TONG HOP)', cauHinh=ch, d1=d1, w1=frame('Chuan_W1'), mn=frame('Chuan_MN'), daKhung=dk, bangDongThuan=bd, vectors=vec, cooldown=cool),
          open(out, 'w'), ensure_ascii=False)
print(len(d1), len(dk), len(bd), len(vec), len(cool), len(ch))
