// Shared by the provider adapter, the server's job relay and the watch client.
export const visible=s=>typeof s==='string'&&/[^\s\u200b-\u200f\u2060\ufeff]/u.test(s)
/** @param {Response} response @param {{signal?: AbortSignal, bytes?: () => void, limit?: number}} [options] */
export async function* frames(response,{signal,bytes,limit=3500000}={}){
 const type=response.headers.get('content-type')||''
 const json=/application\/(?:[\w.-]+\+)?json\b/i.test(type)
 const reader=response.body?.getReader()
 if(!reader)throw Error('empty')
 const decoder=new TextDecoder('utf-8',{fatal:true})
 let rest='',pending='',size=0,event=''
 const close=()=>{void reader.cancel().catch(()=>{})}
 signal?.addEventListener('abort',close,{once:true})
 try{
  for(;;){
   signal?.throwIfAborted()
   const {done,value}=await reader.read()
   signal?.throwIfAborted()
   if(value?.length){bytes?.();size+=value.length}
   if(size>limit)throw Error('size')
   let part
   try{part=decoder.decode(value,{stream:!done})}catch{throw Error('format')}
   rest+=part
   if(json){
    if(!done)continue
    if(!rest.trim())throw Error('empty')
    let data
    try{data=JSON.parse(rest)}catch{throw Error('format')}
    yield data
    break
   }
   const rows=rest.split('\n')
   rest=done?'':rows.pop()
   for(let line of rows){
    line=line.trim()
    if(!line){if(pending)throw Error('format');event='';continue}
    if(line.startsWith(':')||/^(id|retry):/.test(line))continue
    if(line.startsWith('event:')){event=line.slice(6).trim();continue}
    const sse=line.startsWith('data:')
    if(sse)line=line.slice(5).trim()
    if(!line)continue
    if(line==='[DONE]'){if(pending)throw Error('format');yield {type:'[DONE]'};return}
    const raw=pending+line
    if(!raw.startsWith('{'))throw Error('format')
    let value
    try{value=JSON.parse(raw)}catch{
     if(!sse||raw.length>3000000)throw Error('format')
     pending=raw+'\n'
     continue
    }
    pending=''
    if(event&&!value.type)value.type=event
    event=''
    yield value
   }
   if(done){if(pending)throw Error('format');break}
  }
 }finally{
  signal?.removeEventListener('abort',close)
  close()
  reader.releaseLock()
 }
}
function content(c){
 if(typeof c==='string')return c
 if(!Array.isArray(c))return ''
 return c.filter(v=>!v?.type||['text','output_text','refusal','input_text'].includes(v.type))
  .map(v=>content(v?.text)||content(v?.refusal)).join('')
}
function complete(v){
 const msg=v?.choices?.[0]?.message
 return content(v?.message?.content)||content(msg?.content)||content(msg?.refusal)||content(v?.output_text)||
  (Array.isArray(v?.output)?v.output.filter(m=>!m.type||m.type==='message').map(m=>content(m.content)).join(''):'')||content(v?.content)
}
export async function* decodeStream(up,modelSeen,options={}){
 const once=/application\/(?:[\w.-]+\+)?json\b/i.test(up.headers.get('content-type')||'')
 let sent=false,whitespace=''
 for await(const v of frames(up,options)){
  const r=v?.response||v
  if(!v||typeof v!=='object'||v.error||r.error||v.type==='error'||v.type==='response.failed'||r.status==='failed')throw Error('upstream')
  const part=v.choices?.[0],msg=part?.message
  modelSeen?.(v.model||r.model||v.message?.model)
  const refusal=v.type?.startsWith('response.refusal.')||part?.delta?.refusal||msg?.refusal||
   r.output?.some?.(m=>m.content?.some?.(c=>c.type==='refusal'))||v.stop_reason==='refusal'
  if(refusal)options.refusal?.()
  let text=content(part?.delta?.content)||content(part?.delta?.refusal)||content(v.message?.content)
  if(['response.output_text.delta','response.refusal.delta'].includes(v.type))text=content(v.delta)
  if(v.type==='content_block_delta'&&v.delta?.type==='text_delta')text=content(v.delta.text)
  if(v.type==='content_block_start'&&v.content_block?.type==='text')text=content(v.content_block.text)
  if(!sent&&!text){
   if(v.type==='response.output_text.done'||v.type==='response.refusal.done')text=content(v.text)||content(v.refusal)
   else if(once||msg||v.type==='response.completed'||r.status==='completed'||v.output_text||v.output||v.type==='response.incomplete')text=complete(r)
  }
  if(text){
   if(!sent&&!visible(text))whitespace+=text
   else{sent=true;yield whitespace+text;whitespace=''}
  }
  const why=part?.finish_reason||v.delta?.stop_reason||v.stop_reason||v.done_reason
  if(['length','max_tokens','model_context_window_exceeded'].includes(why))throw Error('length')
  if(why==='content_filter')throw Error('filtered')
  if(v.type==='response.incomplete'||r.status==='incomplete'||['tool_calls','function_call','tool_use','pause_turn'].includes(why))throw Error('incomplete')
  if(v.type==='[DONE]'||v.type==='response.completed'||v.type==='message_stop'||v.done===true||r.status==='completed'||part?.finish_reason||msg||
    (once&&v.done!==false&&!part?.delta&&r.status!=='in_progress'&&!v.type?.endsWith?.('.delta'))){
    if(!sent)throw Error('empty')
    return
  }
 }
 throw Error(sent?'cut':'empty')
}
