import {validModel} from './models.mjs'
const base='https://codex.fosta.app/v1'
const enc=new TextEncoder()
const cookieName='xoan_session'
const headers={'cache-control':'private, no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer'}
const json=(body,status=200,extra={})=>Response.json(body,{status,headers:{...headers,...extra}})
const fail=(error,status=400)=>json({error},status)
const keyOk=k=>typeof k==='string' && /^[\w.+:/=~-]{12,512}$/.test(k)
function cookie(req,value,seconds){
  const tls=new URL(req.url).protocol==='https:' || req.headers.get('x-forwarded-proto')==='https'
  return {'set-cookie':cookieName+'='+value+'; Path=/api; Max-Age='+seconds+'; HttpOnly; SameSite=Strict'+(tls?'; Secure':'')}
}
const ttl=12*60*60
async function sessionKey(secret) {
  const raw=await crypto.subtle.digest('SHA-256',enc.encode(secret))
  return crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt'])
}
const scope=req=>enc.encode('xoan-v1/'+(req.headers.get('oai-authenticated-user-id')||'local'))
async function seal(req,value,secret){
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const buf=enc.encode(JSON.stringify([value,Date.now()+ttl*1000]))
  const body=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:scope(req)},await sessionKey(secret),buf)
  return btoa(String.fromCharCode(...iv,...new Uint8Array(body)))
}
async function unseal(req,secret){
  try{
    const s=(req.headers.get('cookie')||'').split(/;\s*/).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1)
    if(!s||!secret||s.length>1200)return ''
    const bytes=Uint8Array.from(atob(s),c=>c.charCodeAt(0))
    const body=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12),additionalData:scope(req)},await sessionKey(secret),bytes.slice(12))
    const [key,time]=JSON.parse(new TextDecoder().decode(body))
    return time>Date.now() && keyOk(key)?key:''
  }catch{return ''}
}
async function limitedJSON(source,limit) {
  if(Number(source.headers.get('content-length'))>limit)throw Error('size')
  const reader=source.body?.getReader()
  if(!reader)throw Error('empty')
  const decoder=new TextDecoder()
  let text='',n=0
  while(true){
    const {done,value}=await reader.read()
    if(done)break
    n+=value.length
    if(n>limit){reader.cancel().catch(()=>{});throw Error('size')}
    text+=decoder.decode(value,{stream:true})
  }
  return JSON.parse(text+decoder.decode())
}
const reason=(s,claude=false)=>({
  400:'Fosta không nhận yêu cầu này. Hãy đổi model hoặc thử giao thức khác trong Cài đặt.',
  401:'Khóa không hợp lệ hoặc đã hết hạn. Hãy kết nối lại Fosta.',
  402:'Số dư hoặc gói của khóa chưa đủ để dùng mô hình này.',
  403:claude?'Khóa chưa có quyền dùng Claude. Fosta yêu cầu tài khoản đã nạp tiền.':'Fosta chưa cho phép khóa này thực hiện yêu cầu.',
  404:'Fosta chưa hỗ trợ mô hình hoặc đường dẫn này. Hãy đổi mô hình hoặc giao thức.',
  408:'Đã hết thời gian chờ Fosta. Hãy thử lại.',
  413:'Nội dung quá dài. Hãy chia nhỏ câu hỏi hoặc tệp.',
  422:'Yêu cầu chưa tương thích với model này. Hãy thử giao thức khác trong Cài đặt.',
  429:'Đã chạm hạn mức Fosta. Kiểm tra số dư hoặc thử lại sau.',
  503:'Mô hình đang bận. Hãy thử lại hoặc chọn mô hình khác.'
}[s]||'Fosta tạm thời không phản hồi. Hãy thử lại sau.')
function requestUpstream(path,key,signal,payload){
  return fetch(base+path,{method:payload?'POST':'GET',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json',Accept:payload?'text/event-stream, application/json':'application/json',...(payload?{'Accept-Encoding':'identity'}:{})},body:payload?JSON.stringify(payload):undefined,redirect:'error',signal})
}
async function list(key){
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),8500)
  try{
    const r=await requestUpstream('/models',key,ctrl.signal)
    if(!r.ok){await r.body?.cancel();return {status:r.status,ids:[]}}
    const j=await limitedJSON(r,512000)
    const raw=Array.isArray(j)?j:j.data||j.models||[]
    const ids=[...new Set(raw.map(x=>typeof x==='string'?x:x?.id).filter(validModel))].slice(0,250)
    return {status:200,ids}
  }catch{return {status:0,ids:[]}}
  finally{clearTimeout(timer)}
}
function messages(data){
  if(!Array.isArray(data)||!data.length||data.length>40)return
  let total=0
  const clean=[]
  for(const m of data){
    if(!m||!['user','assistant'].includes(m.role)||typeof m.content!=='string'||!m.content.trim()||m.content.length>48000)return
    total+=m.content.length
    if(total>96000)return
    clean.push({role:m.role,content:m.content})
  }
  if(clean[clean.length-1].role!=='user')return
  return clean
}
function content(c){
  if(typeof c==='string')return c
  if(Array.isArray(c))return c.map(x=>x?.text||x?.refusal||'').join('')
  return ''
}
function complete(j){
  return content(j?.choices?.[0]?.message?.content)||content(j?.output_text)||j?.output?.map(m=>content(m.content)).join('')||content(j?.content)||''
}
export async function* decodeStream(up){
  if((up.headers.get('content-type')||'').includes('application/json')){
    const data=await limitedJSON(up,3000000)
    const t=complete(data)
    if(t)yield t
    else throw Error('empty')
    return
  }
  const decoder=new TextDecoder(), reader=up.body.getReader()
  let rest='',sent=false,ended=false
  try{
    for(;;){
      const {done,value}=await reader.read()
      rest+=done?decoder.decode()+'\n':decoder.decode(value,{stream:true})
      if(rest.length>3500000)throw Error('size')
      const lines=rest.split('\n')
      rest=lines.pop()||''
      for(let line of lines){
        line=line.trim()
        if(!line||line.startsWith(':')||/^(event|id|retry):/.test(line))continue
        if(line.startsWith('data:'))line=line.slice(5).trim()
        if(line==='[DONE]'){ended=true;break}
        if(!line.startsWith('{'))continue
        let v
        try{v=JSON.parse(line)}catch{throw Error('format')}
        if(v.error||v.type==='error'||v.type==='response.failed'||v.type==='response.incomplete')throw Error('upstream')
        const part=v.choices?.[0]
        let t=content(part?.delta?.content)||content(part?.delta?.refusal)
        if(v.type==='response.output_text.delta'||v.type==='response.refusal.delta')t=content(v.delta)
        if(!sent&&v.type==='response.output_text.done')t=content(v.text)
        if(v.type==='content_block_delta'&&v.delta?.type==='text_delta')t=content(v.delta.text)
        if(!sent&&!t)t=complete(v.response||v)
        if(t){sent=true;yield t}
        if(v.type==='response.completed'||v.type==='message_stop'||part?.finish_reason||part?.message||v.status==='completed')ended=true
      }
      if(ended||done)break
    }
    if(!sent)throw Error('empty')
    if(!ended)throw Error('cut')
  }finally{reader.cancel().catch(()=>{})}
}
const fastEffort = new Map([
  ['gpt-6.2-sol','low'], ['gpt-6.2-astra','low'], ['gpt-6.3-astra','low'], ['gpt-6-luna','none']
])
// Retry without the optional hint only if validation specifically rejected it.
async function rejectedEffort(response){
  try{
    const body=await limitedJSON(response,16384)
    const error=body?.error||body
    const detail=[error.param,error.code,error.message,typeof error==='string'?error:''].join(' ')
    return /\breasoning(?:_effort|\.effort)?\b/i.test(detail)&&/unsupported|not supported|unknown|unrecognized|not allowed|invalid.value|does not support|extra_forbidden/i.test(detail)
  }catch{return false}
}
async function chat(req,p,key,probe){
  const input=probe?[{role:'user',content:'Reply with just OK.'}]:messages(p.messages)
  if(!input||!validModel(p.model))return fail('Kiểm tra tên mô hình và độ dài nội dung.')
  const instruction=({fast:'Đi thẳng vào câu trả lời, bỏ lời mở đầu. Giữ đầy đủ nội dung, mã nguồn và chi tiết mà người dùng yêu cầu.',brief:'Trả lời ngắn gọn, ưu tiên kết quả trực tiếp.',detail:'Giải thích rõ từng bước và đưa ví dụ khi phù hợp.'})[p.style]
  let effort=p.style==='fast'?fastEffort.get(p.model):undefined
  const sse=req.headers.get('accept')?.includes('text/event-stream')
  const ctrl=new AbortController()
  const stop=()=>ctrl.abort()
  req.signal?.addEventListener('abort',stop,{once:true})
  const timer=setTimeout(stop,120000)
  const release=()=>{clearTimeout(timer);req.signal?.removeEventListener('abort',stop)}
  const proto=['chat','responses'].includes(p.protocol)?p.protocol:'auto'
  let mode=proto==='auto'?(p.preferChat===true?'chat':'responses'):proto
  const call=()=>mode==='responses'?requestUpstream('/responses',key,ctrl.signal,{
    model:p.model,input,stream:true,store:false,...(effort?{reasoning:{effort}}:{}),...(typeof instruction==='string'?{instructions:instruction}:{}),...(probe?{max_output_tokens:64}:{})
  }):requestUpstream('/chat/completions',key,ctrl.signal,{
    model:p.model,messages:typeof instruction==='string'?[{role:'system',content:instruction},...input]:input,stream:true,...(effort?{reasoning_effort:effort}:{}),...(probe?{max_tokens:64}:{})
  })
  let up
  try{
    up=await call()
    if(proto==='auto'&&[404,405,501].includes(up.status)){
      await up.body?.cancel();mode=mode==='responses'?'chat':'responses';up=await call()
    }
    if(effort&&[400,422].includes(up.status)&&await rejectedEffort(up)){
      effort=undefined
      up=await call()
    }
  }catch{release();return fail(reason(ctrl.signal.aborted?408:502),502)}
  if(!up.ok||!up.body){
    release();if(!up.bodyUsed)await up.body?.cancel()
    return fail(reason(up.status,/claude/i.test(p.model)),up.status>=400?up.status:502)
  }
  const stream=new ReadableStream({
    async start(c){
      const emit=o=>c.enqueue(enc.encode((sse?'data: ':'')+JSON.stringify(o)+(sse?'\n\n':'\n')))
      const keepAlive=sse?setInterval(()=>{try{c.enqueue(enc.encode(': keep-alive\n\n'))}catch{clearInterval(keepAlive)}},12000):null
      let n=0
      try{
        emit({protocol:mode})
        for await(const delta of decodeStream(up)){
          n+=delta.length
          if(n>140000)throw Error('long')
          if(!probe)emit({delta})
        }
        emit({done:true})
      }catch(e){
        try{emit({error:ctrl.signal.aborted?reason(408):e.message==='empty'?'Fosta chưa trả về văn bản. Hãy thử đổi mô hình hoặc giao thức.':'Phản hồi bị gián đoạn. Hãy thử lại.'})}catch{}
      }finally{clearInterval(keepAlive);release();try{c.close()}catch{}}
    },
    cancel(){stop();release()}
  })
  return new Response(stream,{headers:{...headers,'cache-control':'private, no-store, no-transform','content-type':sse?'text/event-stream; charset=utf-8':'application/x-ndjson; charset=utf-8','x-accel-buffering':'no'}})
}
export async function handle(req,env){
  if(req.method!=='POST'||req.headers.get('x-xoan-client')!=='chat'||req.headers.get('sec-fetch-site')==='cross-site'||req.headers.get('content-type')?.split(';')[0]!=='application/json')return fail('Yêu cầu không hợp lệ.',403)
  let p
  try{p=await limitedJSON(req,400000)}catch{return fail('Nội dung quá dài hoặc sai định dạng.',413)}
  if(!p||typeof p!=='object')return fail('Thiếu dữ liệu.')
  const secret=env.XOAN_SESSION_SECRET, server=env.FOSTA_API_KEY
  if(p.action==='disconnect')return json({ok:true},200,cookie(req,'',0))
  if(p.action==='connect'){
    if(!secret||secret.length<32)return fail('Máy chủ chưa có cấu hình bảo vệ phiên.',503)
    const key=typeof p.key==='string'?p.key.trim():''
    if(!keyOk(key))return fail('Hãy nhập đúng khóa API Fosta.')
    const found=await list(key)
    if(found.status===401)return fail(reason(401),401)
    return json({connected:true,models:found.ids,source:'session',listed:!!found.ids.length},200,cookie(req,await seal(req,key,secret),ttl))
  }
  const personal=await unseal(req,secret)
  const key=personal||server
  if(!keyOk(key))return p.action==='session'?json({connected:false,models:[]}):fail('Hãy kết nối khóa Fosta trước khi gửi.',401)
  // A valid local session can send immediately. The client syncs the catalog separately.
  if(p.action==='session'&&p.quick===true)return json({connected:true,models:[],source:personal?'session':'server',deferred:true})
  if(p.action==='session'||p.action==='refresh'){
    const result=await list(key)
    if(result.status===401)return fail(reason(401),401)
    return json({connected:true,models:result.ids,source:personal?'session':'server',listed:!!result.ids.length})
  }
  if(p.action==='chat'||p.action==='test')return chat(req,p,key,p.action==='test')
  return fail('Thao tác không được hỗ trợ.')
}
