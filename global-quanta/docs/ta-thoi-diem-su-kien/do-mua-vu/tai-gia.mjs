import fs from "node:fs"; const G="https://gateway-production-1da0.up.railway.app"; const D=process.argv[2];
const k=await (await fetch(G+"/api/fundamentals/kqkd/calendar")).json(); const all=[...new Set(k.current.rows.map(r=>r.t))].sort(); console.log("mã",all.length);
const pick=["VNINDEX","NT2","IDC","FPT",...all.filter((_,i)=>i%3===0)]; const q=[...new Set(pick)]; let ok=0,bad=[];const t0=Date.now();
await Promise.all([0,1,2,3].map(async()=>{ while(q.length&&Date.now()-t0<85000){const s=q.shift(); try{const r=await fetch(`${G}/api/market/elliott/history?symbol=${s}&tf=D`,{signal:AbortSignal.timeout(25000)}); if(!r.ok) throw r.status; const j=await r.json(); fs.writeFileSync(`${D}/${s}.json`,JSON.stringify(j.rows.map(x=>[x[0],x[4]]))); ok++;}catch(e){bad.push(s+":"+e)}} }));
console.log("được",ok,"lỗi",bad.length,bad.slice(0,5),"còn",q.length,Date.now()-t0);
