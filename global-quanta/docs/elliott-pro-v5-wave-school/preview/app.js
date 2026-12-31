const $=id=>document.getElementById(id)
const {bars,analyze,channel,project,verdict,crossing}=WaveDemo
const num=(v,n=2)=>v==null?'—':v.toLocaleString('vi-VN',{minimumFractionDigits:n,maximumFractionDigits:n})
const date=i=>bars[i].label
const pressed=(node,on)=>node.setAttribute('aria-pressed',String(on))
const toggled=node=>node.getAttribute('aria-pressed')==='true'
const ratios=[1,1.618,2.618]
const zoneNames={unknown:'Chưa khóa',waiting:'Chờ phá',test:'Đang thử',broken:'Đã phá',held:'Giữ vùng',lost:'Mất vùng',gap:'Nhảy qua',expired:'Hết hạn'}
let cut=246,range=120,k=1.618,log=false,axisLog=false,tool='measure',pick='',a=150,b=186
let timer,hover=null,layout
const layers={wave:true,channel:true,zone:true,target:true,ruler:false}
const target=()=>project([100,160,128],k,log)
const storage='ew51.prototype.xyz.v1'
let records=[]
try{
  const data=JSON.parse(localStorage.getItem(storage)||'[]')
  if(Array.isArray(data))records=data.filter(r=>r&&Number.isInteger(r.cut)&&r.cut>=186&&r.cut<bars.length&&Number.isFinite(r.level)&&r.level>0).slice(0,50)
}catch{ $('feedback').textContent='Chỉ lưu trong lần mở này.' }
function quote(i){
  const c=bars[i]
  $('ohlc').textContent=date(i)+'   O '+num(c.open)+'   H '+num(c.high)+'   L '+num(c.low)+'   C '+num(c.close)
}
function draw(){
  const d=analyze(cut), root=$('graph'), w=root.clientWidth,h=root.clientHeight
  const compact=w<610, start=Math.max(0,cut-range+1),n=cut-start+1
  const L=compact?9:20,R=w-(compact?55:74),T=24,B=h-32
  const edge=R-(R-L)*(compact?.145:.17), step=(edge-L)/n
  const X=i=>L+(i-start+.5)*step
  const g=x=>axisLog?Math.log(x):x, inv=x=>axisLog?Math.exp(x):x
  const visible=bars.slice(start,cut+1)
  let min=Math.min(...visible.map(c=>c.low)),max=Math.max(...visible.map(c=>c.high))
  if(layers.zone&&d.ready)min=Math.min(min,158)
  const showTarget=layers.target&&d.ready&&!d.invalid
  const clipped=showTarget&&target()>max+1.15*(max-min)
  if(showTarget&&!clipped)max=Math.max(max,target())
  const lo=g(min),hi=g(max),gap=(hi-lo)*.135
  const Y=p=>B-(g(p)-lo+gap)/(hi-lo+2*gap)*(B-T)
  layout={start,X,Y,L,step,edge}
  let s='<defs><clipPath id="plot"><rect x="0" y="0" width="'+R+'" height="'+B+'"/></clipPath></defs>'
  const line=(x,y,x2,y2,color,width=1,dash='')=>'<line x1="'+x+'" y1="'+y+'" x2="'+x2+'" y2="'+y2+'" stroke="'+color+'" stroke-width="'+width+'" stroke-dasharray="'+dash+'"/>'
  const label=(x,y,t,c='#90a6bc',anchor='middle',bold=false)=>'<text x="'+x+'" y="'+y+'" fill="'+c+'" text-anchor="'+anchor+'" class="'+(bold?'bold':'')+'">'+t+'</text>'
  const path=(pts,c,width=1.5,dash='')=>'<polyline points="'+pts.map(p=>p.join(',')).join(' ')+'" stroke="'+c+'" stroke-width="'+width+'" fill="none" stroke-dasharray="'+dash+'"/>'
  const gold='#ffce74',blue='#74b9ff',green='#40dab0',red='#f7798b',purple='#bea4ff'
  const current=bars[cut].close
  for(let j=0;j<=5;j++){
    const y=T+j*(B-T)/5
    s+=line(L,y,R,y,'#25323f',1,'3 5')
    if(Math.abs(y-Y(current))>18 && (!showTarget||Math.abs(y-(clipped?18:Y(target())))>18))s+=label(R+7,y+4,num(inv(hi+gap-(hi-lo+2*gap)*j/5),1),'#889eb2','start')
  }
  const years=Math.max(1,Math.ceil(n/12*65/(edge-L)))
  for(let i=start;i<=cut;i++)if(i%12===0&&(2005+i/12)%years===0){
    s+=line(X(i),T,X(i),B,'#1e2d3b')+label(X(i),B+19,2005+i/12)
  }
  s+='<g clip-path="url(#plot)">'
  if(layers.zone&&d.ready){
    s+='<rect x="'+L+'" width="'+(R-L)+'" y="'+Y(162)+'" height="'+(Y(158)-Y(162))+'" fill="'+green+'" opacity=".1"/>'
    for(const p of [158,162])s+=line(L,Y(p),R,Y(p),'#27957f',1,'4 4')
    if(!compact)s+=label(L+5,Y(162)-5,'158 – 162',green,'start')
  }
  if(d.ready&&layers.channel){
    const pts=[]
    for(let i=Math.max(150,start);i<=cut;i++)pts.push(i)
    const up=pts.map(i=>[X(i),Y(channel(i).hi)]),dn=pts.map(i=>[X(i),Y(channel(i).lo)])
    s+='<polygon points="'+[...up,...dn.slice().reverse()].map(p=>p.join(',')).join(' ')+'" fill="'+blue+'" opacity=".065"/>'+path(up,blue,1.2)+path(dn,blue,1.2)
  }
  const width=Math.max(.7,step*.62)
  for(let i=start;i<=cut;i++){
    const c=bars[i],color=c.close>=c.open?green:red
    s+=line(X(i),Y(c.low),X(i),Y(c.high),color,Math.min(1.2,width))+'<rect x="'+(X(i)-width/2)+'" width="'+width+'" y="'+Y(Math.max(c.open,c.close))+'" height="'+Math.max(.9,Math.abs(Y(c.open)-Y(c.close)))+'" fill="'+color+'"/>'
  }
  if(layers.wave){
    const pts=d.known.map(([i,p])=>[X(i),Y(p)])
    if(pts.length)s+=path(pts,gold,2.1)+line(...pts.at(-1),X(cut),Y(current),gold,1.7,'5 4')
    pts.forEach(([x,y],i)=>{
      const cy=Math.min(B-11,Math.max(12,y+(i===1?-16:15)))
      if(x>=L)s+='<circle cx="'+x+'" cy="'+y+'" r="3.2" fill="'+gold+'"/><circle cx="'+x+'" cy="'+cy+'" r="10" fill="#362a17" stroke="'+gold+'"/>'+label(x,cy+4,i,gold,'middle',true)
    })
  }
  s+=line(edge,T,edge,B,'#59677a',1,'3 5')+line(L,Y(current),R,Y(current),green,.9,'3 4')
  if(showTarget){
    const y=clipped?18:Y(target())
    s+=line(X(cut),Y(current),R-15,y,purple,2,'6 5')+line(edge,y,R,y,purple,1,'3 3')+label(R-10,y-7,clipped?'↑':'③',purple,'end',true)
    if(!compact)s+=label(edge+9,B-9,'Dự phóng',purple,'start')
  }
  if(layers.ruler){
    const l=Math.max(L,X(a)),r=Math.min(edge,X(b))
    if(r>l)s+=line(l,T+12,r,T+12,'#e3ecf7',1.4)+line(l,T+7,l,T+17,'white')+line(r,T+7,r,T+17,'white')+label((l+r)/2,T+5,(a<start?'… ':'')+(b-a)+' tháng','#fff')
  }
  if(hover!=null&&hover>=start&&hover<=cut)s+=line(X(hover),T,X(hover),B,'#a4bac9',1,'2 3')+'<circle cx="'+X(hover)+'" cy="'+Y(bars[hover].close)+'" r="4" fill="white"/>'
  s+='</g>'
  function badge(y,t,color){
    return '<rect x="'+R+'" y="'+(y-10)+'" width="'+(w-R-2)+'" height="20" fill="'+color+'" rx="4"/>'+label((R+w-2)/2,y+4,t,'#101624','middle',true)
  }
  s+=badge(Y(current),num(current),green)
  if(showTarget){
    const y=clipped?18:Y(target())
    const offset=Math.abs(y-Y(current))<23?Y(current)+(y<=Y(current)?-23:23):y
    s+=badge(Math.max(11,offset),num(target()),purple)
  }
  if(pick)s+=label(L+3,14,'Chọn điểm '+pick.toUpperCase(),'#fff','start',true)
  root.innerHTML='<svg role="img" aria-label="Nến tháng XYZ đến '+date(cut)+'" viewBox="0 0 '+w+' '+h+'">'+s+'</svg>'
}
function duration(){
  const days=(bars[b].date-bars[a].date)/86400000
  $('duration').innerHTML='<strong class="result">'+(b-a)+' tháng</strong> · '+num(days,0)+' ngày lịch<p>'+(b-a+1)+' nến gồm hai đầu · Không thiếu kỳ'+(a<layout.start?' · Neo ngoài khung nhìn':'')+'</p>'
}
function measure(d){
  for(const id of ['a','b']){
    const el=$(id)
    el.innerHTML=bars.slice(0,cut+1).map((c,i)=>'<option value="'+i+'" '+((id==='a'?i>=b:i<=a)?'disabled':'')+'>'+date(i)+'</option>').join('')
    el.value=id==='a'?a:b
  }
  duration()
  $('levels').innerHTML=ratios.map(r=>'<button data-k="'+r+'" aria-pressed="'+(r===k)+'">'+num(r,3)+'×<b>'+(d.ready?num(project([100,160,128],r,log)):'—')+'</b></button>').join('')
  $('scaleNote').textContent=d.ready?'Tuyến tính '+num(project([100,160,128],k,false))+'  ·  Log '+num(project([100,160,128],k,true))+'  ·  Lệch '+num((project([100,160,128],k,true)/project([100,160,128],k,false)-1)*100,1)+'%':'Chờ xác nhận cuối sóng 2. Không dùng neo tương lai.'
  if(!d.ready){$('stress').textContent='Chưa có đủ ba điểm neo.';return}
  const vals=[]
  for(let j=0;j<3;j++)for(const dir of [-1,1]){
    const v=[100,160,128]
    v[j]+=dir*Number($('tick').value)
    vals.push(project(v,k,log))
  }
  const outside=v=>Math.abs(v-target())>2+1e-9
  $('stress').innerHTML='<strong class="result">'+num(Math.min(...vals))+' – '+num(Math.max(...vals))+'</strong><div class="meter">'+vals.map((v,i)=>'<span class="'+(outside(v)?'outside':'')+'" title="P'+Math.floor(i/2)+(i%2?' +':' −')+' → '+num(v)+'"></span>').join('')+'</div><p>'+vals.filter(outside).length+'/6 biến thể ra ngoài vùng ±2 điểm quanh đích.</p>'
}
function row(name,detail,value,color=''){
  return '<div class="row"><div>'+name+'<small>'+detail+'</small></div><b class="'+color+'">'+value+'</b></div>'
}
function renderLog(){
  const visible=records.filter(r=>r.cut<=cut)
  $('count').textContent=visible.length
  $('history').innerHTML=visible.map(r=>{
    const hit=crossing(r.cut,cut,r.level)
    return '<div class="line"><b>r'+(records.length-records.indexOf(r))+' · '+date(r.cut)+'</b><span>Vượt '+num(r.level)+'</span><span class="'+(hit?'good':'muted')+'">'+(hit?'Đã cắt lên '+date(hit):bars[r.cut].close>r.level?'Ở trên khi khóa · chờ cắt mới':'Đang chờ')+'</span><button data-jump="'+r.cut+'">Xem lúc khóa</button></div>'
  }).join('')||'<p>Chưa có bản ghi ở thời điểm này. Thử khóa ngưỡng, sau đó phát thêm vài tháng để kiểm tra.</p>'
}
function render(){
  const d=analyze(cut),c=bars[cut],delta=c.close/bars[cut-1].close-1
  const verdictText=verdict(d), ok=verdictText==='Đủ điều kiện H1'
  $('price').textContent=num(c.close)
  $('change').textContent=(delta>=0?'+':'')+num(100*delta)+'%'
  $('change').className=delta>=0?'good':'bad'
  $('date').textContent=date(cut); $('cut').value=cut
  $('back').disabled=cut===186; $('next').disabled=cut===251
  $('cut').setAttribute('aria-valuetext',date(cut))
  quote(cut)
  const z=d.zone,osc=d.momentum[cut],div=d.divergence.at(-1)
  const status=zoneNames[z.state]
  const qText=d.ch?num(d.ch.q*100,1)+'%':'—'
  $('idea').innerHTML='<strong class="'+(ok?'good':'warn')+'">'+verdictText+'</strong><p>'+(d.ready?'Giả thuyết sóng 3 tăng từ 128. Chạm 128 làm mất hiệu lực kịch bản.':'Đang dựng cấu trúc. Cần thêm hai nến sau điểm xoay để xác nhận.')+'</p>'
  $('evidence').innerHTML=
    row('Điểm neo',d.known.map(([i,v])=>v).join(' → ')||'Chờ điểm xoay',d.known.length+'/3',d.ready?'good':'warn')+
    row('Đóng vượt đỉnh 1',d.ready?'Ngưỡng 160':'Chưa đủ neo',d.trigger?date(d.trigger):'Đang chờ',d.trigger?'good':'warn')+
    row('Kiểm tra lại',d.ready?'Vùng 158 – 162':'Chưa khóa vùng',status,z.state==='held'?'good':'warn')+
    row('Kênh cơ sở',d.ch?'Vị trí '+qText:'Chờ kênh 0–2',!d.ch?'—':d.inside?'Trong kênh':'Ngoài kênh',d.inside?'good':'warn')+
    row('RSI 14 tháng','Bổ trợ · không xác nhận riêng',num(osc,1),'blue')
  $('region').innerHTML='<strong class="result">'+status+'</strong><p>'+(d.ready?'158 – 162 · Hạn 6 tháng sau phá.':'Chưa đủ dữ liệu.')+(z.start?' Phá tháng '+date(z.start)+'.':'')+(z.end?' Kết quả tháng '+date(z.end)+'.':'')+'</p>'
  $('position').innerHTML='<strong class="result">'+qText+'</strong><p>'+(d.ch?'Biên '+num(d.ch.lo)+' – '+num(d.ch.hi)+(d.reentry?' · Tái nhập gần nhất '+date(d.reentry):' · Chưa tái nhập'):'Thiếu neo kênh')+'</p>'
  $('osc').innerHTML='<strong class="result">'+num(osc,1)+'</strong><p>'+(div?'Phân kỳ '+(div.side==='high'?'giảm':'tăng')+' · '+date(div.a)+' → '+date(div.b)+' · Biết từ '+date(div.b+2):'Chưa thấy phân kỳ ở hai đỉnh hoặc hai đáy xác nhận gần nhất.')+'</p>'
  const skip=[...$('remove').querySelectorAll(':checked')].map(el=>el.value)
  $('before').innerHTML='<strong class="result">'+verdictText+'</strong><p>'+date(cut)+' · RSI '+num(osc,1)+' · '+status+'</p>'
  $('after').innerHTML='<strong class="result">'+verdict(d,skip)+'</strong><p>'+(skip.length?'Đã loại '+skip.map(x=>({zone:'vùng giá',channel:'kênh và vị trí q',rsi:'RSI'})[x]).join(', ')+'. Bản gốc được giữ nguyên.':'Chọn căn cứ cần loại để đối chiếu.')+'</p>'
  draw();measure(d);renderLog()
}
function changeMonth(i){
  cut=Math.min(251,Math.max(186,i))
  hover=null
  $('feedback').textContent='Chỉ xét lần cắt lên sau tháng khóa.'
  b=Math.min(b,cut);a=Math.min(a,b-1)
  render()
}
function pause(){
  clearInterval(timer);timer=null;$('play').textContent='▶';$('play').setAttribute('aria-label','Phát lại')
}
function tab(id){
  tool=id
  for(const btn of $('tools').children){
    pressed(btn,btn.dataset.tab===id)
    $(btn.dataset.tab).hidden=btn.dataset.tab!==id
  }
  if(id!=='measure')setPick('')
}
function setPick(next){
  pick=next;$('pick').textContent=pick?'Chọn '+pick.toUpperCase()+' · Hủy':'Chọn trên biểu đồ'
  draw()
}
function setRuler(){
  layers.ruler=true
  pressed(document.querySelector('[data-layer=ruler]'),true)
}
function choose(i){
  if(!pick)return
  if(pick==='a'){
    if(i===cut)return
    a=i;b=cut;setPick('b')
  }else{
    if(i===a)return
    b=Math.max(a,i);a=Math.min(a,i);setPick('')
  }
  setRuler();render()
}
$('graph').onpointermove=e=>{
  const i=Math.floor((e.clientX-$('graph').getBoundingClientRect().left-layout.L)/layout.step)+layout.start
  hover=Math.min(cut,Math.max(layout.start,i))
  quote(hover);draw()
}
$('graph').onpointerleave=()=>{hover=null;quote(cut);draw()}
$('graph').onclick=e=>{if(pick){$('graph').onpointermove(e);choose(hover)}}
$('graph').onkeydown=e=>{
  if(e.key==='Escape')setPick('')
  if(e.key==='Enter')choose(hover??cut)
  if(['ArrowLeft','ArrowRight'].includes(e.key)){
    e.preventDefault();hover=Math.max(layout.start,Math.min(cut,(hover??cut)+(e.key==='ArrowLeft'?-1:1)));quote(hover);draw()
  }
}
$('tools').onclick=e=>{const btn=e.target.closest('button');if(btn)tab(btn.dataset.tab)}
$('compare').onclick=()=>{tab('counter');$('counter').scrollIntoView({block:'nearest'})}
$('range').onclick=e=>{
  if(!e.target.dataset.n)return
  range=+e.target.dataset.n
  for(const btn of $('range').children)pressed(btn,btn===e.target)
  render()
}
$('mode').onclick=e=>{
  if(!e.target.dataset.mode)return
  log=e.target.dataset.mode==='log'
  for(const btn of $('mode').children)pressed(btn,btn===e.target)
  render()
}
$('levels').onclick=e=>{const btn=e.target.closest('button');if(btn){k=+btn.dataset.k;render()}}
$('legend').onclick=e=>{
  const btn=e.target.closest('button')
  if(!btn)return
  layers[btn.dataset.layer]=!toggled(btn);pressed(btn,!toggled(btn));draw()
}
$('scale').onclick=()=>{axisLog=!axisLog;pressed($('scale'),axisLog);draw()}
$('tick').onchange=render
$('cut').oninput=e=>{pause();changeMonth(+e.target.value)}
$('play').onclick=()=>{
  if(timer){pause();return}
  if(cut===251)changeMonth(186)
  $('play').textContent='Ⅱ';$('play').setAttribute('aria-label','Tạm dừng')
  timer=setInterval(()=>{changeMonth(cut+1);if(cut===251)pause()},530)
}
$('next').onclick=()=>{pause();changeMonth(cut+1)}
$('back').onclick=()=>{pause();changeMonth(cut-1)}
$('last').onclick=()=>{pause();changeMonth(251)}
$('remove').onchange=render
$('restore').onclick=()=>{for(const el of $('remove').querySelectorAll('input'))el.checked=false;render()}
$('pick').onclick=()=>{pause();setPick(pick?'':'a');if(pick)$('graph').focus()}
for(const id of ['a','b'])$(id).onchange=()=>{a=+$('a').value;b=+$('b').value;setRuler();setPick('');render()}
$('save').onclick=()=>{
  pause()
  const level=$('threshold').valueAsNumber
  if(!Number.isFinite(level)||level<=0||!$('threshold').validity.valid){$('feedback').textContent='Nhập ngưỡng dương, tối đa hai chữ số thập phân.';return}
  if(records.length>=50){$('feedback').textContent='Đã đủ 50 bản. Không ghi đè lịch sử.';return}
  if(records.some(r=>r.cut===cut&&r.level===level)){$('feedback').textContent='Đã có bản này.';return}
  records.unshift({cut,level})
  try{localStorage.setItem(storage,JSON.stringify(records));$('feedback').textContent='Đã lưu bản mô phỏng trong trình duyệt.'}catch{$('feedback').textContent='Chỉ lưu trong lần mở này.'}
  renderLog()
}
$('history').onclick=e=>{if(e.target.dataset.jump){pause();changeMonth(+e.target.dataset.jump)}}
$('reset').onclick=()=>{
  pause();range=120;k=1.618;log=axisLog=false;a=150;b=186;pick=''
  for(const el of document.querySelectorAll('[data-layer]'))pressed(el,layers[el.dataset.layer]=el.dataset.layer!=='ruler')
  for(const el of document.querySelectorAll('[data-n]'))pressed(el,+el.dataset.n===range)
  for(const el of document.querySelectorAll('[data-mode]'))pressed(el,el.dataset.mode==='linear')
  pressed($('scale'),false);$('tick').value='1';$('threshold').value='190'
  $('restore').click();tab('measure');changeMonth(246);setPick('')
}
new ResizeObserver(draw).observe($('graph'))
render()
