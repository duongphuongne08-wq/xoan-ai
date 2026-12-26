// Optional diagnostic for a selected Render build. No HTTP route, raw replies or credentials in logs.
import {handle} from './fosta.mjs'
import {getProvider} from './providers.mjs'
import {scopedEnv} from './server-keys.mjs'

export async function checkSaka(input){
  const provider=getProvider('sakarouter')
  const env=scopedEnv(input,input.XOAN_SESSION_SECRET,true,true)
  if(!env.SAKAROUTER_API_KEY)return 'missing configuration'
  const body={action:'chat',provider:provider.id,model:provider.models[0],style:'fast',messages:[
    {role:'user',content:'Tính 18 + 24. Chỉ trả lời một số, không cần giải thích.'}
  ]}
  try{
    const req=new Request('https://xoan-ai.onrender.com/api/xoan',{method:'POST',headers:{
      'content-type':'application/json','x-xoan-client':'chat',accept:'text/event-stream'},
      body:JSON.stringify(body),signal:AbortSignal.timeout(25000)})
    const out=await handle(req,env)
    if(!out.ok){await out.body?.cancel();return 'no answer, status '+out.status}
    const rows=(await out.text()).split('\n').filter(s=>s.startsWith('data: ')).map(s=>JSON.parse(s.slice(6)))
    const text=rows.map(s=>s.delta||'').join('').trim()
    if(!text||!rows.at(-1)?.done)return 'no complete answer'
    return /(^|\D)42(\D|$)/.test(text)?'verified 18 + 24 = 42':'unexpected answer'
  }catch{return 'unreachable or malformed response'}
}

export async function checkTeam(input){
 const p=getProvider('sakarouter')
 const env=scopedEnv(input,input.XOAN_SESSION_SECRET,true,true)
 const payload={action:'chat',provider:p.id,model:p.models[0],style:'team',messages:[
    {role:'user',content:'Có 17 viên bi, cho đi 6 viên. Còn mấy viên? Trả lời một câu ngắn bằng tiếng Việt, dùng chữ số.'}
 ]}
 try{
   const req=new Request('https://xoan-ai.onrender.com/api/xoan',{method:'POST',headers:{'content-type':'application/json','x-xoan-client':'chat'},body:JSON.stringify(payload),signal:AbortSignal.timeout(105000)})
   const out=await handle(req,env)
   if(!out.ok)return 'no answer, status '+out.status
   const events=(await out.text()).trim().split('\n').map(line=>JSON.parse(line))
   const final=events.find(x=>x.delta)
   if(!events.at(-1)?.done||!final?.delta)return 'no complete answer'
   const answer=/(^|\D)11(\D|$)/.test(final.delta)
   const graded=final.review?.includes('Đã đạt')
   return (answer?'verified 17 - 6 = 11':'unexpected answer')+(graded?' / checker passed':' / needs review')
 }catch{return 'unreachable or malformed response'}
}
