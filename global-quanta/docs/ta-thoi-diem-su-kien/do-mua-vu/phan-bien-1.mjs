import fs from "node:fs";const D="m/d",S={};for(const f of fs.readdirSync(D))S[f.slice(0,-5)]=JSON.parse(fs.readFileSync(D+"/"+f));
const VN=S.VNINDEX,T=Object.keys(S).filter(t=>t!=="VNINDEX");
const TET={2014:"01-31",2015:"02-19",2016:"02-08",2017:"01-28",2018:"02-16",2019:"02-05",2020:"01-25",2021:"02-12",2022:"02-01",2023:"01-22",2024:"02-10"};
const DAY=864e5,b0=Date.parse("2013-01-01")/DAY,N=4500;
// bảng tra theo ngày: giá đóng cửa gần nhất, không cũ quá 12 ngày
const G={};for(const t in S){const a=new Float64Array(N).fill(NaN);for(const[d,c]of S[t]){const i=Date.parse(d)/DAY-b0;if(i>=0&&i<N)for(let k=0;k<=12&&i+k<N;k++)a[i+k]=Math.log(c);}G[t]=a;}
const dn=(y,md)=>Date.parse(`${y}-${md}`)/DAY-b0;
let seed=7;const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2**32};const shuf=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const YS=[2020,2021,2022,2023,2024],ALL=Object.keys(TET).map(Number);
const obs=(anchor,ents,h=23,minp=6)=>{const O=[];for(const t of T){const g=G[t];for(const e of ents){const r={};for(const y of ALL){const a=anchor(y,e),v=g[a+h]-g[a];if(!isNaN(v))r[y]=v;}for(const y of YS){if(r[y]==null)continue;const p=ALL.filter(q=>q<y&&r[q]!=null).map(q=>r[q]);if(p.length<minp)continue;const a=anchor(y,e);O.push({t,y,e,s:p.filter(x=>x>0).length/p.length,u:+(r[y]>0),x:+(r[y]-(G.VNINDEX[a+h]-G.VNINDEX[a])>0),r:r[y],n:p.length});}}}return O};
const b=(O,k="u",hi=.7,lo=.35)=>{const f=q=>{const z=O.filter(q);return[z.length,z.reduce((s,o)=>s+o[k],0)/z.length*100]};return[f(o=>o.s>=hi),f(o=>o.s>lo&&o.s<hi),f(o=>o.s<=lo)]};
const sp=(O,k)=>{const q=b(O,k);return q[0][1]-q[2][1]};const F=q=>q.map(x=>x[1].toFixed(1)+"%(n"+x[0]+")").join(" / ");
const te=[-40,-30,-20,-10,3,15],tet=(y,e)=>dn(y,TET[y])+e;const O=obs(tet,te);
console.log("tái lập u",F(b(O)),"x",F(b(O,"x")));
for(const y of YS){const o=O.filter(v=>v.y===y);console.log(y,"u",F(b(o)),"spr",sp(o).toFixed(0),"| x",F(b(o,"x")),"spr",sp(o,"x").toFixed(0),"| bỏ năm này: u",sp(O.filter(v=>v.y!==y)).toFixed(1),"x",sp(O.filter(v=>v.y!==y),"x").toFixed(1))}
for(const e of te){const o=O.filter(v=>v.e===e);console.log("vào",e,"u",F(b(o)),"| x",F(b(o,"x")))}
for(const[h,l]of[[.6,.4],[.65,.35],[.7,.3],[.75,.25]])console.log("ngưỡng",h,l,"u",F(b(O,"u",h,l)),"x",F(b(O,"x",h,l)));
console.log("≥8 năm:",F(b(obs(tet,te,23,8))), "x",F(b(obs(tet,te,23,8),"x")));
const real=[sp(O),sp(O,"x")];
const pv=(name,gen,n)=>{const A=[],B=[];for(let i=0;i<n;i++){const o=gen();A.push(sp(o));B.push(sp(o,"x"))}const m=a=>a.reduce((x,y)=>x+y)/a.length,q=(a,p)=>[...a].sort((x,y)=>x-y)[Math.floor(p*(a.length-1))];for(const[a,r,k]of[[A,real[0],"tăng"],[B,real[1],"hơn VNI"]])console.log(name,k,"thật",r.toFixed(1),"TB giả",m(a).toFixed(1),"5–95%",q(a,.05).toFixed(1),q(a,.95).toFixed(1),"p1",((a.filter(v=>v>=r).length+1)/(n+1)).toFixed(3))};
// H1: xáo mã trong cùng (năm, điểm vào): tín hiệu có riêng của mã?
const grp={};O.forEach((o,i)=>(grp[o.y+"|"+o.e]??=[]).push(i));
pv("xáo mã trong năm (theo dòng)",()=>{const o=O.map(v=>({...v}));for(const k in grp){const s=shuf(grp[k].map(i=>O[i].s));grp[k].forEach((i,j)=>o[i].s=s[j])}return o},500);
// H1b xáo nguyên mã (giữ tương quan giữa điểm vào) trong năm
pv("xáo mã nguyên khối",()=>{const M={};for(const y of YS){const ts=[...new Set(O.filter(o=>o.y===y).map(o=>o.t))],z=shuf(ts);ts.forEach((t,i)=>M[y+t]=z[i])}const L={};O.forEach(o=>L[o.t+o.y+o.e]=o.s);return O.map(o=>({...o,s:L[M[o.y+o.t]+o.y+o.e]??.5}))},500);
// H2: xáo ngày Tết giữa các năm: căn Tết có hơn căn bất kỳ?
pv("xáo ngày Tết giữa năm",()=>{const v=shuf(ALL.map(y=>TET[y]));const X=Object.fromEntries(ALL.map((y,i)=>[y,v[i]]));return obs((y,e)=>dn(y,X[y])+e,te)},300);
// H3: mỏ neo bất kỳ trong năm + rung như Tết
pv("neo ngẫu nhiên cả năm",()=>{const c=Math.floor(60+rnd()*290),j=shuf(ALL.map(y=>dn(y,TET[y])-dn(y,"02-04")));return obs((y,e)=>{const a=dn(y,"01-01")+c+j[ALL.indexOf(y)]+e;return a+23>=N?0:a},te)},200);
// gom cụm theo năm: t 5 năm + bootstrap năm
for(const k of["u","x"]){const v=YS.map(y=>sp(O.filter(o=>o.y===y),k)),m=v.reduce((a,c)=>a+c)/5,sd=Math.sqrt(v.reduce((a,c)=>a+(c-m)**2,0)/4);const B=[];for(let i=0;i<2000;i++){const w=YS.map(()=>v[Math.floor(rnd()*5)]);B.push(w.reduce((a,c)=>a+c)/5)}B.sort((a,b)=>a-b);console.log("cụm năm",k,v.map(x=>x.toFixed(0)),"TB",m.toFixed(1),"t4",(m/(sd/Math.sqrt(5))).toFixed(2),"boot 2.5–97.5",B[50].toFixed(0),B[1949].toFixed(0))}
// tương quan hạng trong (năm, điểm vào)
for(const k of["u","x"]){const v=YS.map(y=>{let s=[];for(const e of te){const z=O.filter(o=>o.y===y&&o.e===e);if(z.length<10)continue;const ms=z.reduce((a,o)=>a+o.s,0)/z.length,mk=z.reduce((a,o)=>a+o[k],0)/z.length;let c=0,p=0,q=0;for(const o of z){c+=(o.s-ms)*(o[k]-mk);p+=(o.s-ms)**2;q+=(o[k]-mk)**2}if(p*q>0)s.push(c/Math.sqrt(p*q))}return s.reduce((a,c)=>a+c)/s.length});console.log("tương quan trong năm",k,v.map(x=>x.toFixed(2)))}
// VNI
const TT={...TET,2025:"01-29",2026:"02-17"};const w=(off,h)=>{let u=0,n=0;for(const y in TT){const i=VN.findIndex(r=>r[0]>=`${y}-${TT[y]}`),a=i+off;if(a<0||a+h>=VN.length)continue;n++;if(VN[a+h][1]>VN[a][1])u++}return u+"/"+n};let s="";for(const h of[5,9,10,15,20])s+=` trước ${h}: ${w(-1-h,h)} sau ${h}: ${w(-1,h)};`;console.log(s);
const ch=(n,k)=>{let r=1;for(let i=0;i<k;i++)r=r*(n-i)/(i+1);return r};const bin=(n,k,p)=>{let z=0;for(let i=k;i<=n;i++)z+=ch(n,i)*p**i*(1-p)**(n-i);return z};console.log("P(≥11/13|.58)",bin(13,11,.58).toFixed(3),"P(≥10/13)",bin(13,10,.58).toFixed(3),"P(≥8/13|.55)",bin(13,8,.55).toFixed(2));
