import {isCouncilModel} from './roster.mjs'
import {validModel} from './models.mjs'
import {getProvider,providers,pinned,freeChats,pathFor,secretLike,publicCatalogs} from './providers.mjs'
const enc=new TextEncoder()
const cookieName=id=>id==='fosta'?'xoan_session':'xoan_key_'+id
const headers={'cache-control':'private, no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer'}
const json=(body,status=200,extra={})=>Response.json(body,{status,headers:{...headers,...extra}})
const fail=(error,status=400)=>json({error},status)
const keyOk=k=>typeof k==='string' && /^[\w.+:/=~-]{12,512}$/.test(k)
function cookie(req,id,value,seconds){
  const tls=new URL(req.url).protocol==='https:' || req.headers.get('x-forwarded-proto')==='https'
  return {'set-cookie':cookieName(id)+'='+value+'; Path=/api; Max-Age='+seconds+'; HttpOnly; SameSite=Strict'+(tls?'; Secure':'')}
}
const ttl=30*86400
async function sessionKey(secret) {
  const raw=await crypto.subtle.digest('SHA-256',enc.encode(secret))
  return crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt'])
}
// Include the selected provider in authenticated data. Keep the existing Fosta scope.
const scope=(req,id)=>enc.encode((id==='fosta'?'xoan-v1/':'xoan-v2/'+id+'/')+(req.headers.get('oai-authenticated-user-id')||'local'))
const validAccount=(id,value)=>id==='cloudflare'?/^[a-f0-9]{32}$/i.test(value):value===''
function wrongKey(id,key){
 const kind=[['anthropic',/^sk-ant-/],['openrouter',/^sk-or-/],['gemini',/^AIza/],['groq',/^gsk_/],['huggingface',/^hf_/],['nvidia',/^nvapi-/],['grok',/^xai-/],['perplexity',/^pplx-/],['cerebras',/^csk-/],['vercel',/^vercel_ai_gateway_/]].find(([,re])=>re.test(key))
 return (kind&&kind[0]!==id)||/^(?:gh[pousr]_|github_pat_|xox[baprs]-|AKIA)/.test(key)
}
function serverKey(env,id){
  const key=env[id.toUpperCase()+'_API_KEY']
  const account=id==='cloudflare'?env.CLOUDFLARE_ACCOUNT_ID:''
  if(!keyOk(key)||wrongKey(id,key)||!validAccount(id,account))return null
  return {key,account}
}
async function seal(req,id,value,secret,account,lifetime=ttl){
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const buf=enc.encode(JSON.stringify([value,Date.now()+lifetime*1000,account]))
  const body=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:scope(req,id)},await sessionKey(secret),buf)
  return btoa(String.fromCharCode(...iv,...new Uint8Array(body)))
}
export async function openRouterSession(key,secret){
  if(!keyOk(key)||!key.startsWith('sk-or-')||!secret||secret.length<32)throw Error('oauth')
  const req=new Request('https://xoan-ai.onrender.com/api/xoan')
  const lifetime=30*86400
  return cookie(req,'openrouter',await seal(req,'openrouter',key,secret,'',lifetime),lifetime)['set-cookie']
}
async function unseal(req,id,secret){
  try{
    const s=(req.headers.get('cookie')||'').split(/;\s*/).find(x=>x.startsWith(cookieName(id)+'='))?.slice(cookieName(id).length+1)
    if(!s||!secret||s.length>1200)return ''
    const bytes=Uint8Array.from(atob(s),c=>c.charCodeAt(0))
    const body=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12),additionalData:scope(req,id)},await sessionKey(secret),bytes.slice(12))
    const [key,time,account=""]=JSON.parse(new TextDecoder().decode(body))
    return time>Date.now() && keyOk(key) && validAccount(id,account)?{key,account}:null
  }catch{return ''}
}
export async function limitedJSON(source,limit) {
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
function reason(provider,status){
 const name=provider.name
 if(freeChats.includes(provider)){
   if(status===429)return name+' đã chạm giới hạn miễn phí dùng chung. Hãy chờ một lúc rồi thử lại.'
   if(status===408)return name+' chưa trả lời kịp. Thử gửi câu ngắn hơn hoặc chọn mô hình miễn phí khác.'
   if(status===413)return 'Nội dung quá dài. Thử chia nhỏ câu hỏi.'
   return name+' chưa trả lời được. Hãy thử dịch vụ dự phòng.'
 }
 return ({
  400:name+' không nhận yêu cầu. Kiểm tra ID mô hình và nội dung.',
  401:'Khóa '+name+' không hợp lệ hoặc đã hết hạn. Hãy kết nối lại.',
  402:'Số dư hoặc gói của khóa chưa đủ để dùng mô hình này.',
  403:name+' từ chối quyền truy cập. Kiểm tra gói, quyền của khóa và khu vực.',
  404:'Không tìm thấy mô hình hoặc API trên '+name+'. Hãy đồng bộ và chọn lại.',
  408:'Đã hết thời gian chờ '+name+'. Hãy thử lại.',
  413:'Nội dung quá dài. Hãy chia nhỏ câu hỏi hoặc tệp.',
  422:'Yêu cầu chưa tương thích với mô hình. Thử chọn mô hình khác.',
  429:'Đã chạm hạn mức '+name+'. Kiểm tra hạn mức hoặc thử lại sau.',
  503:'Mô hình đang bận. Hãy thử lại sau.'
 })[status]||name+' tạm thời không phản hồi. Hãy thử lại sau.'
}
function requestUpstream(provider,auth,path,signal,payload){
 const base=provider.base.replace('{account}',auth?.account||'')
 const url=provider.id==='pollinations'&&path==='/text/models'?'https://gen.pollinations.ai/text/models':base+path
 const headers={'Content-Type':'application/json',Accept:payload?'text/event-stream, application/json, application/x-ndjson':'application/json'}
 if(auth){
   if(provider.id==='anthropic'){
     headers['x-api-key']=auth.key
     headers['anthropic-version']='2026-10-21'
   }else headers.Authorization='Bearer '+auth.key
 }
 if(payload)headers['Accept-Encoding']='identity'
 return fetch(url,{method:payload?'POST':'GET',headers,body:payload?JSON.stringify(payload):undefined,redirect:'error',signal})
}
const publicCache=new Map()
async function list(provider,auth){
 const path=auth?provider.list:publicCatalogs.get(provider.id)
 if(!path)return {status:0,ids:[]}
 const cached=publicCache.get(provider.id)
 if(!auth&&cached?.until>Date.now())return cached.result
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),auth?5000:10000)
 try{
   const r=await requestUpstream(provider,auth,path,ctrl.signal)
   if(!r.ok){await r.body?.cancel();return {status:r.status,ids:[]}}
   const j=await limitedJSON(r,8000000)
   const raw=Array.isArray(j)?j:j.data||j.models||[]
   const ids=[...new Set(raw.filter(x=>{
     const output=x?.architecture?.output_modalities
     if(Array.isArray(output)&&!output.includes('text'))return false
     if(x?.type&&['image','embedding','audio','video','speech','rerank'].includes(x.type))return false
     return true
   }).map(x=>typeof x==='string'?x:x?.id||x?.name||x?.model)
     .map(id=>provider.id==='gemini'?id?.replace(/^models\//,''):id)
     .filter(id=>validModel(id)&&!secretLike(id)&&!id.includes(auth?.key||' ')&&!/(?:embed(?:ding)?|moderation|text-to-|speech-to-|rerank|tts-|whisper-|image-gen|video-gen|:batch$)/i.test(id)))].slice(0,1500)
   const result={status:200,ids}
   if(!auth&&ids.length)publicCache.set(provider.id,{until:Date.now()+900000,result})
   return result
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
  return content(j?.message?.content)||content(j?.choices?.[0]?.message?.content)||content(j?.output_text)||j?.output?.map(m=>content(m.content)).join('')||content(j?.content)||''
}
export async function* decodeStream(up,modelSeen){
  if((up.headers.get('content-type')||'').includes('application/json')){
    const data=await limitedJSON(up,3000000)
    modelSeen?.(data.model)
    const t=complete(data)
    if(data.error||data.type==='error')throw Error('upstream')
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
        modelSeen?.(v.model)
        const part=v.choices?.[0]
        let t=content(v.message?.content)||content(part?.delta?.content)||content(part?.delta?.refusal)
        if(v.type==='response.output_text.delta'||v.type==='response.refusal.delta')t=content(v.delta)
        if(!sent&&v.type==='response.output_text.done')t=content(v.text)
        if(v.type==='content_block_delta'&&v.delta?.type==='text_delta')t=content(v.delta.text)
        if(!sent&&!t)t=complete(v.response||v)
        if(t){sent=true;yield t}
        if(v.done===true||v.type==='response.completed'||v.type==='message_stop'||part?.finish_reason||part?.message||v.status==='completed')ended=true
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
async function chat(req,p,provider,auth,probe,system,agent,council){
  if(pinned(provider.id)&&!provider.models.includes(p.model))return fail('ID mô hình không được phép trên '+provider.name+'.')
  if(freeChats.includes(provider)&&(!(council&&provider.id==='kilo'?isCouncilModel(p.model):provider.models.includes(p.model))||auth))return fail('Chỉ hỗ trợ mô hình miễn phí có trong danh sách.')
  if(!freeChats.includes(provider)&&!auth)return fail('Thiếu kết nối.',401)
  if(req.signal?.aborted)return fail('Yêu cầu đã dừng.',408)
  const input=probe?[{role:'user',content:'Reply with just OK.'}]:messages(p.messages)
  if(!input||!validModel(p.model)||secretLike(p.model)||(auth&&p.model.includes(auth.key)))return fail('Kiểm tra tên mô hình và độ dài nội dung.')
  if(input.some(m=>(auth&&m.content.includes(auth.key))||secretLike(m.content)))return fail('Hãy bỏ khóa bí mật khỏi câu hỏi và tệp đính kèm.')
  const instruction=system||({fast:'Đi thẳng vào câu trả lời, bỏ lời mở đầu. Giữ đầy đủ nội dung, mã nguồn và chi tiết mà người dùng yêu cầu.',brief:'Trả lời ngắn gọn, ưu tiên kết quả trực tiếp.',detail:'Giải thích rõ từng bước và đưa ví dụ khi phù hợp.'})[p.style]
  let effort
  if(p.style==='fast'){
    if(provider.id==='openai'||provider.id==='fosta')effort=fastEffort.get(p.model)
    if(provider.id==='gemini'&&['gemini-4-neon','gemini-4-hydrogen','gemini-helium'].includes(p.model))effort=p.model==='gemini-helium'?'minimal':'low'
  }
  const sse=req.headers.get('accept')?.includes('text/event-stream')
  const ctrl=new AbortController()
  const stop=()=>ctrl.abort()
  req.signal?.addEventListener('abort',stop,{once:true})
  const timer=setTimeout(stop,freeChats.includes(provider)?60000:120000)
  const release=()=>{clearTimeout(timer);req.signal?.removeEventListener('abort',stop)}
  // Only Fosta supports legacy manual protocol switching. No cross-provider retries.
  const proto=provider.mode==='auto'?(['chat','responses'].includes(p.protocol)?p.protocol:'auto'):provider.mode
  let mode=proto==='auto'?(p.preferChat===true?'chat':'responses'):proto
  const call=()=>{
    const prompt=typeof instruction==='string'?instruction:''
    const head={model:p.model,stream:true}
    let body
    if(mode==='messages'){
      body={...head,messages:input,max_tokens:probe?128:8192,...(prompt?{system:prompt}:{})}
    }else if(mode==='responses'){
      body={...head,input,...(provider.id==='perplexity'?{}:{store:false}),...(effort?{reasoning:{effort}}:{}),...(prompt?{instructions:prompt}:{}),...(probe?{max_output_tokens:128}:{})}
    }else{
      const messages=prompt?[{role:'system',content:prompt},...input]:input
      body={...head,messages}
      if(mode==='ollama'){
        if(probe)body.options={num_predict:128}
      }else{
        if(effort)body.reasoning_effort=effort
        if(probe)body.max_tokens=128
        if(freeChats.includes(provider))body.max_tokens=probe?256:provider.id==='horde'?512:4096
        if(provider.id==='deepseek'&&p.style==='fast'&&p.model==='deepseek-flash')body.thinking={type:'disabled'}
      }
    }
    if(council){
      body.max_tokens=agent==='writer'?4096:agent==='checker'?2400:1650
    }else if(agent&&mode==='chat'&&['kilo','sakarouter','vireonix'].includes(provider.id)){
      body.max_tokens=agent==='writer'?4096:agent==='checker'?1400:1024
    }
    return requestUpstream(provider,auth,pathFor(mode),ctrl.signal,body)
  }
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
  }catch{release();return fail(reason(provider,ctrl.signal.aborted?408:502),502)}
  if(!up.ok||!up.body){
    // A shared quota or a Retry-After directive always stops the run. Only an
    // explicit upstream model error may be reassigned to another free model.
    if(council&&up.status===429&&!up.headers.has('retry-after')&&up.headers.get('x-should-retry')!=='false'){
      try{
        const data=await limitedJSON(up,16000)
        const err=data?.error
        if(!data?.error_type&&!err?.error_type&&!data?.account_quota&&!err?.account_quota&&Number(err?.code)===429&&/provider returned error|upstream provider/i.test(String(err.message))){
          release()
          return fail('Mô hình này đang bận.',503)
        }
      }catch{}
    }
    release();if(!up.bodyUsed)await up.body?.cancel()
    return fail(reason(provider,up.status),up.status>=400?up.status:502)
  }
  const stream=new ReadableStream({
    async start(c){
      const emit=o=>c.enqueue(enc.encode((sse?'data: ':'')+JSON.stringify(o)+(sse?'\n\n':'\n')))
      const keepAlive=sse?setInterval(()=>{try{c.enqueue(enc.encode(': keep-alive\n\n'))}catch{clearInterval(keepAlive)}},12000):null
      let n=0
      try{
        emit({protocol:mode})
        let seen=false
        const onModel=council?(id)=>{
          if(!seen&&validModel(id)&&!secretLike(id)){seen=true;emit({served:id})}
        }:undefined
        for await(const delta of decodeStream(up,onModel)){
          n+=delta.length
          if(n>140000)throw Error('long')
          if(!probe)emit({delta})
        }
        emit({done:true})
      }catch(e){
        try{emit({error:ctrl.signal.aborted?reason(provider,408):e.message==='empty'?provider.name+' chưa trả về văn bản. Thử chọn mô hình khác.':'Phản hồi bị gián đoạn. Hãy thử lại.'})}catch{}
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
  const id=p.provider===undefined?'fosta':p.provider
  const provider=getProvider(id)
  if(!provider)return fail('Nhà cung cấp không hợp lệ.')
  if(p.style==='council'&&(provider.id!=='kilo'||p.model!=='kilo-auto/free'||p.action!=='chat'||p.key!=null||p.account))return fail('Hội đồng chỉ nhận yêu cầu công khai qua Kilo miễn phí.')
  const secret=env.XOAN_SESSION_SECRET
  if(p.action==='connections'){
    const server=providers.filter(x=>serverKey(env,x.id)).map(x=>x.id)
    const active=(await Promise.all(providers.map(async x=>server.includes(x.id)||(await unseal(req,x.id,secret))?x.id:null))).filter(Boolean)
    const preferred=server.includes(env.XOAN_DEFAULT_PROVIDER)?env.XOAN_DEFAULT_PROVIDER:server[0]||active[0]
    return json({active,server,preferred,owner:!!env.owner,login:!!env.login})
  }
  if(freeChats.includes(provider)){
    if(['session','refresh'].includes(p.action))return json({connected:true,source:'free',models:provider.models})
    if(!['chat','test'].includes(p.action))return fail('Chế độ miễn phí không nhận khóa hoặc thông tin tài khoản.')
    if(p.key!=null||p.account||!provider.models.includes(p.model))return fail('Chỉ dùng mô hình miễn phí có sẵn.')
    return respond(req,p,provider,null,env.team)
  }
  if(pinned(id)&&['chat','test'].includes(p.action)&&!provider.models.includes(p.model))return fail('ID mô hình không được phép trên '+provider.name+'.')
  if(p.action==='discover'){
    if(!publicCatalogs.has(id))return fail('Nhà cung cấp này cần khóa để xem mô hình.')
    const result=await list(provider,null)
    if(!result.ids.length)return fail('Chưa cập nhật được. Vẫn có thể chọn trong danh mục đã lưu.',502)
    return json({models:result.ids})
  }
  if(p.action==='disconnect')return json({ok:true},200,cookie(req,id,'',0))
  const stored=serverKey(env,id)
  if(p.action==='connect'){
    if(env.owner&&typeof p.key==='string'&&providers.some(q=>q!==provider&&env[q.id.toUpperCase()+'_API_KEY']===p.key.trim()))return fail('Hãy kiểm tra lại khóa và nhà cung cấp.')
    if(stored)return fail('Nhà cung cấp này đã dùng khóa trên máy chủ.',409)
    if(!secret||secret.length<32)return fail('Máy chủ chưa có cấu hình bảo vệ phiên.',503)
    const key=typeof p.key==='string'?p.key.trim():''
    const account=typeof p.account==='string'?p.account.trim():''
    if(!validAccount(id,account))return fail('Kiểm tra Account ID của Cloudflare, gồm 32 ký tự hệ 16.')
    if(!keyOk(key)||wrongKey(id,key))return fail('Kiểm tra lại khóa. Chỉ nhập khóa do '+provider.name+' cấp.')
    const found=await list(provider,{key,account})
    if(found.status===401)return fail(reason(provider,401),401)
    return json({connected:true,models:found.ids,source:'session',listed:!!found.ids.length},200,cookie(req,id,await seal(req,id,key,secret,account),ttl))
  }
  const personal=stored?null:await unseal(req,id,secret)
  const auth=stored||personal
  if(!auth)return p.action==='session'?json({connected:false,models:[]}):fail('Hãy kết nối khóa '+provider.name+' trước khi gửi.',401)
  const source=personal?'session':'server'
  if(pinned(id)&&['session','refresh'].includes(p.action))return json({connected:true,source,models:provider.models})
  if(p.action==='session'&&p.quick===true)return json({connected:true,source,models:[],deferred:true})
  if(p.action==='session'||p.action==='refresh'){
    const result=await list(provider,auth)
    if(result.status===401)return fail(reason(provider,401),401)
    return json({connected:true,models:result.ids,source,listed:!!result.ids.length})
  }
  return respond(req,p,provider,auth,env.team)
}
async function respond(req,p,provider,auth,team){
  if(p.action==='chat'&&['team','council'].includes(p.style)){
    const input=messages(p.messages)
    if(!input||!validModel(p.model)||secretLike(p.model)||input.some(m=>secretLike(m.content)||(auth&&m.content.includes(auth.key))))return fail('Kiểm tra nội dung và mô hình. Hãy bỏ khóa bí mật trước khi gửi.')
    if(JSON.stringify(input).length>24000)return fail('Nhóm nhận tối đa 24.000 ký tự. Hãy rút gọn hoặc dùng chế độ Nhanh.',413)
    const {teamResponse}=await import('./team.mjs')
    return teamResponse(req,{...p,messages:input},(internal,items,instruction,agent,model)=>chat(internal,{...p,model:model||p.model,style:'fast',messages:items},provider,auth,false,instruction,agent,p.style==='council'),team)
  }
  if(p.action==='chat'&&p.style==='review'){
    if(!messages(p.messages)||!validModel(p.model))return fail('Kiểm tra mô hình và nội dung.')
    const {review}=await import('./review.mjs')
    return review(req,p,(internal,items,instruction)=>chat(internal,{...p,style:'normal',messages:items},provider,auth,false,instruction))
  }
  if(p.action==='chat'||p.action==='test')return chat(req,p,provider,auth,p.action==='test')
  return fail('Thao tác không được hỗ trợ.')
}
