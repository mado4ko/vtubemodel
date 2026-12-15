const http=require('node:http'), fs=require('node:fs'), path=require('node:path')
const {effects,alerts}=require('./events')
const allEvents={...effects,...alerts},pendingAlerts=[]
const port=Number(process.env.PENGU_PORT||17863), host='127.0.0.1:'+port
const root=path.resolve(__dirname,'..'), config=path.join(__dirname,'settings.json')
const clients=new Set(), obsClients=new Set(), queue=[], cooldown=new Map()
const outbox=[], seen=new Map()
const defaults={model:'main',hat:'none',motion:90,gate:2,gain:6,tempo:100,blink:4,glance:true,gaze:'auto',autoBlink:true,
  viewers:false,delay:30,allowed:Object.keys(effects),auto:false,rate:10}
const seconds=[5,10,15,30]
const pricing=()=>({rate:settings.rate,seconds})
const deckFile=path.join(__dirname,'.deck-key')
const deckKey=fs.existsSync(deckFile)?fs.readFileSync(deckFile,'utf8').trim():''
const presetFile=path.join(__dirname,'presets.json')
const visualKeys=['model','hat','gaze','motion','tempo','blink','autoBlink','glance','auto']
function visual(source){
  return Object.fromEntries(visualKeys.map(k=>[k,source[k]??defaults[k]]))
}
const presets=fs.existsSync(presetFile)?JSON.parse(fs.readFileSync(presetFile,'utf8')):
  [{hat:'prop'},{model:'duo',hat:'winter'},{model:'felt',motion:45,tempo:75},{model:'psy',motion:140,tempo:150}].map(visual)
const models=['main','felt','psy','feet','duo'], hats=['none','prop','winter']
let settings={...defaults},active=null,level=0,lastVoice=0,manual=false
// Судьба заказов с сайта: queued, rejected, started, played, dropped. Уходят с ближайшим опросом
function report(order,status,error){
  if(!order)return
  const e=error?{order,status,error}:{order,status}
  seen.delete(order);seen.set(order,e)
  if(seen.size>200)seen.delete(seen.keys().next().value)
  outbox.push(e);if(outbox.length>200)outbox.shift()
}
function update(p){
  for(const [k,v] of Object.entries(defaults)){
    const x=p[k]
    if(typeof x!==typeof v)continue
    if(k==='gaze'&&!['auto','left','open','right','closed'].includes(x))continue
    if(k==='model'&&!models.includes(x)||k==='hat'&&!hats.includes(x))continue
    if(k==='allowed'){if(Array.isArray(x))settings.allowed=Object.keys(effects).filter(id=>x.includes(id));continue}
    if(typeof v==='number'){
      if(k==='rate'&&!Number.isInteger(x))continue
      const [min,max]={gate:[0,20],gain:[1,30],motion:[0,160],tempo:[50,180],blink:[1,12],delay:[5,300],rate:[1,1000]}[k]
      if(!Number.isFinite(x)||x<min||x>max)continue
    }
    settings[k]=x
  }
  for(let i=queue.length-1;i>=0;i--)if(!settings.viewers||!settings.allowed.includes(queue[i].id))
    report(queue.splice(i,1)[0].order,'dropped','Реакция выключена')
  if(active?.viewer&&(!settings.viewers||!settings.allowed.includes(active.id))){report(active.order,'dropped','Реакция выключена');active=null}
}
if(fs.existsSync(config))update(JSON.parse(fs.readFileSync(config,'utf8')))
function emit(name,data,targets=clients){
  const msg='event: '+name+'\ndata: '+JSON.stringify(data)+'\n\n'
  for(const c of targets)c.write(msg)
}
function sync(targets){emit('state',{settings,active,queue,pendingAlerts,now:Date.now(),manual,bridge,presets,seconds},targets)}
function play(id,viewer=false,duration=allEvents[id]?.[1]*1000,item){
  if(!Object.hasOwn(allEvents,id))return false
  if(active&&Object.hasOwn(alerts,active.id)&&Object.hasOwn(alerts,id)){
    if(pendingAlerts.length>=8)return false
    pendingAlerts.push(id);sync();return true
  }
  report(active?.order,'dropped','Прервано другой реакцией')
  active={id,start:Date.now(),duration,viewer,order:item?.order,user:item?.user}
  sync();return true
}
function enqueue(id,user,secondsRequested,quote,site){
  const now=Date.now()
  if(secondsRequested!==undefined&&!seconds.includes(secondsRequested))return 'Недоступная длительность'
  if(quote!==undefined&&quote!==secondsRequested*settings.rate)return 'Цена изменилась. Выбери реакцию ещё раз'
  if(!settings.viewers||!settings.allowed.includes(id))return 'Реакция выключена'
  if((cooldown.get(user)||0)>now)return 'Подожди '+Math.ceil((cooldown.get(user)-now)/1000)+' с'
  if(queue.length>=4)return 'Очередь заполнена'
  cooldown.set(user,now+settings.delay*1000)
  const duration=(secondsRequested??effects[id][1])*1000
  queue.push({id,duration,until:now+150000,order:site?.order,user:site?.user});sync();return ''
}
let nextAuto=Date.now()+45000, pause=0
setInterval(()=>{
  const now=Date.now()
  if(level&&now-lastVoice>350){level=0;emit('voice',0)}
  if(active&&now>=active.start+active.duration){report(active.order,'played');active=null;pause=now+600;sync()}
  while(queue[0]?.until<now){report(queue.shift().order,'dropped','Истекло время ожидания');sync()}
  if(!active&&pendingAlerts.length)play(pendingAlerts.shift())
  if(!active&&now>=pause&&queue.length){
    const item=queue.shift()
    if(play(item.id,true,item.duration,item))report(item.order,'started')
    else report(item.order,'dropped','Реакция недоступна')
  }
  if(now>nextAuto&&settings.auto&&!active&&!queue.length&&level===0&&!manual){
    play(['stare','sleep','tiny'][Math.floor(Math.random()*3)])
    nextAuto=now+45000+Math.random()*60000
  }
},60)
setInterval(()=>{for(const [u,end] of cooldown)if(end<Date.now())cooldown.delete(u);emit('ping',0)},15000)

const remote=process.env.PENGU_PULL, key=process.env.PENGU_KEY
const reasons={viewers_off:'реакции выключены',no_reactions:'нет реакций',no_obs:'нет OBS',queue_full:'очередь полна'}
function intake(){
  return !settings.viewers?'viewers_off':!settings.allowed.length?'no_reactions':!obsClients.size?'no_obs':queue.length>=4?'queue_full':null
}
function heartbeat(){
  const reason=intake()
  return {v:1,online:true,accepting:!reason,reason,obs:obsClients.size>0,allowed:settings.allowed,delay:settings.delay,
    pricing:pricing(),queued:queue.length,maxQueue:4,effects,
    playing:active&&{id:active.id,order:active.order,user:active.user,left:Math.max(0,active.start+active.duration-Date.now())},
    events:outbox.slice()}
}
let bridge=remote&&key?'Ожидание':'Локальный режим',busy=false
const url=remote&&key?new URL(remote):null
const headers={Authorization:'Bearer '+key,'Content-Type':'application/json'}
if(url){
  if(url.protocol!=='https:'&&url.hostname!=='127.0.0.1')throw Error('Use HTTPS')
  setInterval(async()=>{
    if(busy||closing)return
    busy=true
    const old=bridge, body=heartbeat(), sent=body.events.length
    try{
      const r=await fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(4000),headers,body:JSON.stringify(body)})
      if(!r.ok)throw Error()
      outbox.splice(0,sent)
      if(r.status===200){
        const o=await r.json()
        if(typeof o.order==='string'&&o.order&&o.order.length<=64){
          if(seen.has(o.order)){outbox.push(seen.get(o.order))}
          else{
            const error=typeof o.user!=='string'?'Нет ника':enqueue(o.animation,'site:'+o.user,o.seconds,o.price,{order:o.order,user:o.user.slice(0,40)})
            report(o.order,error?'rejected':'queued',error)
          }
        }else if(typeof o.user==='string')enqueue(o.animation,'site:'+o.user,o.seconds,o.price)
      }
      const reason=intake()
      bridge='Сайт подключён · '+(reason?'приём закрыт: '+reasons[reason]:'приём открыт')+(outbox.length?' · не отправлено событий: '+outbox.length:'')
    }catch{bridge='Сайт недоступен'+(outbox.length?' · не отправлено событий: '+outbox.length:'')}
    finally{busy=false;if(old!==bridge)sync()}
  },1300)
}
// При закрытии студии сразу говорим сайту «оффлайн», чтобы он закрыл покупки и вернул Медосы за очередь
let closing=false
async function shutdown(){
  if(closing)return
  closing=true
  if(url){
    for(const item of queue)report(item.order,'dropped','Студия закрыта')
    report(active?.order,'dropped','Студия закрыта')
    try{await fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(1500),headers,
      body:JSON.stringify({v:1,online:false,events:outbox})})}catch{}
  }
  process.exit(0)
}
for(const sig of ['SIGINT','SIGTERM','SIGHUP','SIGBREAK'])try{process.on(sig,shutdown)}catch{}
const files=['index.html','app.js','events.js','expressions.js','render.js','style.css','viewer.html','viewer.js']
http.createServer(async(req,res)=>{
  function send(status,body=''){res.writeHead(status,{'Content-Type':'text/plain;charset=utf-8'});res.end(body)}
  const route=req.url.split('?')[0].slice(1)||'index.html'
  if(req.headers.host!==host)return send(403)
  const origin=req.headers.origin
  if(route==='deck'&&deckKey&&['null','file://'].includes(origin)){
    res.setHeader('Access-Control-Allow-Origin',origin)
    res.setHeader('Access-Control-Allow-Headers','Content-Type')
    res.setHeader('Access-Control-Allow-Methods','POST')
    if(req.method==='OPTIONS')return send(204)
  }else if(origin&&origin!=='http://'+host)return send(403)
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Frame-Options','DENY')
  if(req.method==='GET'){
    if(route==='api/viewer/status'){
      res.writeHead(200,{'Content-Type':'application/json'})
      return res.end(JSON.stringify({
        enabled:settings.viewers, allowed:settings.allowed, delay:settings.delay,pricing:pricing(),
        wait:Math.max(0,(cooldown.get('test')||0)-Date.now()),
        playing:active?.id, queued:queue.length
      }))
    }
    if(route==='events'){
      res.writeHead(200,{'Content-Type':'text/event-stream','Connection':'keep-alive'})
      const obs=new URLSearchParams(req.url.split('?')[1]||'').has('obs')
      clients.add(res);if(obs)obsClients.add(res);sync([res]);emit('voice',level,[res])
      res.on('close',()=>{clients.delete(res);obsClients.delete(res)});return
    }
    const png=/^layers(_psy|_felt|_feet)?\/[a-z0-9_]+\.png$/.test(route)
    if(!png&&!files.includes(route))return send(404)
    const file=path.join(png?root:__dirname,route)
    if(!fs.existsSync(file))return send(404)
    res.writeHead(200,{'Content-Type':png?'image/png':route.endsWith('html')?'text/html;charset=utf-8':route.endsWith('js')?'application/javascript;charset=utf-8':'text/css;charset=utf-8'})
    return fs.createReadStream(file).pipe(res)
  }
  if(req.method!=='POST'||req.headers['content-type']?.split(';')[0]!=='application/json')return send(403)
  try{
    let body=''
    for await(const b of req){body+=b;if(body.length>4096)return send(413)}
    let p=JSON.parse(body),action=route
    if(route==='deck'){
      if(!deckKey||p.key!==deckKey)return send(403)
      action=p.action
      if(!['blink','play','stop','preset','settings'].includes(action))return send(400)
      if(action==='settings')p=Object.fromEntries(['model','hat','gaze'].map(k=>[k,p[k]]))
    }
    if(action==='preset'||action==='save-preset'){
      if(!Number.isInteger(p.slot)||p.slot<1||p.slot>4)return send(400)
      if(action==='save-preset'){
        presets[p.slot-1]=visual(settings)
        fs.writeFileSync(presetFile,JSON.stringify(presets,null,2));sync()
        return send(200,'Готово')
      }
      p=visual(presets[p.slot-1]);action='settings'
    }
    if(action==='blink'){
      emit('blink',1)
    }else if(route==='voice'){
      level=Math.max(0,Math.min(1,Number(p.level)||0));lastVoice=Date.now();emit('voice',level)
    }else if(action==='settings'){
      update(p);fs.writeFileSync(config,JSON.stringify(settings,null,2));sync()
    }else if(action==='play'){if(typeof p.id!=='string'||!play(p.id))return send(400)}
    else if(action==='stop'){for(const item of queue)report(item.order,'dropped','Стример остановил реакции');report(active?.order,'dropped','Стример остановил реакции');active=null;queue.length=0;pendingAlerts.length=0;manual=false;nextAuto=Date.now()+45000;sync()}
    else if(route==='demo'){manual=!!p.on;sync()}
    else if(route==='api/viewer/animation'){
      const error=enqueue(p.animation,'test',p.seconds,p.price)
      if(error)return send(429,error)
    }else return send(404)
    send(200,'Готово')
  }catch{send(400,'Ошибка запроса')}
}).listen(port,'127.0.0.1',()=>{
  const url='http://'+host+'/'
  console.log('PenguTube  '+url)
  console.log('OBS  '+url+'?obs  (1024 x 1024)')
  if(process.argv.includes('--open')&&process.platform==='win32'){
    require('node:child_process').execFile('explorer.exe',[url],{windowsHide:true},()=>{})
  }
})
