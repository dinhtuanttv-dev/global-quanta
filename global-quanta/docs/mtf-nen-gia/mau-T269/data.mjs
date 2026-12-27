import fs from "node:fs"; import { buildBaseMap } from "./lib.mjs";
const life=new Function(fs.readFileSync("life.js","utf8")+";return life")();
const G="https://gateway-production-1da0.up.railway.app/api/market",out={};let bad=0;
await Promise.all("VNINDEX VIC ACB TCB".split(" ").map(async t=>{
 const j=await(await fetch(`${G}/ta-series?ticker=${t}`,{signal:AbortSignal.timeout(50000)})).json(),b=j.bars,o={tf:"D",priceBasis:j.priceBasis,...(t==="VNINDEX"?{}:{dailyLimitPct:7})},d=buildBaseMap(b,o),C=b.map(x=>x.close),n=b.length-1,c=d.current,S=d.stage.series,H=b.map(x=>x.high),L=b.map(x=>x.low);
 if(d.dates.length!==b.length)throw t+" lệch số nến";
 // sổ đời nền: đúng vòng lặp của bộ tính, chỉ thêm lúc nền bị bỏ
 const led=[];let p=-1;const add=(e,how)=>{if(e-p<20)return;const lo=Math.min(...L.slice(p,how==="open"?e+1:e)),dep=(1-lo/H[p])*100;if(how==="up"&&dep>50)how="deep";const x={s:d.dates[p],e:d.dates[e],w:Math.floor((e-p)/5),dep:+dep.toFixed(1),how,i:p,k:e};if(how==="up"){const q=Math.min(n,e+60);x.after=C[q]/C[e]-1;x.n=q-e}else x.gap=C[e]/H[p]-1;led.push(x)};
 for(let i=1;i<=n;i++){if(S[i]!=="S2"&&S[i]!=="S3"){if(p>=0&&S[i]!=="NA")add(i,"lost");p=-1;continue}if(p<0){p=i;continue}if(C[i]>H[p]){add(i,"up");p=i}else if(H[i]>H[p]&&i-p<20)p=i}
 if(p>=0)add(n,"open");
 const ups=led.filter(x=>x.how==="up").length,eng=d.bases.filter(x=>x.kind==="base").length;if(ups!==eng){bad++;console.log(t,"SAI số nền phá lên",ups,eng)}
 for(const P of [c.low,C[n],C[n]*1.03,C[n]*1.06,(C[n]+c.low)/2]){if(P>=c.pivot)continue;const x=[...b];for(let k=1;k<=150;k++)x.push({date:new Date(Date.parse(b[n].date)+k*864e5).toISOString().slice(0,10),open:P,high:P,low:P,close:P,volume:1e6});const s=buildBaseMap(x,{tf:"D",priceBasis:j.priceBasis}).stage.series,k=s.findIndex((q,i)=>i>n&&q!=="S2"&&q!=="S3"),e=k<0?0:k-n,f=life(C,P);if(e!==f)bad++;console.log(t,Math.round(P*100)/100,"hạn",f,"bộ tính",e,e===f?"khớp":"SAI")}
 const sess=S.map((q,i)=>i).filter(i=>d.stop.series[i]!=null).length,W=170+Math.max(150,n-c.startIndex+50),f=Math.max(0,n-W+1);
 // hai lệnh ví dụ
 const lots=t==="VNINDEX"?null:[[12,500],[5,300]].map(([a,q])=>({d:d.dates[n-a],q,p:b[n-a].open}));
 const v=Math.min(170,n-f+1-0);
 out[t]={d:d.dates.slice(f),c:C.slice(f),stop:d.stop.series.slice(f).map(x=>x==null?null:+x.toFixed(2)),show:Math.max(0,c.startIndex-f-45),a:c.startIndex-f,lo:c.low,pv:c.pivot,label:c.label,start:c.startDate,stage:d.stage.now,hits:d.stop.hits,sess,ref:d.stop.now,led,first:d.dates[S.findIndex(x=>x!=="NA")],lots,N:n+1};
 console.log(t,j.priceBasis,c.label,"dữ liệu",d.dates[0],"→",d.dates[n],n+1,"nến; chạm",d.stop.hits,"/",sess,"ref",d.stop.now);console.table(led.map(({i,k,...x})=>x))}));
fs.writeFileSync("data.json",JSON.stringify(out));console.log("lỗi:",bad,fs.statSync("data.json").size)
