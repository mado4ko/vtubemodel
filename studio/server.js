const http=require('node:http'), fs=require('node:fs'), path=require('node:path')
const {effects,alerts}=require('./events')
const allEvents={...effects,...alerts},pendingAlerts=[]
const port=Number(process.env.PENGU_PORT||17863), host='127.0.0.1:'+port
const root=path.resolve(__dirname,'..'), config=path.join(__dirname,'settings.json')
const clients=new Set(), queue=[], cooldown=new Map()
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
  for(let i=queue.length-1;i>=0;i--)if(!settings.viewers||!settings.allowed.includes(queue[i].id))queue.splice(i,1)
  if(active?.viewer&&(!settings.viewers||!settings.allowed.includes(active.id)))active=null
}
if(fs.existsSync(config))update(JSON.parse(fs.readFileSync(config,'utf8')))
function emit(name,data,targets=clients){
  const msg='event: '+name+'\ndata: '+JSON.stringify(data)+'\n\n'
  for(const c of targets)c.write(msg)
}
function sync(targets){emit('state',{settings,active,queue,pendingAlerts,now:Date.now(),manual,bridge,presets,seconds},targets)}
function play(id,viewer=false,duration=allEvents[id]?.[1]*1000){
  if(!Object.hasOwn(allEvents,id))return false
  if(active&&Object.hasOwn(alerts,active.id)&&Object.hasOwn(alerts,id)){
    if(pendingAlerts.length>=8)return false
    pendingAlerts.push(id);sync();return true
  }
  active={id,start:Date.now(),duration,viewer}
  sync();return true
}
function enqueue(id,user,secondsRequested,quote){
  const now=Date.now()
  if(secondsRequested!==undefined&&!seconds.includes(secondsRequested))return 'Недоступная длительность'
  if(quote!==undefined&&quote!==secondsRequested*settings.rate)return 'Цена изменилась. Выбери реакцию ещё раз'
  if(!settings.viewers||!settings.allowed.includes(id))return 'Реакция выключена'
  if((cooldown.get(user)||0)>now)return 'Подожди '+Math.ceil((cooldown.get(user)-now)/1000)+' с'
  if(queue.length>=4)return 'Очередь заполнена'
  cooldown.set(user,now+settings.delay*1000)
  const duration=(secondsRequested??effects[id][1])*1000
  queue.push({id,duration,until:now+150000});sync();return ''
}
let nextAuto=Date.now()+45000, pause=0
setInterval(()=>{
  const now=Date.now()
  if(level&&now-lastVoice>350){level=0;emit('voice',0)}
  if(active&&now>=active.start+active.duration){active=null;pause=now+600;sync()}
  while(queue[0]?.until<now){queue.shift();sync()}
  if(!active&&pendingAlerts.length)play(pendingAlerts.shift())
  if(!active&&now>=pause&&queue.length){
    const item=queue.shift()
    play(item.id,true,item.duration)
  }
  if(now>nextAuto&&settings.auto&&!active&&!queue.length&&level===0&&!manual){
    play(['stare','sleep','tiny'][Math.floor(Math.random()*3)])
    nextAuto=now+45000+Math.random()*60000
  }
},60)
setInterval(()=>{for(const [u,end] of cooldown)if(end<Date.now())cooldown.delete(u);emit('ping',0)},15000)

const remote=process.env.PENGU_PULL, key=process.env.PENGU_KEY
let bridge=remote&&key?'Ожидание':'Локальный режим',busy=false
if(remote&&key){
  const url=new URL(remote)
  if(url.protocol!=='https:'&&url.hostname!=='127.0.0.1')throw Error('Use HTTPS')
  setInterval(async()=>{
    if(!settings.viewers||busy||queue.length>=4||!clients.size)return
    busy=true
    const old=bridge
    try{
      const r=await fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(4000),
        headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
        body:JSON.stringify({allowed:settings.allowed,delay:settings.delay,pricing:pricing()})})
      if(!r.ok)throw Error()
      bridge='Сайт подключён'
      if(r.status===200){
        const {animation,user,seconds,price}=await r.json()
        if(typeof user==='string')enqueue(animation,'site:'+user,seconds,price)
      }
    }catch{bridge='Сайт недоступен'}finally{busy=false;if(old!==bridge)sync()}
  },1300)
}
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
      clients.add(res);sync([res]);emit('voice',level,[res]);res.on('close',()=>clients.delete(res));return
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
    else if(action==='stop'){active=null;queue.length=0;pendingAlerts.length=0;manual=false;nextAuto=Date.now()+45000;sync()}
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
