const $=id=>document.getElementById(id),overlay=document.documentElement.classList.contains('obs')
let state,clock=0,rawVoice=0,forcedBlinkUntil=0
async function post(route,data){
  const r=await fetch('/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
  if(!r.ok)throw Error(await r.text())
}
const stream=new EventSource(overlay?'/events?obs':'/events')
stream.addEventListener('blink',()=>{forcedBlinkUntil=performance.now()+180})
stream.addEventListener('state',event=>{
  state=JSON.parse(event.data);clock=state.now-Date.now()
  if(!overlay)refresh()
})
stream.addEventListener('voice',event=>{rawVoice=Number(event.data);document.querySelector('meter').value=rawVoice})
stream.onerror=()=>{$('live').textContent='Нет связи';rawVoice=0;if(state)state.manual=false}
const ids=Object.keys(effects),keys='1234567890-='
function refresh(){
  const s=state.settings
  $('prices').textContent=state.seconds.map(n=>n+' с — '+n*s.rate).join(' · ')
  for(const [i,p] of state.presets.entries()){
    const label=(k)=>$(k).querySelector('option[value="'+p[k]+'"]').textContent
    const button=$('slot'+i)
    button.textContent='P'+(i+1)+' · '+label('model')+(['main','duo'].includes(p.model)?' · '+label('hat'):'')
    button.classList.toggle('on',Object.keys(p).every(k=>p[k]===s[k]))
  }
  $('live').textContent='● Студия онлайн'
  $('bridge').textContent=state.bridge
  $('badge').textContent=state.active?(state.active.viewer?'Зритель · ':'')+(effects[state.active.id]||alerts[state.active.id])[0]:'Предпросмотр'
  $('supportLine').textContent=state.pendingAlerts?.length?'Далее · '+state.pendingAlerts.map(id=>alerts[id][0]).join(' → '):'Ручной запуск · только для стримера'
  for(const id of Object.keys(alerts))$(id).classList.toggle('on',id===state.active?.id)
  $('line').textContent='Очередь '+state.queue.length+'/4   '+state.queue.map(q=>effects[q.id][0]).join(' · ')
  $('demo').classList.toggle('on',state.manual)
  $('hat').disabled=!['main','duo'].includes(s.model)
  const canRight=['main','duo'].includes(s.model)
  const gaze=s.gaze==='right'&&!canRight?'open':s.gaze
  $('eyePanel').hidden=s.model==='feet'
  $('blink').disabled=!s.autoBlink
  $('blinkNow').disabled=gaze==='closed'
  $('glance').disabled=gaze!=='auto'
  $('eyeHint').textContent=canRight?'Клавиши работают в активной вкладке студии.':'У этой модели нет взгляда вправо. Вместо него используется прямой взгляд.'
  for(const b of $('gaze').children){
    b.disabled=b.dataset.mode==='right'&&!canRight
    b.classList.toggle('on',b.dataset.mode===gaze)
    b.setAttribute('aria-pressed',String(b.dataset.mode===gaze))
  }
  for(const [key,value] of Object.entries(s)){
    if(key==='gaze')continue
    if(key==='allowed'){for(const id of ids)$('allow-'+id).checked=value.includes(id);continue}
    if(typeof value==='boolean')$(key).checked=value
    else if(document.activeElement!==$(key)||!['range','number'].includes($(key).type))$(key).value=value
    if($(key+'Out'))$(key+'Out').value=$(key).value+$(key).dataset.unit
  }
  for(const id of ids)$(id).classList.toggle('on',id===state.active?.id)
}
function init(){
  for(const id of Object.keys(alerts))$(id).onclick=()=>post('play',{id}).catch(()=>$('supportLine').textContent='Не удалось добавить событие')
  $('rate').onchange=()=>{
    const n=$('rate').valueAsNumber
    if(!Number.isInteger(n)||n<1||n>1000){$('rate').value=state.settings.rate;return}
    post('settings',{rate:n})
  }
  for(let i=0;i<4;i++){
    $('slots').insertAdjacentHTML('beforeend','<button id="slot'+i+'">P'+(i+1)+'</button><button id="save'+i+'">Сохранить</button>')
    const slot=i+1
    $('slot'+i).onclick=()=>post('preset',{slot})
    $('save'+i).onclick=async()=>{
      if(!confirm('Заменить пресет P'+slot+' текущими настройками персонажа?'))return
      await post('save-preset',{slot})
      $('saved').textContent='P'+slot+' сохранён. Кнопка на Stream Deck обновится автоматически.'
    }
  }
  ids.forEach((id,i)=>{
    $('buttons').insertAdjacentHTML('beforeend','<button id="'+id+'" title="Клавиша '+keys[i]+'"><span class="icon">'+effects[id][2]+'</span>'+effects[id][0]+'</button>')
    $(id).onclick=()=>post('play',{id})
    $('allow').insertAdjacentHTML('beforeend','<label><input type="checkbox" id="allow-'+id+'">'+effects[id][0]+'</label>')
    $('allow-'+id).onchange=()=>post('settings',{allowed:ids.filter(x=>$('allow-'+x).checked)})
  })
  for(const [key,title,min,max,unit] of [['motion','Движение',0,160,'%'],['tempo','Темп',50,180,'%'],['blink','Моргание',1,12,' с'],['gate','Порог шума',0,20,'%'],['gain','Усиление',1,30,'×'],['delay','Пауза на зрителя',5,300,' с']]){
    $(key==='delay'?'delaybox':key==='blink'?'blinkRange':'ranges').insertAdjacentHTML('beforeend','<label>'+title+'<input type="range" id="'+key+'" min="'+min+'" max="'+max+'" data-unit="'+unit+'"><output id="'+key+'Out"></output></label>')
    $(key).oninput=()=>$(key+'Out').value=$(key).value+unit
    $(key).onchange=()=>post('settings',{[key]:Number($(key).value)})
  }
  for(const k of ['model','hat','auto','glance','autoBlink','viewers'])$(k).onchange=()=>post('settings',{[k]:$(k).type==='checkbox'?$(k).checked:$(k).value})
  for(const b of $('gaze').children)b.onclick=()=>post('settings',{gaze:b.dataset.mode})
  $('blinkNow').onclick=()=>post('blink',{})
  $('demo').onclick=()=>post('demo',{on:!state.manual})
  $('stop').onclick=()=>post('stop',{})
  document.onkeydown=e=>{
    if(e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.target.id==='rate')return
    if(e.key==='Escape')$('stop').click()
    else if(!$('eyePanel').hidden&&['KeyQ','KeyA','KeyS','KeyD','KeyF','KeyB'].includes(e.code)){
      e.preventDefault()
      const mode={KeyQ:'auto',KeyA:'left',KeyS:'open',KeyD:'right',KeyF:'closed'}[e.code]
      if(mode)document.querySelector('[data-mode="'+mode+'"]').click()
      else $('blinkNow').click()
    }
    else if(keys.includes(e.key))$(ids[keys.indexOf(e.key)]).click()
  }
  $('copy').onclick=async()=>{
    const url=location.origin+'/?obs'
    try{await navigator.clipboard.writeText(url);$('copy').textContent='Скопировано · 1024 × 1024'}catch{prompt('OBS',url)}
  }
  let bg=0
  $('back').onclick=()=>document.querySelector('.stage').style.background=['','#e6e2da','#00ad62','#080808'][++bg%4]
  let mic,ctx,timer,worker
  function stop(){
    worker?.terminate();mic?.getTracks().forEach(t=>t.stop());ctx?.close()
    mic=ctx=null;$('mic').textContent='Включить микрофон';$('audio').textContent='Микрофон выключен'
    post('voice',{level:0}).catch(()=>{})
  }
  async function start(){
    $('mic').disabled=true
    try{
      ctx=new AudioContext();await ctx.resume()
      const deviceId=$('device').value
      mic=await navigator.mediaDevices.getUserMedia({audio:{deviceId:deviceId?{exact:deviceId}:undefined,autoGainControl:false,echoCancellation:false}})
      const track=mic.getAudioTracks()[0];track.onended=stop
      $('device').replaceChildren()
      for(const d of await navigator.mediaDevices.enumerateDevices())if(d.kind==='audioinput')$('device').add(new Option(d.label,d.deviceId))
      $('device').value=track.getSettings().deviceId;$('device').hidden=false
      const analyser=ctx.createAnalyser();analyser.fftSize=2048
      ctx.createMediaStreamSource(mic).connect(analyser)
      const samples=new Float32Array(analyser.fftSize)
      // Keep sampling while the control tab is behind OBS.
      const url=URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),40)'],{type:'text/javascript'}))
      worker=new Worker(url);URL.revokeObjectURL(url)
      let pending=false
      worker.onmessage=async()=>{
        if(!state||pending||!mic)return
        analyser.getFloatTimeDomainData(samples)
        const rms=Math.sqrt(samples.reduce((sum,v)=>sum+v*v,0)/samples.length)
        const level=Math.min(1,Math.max(0,rms-state.settings.gate/100)*state.settings.gain)
        pending=true
        try{await post('voice',{level})}catch{}finally{pending=false}
      }
      $('audio').textContent='Микрофон активен · передаётся только громкость'
      $('mic').textContent='Отключить микрофон'
    }catch(err){stop();$('audio').textContent='Микрофон недоступен · '+err.message}
    finally{$('mic').disabled=false}
  }
  $('mic').onclick=()=>mic?stop():start()
  $('device').onchange=()=>{stop();start()}
}
if(!overlay)init()
