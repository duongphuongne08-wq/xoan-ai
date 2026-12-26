import {frames} from './wire.mjs'
import {work} from './team-panel'

// Exactly one start can be consumed. Every new connection after that is a read.
export async function followJob(ticket:string,payload:object|undefined,signal:AbortSignal,
 onEvent:(event:any,onStart:boolean)=>void,status:(text:string)=>void){
 let transport:AbortController|undefined,failures=0,wake=()=>{},away=false
 const resume=()=>{
   if(document.visibilityState==='hidden'){away=true;return}
   if(away){away=false;transport?.abort()}
   if(navigator.onLine)wake()
 }
 const leave=()=>{away=true;transport?.abort()}
 const unplug=()=>{status('Đang nối lại câu trả lời · Thiết bị ngoại tuyến');transport?.abort()}
 const wait=(ms:number)=>new Promise<void>(resolve=>{
   const clean=()=>{clearTimeout(timer);signal.removeEventListener('abort',clean);wake=()=>{};resolve()}
   const timer=setTimeout(clean,ms)
   signal.addEventListener('abort',clean,{once:true});wake=clean
   if(signal.aborted)clean()
 })
 const handlers:[EventTarget,string,()=>void][]=[[window,'online',resume],[window,'offline',unplug],[window,'pageshow',resume],
  [window,'pagehide',leave],[document,'visibilitychange',resume]]
 for(const [target,key,fn] of handlers)target.addEventListener(key,fn)
 try{
  for(;;){
   signal.throwIfAborted()
   if(!navigator.onLine){
    unplug()
    if(!payload&&failures++<4){await wait(1000*failures);continue}
    throw Object.assign(Error('Thiết bị ngoại tuyến. '+(payload?'Tin chưa gửi.':'Hãy nối lại khi có mạng.')),{pause:!payload,code:'OFFLINE'})
   }
   const ctrl=transport=new AbortController(),detach=()=>ctrl.abort()
   signal.addEventListener('abort',detach,{once:true})
   let heartbeat=setTimeout(detach,12000)
   const watchdog=setTimeout(detach,330000)
   const starting=!!payload
   try{
    const request=payload?{...payload,action:'start',ticket}:{action:'watch',ticket}
    payload=undefined
    const response=await work(request,ctrl.signal)
    let first=true
    for await(const raw of frames(response,{signal:ctrl.signal,limit:16000000,bytes:()=>{
      clearTimeout(heartbeat);heartbeat=setTimeout(detach,22000)
    }})){
      ctrl.signal.throwIfAborted()
      const event=raw as any
      // Older servers send the whole current answer in the first watch delta.
      if(first&&!starting&&event.stage&&typeof event.delta==='string')event.snapshot=true
      first=false
      onEvent(event,starting)
      if(event.error)throw Object.assign(Error(event.error),event,{final:true})
      if(event.done)return
    }
   }catch(e:any){
    signal.throwIfAborted()
    if(e.final)throw e
    if([401,403].includes(e.status))throw Object.assign(e,{pause:!starting})
    if(e.status===404&&failures>=2)throw e
    if(e.status&&e.status<500&&![404,408,425].includes(e.status))throw Object.assign(e,{pause:!starting&&e.status===429})
   }finally{
    clearTimeout(heartbeat);clearTimeout(watchdog);signal.removeEventListener('abort',detach)
    transport=undefined
   }
   if(++failures>4)throw Object.assign(Error('Kết nối tới web bị gián đoạn. Vẫn giữ mã nhận kết quả.'),{pause:true,code:'WEB_NETWORK'})
   status(navigator.onLine?'Đang nối lại câu trả lời':'Đang nối lại câu trả lời · Thiết bị ngoại tuyến')
   await wait(400*2**(failures-1))
  }
 }finally{
  for(const [target,key,fn] of handlers)target.removeEventListener(key,fn)
 }
}
export async function stopJob(ticket:string){
 for(let i=0;i<4;i++){
   const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),5000)
   try{
     const r=await work({action:'stop',ticket},ctrl.signal)
     return (await r.json()).stopped===true
   }catch(e:any){
     if(![404,425].includes(e.status)||i===3)throw e
     await new Promise(resolve=>setTimeout(resolve,250*(i+1)))
   }finally{clearTimeout(timer)}
 }
 return false
}
