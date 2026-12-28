import fs from "node:fs";
import { buildSeasonLedger, windowRate } from "../../../src/lib/time-center/seasonLedger";
import { yearCurves, pickMode, findZones, currentCurve, slotOf, slotText } from "../../../src/lib/ta-command-center/season/seasonPath";
const D=process.env.DD!; const S:Record<string,{date:string;close:number}[]>={};
for(const f of fs.readdirSync(D)) S[f.slice(0,-5)]=JSON.parse(fs.readFileSync(D+"/"+f,"utf8")).map((r:any)=>({date:r[0],close:r[1]}));
const T=Object.keys(S).filter(t=>t!=="VNINDEX"); console.log("mã",T.length);
// A hiện trạng
const c:any={}; let noYears=0,z27=0,up=0,verd:any={},t0=performance.now();
for(const t of T){const l=buildSeasonLedger({closedDaily:S[t],today:"2026-12-28",dataThrough:"2026-12-25"} as any); const k=l.picked.length<4?"thiếu năm":l.place.when; c[k]=(c[k]??0)+1;}
console.log("A sổ hôm nay:",c,"ms/mã",((performance.now()-t0)/T.length).toFixed(1));
// tạm khoá 2027 bằng 2022–2026 (2026 thiếu 3 phiên)
let any=0; for(const t of T){const l=buildSeasonLedger({closedDaily:S[t],today:"2027-01-01",dataThrough:null} as any); if(l.picked.length<4)continue; noYears++; for(const z of l.zones){verd[z.verdict]=(verd[z.verdict]??0)+1;} if(l.zones.length)any++; if(l.zones.some(z=>z.from<slotOf("2027-01-27"))) z27++;}
console.log("A2 nếu khoá 2027 ngay: đủ năm",noYears,"có vùng",any,"vùng bắt đầu trước 27/01:",z27,"kết luận các vùng",verd);
// B thành tích gộp theo năm
const R:any={}; for(const t of T){const cv=yearCurves(S[t],2027); const now=currentCurve(S[t],2026); if(now) cv.set(2026,now); for(let y=2018;y<=2026;y++){const cc=cv.get(y); if(!cc)continue; const p=pickMode(cv,y,5).years; if(p.length<4)continue; for(const z of findZones(p.map(v=>v.log))){ if(cc.last<z.to)continue; const r=cc.log[z.to]-cc.log[z.from]; const o=R[y]??={n:0,h:0,b:0,u:0}; o.n++; if(r*z.dir>0)o.h++; if(z.dir>0)o.u++; o.b+=windowRate([cc],z.to-z.from,z.dir);} }}
let N=0,H=0,B=0; for(const y in R){const o=R[y]; console.log("B",y,"vùng",o.n,"tăng",o.u,"đúng",(o.h/o.n*100).toFixed(0)+"%","thường",(o.b/o.n*100).toFixed(0)+"%"); if(+y<=2024){N+=o.n;H+=o.h;B+=o.b;}} console.log("B ≤2024",N,(H/N*100).toFixed(1),(B/N*100).toFixed(1));
// E vùng nhảy khi sang năm
let keep=0,tot=0; for(const t of T){const cv=yearCurves(S[t],2027); for(let y=2018;y<=2025;y++){const a=pickMode(cv,y,5).years,b=pickMode(cv,y+1,5).years; if(a.length<5||b.length<5)continue; const zb=findZones(b.map(v=>v.log)); for(const z of findZones(a.map(v=>v.log))){tot++; if(zb.some(q=>q.dir===z.dir&&(Math.min(q.to,z.to)-Math.max(q.from,z.from))>=0.5*(z.to-z.from)))keep++;}}} console.log("E vùng còn lại sang năm sau",keep,"/",tot,(keep/tot*100).toFixed(0)+"%");
// C "đoạn lịch này các năm trước": 20 phiên từ mốc; chia theo tỉ lệ tăng quá khứ (>=7 năm)
const TET:any={2014:"01-31",2015:"02-19",2016:"02-08",2017:"01-28",2018:"02-16",2019:"02-05",2020:"01-25",2021:"02-12",2022:"02-01",2023:"01-22",2024:"02-10",2025:"01-29",2026:"02-17"};
const ix=(b:any[],d:string)=>{let lo=0,hi=b.length;while(lo<hi){const m=(lo+hi)>>1;if(b[m].date<d)lo=m+1;else hi=m;}return lo;};
const VN=S.VNINDEX; const H20=20;
function ret(b:any[],d:string,h=H20){const i=ix(b,d);if(i<1||i+h>=b.length||(Date.parse(b[i].date)-Date.parse(d))>12*864e5)return null;return Math.log(b[i+h].close/b[i].close);}
for(const rel of [false,true]){const G:any={}; for(const t of T)for(let y=2020;y<=2024;y++)for(let m=1;m<=12;m++){const md=`-${String(m).padStart(2,"0")}-05`; const f=(yy:number)=>{const a=ret(S[t],yy+md);if(a==null)return null;if(!rel)return a;const b=ret(VN,yy+md);return b==null?null:a-b;}; const past=[];for(let q=y-10;q<y;q++){const v=f(q);if(v!=null)past.push(v);} const a=f(y); if(a==null||past.length<5)continue; const s=past.filter(v=>v>0).length/past.length; const k=s>=.7?"≥70%":s<=.3?"≤30%":"giữa"; const o=G[k]??={n:0,u:0,r:0};o.n++;if(a>0)o.u++;o.r+=a;} console.log("C",rel?"so VNINDEX":"tuyệt đối",Object.entries(G).map(([k,o]:any)=>`${k}: n=${o.n} tăng ${(o.u/o.n*100).toFixed(1)}% TB ${(o.r/o.n*100).toFixed(2)}%`).join(" | "));}
// D Tết
for(const [n,off,h] of [["10 phiên trước Tết",-11,10],["10 phiên sau Tết",-1,10],["20 phiên sau Tết",-1,20]] as any){const v=[],st=[];let su=0,sn=0;for(let y=2014;y<=2026;y++){const g=(b:any[])=>{const i=ix(b,`${y}-${TET[y]}`);const a=i+off;return a<0||a+h>=b.length||i<10?null:Math.log(b[a+h].close/b[a].close)};const r=g(VN);if(r!=null)v.push([y,+(r*100).toFixed(1)]);for(const t of T){const q=g(S[t]);if(q!=null){sn++;if(q>0)su++;}}}console.log("D",n,"VNINDEX tăng",v.filter(x=>x[1]>0).length+"/"+v.length,JSON.stringify(v),"cổ phiếu tăng",(su/sn*100).toFixed(0)+"%",sn);}
let bu=0,bn=0,iu=0,in_=0;for(const t of T){const b=S[t];for(let i=0;i+10<b.length;i+=5){if(b[i].date<"2014")continue;bn++;if(b[i+10].close>b[i].close)bu++;}}for(let i=0;i+10<VN.length;i++){if(VN[i].date<"2014")continue;in_++;if(VN[i+10].close>VN[i].close)iu++;}console.log("nền 10 phiên: cổ phiếu",(bu/bn*100).toFixed(0)+"%","VNINDEX",(iu/in_*100).toFixed(0)+"%");
