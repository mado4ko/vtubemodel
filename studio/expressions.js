// Composited in head coordinates, above the skin and below the mouth, fringe and hat.
const props=new Image()
props.src='layers/props.png'
const ink='#180e15', tau=Math.PI*2
function prop(g,n,x,y,w,angle=0,sx=1,sy=1){
  if(!props.complete||!props.naturalWidth)return
  const cell=props.naturalWidth/4
  g.save();g.translate(x,y);g.rotate(angle);g.scale(sx,sy)
  g.drawImage(props,cell*(n%4)+2,cell*Math.floor(n/4)+2,cell-4,cell-4,-w/2,-w/2,w,w)
  g.restore()
}
function colorRamp(g,y1,y2,...colors){
  const grad=g.createLinearGradient(0,y1,0,y2)
  colors.forEach((v,i)=>grad.addColorStop(i/(colors.length-1),v))
  return grad
}
function paint(g,d,fill,line,width=5){
  const p=new Path2D(d)
  if(fill){g.fillStyle=fill;g.fill(p)}
  if(line){g.strokeStyle=line;g.lineWidth=width;g.stroke(p)}
  return p
}
function dot(g,x,y,w,h,fill,angle=0){
  g.fillStyle=fill;g.beginPath();g.ellipse(x,y,w,h,angle,0,tau);g.fill()
}
function air(g,x,y,w,h,col){
  g.save();g.translate(x,y);g.scale(w,h)
  const v=g.createRadialGradient(0,0,0,0,0,1)
  v.addColorStop(0,col);v.addColorStop(1,col.slice(0,7)+'00')
  dot(g,0,0,1,1,v);g.restore()
}
function glint(g,x,y,r,color='#fff'){
  g.save();g.translate(x,y);g.scale(r/50,r/50)
  paint(g,'M0 -64 Q4 -6 46 0 Q4 5 0 64 Q-5 6 -46 0 Q-4 -6 0 -64',color)
  g.restore()
}
// Eye paths run from the outer corner to the bridge of the nose.
// Each pose has its own upper lid, lower lid, brow inclination and brow height.
const poses={
  laugh:['M-94 24 Q-14 -84 86 20','Q1 -43 -94 24',-.13,-92],
  stare:['M-99 -8 Q-61 -30 89 -20','C72 47 -53 52 -99 -8',.20,-80],
  panic:['M-99 -6 C-84 -106 64 -114 90 -5','C91 100 -86 98 -99 -6',-.27,-115],
  fly:['M-97 1 C-93 -71 43 -111 88 -25','C117 53 -53 89 -97 1',-.16,-115],
  sleep:['M-99 3 Q-7 62 85 8','Q0 84 -99 3',-.12,-86],
  love:['M-96 -7 C-70 -95 66 -80 88 -1','C65 88 -83 81 -96 -7',-.2,-101],
  dizzy:['M-94 0 C-95 -91 79 -109 89 -1','C87 88 -86 97 -94 0',-.12,-107],
  rave:['M-100 -23 Q-26 -66 90 -26','C74 65 -62 77 -100 -23',.07,-98],
  tiny:['M-99 1 C-92 -114 85 -107 90 -9','C105 98 -100 105 -99 1',-.29,-107],
  quake:['M-104 -53 Q-66 -62 87 -3','C72 70 -92 53 -104 -53',.36,-76],
  bonk:['M-89 -50 Q-31 -34 59 7 Q-27 17 -89 46','',.22,-69],
  donation:['M-97 -3 C-78 -98 69 -93 90 -4','C86 84 -68 99 -97 -3',-.17,-110],
  subscription:['M-99 -2 C-70 -99 73 -86 88 -1','C88 88 -83 85 -99 -2',-.15,-109]
}
function brow(g,angle,y,side,id){
  g.save();g.translate(0,y);g.rotate(angle)
  const arch=side>0?'M-118 11 Q-91 -14 -47 -21 L91 -13 L92 16 Q-59 -5 -118 11Z':
    'M-114 17 C-88 -27 -21 -28 79 -15 Q94 -9 95 15 C20 5 -44 -2 -114 17Z'
  paint(g,arch,colorRamp(g,-24,16,'#573521','#2e1d16','#231513'),'#11090b',9)
  paint(g,'M-78 -6 Q-49 -20 50 -10 Q-46 -12 -78 -6','#a06944')
  if(id==='quake'||id==='stare')paint(g,'M95 -15 Q109 2 104 21 Q117 5 95 -15','#914428')
  g.restore()
}
// Broad pink lobes and rounded tip inspired by medovuLovegers and medovuLove.
function channelHeart(g,x,y,r,angle=0){
  g.save();g.translate(x,y);g.rotate(angle);g.scale(r/100,r/100)
  const contour='M-1 -52 C-31 -99 -106 -80 -95 -17 C-88 28 -26 82 -5 84 C18 87 88 33 95 -19 C101 -76 36 -97 -1 -52Z'
  const p=paint(g,contour,colorRamp(g,-80,83,'#ffb6bc','#ff919b','#ef6979'))
  g.save();g.clip(p)
  paint(g,'M50 -86 Q117 -3 5 74 Q-55 47 -90 -4 L-105 63 L0 98 L114 48 L105 -72Z','#d65667')
  paint(g,'M-86 -26 C-86 -59 -53 -79 -27 -56 C-48 -60 -63 -49 -72 -26 Q-79 -15 -86 -26','#ffe1dc')
  dot(g,47,-52,12,6,'#ffd2ce',-.18)
  g.restore();paint(g,contour,null,'#3a1921',10);g.restore()
}
function laughTear(g,t,side){
  const wave=Math.sin(10*t+side*.45)
  g.save();g.translate(-84,21);g.rotate(-.12+.05*wave);g.scale(1+.06*wave,1-.09*wave)
  // The inner edge stays pinned to the eyelid as the cheek rises.
  paint(g,'M20 -7 Q6 -2 -11 -2 C-35 -3 -43 18 -31 29 C-17 41 3 29 5 14 Q8 3 20 -7Z',
    colorRamp(g,-7,34,'#f6ffff','#bce8ff','#74b6ed'),'#384363',4)
  dot(g,-21,10,8,5,'#fff',-.44)
  g.restore()
}
function iris(g,id,t,side,gaze,model){
  const panic=id==='panic',tiny=id==='tiny',angry=id==='quake'
  const shift=gaze==='left'?-28:gaze==='right'?28:0
  let x=side*shift-7,y=-5
  if(id==='stare')x=side*(gaze==='right'?39:-39)
  if(tiny){x=side*32*Math.cos(t*2.4);y=-23+7*Math.sin(t*4.8)}
  if(id==='fly'){x=side*21*Math.sin(t*6);y=-24}
  if(panic){x=side*15*Math.sin(t*14);y=4*Math.cos(t*18)}
  if(angry){x=25;y=-5}
  g.save();g.translate(x,y);g.scale(side,1)
  if(id==='dizzy'){
    g.rotate(t*5*side)
    g.beginPath()
    for(let j=0;j<120;j++){const a=j*.151;g.lineTo(.87*j*Math.cos(a),.72*j*Math.sin(a))}
    g.strokeStyle='#2e1748';g.lineWidth=13;g.stroke()
  }else{
    const r=panic?23:tiny?67:id==='stare'?35:angry?34:51
    const colors=angry?['#7d090a','#ff600d','#ffdc34']:model==='psy'?['#10235e','#15a7eb','#b2fcff']:
      id==='subscription'?['#371975','#9252eb','#ffbbff']:['#140b15','#48251c','#a95926']
    dot(g,0,0,r,r*1.06,ink)
    dot(g,0,0,r*.87,r*.94,colorRamp(g,-r,r,...colors))
    dot(g,0,-4,r*.64,r*.79,'#100b14')
    if(id==='donation'||id==='subscription'){
      prop(g,id==='donation'?1:3,0,1,108+8*Math.sin(t*7),.09*Math.sin(t*4))
    }else{
      dot(g,-r*.38,-r*.36,r*.235,r*.28,'#fff',.45)
      dot(g,r*.32,r*.46,r*.105,r*.105,'#fff4e8')
      if(tiny||id==='fly')glint(g,18,-11,16+7*Math.sin(t*6))
    }
  }
  g.restore()
}
function drawExpression(g,model,id,t,k,blink,gaze){
  if(!poses[id]||k<.09)return false
  const main=model==='main',felt=model==='felt'
  const eyes=main?[[751,735,1],[1130,730,1.13]]:felt?[[573,738,.58],[783,738,.58]]:[[547,864,.64],[792,861,.64]]
  const pulse=Math.sin(t*5),hit=t%2.5,angry=id==='quake'
  const happy=['laugh','love','subscription','donation','tiny'].includes(id)
  g.save();g.lineJoin=g.lineCap='round'
  if(main){
    g.fillStyle='#ffcdb2';g.fillRect(625,581,233,76);g.fillRect(984,580,291,71)
  }
  eyes.forEach(([x,y,scale],i)=>{
    const side=i?-1:1
    g.save();g.translate(x,y);g.scale(side*scale,scale)
    const [top,bottom,angle,by]=poses[id]
    const lift=id==='stare'&&i===0?-44:angry?3*Math.sin(t*26):id==='dizzy'?side*14*pulse:5*pulse
    if(happy||angry){
      air(g,-42,95,103,53,angry?'#fb4926cb':'#fa536aa6')
      for(let j=-1;j<2;j++)dot(g,-46+j*19,93,3.5,12,'#bc414376',.42)
    }
    if(main){
      air(g,-3,-40,127,62,id==='panic'?'#574d9b93':angry?'#b22514bc':'#bb512864')
      brow(g,angle+(id==='stare'&&!i?-.44:0),by+lift,side,id)
    }
    const squeezed=blink||id==='sleep'||id==='laugh'||id==='bonk'&&hit<1.15
    if(squeezed){
      const pose=blink&&id!=='laugh'?poses.sleep:poses[id]
      if(!blink&&id==='bonk'){
        paint(g,pose[0],null,ink,19)
        paint(g,'M-104 -10 Q-62 -1 -30 0 Q-77 10 -104 -10','#943925')
      }else{
        paint(g,pose[0]+pose[1]+'Z',ink,ink,5)
        if(!blink&&id==='sleep')paint(g,'M-96 -11 Q-67 -39 21 -17 Q-57 -31 -96 -11','#a3553a')
      }
      if(id==='laugh'){
        paint(g,'M-106 32 Q-84 54 -47 48 M-104 15 L-128 5',null,'#983f30',5)
        laughTear(g,t,side)
      }
    }else if(id==='love'){
      const beat=Math.pow(Math.max(0,Math.sin(t*5)),4)
      channelHeart(g,-4,1,88+7*beat,-.07)
    }else{
      const wide=id==='bonk'?poses.dizzy:[top,bottom]
      g.save()
      if(id==='panic')g.scale(1,1+.042*Math.sin(21*t))
      if(id==='stare'&&i)g.scale(1,.70)
      const opening=paint(g,wide[0]+wide[1]+'Z',colorRamp(g,-63,45,model==='psy'?'#32bfff':'#c3b7bf','#fffaf3','#fff'),ink,6)
      g.save();g.clip(opening)
      iris(g,id==='bonk'?'dizzy':id,t,side,gaze,model)
      paint(g,wide[0],null,'#32193530',36)
      g.restore()
      paint(g,wide[0],null,ink,13)
      paint(g,'M-90 52 Q-55 82 -10 74 Q-52 91 -90 52','#9e4d394d')
      g.restore()
    }
    if(id==='panic'&&i)prop(g,8,-119,42-38*Math.cos(t*9),132,-.26)
    if(id==='tiny'&&!blink)dot(g,-38,59,18,7,'#fffaf1')
    g.restore()
  })
  if(id==='rave'&&!blink){
    const [x,y,r]=eyes[0],span=eyes[1][0]-x
    g.save();g.translate(x+span/2,y);g.scale(span/380,r)
    paint(g,'M-55 -15 Q0 -52 55 -15',null,ink,23)
    for(const side of [-1,1]){
      g.save();g.scale(side,1)
      const lens=paint(g,'M47 -60 Q180 -105 331 -65 L315 9 Q298 108 148 79 Q65 77 47 -60Z',
        colorRamp(g,-75,95,'#121339','#533595','#f348a4','#ffb572'),ink,16)
      g.clip(lens)
      paint(g,'M70 89 L232 -98 L285 -98 L122 89 M150 89 L314 -98 L329 -98 L166 89','#b4ffff94')
      glint(g,223+43*pulse,-27,32)
      g.restore()
    }
    g.restore()
  }
  g.restore();return true
}

// Two depth passes keep foreground particles off the speaking area.
function sleepClouds(g,t,k,origin){
  const {x,y,size}=origin
  const cycle=2*Math.PI/2.7
  for(let i=0;i<2;i++){
    const age=(t+.08)%cycle+i*cycle
    if(age>t+.081)continue
    for(let j=0;j<3;j++){
      const f=(age-j*.17)/3.15
      if(f<0||f>=1)continue
      const drift=1-(1-f)**3
      const px=x-size*(50+(620-j*92)*drift+36*Math.sin(8*f))
      const py=y-size*(15+660*f*f+80*f)+size*j*12
      const w=size*(42+314*Math.sqrt(f))*(1-j*.28)
      g.globalAlpha=k*Math.min(1,f*11)*(1-f**3)*(1-j*.14)*Math.max(0,1-j*f)
      prop(g,11,px,py,w,-.15+.16*Math.sin(6*f+j))
    }
  }
}
function stageArt(g,id,t,k,model,back,origin){
  if(!id||!k)return
  const sub=id==='subscription',thanks=sub||id==='donation',duo=model==='duo'
  const cx=duo?1385:1000,cy=duo?875:453
  const wave=Math.sin(t*4)
  g.save();g.globalAlpha=k;g.lineCap=g.lineJoin='round'
  if(back){
    if(id==='quake'){
      air(g,cx,cy+450,950,950,'#ff671b9a')
      for(let j=0;j<11;j++){
        const f=j/10,ang=(f-.5)*3
        const x=cx+670*Math.sin(ang),y=cy+676-565*Math.cos(ang)
        prop(g,7,x,y+45*Math.sin(t*10+j),490+84*Math.cos(t*8+j*4),ang-.56,1,1+.10*Math.sin(t*12+j))
      }
    }
    if(id==='rave'||thanks||id==='panic'){
      const rgb=sub?'#bc69ff':thanks?'#ffbd40':id==='panic'?'#ffe185':'#08dcff'
      air(g,cx,cy+470,960,990,rgb+'71')
      const n=id==='panic'?19:14
      for(let j=0;j<n;j++){
        g.save();g.translate(cx,cy+470);g.rotate(tau*j/n+(id==='panic'?.03*Math.sin(17*t):t*.29))
        const l=820+92*Math.sin(j*9+t*5)
        const col=id==='rave'?['#ff4cbe','#33e6ff','#d4e677'][j%3]:rgb
        if(id==='panic')paint(g,'M-15 -'+l+' L20 -'+l+' L0 -493Z',colorRamp(g,-l,-493,'#ffd85900','#ffdf44','#fe6600'))
        else paint(g,'M0 0 L-108 -'+l+' L108 -'+l+'Z',colorRamp(g,-l,-250,col+'00',col+'55',col+'00'))
        g.restore()
      }
    }
    if(id==='frost'){
      for(let i=0;i<14;i++){
        const f=(t*(.24+.047*(i%5))+i*.618)%1
        g.globalAlpha=k*Math.min(1,6*f,5*(1-f))
        prop(g,9,1024+(i%2?1:-1)*(570+264*Math.sin(i*8.3+f*2.5)**2),f*2150-82,96+i*41%121,i+t)
      }
      g.globalAlpha=k
    }
    if(id==='fly'||id==='frost'||id==='sleep'){
      for(let j=0;j<5;j++){
        const z=(t*(id==='fly'?.49:.09)+j*.2)%1
        prop(g,11,220+390*j+85*Math.sin(t+j),id==='fly'?130+2140*z:1300+140*Math.sin(j*7+t),470+180*Math.sin(j+2),.12*wave)
      }
    }
    if(id==='tiny'){
      for(let j=0;j<7;j++){
        const u=Math.min(t*1.35,1)
        g.globalAlpha=k*(1-u)
        prop(g,4,1024+Math.cos(j*tau/7)*720*u,1210+Math.sin(j*tau/7)*520*u,400,j)
      }
    }
    g.restore();return
  }
  if(id==='dizzy'||id==='bonk'){
    const hit=t%2.5
    if(id==='bonk'&&hit<.85){
      const fall=Math.min(1,hit/.28),bounce=Math.max(0,hit-.28)
      prop(g,6,cx+222,cy-585+fall*510-bounce*1150,630,1.18*(fall-1)+bounce*1.1)
      if(hit>.26){
        const f=Math.min(1,(hit-.26)*2)
        g.globalAlpha=k*(1-f)
        for(let j=0;j<8;j++){
          const a=j*tau/8
          glint(g,cx+440*f*Math.cos(a),cy-43+270*f*Math.sin(a),92,'#ffde46')
        }
        g.globalAlpha=k
      }
    }
    if(id==='dizzy'||hit>.37){
      g.save();g.translate(cx,cy-143);g.rotate(-.13)
      for(let i=0;i<2;i++){
        g.beginPath();g.ellipse(0,0,515+i*33,112+i*17,0,.1+i*3,2.96+i*3)
        g.strokeStyle='#ffde64cb';g.lineWidth=10-i*5;g.stroke()
      }
      for(let i=0;i<4;i++){
        const a=t*3.7+i*tau/4
        prop(g,5,531*Math.cos(a),125*Math.sin(a),160+54*Math.sin(a),a*.55)
      }
      g.restore()
    }
  }
  if(id==='stare'){
    const x=duo?700:1620,y=cy+80+14*wave
    g.save();g.translate(x,y);g.rotate(.07);g.scale(k,k)
    paint(g,'M-195 -17 C-190 -160 192 -167 198 -18 Q196 96 -49 84 L-142 157 L-119 76 Q-193 57 -195 -17Z','#fff3dc',ink,16)
    for(let j=-1;j<=1;j++)dot(g,j*88,-10-16*Math.max(0,Math.sin(t*5-j)),23,25,ink)
    g.restore()
  }
  if(id==='panic'){
    for(let i=0;i<3;i++){
      const f=(t*1.95+i/3)%1
      g.globalAlpha=k*(1-f*f)
      prop(g,8,cx-506-310*f,cy+400-400*f+320*f*f,162-40*f,-2.1+f)
    }
    g.globalAlpha=k;g.save();g.translate(cx+535,cy+60);g.rotate(.22+.06*wave)
    paint(g,'M-80 -125 L51 -141 L16 42 L-41 42Z','#ffda42',ink,15)
    dot(g,-10,106,47,48,ink);dot(g,-10,106,33,34,'#ffda42');g.restore()
  }
  if(id==='tiny'){
    const a=t*2.4
    const bx=1012+475*Math.cos(a),by=982+102*Math.sin(2*a)
    for(let j=1;j<14;j++){
      const b=a-j*.048
      dot(g,1012+475*Math.cos(b),982+102*Math.sin(2*b),12-j*.7,12-j*.7,'#ffda72')
    }
    prop(g,13,bx,by,245,.18*Math.sin(t*12),Math.sin(a)>0?1:-1)
    prop(g,15,bx+105,by-82,110,.1*wave)
  }
  if(id==='fly'){
    if(model==='main'){
      for(let j=0;j<5;j++){
        const x=395+327*j+51*Math.sin(t*3+j)
        prop(g,11,x,1810+50*Math.cos(t*4+j),585+95*Math.sin(t*2+j),.10*Math.sin(t+j))
      }
    }
    for(let j=0;j<6;j++){
      const f=(t*1.9+j*.19)%1
      g.globalAlpha=k*Math.sin(f*Math.PI)
      g.save();g.translate(1024+(j%2?1:-1)*(483+j*51),230+f*1350)
      paint(g,'M0 0 Q-34 161 0 340 Q6 140 0 0','#b1ecff');g.restore()
    }
  }
  if(id==='sleep'){
    prop(g,12,duo?690:1540,cy+68+17*wave,365,.12*wave)
    sleepClouds(g,t,k,origin)
  }
  if(id==='quake'){
    for(const d of [-1,1]){
      const f=(t*1.38+(d+1)*.23)%1
      g.globalAlpha=k*Math.sin(f*Math.PI)
      prop(g,4,cx+d*(465+236*f),cy+528-338*f,200+204*f,d*.65,d,1)
    }
  }
  if(id==='rave')prop(g,14,cx+515,cy-123+18*wave,410,.18*wave)
  if(id==='love'||id==='rave'||thanks){
    const count=thanks?17:id==='love'?8:9
    for(let i=0;i<count;i++){
      const d=i%2?1:-1,f=id==='love'?(t*.245+i/8)%1:(t*(.24+.047*(i%5))+i*.618)%1
      const x=1024+d*(570+264*Math.sin(i*8.3+f*2.5)**2)
      const y=id==='donation'?f*2150-82:1980-f*1940
      const w=96+(i*41%121)
      g.globalAlpha=k*Math.min(1,6*f,5*(1-f))
      if(id==='love')channelHeart(g,x,y,w*.44,.25*Math.sin(i+t*2))
      else if(i%4===0)prop(g,15,x,y,w,.25*wave)
      else if(id==='donation')prop(g,1,x,y,w,Math.sin(i+t*3)*.5,.21+.79*Math.abs(Math.cos(i+t*4)))
      else prop(g,sub?3:10,x,y,w,.35*Math.sin(i+t*3))
    }
  }
  if(thanks){
    g.globalAlpha=k
    const y=duo?881:model==='main'?298:253
    prop(g,sub?2:1,cx,y+13*wave,sub?477:345,-.09+.047*wave)
    prop(g,15,cx+204,y-35,155+20*wave)
    g.save();g.translate(1024,1807+320*(1-k))
    const w=sub?746:673
    const gold=colorRamp(g,-110,110,'#fffac3','#ffbf41','#b0600f','#ffe992')
    for(const d of [-1,1]){
      g.save();g.scale(d,1);g.translate(w-94,24)
      paint(g,'M-24 -72 L229 -34 L151 50 L211 151 L-21 101Z',sub?'#662ea4':'#af451e',ink,16)
      paint(g,'M-11 99 L67 74 L6 -11Z','#391c30',ink,10);g.restore()
    }
    g.scale(w/720,1)
    const ribbon='M-719 -85 Q0 -175 719 -85 L697 107 Q0 37 -697 107Z'
    paint(g,ribbon,colorRamp(g,-122,105,...(sub?['#8247ae','#442166','#291936']:['#803019','#522015','#29141a'])),ink,36)
    paint(g,ribbon,null,gold,16)
    g.fillStyle='#fff8e3';g.font='900 104px "Segoe UI",sans-serif'
    g.textBaseline='middle';g.textAlign='center'
    g.fillText(sub?'Спасибо за подписку!':'Спасибо за донат!',0,-19,1265)
    g.restore()
  }
  g.restore()
}
