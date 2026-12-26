import {preflight} from './private-council.mjs'
import {createHmac,randomUUID} from 'node:crypto'
import {handle,limitedJSON,connection} from './fosta.mjs'
import {isFreeChat} from './providers.mjs'
import {frames,visible} from './wire.mjs'
import {diagnostic} from './diagnostics.mjs'

const headers={'cache-control':'private, no-store, no-transform','x-content-type-options':'nosniff'}
const json=(body,status=200)=>Response.json(body,{status,headers})
const fail=(error,status,code='WEB_'+status)=>json({error,status,origin:'web',code},status)
const encoder=new TextEncoder(),doneTTL=86400
const endEvent=j=>({...j.issue,...(j.error?{error:j.error}:{done:true}),metrics:j.metrics})
const snapshot=j=>({delta:j.text,snapshot:true,seq:j.seq,stage:j.stage||'Đang khôi phục câu trả lời',
 review:j.review,protocol:j.protocol,meeting:j.meeting,served:j.served,refusal:j.refusal,draft:j.draft,requestId:j.metrics?.requestId})
export function jobs(storage,team,secret,send=handle){
 const configs=new Map()
 const configKey=viewer=>createHmac('sha256',secret).update('owner-config|'+(viewer||'owner')).digest('hex')
 const currentConfig=async key=>configs.get(key)||await storage.get(key).catch(()=>null)
 const all=new Map(),creating=new Set(),deletions=new Map()
 const lookup=id=>createHmac('sha256',secret).update('ticket|'+id).digest('hex')
 const trim=()=>{
   const now=Date.now()
   let size=0,count=0
   for(const [id,j] of [...all].reverse()){
     if(!j.finished||j.writing)continue
     size+=j.text.length+(j.meeting?JSON.stringify(j.meeting).length:0)
     if(j.expires<=now||size>8000000||++count>800)all.delete(id)
   }
   for(const [id,expires] of deletions)if(expires<=now)deletions.delete(id)
 }
 const interval=setInterval(trim,60000);interval.unref()
 const cacheState=()=>storage.ready?.()?'cache':storage.configured?'degraded':'ram'
 const broadcast=(j,ev)=>{if(!j.finished)for(const write of j.listeners)write(ev)}
 function finish(j,error,code='JOB_ERROR',extra={}){
   if(j.finished)return
   j.finished=true
   j.error=error
   if(error){
    const {status,retryAfter,source,origin='web'}=extra
    j.issue={code,origin,status,retryAfter,source}
   }
   j.metrics=j.diag.finish(error?code:undefined)
   j.expires=Date.now()+doneTTL*1000
   clearTimeout(j.deadline)
   const {id,owner,viewer,text,review,protocol,meeting,expires,issue,metrics,served,refusal,draft,seq}=j
   j.ctrl.abort()
   j.ctrl=undefined
   j.diag=undefined
   if(!j.deleted){
    const record={id,owner,viewer,text,review,protocol,meeting,finished:true,expires,error,issue,metrics,served,refusal,draft,seq}
    j.writing=Promise.resolve().then(()=>storage.set(id,record,doneTTL)).catch(()=>false).finally(()=>{j.writing=null;trim()})
   }
   for(const write of j.listeners)write({...endEvent(j),storage:cacheState()})
   j.listeners.clear()
   trim()
 }
 function follow(j,signal){
   let off=()=>{}
   const body=new ReadableStream({
     start(c){
       let closed=false,flushTimer
       const add=s=>{if(!closed)c.enqueue(encoder.encode(s))}
       const beat=setInterval(()=>{try{add(': keep-alive\n\n')}catch{off()}},10000)
       const push=ev=>{
         // WebKit may hold a small chunk until a subsequent network write.
         const flush=ev.stage||(ev.delta&&ev.seq===1)
         try{add('data: '+JSON.stringify(ev)+'\n\n')}catch{off()}
         if(flush){clearTimeout(flushTimer);flushTimer=setTimeout(()=>{try{add(': flush\n\n')}catch{off()}},16)}
         if(ev.error||ev.done)off()
       }
       off=()=>{
        if(closed)return
        closed=true
        signal.removeEventListener('abort',off)
        clearInterval(beat);clearTimeout(flushTimer)
        j.listeners?.delete(push)
        try{c.close()}catch{}
       }
       if(signal.aborted)return off()
       signal.addEventListener('abort',off,{once:true})
       push({...snapshot(j),storage:cacheState()})
       if(j.finished)push(endEvent(j))
       else j.listeners.add(push)
     },cancel(){off()}
   })
   return new Response(body,{headers:{...headers,'content-type':'text/event-stream; charset=utf-8','x-accel-buffering':'no'}})
 }
 async function perform(j,p,env,cookie){
   try{
    const inner=new Request('https://localhost/api/xoan',{method:'POST',headers:{'content-type':'application/json','x-xoan-client':'chat',cookie},body:JSON.stringify(p),signal:j.ctrl.signal})
    const result=await send(inner,{...env,team,diag:j.diag})
    if(j.finished){await result.body?.cancel();return}
    if(!result.ok){
      const e=await result.json()
      finish(j,e.error||'Chưa gửi được câu hỏi.',e.code||'WEB_'+result.status,{...e,status:result.status})
      return
    }
    for await(const ev of frames(result,{signal:inner.signal,limit:16000000})){
      if(j.finished)return
      if(ev.delta){j.text+=ev.delta;ev.seq=++j.seq}
      for(const k of ['stage','meeting','review','protocol','served','refusal','draft'])if(ev[k]!=null)j[k]=ev[k]
      if(ev.error){finish(j,ev.error,ev.code,ev);return}
      if(ev.done){
       if(!visible(j.text))finish(j,'Chưa nhận được văn bản.','EMPTY')
       else finish(j)
       return
      }
      if(visible(ev.delta)&&j.listeners.size)j.metrics.S5??=j.diag.ms()
      broadcast(j,ev)
    }
    finish(j,'Phản hồi bị gián đoạn.','INTERRUPTED')
   }catch{finish(j,'Không thể hoàn thành yêu cầu. Thử lại sau.','WEB_STREAM')}
 }
 async function erase(id){
   if(storage.configured&&!storage.ready())return false
   try{await storage.del(id);deletions.delete(id);return true}catch{return false}
 }
 storage.onReady?.(()=>{for(const id of deletions.keys())void erase(id)})
 async function request(req,env){
   const arrival=performance.now()
   if(req.method!=='POST'||req.headers.get('x-xoan-client')!=='chat'||req.headers.get('content-type')?.split(';')[0]!=='application/json'||req.headers.get('sec-fetch-site')==='cross-site')return fail('Yêu cầu không hợp lệ.',403)
   let body
   try{body=await limitedJSON(req,400000)}catch{return fail('Nội dung vượt 400.000 byte hoặc sai định dạng.',413)}
   if(!body||typeof body!=='object')return fail('Thiếu dữ liệu.',400)
   const {action,ticket}=body
   if(action==='loadCouncil'||action==='configureCouncil'){
     if(!env.owner)return fail('Chỉ chủ trang được xem cấu hình.',403,'OWNER_REQUIRED')
     const key=configKey(env.viewer)
     if(action==='loadCouncil')return json({config:await currentConfig(key)||null})
     if(body.consent!==true)return fail('Hãy xác nhận nơi nhận và chi phí trước.',400)
     const plan=await preflight(body.roles,id=>connection(req,env,id))
     if(plan.error)return fail(plan.error,400,plan.code)
     const config={id:randomUUID(),version:Date.now(),roles:plan.choices}
     if(configs.size>=200)configs.delete(configs.keys().next().value)
     configs.set(key,config)
     const persisted=await storage.set(key,config,30*86400).catch(()=>false)
     return json({config,persisted:!!persisted})
   }
   if(action==='weekly'||action==='decide'){
     if(!env.owner)return fail('Chỉ chủ trang được xem và duyệt.',403)
     if(action==='decide'&&!team.decide(body.id,body.approved))return fail('Đề xuất đã thay đổi hoặc chưa lưu được. Hãy tải lại.',409)
     return json(team.status())
   }
   if(!['start','watch','stop','forget'].includes(action)||typeof ticket!=='string'||!/^[a-f0-9]{64}$/.test(ticket))return fail('Mã nhận kết quả không hợp lệ.',400)
   if(body.style==='privateCouncil'&&!env.owner)return fail('Chỉ chủ trang được dùng Hội đồng riêng.',403,'OWNER_REQUIRED')
   const id=lookup(ticket)
   if(creating.has(id))return fail('Đang khởi tạo câu trả lời.',425,'CREATING')
   creating.add(id)
   try{
     let j=all.get(id)
     if(j?.expires<=Date.now()){all.delete(id);j=null}
     if(!j&&!deletions.has(id))j=await storage.get(id).catch(()=>null)
     if(j?.expires<=Date.now())j=null
     if(j?.owner&&!env.owner)return fail('Hãy xác nhận lại tài khoản chủ để tiếp tục.',403,'OWNER_REQUIRED')
     if(j?.viewer&&j.viewer!==env.viewer)return fail('Phiên xem đã đổi. Hãy mở lại trong trình duyệt ban đầu.',403,'SESSION_CHANGED')
     if(action==='forget'){
       if(j){
        j.deleted=true
        finish(j,'Đã xóa câu trả lời.','DELETED')
        all.delete(id)
        if(j.writing)await j.writing
       }
       if(!j&&!deletions.has(id)&&storage.configured&&!storage.ready())return fail('Chưa kiểm tra được quyền xóa bản tạm.',503)
       if(j||deletions.has(id)){
         deletions.set(id,Date.now()+doneTTL*1000)
         if(!await erase(id))return fail('Đã xóa cục bộ. Bộ đệm chưa xác nhận xóa.',503,'CACHE_OFFLINE')
       }
       return json({ok:true})
     }
     if(action==='stop'&&j){
       finish(j,'Đã dừng','STOPPED')
       return json({ok:true,stopped:j.issue?.code==='STOPPED'})
     }
     if(!j){
       if(action!=='start'||deletions.has(id))return fail('Chưa tìm thấy bản tạm. Phiên có thể đã đổi, quá 24 giờ hoặc máy chủ đã khởi động lại.',404,'JOB_NOT_FOUND')
       const {provider='fosta',model,protocol,preferChat,style,messages}=body
       if(typeof provider!=='string'||typeof model!=='string'||body.key!=null||body.account||!Array.isArray(messages))return fail('Thiếu dữ liệu hoặc có trường không hợp lệ.',400)
       if(isFreeChat(provider)&&(body.file||body.files||messages.some(x=>x?.file||x?.files)))return fail('Chế độ công khai chỉ nhận văn bản.',400)
       if(style==='privateCouncil'){
        if(!env.owner)return fail('Phiên chủ đã hết hạn.',403,'OWNER_REQUIRED')
        const config=await currentConfig(configKey(env.viewer))
        if(!config||config.id!==body.configId||config.version!==body.version||body.consent!==true)return fail('Hãy xác nhận lại đội hình và nơi nhận dữ liệu.',409,'CONFIG_CHANGED')
        const privateRoster=await preflight(config.roles,k=>connection(req,env,k))
        if(privateRoster.error)return fail(privateRoster.error,400,privateRoster.code)
        const lead=privateRoster.forRole('lead')
        if(lead.provider.id!==provider||lead.slot.model!==model||body.roles)return fail('Sai cấu hình trưởng nhóm.',400)
        env={...env,privateRoster}
       }
       const running=[...all.values()].filter(v=>!v.finished)
       if(running.length>=24||(!env.owner&&running.filter(x=>!x.owner).length>=20))return fail('XOAN AI đang bận. Hãy thử lại sau ít phút.',429)
       const limit=({review:6,team:15,council:20,privateCouncil:20})[style]||2
       const diag=diagnostic(body.requestId,limit,stage=>{if(!j.finished){j.stage=stage;broadcast(j,{stage})}},arrival)
       j={id,diag,metrics:diag.metrics,ctrl:new AbortController(),text:'',seq:0,owner:!!env.owner,viewer:env.viewer,listeners:new Set(),stage:'Đã nhận câu hỏi'}
       j.deadline=setTimeout(()=>finish(j,'Đã chạm giới hạn 315 giây của công việc.','LIMIT_TIME'),315000)
       all.set(id,j)
       const initial=follow(j,req.signal)
       void perform(j,{action:'chat',provider,model,style,protocol,preferChat,messages,preferences:body.preferences},env,req.headers.get('cookie')||'')
       return initial
     }
     if(j.listeners?.size>=6)return fail('Hãy đóng bớt các thẻ cùng mở câu trả lời.',429)
     return follow(j,req.signal)
   }finally{creating.delete(id)}
 }
 return {request,stop(){clearInterval(interval);for(const j of all.values())finish(j,'Máy chủ đang khởi động lại.','RESTART')}}
}
