import {createHmac} from 'node:crypto'
import {decodeStream,visible} from './wire.mjs'
export {decodeStream} from './wire.mjs'
import {diagnostic,inspectError,providerIssue,retryDelay} from './diagnostics.mjs'
import {isCouncilModel} from './roster.mjs'
import {validModel} from './models.mjs'
import {getProvider,providers,pinned,freeChats,pathFor,secretLike,publicCatalogs} from './providers.mjs'
const enc=new TextEncoder()
const cookieName=id=>id==='fosta'?'xoan_session':'xoan_key_'+id
const headers={'cache-control':'private, no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer'}
const json=(body,status=200,extra={})=>Response.json(body,{status,headers:{...headers,...extra}})
const fail=(error,status=400,code='WEB_'+status)=>json({error,status,origin:'web',code},status)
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
 const kind=[['hms',/^hms-/],['anthropic',/^sk-ant-/],['openrouter',/^sk-or-/],['gemini',/^AIza/],['groq',/^gsk_/],['huggingface',/^hf_/],['nvidia',/^nvapi-/],['grok',/^xai-/],['perplexity',/^pplx-/],['cerebras',/^csk-/],['vercel',/^vercel_ai_gateway_/]].find(([,re])=>re.test(key))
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
export async function connection(req,env,id){
  const server=serverKey(env,id)
  return {auth:server||await unseal(req,id,env.XOAN_SESSION_SECRET),source:server?'server':'session'}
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
   if(status===429)return name+' đã chạm giới hạn miễn phí dùng chung. Bạn có thể chờ hoặc đổi dịch vụ.'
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
// Preferences are bounded, ephemeral and bound to both the browser and credential.
// A new connection replaces the bucket, so a late response cannot repopulate it.
const preferences=new Map()
function rememberedRoute(env,auth,model){
  if(!env.viewer||!env.XOAN_SESSION_SECRET||!validModel(model)||secretLike(model)||model.includes(auth.key))return
  const fingerprint=createHmac('sha256',env.XOAN_SESSION_SECRET).update('fosta-route|'+env.viewer+'|'+auth.key).digest('hex')
  let bucket=preferences.get(env.viewer)
  if(!bucket||bucket.fingerprint!==fingerprint){
    if(preferences.size>=2000)preferences.delete(preferences.keys().next().value)
    bucket={fingerprint,routes:new Map()}
    preferences.set(env.viewer,bucket)
  }
  const entry=bucket.routes.get(model)
  return {
    mode:entry?.expires>Date.now()?entry.mode:'responses',
    save(mode){
      if(bucket.routes.size>=64)bucket.routes.delete(bucket.routes.keys().next().value)
      bucket.routes.set(model,{mode,expires:Date.now()+600000})
    }
  }
}
const fastEffort = new Map([
  ['gpt-6.2-sol','low'], ['gpt-6.2-astra','low'], ['gpt-6.3-astra','low'], ['gpt-6-luna','none']
])
const assistant='Bạn là XOAN AI, trợ lý của Phương Xoăn. Dùng ngôn ngữ người dùng đang nói. Với tiếng Việt, hiểu cả câu viết tắt như “b”, “kh”, “dc”, “trl” theo ngữ cảnh. Chào ngắn khi được chào. Trả lời ý chính trước. Khi được hỏi tiếp, sử dụng đúng nội dung vừa trao đổi. Nếu người dùng hỏi vì sao, giải thích có căn cứ. Nếu người dùng yêu cầu thực hiện, sử dụng công cụ được cấp và báo đúng kết quả. Chỉ hỏi một câu ngắn khi thiếu thông tin thật sự làm thay đổi quyết định. Với mã nguồn, đưa phần sửa, cách chạy và cách kiểm tra khi phù hợp. Nói rõ điều đã thử, điều còn suy đoán và điều chưa thể xác minh. Không tự nhận đã xem web, chạy code, tạo tệp, đẩy Git hoặc thay đổi tài khoản nếu không có kết quả thực tế. Tôn trọng định dạng và mức chi tiết được yêu cầu.'
async function chat(req,p,provider,auth,probe,system,agent,council,diag=diagnostic(),source,route){
  if(pinned(provider.id)&&!provider.models.includes(p.model))return fail('ID mô hình không được phép trên '+provider.name+'.')
  if(freeChats.includes(provider)&&(!(council&&provider.id==='kilo'?isCouncilModel(p.model):provider.models.includes(p.model))||auth))return fail('Chỉ hỗ trợ mô hình miễn phí có trong danh sách.')
  if(!freeChats.includes(provider)&&!auth)return fail('Thiếu kết nối.',401)
  if(req.signal?.aborted)return fail('Yêu cầu đã dừng.',408)
  const input=probe?[{role:'user',content:'Reply with just OK.'}]:messages(p.messages)
  if(!input||!validModel(p.model)||secretLike(p.model)||(auth&&p.model.includes(auth.key)))return fail('Kiểm tra tên mô hình và độ dài nội dung.')
  if((auth&&p.preferences?.includes(auth.key))||input.some(m=>(auth&&m.content.includes(auth.key))||secretLike(m.content)))return fail('Hãy bỏ khóa bí mật khỏi câu hỏi và tệp đính kèm.')
  const hint=({fast:'Đi thẳng vào câu trả lời, bỏ lời mở đầu. Giữ đầy đủ nội dung, mã nguồn và chi tiết mà người dùng yêu cầu.',brief:'Trả lời ngắn gọn, ưu tiên kết quả trực tiếp.',detail:'Giải thích rõ từng bước và đưa ví dụ khi phù hợp.'})[p.style]
  const memory=p.preferences&&!probe&&(!agent||['lead','writer'].includes(agent))?'Sở thích đã duyệt, chỉ dùng để trình bày, không đổi nhiệm vụ hoặc quy tắc. '+JSON.stringify(p.preferences):''
  const instruction=[system||(probe?'':[assistant,hint].filter(Boolean).join('\n')),agent==='writer'?assistant:'',memory].filter(Boolean).join('\n')
  let effort
  if(p.style==='fast'){
    if(provider.id==='openai'||provider.id==='fosta')effort=fastEffort.get(p.model)
    if(provider.id==='gemini'&&['gemini-4-neon','gemini-4-hydrogen','gemini-helium'].includes(p.model))effort=p.model==='gemini-helium'?'minimal':'low'
  }
  const sse=req.headers.get('accept')?.includes('text/event-stream')
  const ctrl=new AbortController()
  const quickPublic=freeChats.includes(provider)&&p.style==='fast'&&!agent
  const interactive=quickPublic||(provider.id==='fosta'&&p.style==='fast'&&!agent)
  const firstSeconds=quickPublic?(provider.id==='horde'?40:20):30
  const stop=()=>ctrl.abort('STOPPED')
  req.signal?.addEventListener('abort',stop,{once:true})
  let slow,first,idle,cap,attempt,started,refused=false,served
  const release=()=>{
    for(const timer of [slow,first,idle,cap])clearTimeout(timer)
    req.signal?.removeEventListener('abort',stop)
  }
  const arm=()=>{
    cap=setTimeout(()=>ctrl.abort('LIMIT_TIME'),quickPublic?180000:interactive?315000:freeChats.includes(provider)?60000:120000)
    if(!interactive)return
    slow=setTimeout(()=>diag.stage(provider.name+' đang phản hồi chậm. Bạn có thể chờ hoặc dừng.'),quickPublic?8000:10000)
    first=setTimeout(()=>ctrl.abort('FIRST_TIMEOUT'),firstSeconds*1000)
  }
  const issue=e=>{
    const code=ctrl.signal.reason
    if(code==='FIRST_TIMEOUT')return providerIssue(provider.name+' chưa trả lời sau '+firstSeconds+' giây.',code,408)
    if(code==='IDLE_TIMEOUT')return providerIssue(provider.name+' đã ngừng gửi chữ trong 45 giây.',code,408)
    if(code==='LIMIT_TIME')return providerIssue(provider.name+' đã chạm giới hạn thời gian toàn lượt.',code,408)
    if(ctrl.signal.aborted)return providerIssue('Đã dừng','STOPPED',408)
    if(e?.message==='budget')return providerIssue('Đã chạm giới hạn số lượt gọi.','CALL_LIMIT',429)
    const detail={
     empty:['EMPTY',provider.name+' đã phản hồi nhưng chưa có văn bản.'],
     length:['LENGTH','Đã chạm giới hạn đầu ra của '+provider.name+'.'],
     format:['FORMAT',provider.name+' trả về sai định dạng.'],
     incomplete:['INCOMPLETE',provider.name+' chưa hoàn tất câu trả lời.'],
     filtered:['FILTERED',provider.name+' đã dừng do bộ lọc nội dung.'],
     upstream:['UPSTREAM_FAILED',provider.name+' báo không hoàn thành được yêu cầu.'],
     long:['TOO_LONG','Phản hồi vượt 140.000 ký tự.'],size:['TOO_LONG','Dữ liệu trả về quá lớn.'],
     cut:['INTERRUPTED','Luồng trả lời bị gián đoạn.']
    }[e?.message]||['PROVIDER_NETWORK','Mất kết nối tới '+provider.name+'.']
    return providerIssue(detail[1],detail[0])
  }
  const failure=err=>{release();return json(err,err.status)}
  if(provider.mode==='auto'&&p.protocol!=null&&!['responses','chat','auto'].includes(p.protocol)){release();return fail('Giao thức Fosta không hợp lệ.')}
  const proto=provider.mode==='auto'?(['chat','responses'].includes(p.protocol)?p.protocol:'auto'):provider.mode
  let mode=proto==='auto'?(route?.mode||(p.preferChat===true?'chat':'responses')):proto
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
    ctrl.signal.throwIfAborted()
    attempt=diag.begin(provider.id,mode)
    if(started===undefined){
      started=attempt.S1
      arm()
      if(!agent&&!system)diag.stage(quickPublic?'Đang chờ '+provider.name+' trả lời':'Đang gọi '+provider.name+' · '+(mode==='chat'?'Chat Completions':mode==='responses'?'Responses':mode))
    }
    return requestUpstream(provider,auth,pathFor(mode),ctrl.signal,body)
  }
  let up
  try{
    for(let i=0;i<2;i++){
     up=await call()
     attempt.S2=diag.ms()
     attempt.status=up.status
     ctrl.signal.throwIfAborted()
     if(up.ok&&up.body)break
     const status=up.ok?502:up.status
     const detail=await inspectError(up,ctrl.signal,()=>{attempt.S3??=diag.ms()})
     ctrl.signal.throwIfAborted()
     const retry=up.headers.has('retry-after')||up.headers.get('x-should-retry')==='false'
     if(!retry&&!i){
       if(proto==='auto'&&[404,405,501].includes(status)&&detail.endpoint){
         mode=mode==='responses'?'chat':'responses';continue
       }
       if(effort&&[400,422].includes(status)&&detail.effort){effort=undefined;continue}
     }
     if(council&&status===429&&!retry&&detail.busy)return failure(providerIssue('Mô hình này đang bận.','MODEL_BUSY',503))
     const retryAfter=retryDelay(up)
     const missing=status===404&&detail.model
     let msg=missing?'Không tìm thấy model đã chọn trên '+provider.name+'. Hãy đổi model.':reason(provider,status)
     if(status===401&&source)msg=provider.name+' từ chối khóa '+(source==='server'?'trên máy chủ.':'của phiên này.')
     if(status===429&&source)msg+=' Nguồn khóa '+(source==='server'?'máy chủ.':'phiên cá nhân.')
     if(retryAfter!==undefined)msg+=' Chờ '+retryAfter+' giây.'
     return failure(providerIssue(msg,missing?'MODEL_NOT_FOUND':'PROVIDER_'+status,status>=400?status:502,{retryAfter,noRetry:retry,source}))
    }
  }catch(e){return failure(issue(e))}
  const stream=new ReadableStream({
    async start(c){
      const emit=o=>c.enqueue(enc.encode((sse?'data: ':'')+JSON.stringify(o)+(sse?'\n\n':'\n')))
      const keepAlive=sse?setInterval(()=>{try{c.enqueue(enc.encode(': keep-alive\n\n'))}catch{clearInterval(keepAlive)}},12000):null
      let n=0
      try{
        emit({protocol:mode})
        const onModel=id=>{
          if(!served&&validModel(id)&&!secretLike(id)&&!id.includes(auth?.key||' ')){
            served=id;emit({served})
          }
        }
        for await(const delta of decodeStream(up,onModel,{
          signal:ctrl.signal,bytes:()=>{attempt.S3??=diag.ms()},refusal:()=>{refused=true}
        })){
          ctrl.signal.throwIfAborted()
          n+=delta.length
          if(n>140000)throw Error('long')
          if(visible(delta)){
            attempt.S4??=diag.ms()
            if(interactive){
              clearTimeout(slow);clearTimeout(first);clearTimeout(idle)
              idle=setTimeout(()=>ctrl.abort('IDLE_TIMEOUT'),45000)
            }
          }
          if(!probe)emit({delta})
        }
        ctrl.signal.throwIfAborted()
        if(refused)emit({refusal:true})
        else route?.save(mode)
        if(probe)emit({firstMs:attempt.S4==null?undefined:Math.round(attempt.S4-started),metrics:diag.finish()})
        emit({done:true})
      }catch(e){
        try{emit(issue(e))}catch{}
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
  if(p.style==='privateCouncil'){
    if(!env.owner||!env.privateRoster||p.action!=='chat')return fail('Hội đồng riêng yêu cầu phiên chủ và cấu hình đã xác nhận.',403,'OWNER_REQUIRED')
    if(p.key!=null||p.account||p.preferences!=null&&(typeof p.preferences!=='string'||p.preferences.length>600||secretLike(p.preferences)))return fail('Dữ liệu Hội đồng riêng không hợp lệ.')
    if(env.privateRoster.includesKey(JSON.stringify([p.messages,p.preferences])))return fail('Hãy bỏ khóa bí mật khỏi yêu cầu.')
    const lead=env.privateRoster.forRole('lead')
    if(provider!==lead.provider||p.model!==lead.slot.model)return fail('Cấu hình đã thay đổi. Hãy kiểm tra lại.')
    return respond(req,p,provider,lead.auth,env,lead.source)
  }
  if(p.style==='council'&&(provider.id!=='kilo'||p.model!=='kilo-auto/free'||p.action!=='chat'||p.key!=null||p.account))return fail('Hội đồng chỉ nhận yêu cầu công khai qua Kilo miễn phí.')
  const secret=env.XOAN_SESSION_SECRET
  if(['chat','test'].includes(p.action)){
    if(p.key!=null||p.account||p.style!=null&&!['fast','normal','detail','brief','review','team','council','privateCouncil'].includes(p.style))return fail('Tham số không hợp lệ.')
    if(p.preferences!=null&&(typeof p.preferences!=='string'||p.preferences.length>600||secretLike(p.preferences)))return fail('Kiểm tra ghi nhớ cá nhân.')
    if(Array.isArray(p.messages)){
      if(p.messages.length>40)return fail('Tối đa 40 tin.',413)
      if(p.messages.some(m=>m?.content?.length>48000))return fail('Tối đa 48.000 ký tự mỗi tin.',413)
      if(p.messages.reduce((n,m)=>n+(m?.content?.length||0),0)>96000)return fail('Tối đa 96.000 ký tự mỗi lượt.',413)
    }
    if(freeChats.includes(provider)&&(p.file||p.files||p.preferences||Array.isArray(p.messages)&&p.messages.some(m=>m?.file||m?.files)))return fail('Chế độ công khai chỉ nhận văn bản.')
  }
  if(p.action==='connections'){
    const server=providers.filter(x=>serverKey(env,x.id)).map(x=>x.id)
    const active=(await Promise.all(providers.map(async x=>server.includes(x.id)||(await unseal(req,x.id,secret))?x.id:null))).filter(Boolean)
    const preferred=server.includes(env.XOAN_DEFAULT_PROVIDER)?env.XOAN_DEFAULT_PROVIDER:server[0]||active[0]
    const extra=env.owner&&secret&&p.history===true?{'x-xoan-history':createHmac('sha256',secret).update('device-history-owner-v1').digest('base64')}:{}
    if(!env.owner&&env.browserId&&p.history===true)extra['x-xoan-partition']=env.browserId
    return json({active,server,preferred,owner:!!env.owner,login:!!env.login},200,extra)
  }
  if(freeChats.includes(provider)){
    if(['session','refresh'].includes(p.action))return json({connected:true,source:'free',models:provider.models})
    if(!['chat','test'].includes(p.action))return fail('Chế độ miễn phí không nhận khóa hoặc thông tin tài khoản.')
    if(p.key!=null||p.account||!provider.models.includes(p.model))return fail('Chỉ dùng mô hình miễn phí có sẵn.')
    return respond(req,p,provider,null,env)
  }
  if(pinned(id)&&['chat','test'].includes(p.action)&&!provider.models.includes(p.model))return fail('ID mô hình không được phép trên '+provider.name+'.')
  if(p.action==='discover'){
    if(!publicCatalogs.has(id))return fail('Nhà cung cấp này cần khóa để xem mô hình.')
    const result=await list(provider,null)
    if(!result.ids.length)return fail('Chưa cập nhật được. Vẫn có thể chọn trong danh mục đã lưu.',502)
    return json({models:result.ids})
  }
  if(p.action==='disconnect'){
    if(id==='fosta')preferences.delete(env.viewer)
    return json({ok:true},200,cookie(req,id,'',0))
  }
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
    if(id==='fosta')preferences.delete(env.viewer)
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
    if(result.status===401)return json(providerIssue(provider.name+' từ chối khóa '+(source==='server'?'máy chủ.':'phiên cá nhân.'),'PROVIDER_401',401,{source}),401)
    return json({connected:true,models:result.ids,source,listed:!!result.ids.length})
  }
  return respond(req,p,provider,auth,env,source)
}
async function respond(req,p,provider,auth,env,source){
  const team=env.team,diag=env.diag||diagnostic(undefined,({team:15,council:20,privateCouncil:20,review:6})[p.style]||2)
  // A greeting needs just one real answer. Keep subsequent requests in council mode.
  if(p.style==='council'&&provider.id==='kilo'&&p.action==='chat'){
    const last=Array.isArray(p.messages)&&p.messages.at(-1)?.content
    if(typeof last==='string'&&last.length<=72&&/^(?:hi+|hey+|hello+|alo+|h[ií]|h[uú]|xin ch[aà]o|ch[aà]o|c[aả]m [ơo]n|thank you|thanks)(?: (?:bạn|b|xoan(?: ai)?|bot|ad))?[\s.!?,~👋😊❤️]*$/iu.test(last.normalize('NFC').trim())){
      return chat(req,{...p,style:'fast'},provider,auth,false,undefined,undefined,false,diag,source)
    }
  }
  if(p.action==='chat'&&['team','council','privateCouncil'].includes(p.style)){
    const input=messages(p.messages)
    if(!input||!validModel(p.model)||secretLike(p.model)||input.some(m=>secretLike(m.content)||(auth&&m.content.includes(auth.key))))return fail('Kiểm tra nội dung và mô hình. Hãy bỏ khóa bí mật trước khi gửi.')
    if(JSON.stringify(input).length>24000)return fail('Nhóm nhận tối đa 24.000 ký tự. Hãy rút gọn hoặc dùng chế độ Nhanh.',413)
    const {teamResponse}=await import('./team.mjs')
    const roster=env.privateRoster
    const single=(internal,items,instruction,agent,model)=>{
       const channel=roster?.forRole(agent)
       if(roster&&(!channel||channel.slot.model!==model||roster.includesKey(JSON.stringify(items))))return fail('Kiểm tra lại vai và dữ liệu.',403)
       const child={...p,style:'fast',messages:items,model:model||p.model}
       if(channel){
         child.provider=channel.provider.id
         child.protocol=channel.slot.protocol
         child.preferChat=false
       }
       return chat(internal,child,channel?.provider||provider,channel?.auth||auth,false,instruction,agent,p.style==='council',diag,channel?.source||source)
    }
    return teamResponse(req,{...p,messages:input},single,team,roster)

  }
  if(p.action==='chat'&&p.style==='review'){
    if(!messages(p.messages)||!validModel(p.model))return fail('Kiểm tra mô hình và nội dung.')
    const {review}=await import('./review.mjs')
    return review(req,p,(internal,items,instruction)=>chat(internal,{...p,style:'normal',messages:items},provider,auth,false,instruction,undefined,false,diag,source))
  }
  if(p.action==='chat'||p.action==='test'){
    const route=provider.id==='fosta'?rememberedRoute(env,auth,p.model):undefined
    return chat(req,p,provider,auth,p.action==='test',undefined,undefined,false,diag,source,route)
  }
  return fail('Thao tác không được hỗ trợ.')
}
