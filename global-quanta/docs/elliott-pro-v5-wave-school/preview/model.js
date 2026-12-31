// Dữ liệu cố định của bản mẫu. Các giá trị đều là điểm giả lập.
const WaveDemo = (() => {
  const path = [[0,51],[18,74],[32,59],[55,95],[68,79],[84,114],[101,89],[119,126],[129,116],[136,133],[150,102],[159,120],[163,114],[178,151],[180,146],[186,158],[195,133],[200,147],[210,130],[215,141],[220,137],[224,152],[229,155],[230,165],[232,168],[233,161],[234,166],[239,196],[243,176],[246,185.4],[249,194],[251,180]]
  const round = x => Math.round(x*100)/100
  const bars = []
  for(let i=0;i<252;i++){
    const j=path.findIndex(([t])=>t>=i)
    const [a,p]=path[Math.max(j-1,0)], [b,q]=path[j]
    const close=i===b ? q : round(p+(q-p)*(i-a)/(b-a)+Math.sin(i*1.7)*1.5)
    const open=round((bars.at(-1)?.close ?? close-1)+Math.cos(i*1.5)*1.1)
    let low=round(Math.min(open,close)-1.1-Math.abs(Math.sin(i))*1.8)
    let high=round(Math.max(open,close)+1.2+Math.abs(Math.cos(i))*1.9)
    if (i>=140 && i<=159) low=i===150?100:Math.max(low,100.35)
    if (i>=178 && i<=200) high=i===186?160:Math.min(high,159.85)
    if (i>=201 && i<=221) low=i===210?128:Math.max(low,128.35)
    if(i===231 || i===232) low=Math.max(low,162.25)
    const date=new Date(Date.UTC(2005,i+1,0))
    const label=String(date.getUTCMonth()+1).padStart(2,'0')+'/'+date.getUTCFullYear()
    bars.push({open,high,low,close,date,label})
  }
  function rsi(cut){
    let gain=0,loss=0
    const out=Array(cut+1).fill(null)
    for(let i=1;i<=cut;i++){
      const delta=bars[i].close-bars[i-1].close
      const g=Math.max(0,delta),l=Math.max(0,-delta)
      gain=i<=14 ? gain+g/14 : (13*gain+g)/14
      loss=i<=14 ? loss+l/14 : (13*loss+l)/14
      if(i>=14 && gain+loss>0) out[i]=100*gain/(gain+loss)
    }
    return out
  }
  function pivot(cut,side){
    const pts=[],s=side==='high'?1:-1
    for(let i=2;i+2<=cut;i++){
      if([-2,-1,1,2].every(j=>s*(bars[i][side]-bars[i+j][side])>0)) pts.push(i)
    }
    return pts.slice(-2)
  }
  const anchors=[[150,100],[186,160],[210,128]]
  function channel(i){
    const lo=100+(i-150)*28/60,hi=160+(i-186)*28/60
    return {lo,hi,q:(bars[i].close-lo)/(hi-lo)}
  }
  function project([a,b,c],k,log){
    return log?c*(b/a)**k:c+k*(b-a)
  }
  function region(cut){
    // Zone [158,162] locked at the close of month 212. Six months after the break.
    if(cut<212)return {state:'unknown'}
    let start=null,seen=false
    for(let i=213;i<=cut;i++){
      const {close,low,high}=bars[i],prev=bars[i-1].close
      if(start===null){
        if(prev<=162 && close>162)start=i
        continue
      }
      if(close<158)return {state:high<158&&prev>162?'gap':'lost',start,end:i}
      if(low<=162 && high>=158)seen=true
      if(seen && close>162)return {state:'held',start,end:i}
      if(i===start+6)return {state:'expired',start,end:i}
    }
    return {state:start===null?'waiting':seen?'test':'broken',start}
  }
  function analyze(cut){
    const ready=cut>=212, known=anchors.filter(([i])=>i+2<=cut)
    const momentum=rsi(cut)
    const divergence=[]
    for(const side of ['high','low']){
      const [a,b]=pivot(cut,side)
      if(b==null || momentum[a]==null || momentum[b]==null)continue
      const s=side==='high'?1:-1
      if((bars[b][side]-bars[a][side])*s>0 && (momentum[b]-momentum[a])*s<0)
        divergence.push({a,b,side})
    }
    let trigger=null,invalid=null,reentry=null
    for(let i=213;i<=cut;i++){
      if(!invalid && bars[i].low<=128)invalid=i
      if(!invalid && !trigger && bars[i].close>160)trigger=i
      const {q}=channel(i),prev=channel(i-1).q
      if((prev<0||prev>1)&&q>=0&&q<=1)reentry=i
    }
    const ch=ready?channel(cut):null
    const inside=ch && ch.q>=0 && ch.q<=1
    return {cut,ready,known,trigger,invalid,reentry,ch,inside,zone:region(cut),momentum,divergence}
  }
  function verdict(d,exclude=[]){
    if(d.invalid)return 'Vô hiệu'
    if(!d.ready)return 'Chờ xác nhận neo'
    if(!d.trigger)return 'Chờ đóng vượt 160'
    if(!exclude.includes('zone') && d.zone.state!=='held')return 'Chưa giữ vùng'
    if(!exclude.includes('channel') && !d.inside)return 'Ngoài kênh'
    if(exclude.includes('channel')||exclude.includes('zone'))return 'Chưa đủ căn cứ'
    return 'Đủ điều kiện H1'
  }
  function crossing(start,cut,level){
    for(let i=start+1;i<=cut;i++)
      if(bars[i-1].close<=level && bars[i].close>level)return i
    return null
  }
  return {bars,channel,analyze,project,verdict,crossing}
})()
