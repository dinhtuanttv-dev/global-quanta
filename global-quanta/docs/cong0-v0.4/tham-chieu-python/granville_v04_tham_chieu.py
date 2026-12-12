# Bản cài đặt tham chiếu độc lập (vòng lặp Python) cho Granville v0.4 + sự kiện
import openpyxl, numpy as np, pandas as pd, json
P=dict(L_TURN=10,DIP=10,N_ABOVE=3,TOUCH=0.3,PEN=0.1,THETA=2.0,COOLDOWN=5)
import sys
def load(path=None):
    wb=openpyxl.load_workbook(path or (sys.argv[1] if len(sys.argv)>1 else 'CongBo_Cong0_v0.4.xlsx'),data_only=True)
    ws=wb['Chuan_D1']
    rows=[[ws.cell(r,c).value for c in range(1,15)] for r in range(6,566)]
    df=pd.DataFrame(rows,columns=['t','d','O','H','L','C','wk','mo','TR','ATR','MA','S','T','DEV'])
    for c in ['ATR','MA','S','DEV']: df[c]=pd.to_numeric(df[c].replace('',np.nan))
    df['T']=df['T'].fillna('')
    return df
def conds(df,t,p=P):
    C,O,H,L,MA,ATR,DEV,T=[df[k].values for k in ['C','O','H','L','MA','ATR','DEV','T']]
    win=list(T[max(0,t-p['L_TURN']):t])
    dip=range(max(0,t-p['DIP']),t)
    na=range(t-p['N_ABOVE'],t) if t>=p['N_ABOVE'] else None
    gt=lambda a,b: (not np.isnan(a)) and (not np.isnan(b)) and a>b
    lt=lambda a,b: (not np.isnan(a)) and (not np.isnan(b)) and a<b
    c={}
    c['M1']={'cat_len':lt(C[t-1],MA[t-1]) and gt(C[t],MA[t]),'ma_ngang_tang':T[t] in('NGANG','TĂNG'),'co_giam_truoc':'GIẢM' in win}
    c['M2']={'xh_tang':T[t]=='TĂNG','khong_giam_truoc':'GIẢM' not in win,'cat_len':(not gt(C[t-1],MA[t-1])) and gt(C[t],MA[t]),'co_dong_duoi_ma':any(lt(C[j],MA[j]) for j in dip)}
    c['M3']={'xh_tang':T[t]=='TĂNG','n_phien_tren_ma':na is not None and all(gt(C[j],MA[j]) for j in na),'dong_tren_ma':gt(C[t],MA[t]),'nen_tang':C[t]>O[t],'thap_cham_ma':(not np.isnan(MA[t])) and MA[t]-p['PEN']*ATR[t]<=L[t]<=MA[t]+p['TOUCH']*ATR[t]}
    c['M4']={'xh_giam_ngang':T[t] in('GIẢM','NGANG'),'lech_lon':(not np.isnan(DEV[t])) and DEV[t]<=-p['THETA'],'vuot_dinh_truoc':C[t]>H[t-1]}
    c['B1']={'cat_xuong':gt(C[t-1],MA[t-1]) and lt(C[t],MA[t]),'ma_ngang_giam':T[t] in('NGANG','GIẢM'),'co_tang_truoc':'TĂNG' in win}
    c['B2']={'xh_giam':T[t]=='GIẢM','khong_tang_truoc':'TĂNG' not in win,'cat_xuong':(not lt(C[t-1],MA[t-1])) and lt(C[t],MA[t]),'co_dong_tren_ma':any(gt(C[j],MA[j]) for j in dip)}
    c['B3']={'xh_giam':T[t]=='GIẢM','n_phien_duoi_ma':na is not None and all(lt(C[j],MA[j]) for j in na),'dong_duoi_ma':lt(C[t],MA[t]),'nen_giam':C[t]<O[t],'cao_cham_ma':(not np.isnan(MA[t])) and MA[t]-p['TOUCH']*ATR[t]<=H[t]<=MA[t]+p['PEN']*ATR[t]}
    c['B4']={'xh_tang_ngang':T[t] in('TĂNG','NGANG'),'lech_lon':(not np.isnan(DEV[t])) and DEV[t]>=p['THETA'],'thung_day_truoc':C[t]<L[t-1]}
    return c
def run(df,p=P):
    n=len(df); raw={k:np.zeros(n,int) for k in ['M1','M2','M3','M4','B1','B2','B3','B4']}
    MA=df['MA'].values; T=df['T'].values
    for t in range(1,n):
        if T[t]=='' or np.isnan(MA[t-1]): continue
        c=conds(df,t,p)
        for k in raw: raw[k][t]=int(all(c[k].values()))
    buy=['M3','M2','M1','M4']; sell=['B3','B2','B1','B4']
    pb=[next((k for k in buy if raw[k][t]),'') for t in range(n)]
    ps=[next((k for k in sell if raw[k][t]),'') for t in range(n)]
    sig=['XUNG ĐỘT' if a and b else (a or b) for a,b in zip(pb,ps)]
    ev=[]
    for t in range(n):
        s=sig[t]
        if s in('','XUNG ĐỘT'): ev.append(''); continue
        col=pb if s[0]=='M' else ps
        prev=col[max(0,t-p['COOLDOWN']):t]
        ev.append(s if not any(prev) else '')
    return raw,pb,ps,sig,ev
if __name__=='__main__':
    df=load(); raw,pb,ps,sig,ev=run(df)
    print({k:int(v.sum()) for k,v in raw.items()})
    print('final',pd.Series([s for s in sig if s]).value_counts().to_dict())
    print('events',pd.Series([s for s in ev if s]).value_counts().to_dict(), len([e for e in ev if e]))
    # test vectors
    vec=[]
    for k in raw:
        pos=[t for t in range(1,len(df)) if raw[k][t]][:2]
        for t in pos: vec.append((k,t,str(df['d'][t])[:10],1,'Dương tính: mọi điều kiện thoả',''))
        near=[]
        for t in range(1,len(df)):
            if df['T'][t]=='' or np.isnan(df['MA'][t-1]): continue
            c=conds(df,t)[k]; fails=[n for n,v in c.items() if not v]
            if len(fails)==1: near.append((t,fails[0]))
        seen=set()
        for t,f in near:
            if f in seen: continue
            seen.add(f); vec.append((k,t,str(df['d'][t])[:10],0,'Âm tính gần đúng: chỉ thiếu 1 điều kiện',f))
            if len(seen)>=2: break
    json.dump({'sig':sig,'ev':ev,'vec':vec},open('ref.json','w'),ensure_ascii=False)
    for v in vec: print(v)
