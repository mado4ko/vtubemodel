const panel=document.getElementById('buttons')
const message=document.getElementById('message')
const duration=document.getElementById('duration')
duration.onchange=()=>{message.textContent='';render()}
let statusData, sending=false, generation=0

for(const [id,[title,,icon]] of Object.entries(effects)){
  const button=document.createElement('button')
  const symbol=document.createElement('span')
  symbol.className='icon'
  symbol.textContent=icon
  button.append(symbol,title,document.createElement('small'))
  button.value=id
  button.disabled=true
  button.onclick=()=>send(id)
  panel.append(button)
}

function render(){
  const s=statusData
  if(s&&duration.dataset.tariff!==JSON.stringify(s.pricing)){
    const previous=duration.value
    duration.replaceChildren(...s.pricing.seconds.map(n=>new Option(n+' с · '+n*s.pricing.rate+' монет',n)))
    if(s.pricing.seconds.includes(+previous))duration.value=previous
    duration.dataset.tariff=JSON.stringify(s.pricing)
  }
  duration.disabled=sending||!s
  const reason=!s?'Нет связи со студией':!s.enabled?'Стример отключил реакции':
    !s.allowed.length?'Нет доступных реакций':sending?'Отправка…':
    s.wait>0?'Следующая реакция через '+Math.ceil(s.wait/1000)+' с':
    s.queued>=4?'Очередь заполнена':'Можно отправить реакцию'
  document.getElementById('status').textContent=reason
  document.getElementById('info').textContent=s?.enabled?
    (s.playing?'Сейчас играет «'+(effects[s.playing]||alerts[s.playing])[0]+'» · ':'')+
    'В очереди '+s.queued+'/4 · Пауза '+s.delay+' с':''
  for(const button of panel.children){
    button.lastElementChild.textContent=s?duration.value*s.pricing.rate+' мон.':''
    button.hidden=!!s&&!s.allowed.includes(button.value)
    button.disabled=!s?.enabled||sending||s.wait>0||s.queued>=4
    button.classList.toggle('on',s?.playing===button.value)
  }
}

async function refresh(){
  const version=++generation
  try{
    const result=await fetch('/api/viewer/status',{signal:AbortSignal.timeout(3000)})
    if(!result.ok)throw Error()
    const data=await result.json()
    if(version!==generation)return
    statusData=data
  }catch{
    if(version!==generation)return
    statusData=null
  }
  render()
}

async function send(animation){
  if(sending||!statusData)return
  const seconds=Number(duration.value),price=seconds*statusData.pricing.rate
  sending=true
  message.textContent=''
  render()
  try{
    const result=await fetch('/api/viewer/animation',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({animation,seconds,price}),signal:AbortSignal.timeout(4000)
    })
    message.textContent=result.ok?'«'+effects[animation][0]+'» · '+seconds+' с · '+price+' монет · в очереди':
      (await result.text())||'Не удалось отправить реакцию'
  }catch{message.textContent='Студия не подтвердила отправку'}
  finally{await refresh();sending=false;render()}
}

async function poll(){
  if(!sending)await refresh()
  setTimeout(poll,750)
}
poll()
