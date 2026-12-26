import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {setTimeout as wait} from 'node:timers/promises'
import {handle} from './fosta.mjs'
import {jobs} from './jobs.mjs'
import {evidence,calculate} from './evidence.mjs'
import {models,assign,known} from './roster.mjs'

const packet={provider:'kilo',model:'kilo-auto/free',style:'council',action:'chat',messages:[{role:'user',content:'Tính 19 + 24'}]}
const secret=randomBytes(32).toString('hex')
const env={owner:true,XOAN_SESSION_SECRET:secret,SAKAROUTER_API_KEY:'unit-not-an-actual-key'}
const request=body=>new Request('https://localhost/api/xoan',{method:'POST',body:JSON.stringify(body),headers:{'content-type':'application/json','x-xoan-client':'chat',cookie:'xoan_key_test=unrelated'}})
const pass={scores:{lead:9,analyst:9,planner:9,writer:9},fixes:[]}
function response(model,content){
 const chunk=JSON.stringify({model,choices:[{delta:{content,reasoning:'INVISIBLE_DELIBERATION'},finish_reason:'stop'}]})
 return new Response('data: '+chunk+'\n\ndata: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}})
}
async function read(r){
 const raw=await r.text()
 return {raw,events:raw.trim().split('\n').filter(Boolean).map(row=>JSON.parse(row.replace(/^data: /,'')))}
}
function intercept(t,custom){
 const calls=[]
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  const {model,messages}=JSON.parse(options.body)
  const input=JSON.parse(messages.at(-1).content)
  const id=input.results?'checker':input.own?'peer':input.analyst?'writer':!input.lead?'lead':messages[0].content.includes('Đối chiếu dữ kiện')?'analyst':'planner'
  const rec={id,model,input,url,options}
  calls.push(rec)
  const override=await custom?.(rec,calls)
  return override||response(model,id==='checker'?JSON.stringify(pass):id==='writer'?'43':id==='peer'?'Góp ý cho '+input.peer:id)
 })
 return calls
}
test('Routes are task specific and select five different model IDs',()=>{
 const paths=['Viết code JS','Viết lời mời','19 + 24'].map(assign)
 assert.equal(new Set(paths.map(x=>x.writer)).size,3)
 for(const row of paths){
  assert.equal(new Set(Object.values(row)).size,5)
  for(const model of Object.values(row))assert.ok(known[model])
 }
})
test('Cross-reviews both proposals in parallel, summarizes and checks. No tokens or private reasoning in public stream',async t=>{
 let active=0,most=0
 const calls=intercept(t,async rec=>{
  if(rec.id==='peer'){active++;most=Math.max(most,active);await wait(18);active--}
 })
 const {events,raw}=await read(await handle(request(packet),env))
 assert.equal(calls.length,7)
 assert.equal(most,2)
 assert.equal(new Set(calls.map(x=>x.model)).size,5)
 assert.equal(events.at(-1).done,true)
 const final=events.filter(x=>x.meeting).at(-1).meeting
 assert.equal(final.distinct,5)
 assert.equal(final.notes.filter(n=>n.action.startsWith('Phản biện')).length,2)
 assert.ok(!raw.includes('INVISIBLE_DELIBERATION'))
 assert.ok(!raw.includes(env.SAKAROUTER_API_KEY))
 assert.ok(!raw.includes(secret))
 for(const x of calls){
   assert.equal(x.url,'https://ai-gateway.kilo.ai/api/v1/chat/completions')
   assert.equal(x.options.headers.Authorization,undefined)
   assert.ok(!JSON.stringify(x.options).includes(env.SAKAROUTER_API_KEY))
   assert.equal(x.options.headers.cookie,undefined)
   assert.equal(x.options.redirect,'error')
 }
 const writer=calls.find(x=>x.id==='writer')
 assert.equal(writer.input.peerFeedback.analyst,'Góp ý cho planner')
 assert.equal(writer.input.peerFeedback.planner,'Góp ý cho analyst')
 assert.deepEqual(writer.input.peerFeedback,calls.at(-1).input.peerFeedback)
})
test('A wrong calculation is sent for correction even when all the models approve it',async t=>{
 const calls=intercept(t,({model,id,input})=>id==='writer'?response(model,input.corrections?'43':'33'):null)
 const {events}=await read(await handle(request(packet),env))
 assert.equal(events.find(x=>x.delta)?.delta,'43')
 assert.match(events.find(x=>x.review)?.review,/1 lần sửa/)
 assert.match(calls.filter(x=>x.id==='writer').at(-1).input.corrections[0],/43/)
})
test('Stop after two corrections, keep unresolved issues visible',async t=>{
 const calls=intercept(t,({model,id})=>id==='writer'?response(model,'-4'):null)
 const {events}=await read(await handle(request(packet),env))
 assert.equal(calls.filter(x=>x.id==='writer').length,3)
 assert.match(events.find(x=>x.review).review,/Cần bạn xem lại.*2 lần sửa/)
})
test('A missing model can be replaced on the same anonymous gateway, and its failure is visible',async t=>{
 const calls=intercept(t,(_rec,arr)=>arr.length===1?new Response(null,{status:404}):null)
 const {events}=await read(await handle(request(packet),env))
 assert.notEqual(calls[0].model,calls[1].model)
 assert.equal(events.at(-1).done,true)
 assert.equal(events.filter(x=>x.meeting).at(-1).meeting.notes[0].action,'Chưa hoàn tất')
})
test('Do not retry shared gateway rate limits, switch hosts or use owner keys',async t=>{
 const calls=intercept(t,()=>new Response(null,{status:429}))
 const {events}=await read(await handle(request(packet),env))
 assert.match(events.at(-1).error,/giới hạn/)
 assert.equal(calls.length,1)
})
test('Do not claim five distinct models for duplicated or absent provider metadata',async t=>{
 intercept(t,({id})=>Response.json({model:id==='checker'?undefined:'common/model:free',choices:[{message:{content:id==='checker'?JSON.stringify(pass):id}}]}))
 const {events}=await read(await handle(request(packet),env))
 const final=events.filter(x=>x.meeting).at(-1).meeting
 assert.equal(final.distinct,1)
 assert.equal(final.members.checker.confirmed,false)
})
test('Reject cross-provider council selection and secrets before networking',async t=>{
 const calls=intercept(t)
 for(const overrides of [{provider:'sakarouter'},{provider:'horde'},{provider:'openai'},{key:'unexpected'},{model:'paid'},{action:'test'},{model:'not-allowed:free'}]){
   assert.equal((await handle(request({...packet,...overrides}),env)).status,400)
 }
 assert.equal(calls.length,0)
})
test('Independent calculator only accepts bounded integer expressions and JSON uses a parser',()=>{
 assert.equal(calculate('Tính (12 + 4) × 3 - 8 ÷ 2?'),44)
 assert.equal(calculate('4+5'),9)
 assert.equal(calculate('10/-5'),-2)
 for(const x of ['Tính 2/3','2 + 4 rồi mua 3','10++; throw 0','2.8 + 4.9','0/0','1 2+3','9007199254740992+1'])assert.equal(calculate(x),undefined)
 assert.equal(evidence('Chỉ gửi JSON','{"a":1,}').fixes.length,1)
 assert.equal(evidence('Chỉ gửi JSON','{"a":1}').fixes.length,0)
})
test('Reconnect to the encrypted response snapshot with meeting notes without rerunning any model',async t=>{
 const db=new Map()
 const cache={get:async id=>db.get(id),set:async(id,value)=>db.set(id,value),del:async id=>db.delete(id)}
 const calls=intercept(t)
 const ticket=randomBytes(32).toString('hex')
 const q=jobs(cache,null,secret)
 const {events}=await read(await q.request(request({...packet,ticket,action:'start'}),{}))
 q.stop()
 const other=jobs(cache,null,secret)
 const result=await read(await other.request(request({ticket,action:'watch'}),{}))
 assert.deepEqual(result.events[0].meeting,events.filter(x=>x.meeting).at(-1).meeting)
 assert.equal(result.events[0].meeting.distinct,5)
 assert.equal(calls.length,7)
 other.stop()
})
test('Reassign only an explicitly unavailable upstream model; respect retry instructions',async t=>{
 const busy=()=>new Response(JSON.stringify({error:{code:429,message:'Provider returned error'}}),{status:429})
 const calls=intercept(t,(_,arr)=>arr.length===1?busy():null)
 const {events}=await read(await handle(request(packet),env))
 assert.notEqual(calls[0].model,calls[1].model)
 assert.equal(events.at(-1).done,true)
})
test('One service-wide quota message ends the job immediately',async t=>{
 const calls=intercept(t,()=>new Response(JSON.stringify({error:{code:'PROMOTION_MODEL_LIMIT_REACHED'},error_type:'rate_limit_exceeded'}),{status:429,headers:{'x-should-retry':'false'}}))
 const {events}=await read(await handle(request(packet),env))
 assert.match(events.at(-1).error,/giới hạn/)
 assert.equal(calls.length,1)
})
test('A Retry-After must never be bypassed even for a busy upstream model',async t=>{
 const calls=intercept(t,()=>new Response(JSON.stringify({error:{code:429,message:'Provider returned error'}}),{status:429,headers:{'retry-after':'60'}}))
 const {events}=await read(await handle(request(packet),env))
 assert.match(events.at(-1).error,/giới hạn/)
 assert.equal(calls.length,1)
})

test('Simple greetings use one anonymous answer, without starting a council or forwarding secrets',async t=>{
 const calls=[]
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
   const body=JSON.parse(opts.body)
   assert.equal(url,'https://ai-gateway.kilo.ai/api/v1/chat/completions')
   assert.equal(body.model,packet.model)
   assert.equal(opts.headers.Authorization,undefined)
   assert.equal(opts.headers.cookie,undefined)
   calls.push(body.messages.at(-1).content)
   return response(body.model,'Chào bạn!')
 })
 for(const content of ['hi','Xin chào bạn 👋','Cảm ơn!','HELLO XOAN AI','hú b']){
   const n=calls.length
   const {events}=await read(await handle(request({...packet,messages:[{role:'user',content}]}),env))
   assert.equal(events.at(-1).done,true)
   assert.equal(events.map(e=>e.delta).join(''),'Chào bạn!')
   assert.equal(events.some(e=>e.meeting),false)
   assert.deepEqual(calls.slice(n),[content])
 }
 const bad=[{role:'user',content:'api_key=unit-test-only-12345'},{role:'assistant',content:'ok'},{role:'user',content:'hi'}]
 assert.equal((await handle(request({...packet,messages:bad}),env)).status,400)
 assert.equal(calls.length,5)
})
test('A greeting followed by a task still runs the public council',async t=>{
 const calls=intercept(t)
 const messages=[{role:'user',content:'Hi, hãy tính 19 + 24'}]
 const {events}=await read(await handle(request({...packet,messages}),env))
 assert.equal(events.at(-1).done,true)
 assert.equal(calls.length,7)
 assert.equal(events.filter(e=>e.meeting).at(-1).meeting.distinct,5)
})
