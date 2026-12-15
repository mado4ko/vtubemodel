const canvas=document.querySelector('canvas'), c=canvas.getContext('2d')
const images=new Map()
function asset(dir,name){
  const src='layers'+dir+'/'+name+'.png'
  if(!images.has(src)){
    const i=new Image();i.src=src;images.set(src,i)
    i.onerror=()=>console.error('Missing sprite',src)
  }
  return images.get(src)
}
function sprite(dir,name,count=1,index=0,x=0,y=0){
  const im=asset(dir,name)
  if(!im.naturalWidth||!im.complete)return
  const w=im.width/count,h=im.height
  c.drawImage(im,w*index,0,w,h,x,y,w,h)
}
function transform(x,y,angle,scale,draw){
  c.save();c.translate(x,y);c.rotate(angle);c.scale(scale,scale);c.translate(-x,-y);draw();c.restore()
}
// Reflect each eye separately, keeping the two different eye widths and positions.
function rightEyes(){
  const im=asset('','4_eyes_left')
  if(!im.complete||!im.naturalWidth)return
  for(const [x,w] of [[635,233],[995,271]]){
    c.save()
    c.translate(2*x+w,0)
    c.scale(-1,1)
    c.drawImage(im,x,636,w,181,x,636,w,181)
    c.restore()
  }
}
const sin=Math.sin,cos=Math.cos,rand=Math.random
let last=0,blinkAt=2,lookAt=5,lookUntil=0,blinkUntil=0,second=false
let voice=0,phase=0,spin=0,tilt=0,lag=0,beat=0,sceneTime=0
function draw(ms){
  requestAnimationFrame(draw)
  if(!state)return
  const dt=Math.min(.06,(ms-last)/1000);last=ms
  const {settings:s,active:a}=state,t=ms/1000
  const elapsed=a?(Date.now()+clock-a.start)/1000:0
  const remain=a?a.duration/1000-elapsed:0
  const id=remain>0?a.id:'',k=id?Math.max(0,Math.min(1,elapsed*5,remain*3)):0
  const e=name=>id===name?k:0
  const laugh=e('laugh'),stare=e('stare'),fly=e('fly'),sleep=e('sleep'),bonk=e('bonk')
  const dance=e('rave'),dizzy=e('dizzy'),quake=e('quake'),panic=e('panic')
  const motion=s.motion/100
  sceneTime+=dt*s.tempo/100
  const u=sceneTime
  const target=state.manual?.48+.33*sin(11*t)+.14*sin(24*t):rawVoice
  voice+=(target-voice)*(1-Math.exp(-dt*(target>voice?36:15)))
  phase+=dt*(4+voice*8)*s.tempo/100
  const talk=voice>.045, mouth=talk?(voice*(.83+.18*sin(phase*4)+.15*sin(phase*2.2))>.41?2:1):0
  if(t>blinkAt){
    blinkUntil=t+.115
    if(!second&&rand()<.22){second=true;blinkAt=t+.25}
    else{second=false;blinkAt=t+s.blink*(.5+rand())}
  }
  if(t>lookAt){lookAt=t+5+rand()*9;lookUntil=t+.7+rand()*1.1}
  const automatic=!s.gaze||s.gaze==='auto'
  const blink=s.gaze==='closed'||ms<forcedBlinkUntil||(s.autoBlink!==false&&t<blinkUntil)
  const closed=blink||sleep>.3||laugh>.4||bonk>.35
  const customFace=!!poses[id]&&k>=.09
  const expression=(model)=>customFace&&drawExpression(c,model,id,elapsed,k,blink,s.gaze)
  const support=e('donation')+e('subscription')
  let breath={x:940,y:1220,size:1}
  function mouthPosition(x,y,size){
    if(!sleep)return
    const p=c.getTransform().transformPoint({x,y})
    breath={x:p.x*2048/canvas.width,y:p.y*2048/canvas.height,size}
  }
  const left=automatic?(stare>.2||s.glance&&t<lookUntil):s.gaze==='left'
  const eyes=closed?'closed':left?'left':'open'
  const hop=Math.abs(sin(elapsed*8))*dance*68+Math.abs(sin(elapsed*14))*laugh*48+
    support*(115*Math.abs(sin(elapsed*7))*Math.exp(-elapsed*1.8)+15*sin(elapsed*5))
  beat+=(voice-beat)*(1-Math.exp(-dt*9))
  spin+=dt*(talk?5+voice*14:0)+dt*fly*18
  tilt=motion*(sin(u*1.35)*.017+beat*.04*sin(u*5))+.15*stare+.24*sleep+.15*dance*sin(u*8)+.13*dizzy*sin(t*6)+support*.07*sin(elapsed*4)
  lag+=(tilt-lag)*(1-Math.exp(-dt*7))
  const side=(tilt-lag)*.7+sin(u*2)*.012*motion
  const strike=elapsed%2.5
  const impact=bonk*Math.exp(-Math.max(0,strike-.29)*6)*Math.max(0,Math.min(1,(strike-.22)*20))
  const shake=quake*(6+13*Math.pow(Math.sin(elapsed*5),6))+panic*(6+23*Math.exp(-elapsed*1.6))
  const x=sin(u)*9*motion+sin(elapsed*63)*shake+fly*95*sin(elapsed*4)+dance*61*sin(elapsed*4)
  const y=motion*(sin(u*2)*11-beat*55)-hop+sleep*(76+19*sin(elapsed*2.7))+impact*160+
    cos(elapsed*76)*shake-fly*(260+26*sin(elapsed*5))
  c.setTransform(canvas.width/2048,0,0,canvas.height/2048,0,0)
  c.clearRect(0,0,2048,2048)
  stageArt(c,id,elapsed,k,s.model,true)
  if((s.hat==='winter'&&['main','duo'].includes(s.model))||e('frost')){
    c.save()
    c.globalAlpha=s.hat==='winter'?1:k
    for(let i=0;i<(e('frost')?94:55);i++){
      const speed=100+i%5*42
      const px=(i*719+35*sin(u+i)+u*e('frost')*220)%2100
      const py=(i*331+u*speed)%2100-25
      dot(c,px,py,3+i%8,3+i%8,'#e7f8ffdb')
    }
    c.restore()
  }
  c.save()
  c.translate(x,y)
  const scale=.905-e('tiny')*(.44+.075*Math.exp(-elapsed*4)*sin(elapsed*15))-fly*.16
  transform(1024,2048,0,scale,()=>{
    function character(){
      const prop=fly>0||s.hat==='prop'&&!e('frost')&&!support,winter=!prop&&(s.hat==='winter'||e('frost'))
      const layer=(...args)=>sprite('',...args)
      const head=fn=>transform(1000,1150,tilt,1,fn)
      head(()=>transform(1000,330,-side,1,()=>layer('1_hair_back')))
      layer('2_body');if(winter)layer('2_body_xmas')
      // Continue the cropped shirt to the canvas edge during breathing and speech.
      const shirt=asset('',winter?'2_body_xmas':'2_body')
      if(y<0&&shirt.complete&&shirt.naturalWidth){
        const extra=Math.min(315,Math.ceil(-y/scale)+3)
        c.drawImage(shirt,0,2045,2048,3,0,2047,2048,extra)
      }
      head(()=>{
        layer('3_head')
        if(!expression('main')){
          if(!closed&&s.gaze==='right')rightEyes()
          else layer('4_eyes_'+eyes)
        }
        if(mouth)layer('5_mouth_talk',4,mouth,668,932)
        else layer('5_mouth_closed')
        mouthPosition(913,1080,s.model==='duo'?.69:1)
        layer('6_mustache',1,0,0,-voice*7+quake*4*sin(t*42))
        transform(1000,330,side,1,()=>{
          layer('7_hair_front')
          if(winter&&!support)layer('8_hat')
          if(prop){
            layer('8_prop_cap')
            if(talk||fly)layer('8_prop_spin',4,Math.floor(spin)%4,700,0)
            else layer('8_prop_idle',1,0,700,0)
          }
        })
      })
    }
    function feet(){
      if(talk)sprite('_feet','2_talk',6,Math.floor(phase)%6)
      else sprite('_feet','1_idle')
    }
    if(s.model==='main')character()
    else if(s.model==='duo'){
      c.save();c.translate(870,737);c.scale(.64,.64);character();c.restore()
      c.save();c.translate(-50,1050);c.scale(.65,.65);feet();c.restore()
    }else if(s.model==='feet'){
      c.scale(4/3,4/3);feet()
    }else{
      c.translate(116,8);c.scale(4/3,4/3)
      if(s.model==='felt'){
        transform(680,64,tilt*.7+sin(u*2.5)*.065*motion,1,()=>{
          sprite('_felt','1_base')
          if(!customFace&&eyes!=='open')sprite('_felt','2_eyes_'+eyes)
          expression('felt')
          if(mouth)sprite('_felt','3_mouth_talk',4,mouth,450,790)
          mouthPosition(654,936,.92)
        })
      }else{
        transform(680,1200,tilt,1,()=>{
          sprite('_psy','1_base')
          transform(666,600,side,1,()=>sprite('_psy','2_hair'))
          if(!customFace&&!closed)sprite('_psy','3_eyes_'+eyes)
          expression('psy')
          if(mouth)sprite('_psy','4_mouth_talk',4,mouth,480,950)
          mouthPosition(650,1074,.94)
          transform(660,300,side*2+.06*sin(u*2)*motion,1,()=>sprite('_psy','5_lid',1,0,0,32+motion*22*sin(u*3)-voice*50))
        })
      }
    }
  })
  c.restore()
  stageArt(c,id,elapsed,k,s.model,false,breath)
}
requestAnimationFrame(draw)
