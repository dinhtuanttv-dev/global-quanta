import fs from "fs"; const R="file:///C:/Users/HP/gq-t262/global-quanta/backend/src/market/";
const pz=await import(R+"elite/pricePosition.js"), {SEPA}=await import(R+"strategies/sepa/config.js").catch(async()=>({})), rd=fs.readFileSync("C:/Users/HP/gq-t262/global-quanta/backend/src/market/radar/radarDescribe.js","utf8");
const imp=rd.split("\n").filter(l=>/^import/.test(l)); console.log(imp.join("\n").slice(0,700)); console.log(Object.keys(pz).join(","));
const {sepaShape}=await import(R+"radar/radarDescribe.js"); const D=process.argv[2]+"/crit-do/"; const T0=Date.now(); let A=0,B=0,Rn=0;
for(const t of ["IDC","NTP","SHB","FPT","HPG","CTF","NT2","VNM"]){ const b=JSON.parse(fs.readFileSync(D+t+".json")).bars.map(x=>({...x})), n=b.length; let q=0,m=0,runs=0,prev=false; const st={}; let now;
 for(let i=Math.max(260,n-750);i<n;i+=1){ const w=b.slice(Math.max(0,i-420),i+1); const c=b[i].close; let base=null; const s=sepaShape(w); if(s?.base?.pivot) base={P:s.base.pivot,S:s.base.stop??null,src:"SEPA"}; const bx=pz.detectBox(w,pz.PZ_RULES); if((!base||!base.S)&&bx) base={P:bx.pivot,S:bx.stop,src:"BOX"};
  let r="NONE"; if(base){const x=c/base.P-1,k=(c-base.S)/c; r=c<=base.S?"NONE":x<-.03?"IN_BASE":x>.05?"EXT":k>.10?"DEEP":"BUY_ZONE";} m++; st[r]=(st[r]??0)+1; if(r==="BUY_ZONE"){q++; if(!prev)runs++;} prev=r==="BUY_ZONE"; now=r+(base?` ${base.src} P${base.P} ${(100*(c/base.P-1)).toFixed(1)}%`:""); if(Date.now()-T0>70000){console.log("HẾT GIỜ",t,m);break;} }
 A+=q;B+=m;Rn+=runs; console.log(t,m,"phiên, vùng mua",(100*q/m).toFixed(1)+"%",runs,"đợt",JSON.stringify(st),"nay:",now); }
console.log("gộp",(100*A/B).toFixed(1)+"%",(Rn/(B/250)).toFixed(1),"đợt/mã/năm",Math.round((Date.now()-T0)/1000)+"s");
