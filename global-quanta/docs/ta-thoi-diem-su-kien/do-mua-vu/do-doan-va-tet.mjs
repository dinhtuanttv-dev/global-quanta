import fs from "node:fs"; const D=process.argv[2],S={}; for(const f of fs.readdirSync(D)) S[f.slice(0,-5)]=JSON.parse(fs.readFileSync(D+"/"+f,"utf8"));
const T=Object.keys(S).filter(t=>t!=="VNINDEX"),VN=S.VNINDEX;
const TET={2014:"01-31",2015:"02-19",2016:"02-08",2017:"01-28",2018:"02-16",2019:"02-05",2020:"01-25",2021:"02-12",2022:"02-01",2023:"01-22",2024:"02-10",2025:"01-29",2026:"02-17",2027:"02-06"};
const ms=d=>Date.parse(d),iso=x=>new Date(x).toISOString().slice(0,10),add=(d,n)=>iso(ms(d)+n*864e5);
// giá đóng cửa phiên gần nhất <= d, không cũ quá 12 ngày (Tết)
const at=(b,d)=>{let lo=0,hi=b.length;while(lo<hi){const m=(lo+hi)>>1;if(b[m][0]<=d)lo=m+1;else hi=m;}const x=b[lo-1];return x&&(ms(d)-ms(x[0]))/864e5<=12?x[1]:null;};
const seg=(b,a,z)=>{const p=at(b,a),q=at(b,z);return p&&q?Math.log(q/p):null;};
const med=x=>{x=[...x].sort((a,b)=>a-b);const h=x.length>>1;return x.length%2?x[h]:(x[h-1]+x[h])/2};
const A="2026-12-28";
for(const [name,Z] of [["KQKD 20/01","2027-01-20"],["trước Tết 04/02","2027-02-04"]]){let ny={},dis=0,flip=0,n=0,sum=0,ex=0;
 for(const t of T){const c=[],l=[];for(let y=2014;y<=2026;y++){const k=y-2027;const f=d=>`${+d.slice(0,4)+k}${d.slice(4)}`;c.push(seg(S[t],f(A),f(Z)));const s=(ms(`${y}-${TET[y]}`)-ms("2027-02-06"))/864e5;l.push(seg(S[t],add(A,s),add(Z,s)));}
  const L=l.filter(v=>v!=null);const b=L.length>=8?"≥8":L.length>=5?"5–7":"<5";ny[b]=(ny[b]??0)+1;if(L.length<8)continue;n++;const d=l.filter((v,i)=>v!=null&&c[i]!=null&&(v>0)!==(c[i]>0)).length;const uc=c.filter(v=>v>0).length,ul=L.filter(v=>v>0).length;if(Math.abs(uc-ul)>=3)dis++;if(Math.sign(med(L))!==Math.sign(med(c.filter(v=>v!=null))))flip++;sum+=ul/L.length;}
 console.log(name,"số năm",ny,"| lệch số đếm ≥3 năm",dis,"/",n,"| trung vị đổi dấu",flip,"| tỉ lệ tăng TB theo Tết",(sum/n*100).toFixed(0)+"%");}
// kiểm tiến: vào -40..-5 ngày trước Tết, giữ 23 ngày; ngoài mùa Tết: dương lịch. <=2024
const run=(entries,align,h)=>{const G={};for(const t of T)for(let y=2020;y<=2024;y++)for(const e of entries){const g=(yy,b)=>{const a=align==="tet"?add(`${yy}-${TET[yy]}`,e):`${yy}-${e}`;return seg(b,a,add(a,h));};const p=[];for(let q=Math.max(2014,y-10);q<y;q++){const v=g(q,S[t]);if(v!=null)p.push(v);}const v=g(y,S[t]),m=g(y,VN);if(v==null||p.length<6)continue;const s=p.filter(x=>x>0).length/p.length,k=s>=.7?"≥70":s<=.35?"≤35":"giữa";const o=G[k]??={n:0,u:0,x:0};o.n++;if(v>0)o.u++;if(v-m>0)o.x++;}return Object.entries(G).map(([k,o])=>`${k}: n=${o.n} tăng ${(o.u/o.n*100).toFixed(0)}% hơn VNI ${(o.x/o.n*100).toFixed(0)}%`).join(" | ");};
console.log("Kiểm tiến 2020–24 theo Tết:",run([-40,-30,-20,-10,3,15],"tet",23)); console.log("  cùng mùa, ngày dương:",run(["12-28","01-07","01-17","01-27","02-09","02-21"],"cal",23)); console.log("  tháng 4–11 ngày dương:",run(["04-05","05-05","06-05","07-05","08-05","09-05","10-05","11-05"],"cal",23));
