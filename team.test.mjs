import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {setTimeout as wait} from 'node:timers/promises'
import {runTeam,routeFor} from './team.mjs'
import {teamMemory} from './memory.mjs'
import {jobs} from './jobs.mjs'
import {handle} from './fosta.mjs'
import {roles,refinements,prompt} from './roles.mjs'

const signal=()=>new AbortController().signal
const messages=[{role:'user',content:'Có 10 bút, cho 4, thêm 2. Còn bao nhiêu?'}]
const report=(bad=[])=>JSON.stringify({scores:{lead:9,analyst:9,planner:9,writer:9,...Object.fromEntries(bad.map(id=>[id,6]))},fixes:bad.map(agent=>({agent,fix:'Sửa đơn vị thành bút'}))})
function storage(){
 const db=new Map()
 return {ready:()=>false,configured:false,onReady:()=>{},get:async id=>db.get(id),set:async(id,v)=>{db.set(id,structuredClone(v));return true},del:async id=>db.delete(id)}
}
test('Five complete role prompts and explicit routing rules',()=>{
 assert.equal(Object.keys(roles).length,5)
 for(const id of Object.keys(roles)){
  assert.equal(roles[id].checks.length,4)
  for(const part of ['JOB','INPUT','OUTPUT','DONE WELL','NEVER','ASK ME FIRST'])assert.ok(prompt(id).includes(part))
 }
 for(const [message,route] of [['Tính 12 + 3','Tính toán'],['Viết code JS','Mã nguồn'],['Dịch sang tiếng Pháp','Dịch'],['Viết bài đăng','Nội dung'],['Xin chào','Hỏi đáp']])assert.ok(routeFor(message).startsWith(route))
})
test('Graph splits independent nodes, joins once and reads approved memory',async()=>{
 let running=0,parallel=0
 const calls=[]
 const r=await runTeam(messages,async(id,input,system)=>{
   calls.push(id)
   if(id==='lead')assert.ok(system.includes(refinements.lead[0]))
   if(['analyst','planner'].includes(id)){running++;parallel=Math.max(parallel,running);await wait(12);running--}
   if(id==='writer'){assert.equal(input.analyst,'analyst');assert.equal(input.planner,'planner');return '8 bút'}
   if(id==='checker'){assert.equal(input.results.writer,'8 bút');return report()}
   return id
 },()=>{},signal(),{lead:refinements.lead[0]})
 assert.equal(r.answer,'8 bút');assert.equal(r.passed,true)
 assert.equal(calls.length,5);assert.equal(parallel,2)
})
for(const wrong of [['analyst'],['writer'],['lead'],['analyst','planner']])test('Only affected nodes receive exact fixes · '+wrong.join(' '),async()=>{
 const calls=[],fixed=[]
 let checks=0
 const r=await runTeam(messages,async(id,p)=>{
   calls.push(id)
   if(p.corrections){assert.deepEqual(p.corrections,['Sửa đơn vị thành bút']);fixed.push(id)}
   if(id==='checker')return report(checks++?[]:wrong)
   return id
 },()=>{},signal())
 assert.equal(r.passed,true)
 assert.deepEqual(fixed.sort(),wrong.sort())
 assert.equal(r.round,1)
 assert.equal(calls.filter(x=>x==='writer').length,2)
 if(wrong[0]==='analyst'&&wrong.length===1)assert.equal(calls.filter(x=>x==='planner').length,1)
})
test('Never exceed two rounds and show remaining issues',async()=>{
 let calls=0
 const r=await runTeam(messages,async id=>{calls++;return id==='checker'?report(['lead']):id},()=>{},signal())
 assert.equal(r.round,2);assert.equal(calls,15);assert.equal(r.passed,false)
 assert.match(r.info,/Cần bạn xem lại/);assert.match(r.info,/Sửa đơn vị/)
})
test('Reject invalid checker scores and do not silently approve',async()=>{
 const r=await runTeam(messages,async id=>id==='checker'?'{"scores":{},"fixes":[]}':id,()=>{},signal())
 assert.equal(r.passed,false);assert.match(r.info,/bản nháp/)
 assert.equal(r.trace.at(-1).checker,0)
})
test('Weekly proposal at Monday midnight Vietnam. Only one explicit decision changes prompt memory',()=>{
 let now=Date.parse('2026-12-27T16:59:59Z')
 const team=teamMemory(storage(),()=>now)
 for(const round of [0,1])team.record({round,passed:true,trace:[{lead:9,analyst:7,planner:8,writer:9,checker:10}]})
 assert.equal(team.status().pending,null)
 now+=1100
 const p=team.status().pending
 assert.equal(p.agent,'analyst');assert.equal(p.percent,50)
 assert.deepEqual(team.memory(),{})
 assert.equal(team.decide('old',true),false);assert.equal(team.decide(p.id,'yes'),false)
 assert.equal(team.decide(p.id,true),true);assert.equal(team.decide(p.id,true),false)
 assert.deepEqual(team.memory(),{analyst:refinements.analyst[0]})
 team.record({round:1,passed:true,trace:[{lead:6}]})
 now+=7*86400000
 assert.ok(team.decide(team.status().pending.id,false))
 assert.deepEqual(team.memory(),{analyst:refinements.analyst[0]});team.stop()
})
const secret=randomBytes(32).toString('hex')
const ticket=()=>randomBytes(32).toString('hex')
const packet={provider:'kilo',model:'kilo-auto/free',style:'team',messages}
const post=(q,action,id,env={},extra={},sig)=>q.request(new Request('https://localhost/api/work',{method:'POST',headers:{'x-xoan-client':'chat','content-type':'application/json'},body:JSON.stringify({action,ticket:id,...extra}),signal:sig}),env)
const delayed=async()=>{await wait(45);return new Response('{"delta":"8 bút"}\n{"done":true}\n')}
test('Closing the tab does not cancel work. Replay once across two viewers, cache recovery and erase',async()=>{
 const db=storage(),id=ticket(),ctrl=new AbortController()
 let n=0
 const q=jobs(db,null,secret,async()=>{n++;return delayed()})
 const initial=await post(q,'start',id,{},packet,ctrl.signal)
 assert.equal(initial.status,200)
 ctrl.abort()
 assert.equal((await post(q,'watch',ticket())).status,404)
 const second=await post(q,'start',id,{},packet)
 assert.match(await second.text(),/8 bút/)
 assert.equal(n,1)
 q.stop()
 const fresh=jobs(db,null,secret,delayed)
 assert.match(await (await post(fresh,'watch',id)).text(),/8 bút/)
 assert.equal((await post(fresh,'forget',id)).status,200)
 assert.equal((await post(fresh,'watch',id)).status,404)
 fresh.stop()
})
test('Private answers and prompt approvals require owner session, stop cancels generation',async()=>{
 const db=storage(),team=teamMemory(db),q=jobs(db,team,secret,delayed)
 const id=ticket(),owner={owner:true}
 const first=await post(q,'start',id,owner,{...packet,provider:'sakarouter'})
 assert.equal((await post(q,'watch',id)).status,403)
 assert.equal((await post(q,'stop',id)).status,403)
 assert.equal((await post(q,'weekly',id)).status,403)
 assert.equal((await post(q,'decide',id,{}, {approved:true})).status,403)
 assert.equal((await post(q,'weekly',id,owner)).status,200)
 assert.equal((await post(q,'stop',id,owner)).status,200)
 assert.match(await first.text(),/Đã dừng/)
 await wait(60)
 assert.doesNotMatch(await (await post(q,'watch',id,owner)).text(),/8 bút/)
 q.stop();team.stop()
})
test('Five team calls stay on the selected provider. No secret in visible response, approval or metrics',async t=>{
 const token='unit-test-saka-token-only'
 const provider='sakarouter',model='sh/deepseek-v4.1-flash-1214-free'
 const db=storage(),team=teamMemory(db),q=jobs(db,team,secret,handle)
 const env={owner:true,SAKAROUTER_API_KEY:token,XOAN_SESSION_SECRET:secret}
 let calls=0
 t.mock.method(globalThis,'fetch',async(url,opt)=>{
   calls++
   assert.equal(url,'https://sakarouter.tech/v1/chat/completions')
   const body=JSON.parse(opt.body)
   assert.equal(body.model,model)
   assert.equal(opt.headers.Authorization,'Bearer '+token)
   assert.ok(!opt.body.includes(token))
   return Response.json({choices:[{message:{content:body.messages[0].content.includes('scores')?report():'8 bút'}}]})
 })
 const out=await (await post(q,'start',ticket(),env,{...packet,provider,model})).text()
 assert.match(out,/Đã đạt/);assert.ok(!out.includes(token));assert.equal(calls,5)
 assert.equal(team.status().percent,100)
 assert.ok(!JSON.stringify(team.status()).includes('bút'))
 q.stop();team.stop()
})
test('Manually connected cookie survives browser restart for up to 30 days',async()=>{
 const req=new Request('https://localhost/api/xoan',{method:'POST',headers:{'content-type':'application/json','x-xoan-client':'chat'},body:JSON.stringify({action:'connect',provider:'hms',key:'unit-nonsecret-placeholder'})})
 const out=await handle(req,{XOAN_SESSION_SECRET:secret})
 assert.match(out.headers.get('set-cookie'),/Max-Age=2592000; HttpOnly; SameSite=Strict; Secure/)
})
