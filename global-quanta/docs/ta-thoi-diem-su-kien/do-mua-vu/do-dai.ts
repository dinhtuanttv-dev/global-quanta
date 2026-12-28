import fs from "node:fs";
import { buildSeasonLedger } from "../../../src/lib/time-center/seasonLedger";
import { slotOf } from "../../../src/lib/ta-command-center/season/seasonPath";
const D=process.env.DD!;let T=0,view=0,ph=0,m8=0,mv:any={},cov=0,any=0,sec=0;const J:any={};
for(const f of fs.readdirSync(D)){if(f.startsWith("VNI"))continue;T++;const b=JSON.parse(fs.readFileSync(D+"/"+f,"utf8")).map((r:any)=>({date:r[0],close:r[1]}));
 const l=buildSeasonLedger({closedDaily:b,today:"2026-12-28",dataThrough:"2026-12-25"} as any);
 if(l.zones.some(z=>z.to>=slotOf("2026-10-05")))view++; if(l.zones.some(z=>z.to>=slotOf("2026-11-20")))ph++; if(l.zones.length)any++;
 cov+=l.zones.reduce((a,z)=>a+z.to-z.from,0)/366;
 const m=l.spans.filter(s=>s.from===s.to); if(m.length&&m[0].n>=8){m8++;for(const s of m)mv[s.verdict]=(mv[s.verdict]??0)+1;}
 if(["NT2.json","IDC.json","FPT.json"].includes(f))console.log(f,m.filter(s=>[1,10,11,12].includes(s.from)).map(s=>`T${s.from} ${s.up}/${s.n} thường ${(s.base*s.n).toFixed(1)} giữa ${s.mid.toFixed(1)} ${s.verdict}`).join(" | "));}
console.log({T,"có vùng trong năm":any,"vùng cắt khung máy tính":view,"vùng cắt khung điện thoại":ph,"phủ TB % năm":+(cov/T*100).toFixed(0),"đủ 8 năm cho ô tháng":m8,"kết luận ô tháng":mv});
