import {randomUUID} from 'node:crypto'
// Monotonic offsets never leave the bounds of the clock on which they were measured.
export function diagnostic(requestId,limit=2,stage=()=>{},arrival=performance.now()){
 const zero=arrival,ms=()=>Math.round((performance.now()-zero)*10)/10
 const metrics={requestId:/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(requestId)?requestId:randomUUID(),S0:ms(),attempts:[]}
 return {metrics,stage,ms,begin(provider,protocol){
   const attempts=metrics.attempts
   if(attempts.length>=limit)throw Error('budget')
   const a={attempt:attempts.length+1,provider,protocol,S1:ms()}
   attempts.push(a)
   return a
  },
  finish(code){
   if(metrics.S6!=null)return metrics
   metrics.S6=ms()
   metrics.end=!code?'success':code==='STOPPED'?'stopped':/TIMEOUT|LIMIT_TIME/.test(code)?'timeout':'error'
   return metrics
  }}
}
export const providerIssue=(error,code,status=502,more={})=>({error,code,status,origin:'provider',...more})
export function retryDelay(up){
 const value=up.headers.get('retry-after')
 if(value===null)return
 const seconds=/^\d+$/.test(value)?Number(value):Math.ceil((Date.parse(value)-Date.now())/1000)
 if(Number.isSafeInteger(seconds))return Math.max(0,seconds)
}
export async function inspectError(up,signal,bytes){
 const reader=up.body?.getReader()
 if(!reader)return {}
 const close=()=>void reader.cancel().catch(()=>{})
 signal.addEventListener('abort',close,{once:true})
 let raw='',n=0
 try{
  const d=new TextDecoder()
  for(;;){
   signal.throwIfAborted()
   const {value,done}=await reader.read()
   if(done)break
   if(value.byteLength)bytes?.()
   n+=value.byteLength
   if(n>16384)return {}
   raw+=d.decode(value,{stream:true})
  }
  raw+=d.decode()
  if(/^\s*</.test(raw)||/text\/html/.test(up.headers.get('content-type')||''))return {}
  let data
  try{data=JSON.parse(raw)}catch{data={message:raw}}
  const err=data?.error||data
  const info=[err?.code,err?.param,err?.message,typeof err==='string'?err:'',data?.detail].join(' ')
  const model=/model[_ -]?(not[_ -]?found|unavailable|not[_ -]?available|does not exist)|unknown model|no such model|invalid[_ -]?model/i.test(info)
  const denied=model||/quota|billing|permission|credit|access denied|account|unauthorized|gateway|proxy|forbidden|rate.limit|insufficient|model.{0,80}(?:not found|not supported)/i.test(info)
  const endpoint=!denied&&!/\bmodel\b/i.test(info)&&/(?:endpoint|route|path|method|url)[\s_-]*(?:is )?(?:not[\s_-]*(?:found|supported|allowed|implemented)|unsupported|unknown)|(?:unknown|unsupported|unrecognized|invalid)[_ -]+(?:route|endpoint|path|url)|cannot post \/(?:v1\/)?(?:responses|chat\/completions)|(?:responses|chat completions) (?:api )?(?:is )?not supported/i.test(info)
  const effort=!denied&&(!err?.param||/^reasoning(?:\.effort|_effort)?$/i.test(err.param))&&/\breasoning(?:_effort|\.effort)?\b/i.test(info)&&/unsupported|not supported|unknown|unrecognized|not allowed|invalid.value|does not support|extra_forbidden/i.test(info)
  const busy=!data?.error_type&&!err?.error_type&&!data?.account_quota&&!err?.account_quota&&Number(err?.code)===429&&/provider returned error|upstream provider/i.test(String(err?.message))
  return {model,endpoint,effort,busy}
 }catch{return {}}
 finally{signal.removeEventListener('abort',close);close();reader.releaseLock()}
}
