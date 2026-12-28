import fs from "node:fs";const S={};for(const f of fs.readdirSync("m/d"))S[f.slice(0,-5)]=JSON.parse(fs.readFileSync("m/d/"+f));
const T=Object.keys(S).filter(t=>t!=="VNINDEX"),TET={2014:"01-31",2015:"02-19",2016:"02-08",2017:"01-28",2018:"02-16",2019:"02-05",2020:"01-25",2021:"02-12",2022:"02-01",2023:"01-22",2024:"02-10",2025:"01-29",2026:"02-17",2027:"02-06"};
const D=864e5,ms=Date.parse,iso=x=>new Date(x).toISOString().slice(0,10),add=(d,n)=>iso(ms(d)+n*D);
const ix=(b,d)=>{let lo=0,hi=b.length;while(lo<hi){const m=(lo+hi)>>1;b[m][0]<=d?lo=m+1:hi=m}return lo-1};
const at=(b,d)=>{const i=ix(b,d);return i>=0&&(ms(d)-ms(b[i][0]))/D<=12?[b[i][1],i,b[i][0]]:null};
const YS=[...Array(13)].map((_,i)=>2014+i);
const seg=(t,A,Z,al)=>YS.map(y=>{let a,z;if(al==="tet"){const s=(ms(`${y}-${TET[y]}`)-ms("2027-02-06"))/D;a=add(A,s);z=add(Z,s)}else{const k=y-+Z.slice(0,4);const f=d=>`${+d.slice(0,4)+k}${d.slice(4)}`;a=f(A);z=f(Z)}const p=at(S[t],a),q=at(S[t],z);if(!p||!q)return null;const v=at(S.VNINDEX,a),w=at(S.VNINDEX,z);return{y,a:p[2],z:q[2],n:q[1]-p[1],r:Math.log(q[0]/p[0]),x:Math.log(q[0]/p[0])-Math.log(w[0]/v[0])}});
const med=x=>{x=[...x].sort((a,b)=>a-b);const h=x.length>>1;return x.length%2?x[h]:(x[h-1]+x[h])/2};
const cnt=(t,A,Z,al)=>{const v=seg(t,A,Z,al).filter(Boolean);return[v.filter(o=>o.r>0).length,v.length,v.filter(o=>o.x>0).length,med(v.map(o=>o.r))*100]};
const base=(t,n)=>{const b=S[t];let u=0,c=0;for(let i=0;i+n<b.length;i++)if(b[i][0]>="2014"){c++;if(b[i+n][1]>b[i][1])u++}return u/c*100};
const sh=c=>`${c[0]}/${c[1]} vni ${c[2]} tv ${c[3].toFixed(1)}%`;
for(const[t,Z,n]of[["NT2","2027-01-20",16],["NT2","2027-02-04",27],["FPT","2027-01-20",16],["FPT","2027-02-04",27],["IDC","2027-01-04",4],["IDC","2027-01-28",22],["IDC","2027-02-04",27],["DMX","2027-01-20",16],["GEL","2027-01-20",16],["F88","2027-01-20",16]]){try{console.log(t,"28/12→",Z,"Tết",sh(cnt(t,"2026-12-28",Z,"tet")),"| dương",sh(cnt(t,"2026-12-28",Z,"cal")),"| thường",base(t,n).toFixed(0))}catch(e){console.log(t,Z,"không có năm nào")}}
console.log("NT2 đoạn Tết thật:",seg("NT2","2026-12-28","2027-01-20","tet").map(o=>o&&`${o.a}→${o.z} ${o.n}p ${(o.r*100).toFixed(1)}`).join("; "));
console.log("IDC 4 phiên:",seg("IDC","2026-12-28","2027-01-04","tet").filter(Boolean).map(o=>`${o.a}→${o.z} ${o.n}p ${(o.r*100).toFixed(1)}`).join("; "));
// dao động theo ngày xem
const days=["2026-12-28","2026-12-29","2026-12-30","2026-12-31","2027-01-04","2027-01-05","2027-01-06","2027-01-07","2027-01-08","2027-01-11"],E=T.filter(t=>cnt(t,"2026-12-28","2027-01-20","tet")[1]>=8);
for(const t of["NT2","FPT","IDC"])console.log(t,"→20/01 theo ngày xem (Tết|dương):",days.map(d=>{const a=cnt(t,d,"2027-01-20","tet"),b=cnt(t,d,"2027-01-20","cal");return a[0]+"|"+b[0]+(Math.abs(a[0]-b[0])>=3?"!":"")}).join(" "));
let ch=0,big=0,n=0,fl=0,ever=0;for(const t of E){let p=null,h=null,any=0,all=1;for(const d of days){const a=cnt(t,d,"2027-01-20","tet"),b=cnt(t,d,"2027-01-20","cal"),k=Math.abs(a[0]-b[0])>=3;if(p!=null){n++;if(Math.abs(a[0]-p)>=1)ch++;if(Math.abs(a[0]-p)>=2)big++;if(k!==h)fl++}p=a[0];h=k;any|=k;all&=k}if(any&&!all)ever++}
console.log("đổi ngày xem 1 phiên: số đếm đổi ≥1",(ch/n*100).toFixed(0)+"%","≥2",(big/n*100).toFixed(0)+"%","| dòng bật/tắt vì luật lệch",(fl/n*100).toFixed(0)+"%","| mã có lúc hiện lúc ẩn trong 10 phiên",ever+"/"+E.length);
// vách chuyển cách căn
let j=0,m=0;for(const t of E){const a=cnt(t,"2026-12-08","2026-12-31","cal")[0],b=cnt(t,"2026-12-08","2027-01-04","tet"),c=cnt(t,"2026-12-08","2027-01-04","cal")[0];m++;if(Math.abs(a-b[0])>=3)j++}console.log("vách 31/12→04/01: số đếm nhảy ≥3 năm",j+"/"+m);
// khác mức thường
const lf=[0];for(let i=1;i<50;i++)lf[i]=lf[i-1]+Math.log(i);const pm=(n,k,p)=>Math.exp(lf[n]-lf[k]-lf[n-k]+k*Math.log(p)+(n-k)*Math.log(1-p));const two=(n,k,p)=>{const o=pm(n,k,p);let s=0;for(let i=0;i<=n;i++)if(pm(n,i,p)<=o*1.0001)s+=pm(n,i,p);return s};
for(const[Z,l]of[["2027-01-20",16],["2027-02-04",27]]){let a=0,b=0;const S2=[];for(const t of E){const c=cnt(t,"2026-12-28",Z,"tet"),p=two(c[1],c[0],base(t,l)/100);if(p<.1)a++;if(p<.05)b++;S2.push(c[0]/c[1])}console.log(Z,"mã khác mức thường p<0,1:",a+"/"+E.length,"p<0,05:",b)}
// thiên lệch: cổ phiếu (điều chỉnh cổ tức) so VN-Index giá; kiểm trên -40→-17 (đúng đoạn thật)
const cy=[2020,2021,2022,2023,2024];for(const[a,h]of[[-40,23],[-40,38]]){const R={};for(const t of T){const v={};for(const y of YS){const A=add(`${y}-${TET[y]}`,a),p=at(S[t],A),q=at(S[t],add(A,h));if(p&&q)v[y]=q[0]>p[0]?1:0}for(const y of cy){const p=YS.filter(q=>q<y&&v[q]!=null);if(v[y]==null||p.length<6)continue;const s=p.reduce((x,q)=>x+v[q],0)/p.length,k=s>=.7?"≥70":s<=.35?"≤35":"giữa";const o=R[k]??=[0,0];o[0]++;o[1]+=v[y]}}console.log("đoạn thật vào",a,"giữ",h,Object.entries(R).map(([k,o])=>`${k} ${(o[1]/o[0]*100).toFixed(0)}% n${o[0]}`).join(" | "))}
// đoạn vắt GDKHQ
for(const t of["NT2","IDC","FPT"]){const e=JSON.parse(fs.readFileSync(`a1/ce-${t}.json`)).events.filter(x=>x.ex&&["CASH","STOCK","BONUS","RIGHTS"].includes(x.cat)).map(x=>x.ex);console.log(t,"năm có GDKHQ lọt trong đoạn 28/12→04/02 (Tết):",seg(t,"2026-12-28","2027-02-04","tet").filter(o=>o&&e.some(d=>d>o.a&&d<=o.z)).map(o=>o.y).join(",")||"không")}
