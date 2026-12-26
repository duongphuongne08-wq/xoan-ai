import test from 'node:test'
import assert from 'node:assert/strict'
import {jobs} from './jobs.mjs'
import {runTeam} from './team.mjs'
import {teamMemory} from './memory.mjs'
import {sanitizeMeeting} from './notes.mjs'
import {getProvider} from './providers.mjs'
import {config,key,packet,request,read,secret,settle,store,ticket} from './qa/fixture.mjs'
const f={provider:'fosta',model:packet.model,protocol:'auto'}
const slot=provider=>({provider,model:getProvider(provider).models[0]})
const s=slot('sakarouter')
const roles={lead:f,analyst:s,planner:s,writer:f,checker:{...f,protocol:'chat'}}
const approved={scores:{lead:9,analyst:9,planner:9,writer:9},fixes:[]}
const owner={...config(['fosta','sakarouter','hms','zenmux']),viewer:'owner-device'}
const guest=config([],false)
const start=(plan,extra={})=>({...packet,action:'start',ticket:ticket(),style:'privateCouncil',consent:true,configId:plan.id,version:plan.version,...extra})
function prepare(t,respond){
 const db=store(),queue=jobs(db,null,secret)
 const post=(data,env=owner)=>queue.request(request(data),env)
 const save=(plan=roles,env=owner)=>post({action:'configureCouncil',consent:true,roles:plan},env)
 const calls=[]
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
   const body=JSON.parse(opts.body),item=(body.input||body.messages).at(-1)
   const data=JSON.parse(item.content)
   const role=data.results?'checker':data.own?'peer':data.analyst?'writer':data.lead?'branch':'lead'
   calls.push({url,body,opts,role,data})
   const custom=await respond?.(calls.at(-1),calls)
   if(custom instanceof Response)return custom
   const text=custom||(role==='checker'?JSON.stringify(approved):role==='writer'?'408':role)
   return Response.json({model:body.model,choices:[{message:{content:text}}]})
 })
 t.after(()=>queue.stop())
 return {post,save,calls}
}
test('C10 C11 · two services, role-scoped credentials, immutable snapshot, guest denied',async t=>{
 const {post,save,calls}=prepare(t)
 for(const action of ['loadCouncil','configureCouncil','weekly','decide'])assert.equal((await post({action,roles,owner:true},guest)).status,403)
 assert.equal((await post(start({}),guest)).status,403)
 for(const invalid of [{...roles,planner:slot('kilo')},{...roles,writer:{...f,key:'bad'}},{...roles,analyst:{...s,model:'other'}},{...roles,checker:null}]){
   assert.equal((await save(invalid)).status,400)
 }
 const plan=(await (await save()).json()).config
 assert.ok(!JSON.stringify(plan).includes('unit-sentinel'))
 const denied=await post(start(plan),config(['fosta']))
 assert.ok(!denied.ok)
 const missing=await post(start(plan),{...owner,SAKAROUTER_API_KEY:''})
 assert.match((await missing.json()).error,/Phân tích/)
 assert.equal(calls.length,0)
 const payload=start(plan)
 const events=await read(await post(payload))
 assert.equal(events.at(-1).done,true)
 assert.equal(events.at(-1).metrics.attempts.length,7)
 assert.equal(calls.length,7)
 assert.equal(events.filter(e=>e.meeting).at(-1).meeting.distinct,2)
 for(const {opts,role,url,body} of calls){
   const target=['peer','branch'].includes(role)?'sakarouter':'fosta'
   assert.equal(opts.headers.Authorization,'Bearer '+key(target))
   assert.equal(url,getProvider(target).base+(target==='fosta'&&role!=='checker'?'/responses':'/chat/completions'))
   assert.ok(!(opts.headers.cookie||opts.headers.Cookie))
   assert.equal(body.model,target==='fosta'?f.model:s.model)
   assert.ok(!opts.body.includes('unit-sentinel'))
 }
 assert.ok(!JSON.stringify(events).includes('unit-sentinel'))
 for(const action of ['watch','stop','forget','start'])assert.equal((await post({...payload,action,style:'fast'},guest)).status,403)
 await save({...roles,analyst:slot('hms'),planner:slot('zenmux')})
 assert.equal((await post(start(plan))).status,409)
 assert.equal(calls.length,7)
})
test('C10 · changing the next roster cannot redirect in-flight roles or their peer reviews',async t=>{
 let release
 const {calls,save,post}=prepare(t,async({role},list)=>{
   if(role==='lead'&&list.length===1)await new Promise(r=>{release=r})
 })
 const plan=(await (await save()).json()).config
 const reading=read(await post(start(plan)))
 for(let i=0;i<100&&!release;i++)await settle()
 assert.ok(release)
 const next=(await (await save({...roles,analyst:slot('hms'),planner:slot('zenmux')})).json()).config
 release()
 assert.ok((await reading).at(-1).done)
 assert.equal(calls.filter(c=>c.url.startsWith(getProvider('sakarouter').base)).length,4)
 assert.ok((await read(await post(start(next)))).at(-1).done)
 for(const id of ['hms','zenmux'])assert.equal(calls.filter(c=>c.opts.headers.Authorization==='Bearer '+key(id)).length,2)
})
for(const [tag,input,bad,good] of [['C03','17 × 24 bằng bao nhiêu?','409','408'],['C04','Chỉ trả JSON','not JSON','{"ok":true}']])
test(tag+' · evidence overrides high grades and returns to writer',async t=>{
 const {post,save,calls}=prepare(t,({role,data})=>role==='writer'?data.corrections?good:bad:null)
 const plan=(await (await save()).json()).config
 const result=await read(await post(start(plan,{messages:[{role:'user',content:input}]})))
 assert.equal(calls.length,9)
 assert.equal(result.find(x=>x.delta).delta,good)
 assert.ok(result.at(-1).done);assert.match(result.find(x=>x.review).review,/1 lần sửa/)
})
test('C05 · checker rejects missing, unbounded, wrong, extra, sensitive and uncorrected fields',async()=>{
 for(const value of [{scores:{}},{...approved,scores:{...approved.scores,lead:11}},{...approved,fixes:[{agent:'bad',fix:'Sửa lỗi'}]},
 {...approved,scores:{...approved.scores,writer:6}},{...approved,extra:1},{...approved,fixes:[{agent:'lead',fix:'authorization: Bearer '+key('test')}]}]){
  const result=await runTeam(packet.messages,async id=>id==='checker'?JSON.stringify(value):id,()=>{},new AbortController().signal)
  assert.equal(result.passed,false);assert.match(result.info,/bản nháp/)
 }
})
test('C06 C07 · high scores with open issues require changes; invalidate stale peer comments',async t=>{
 const {post,save,calls}=prepare(t,({role})=>role==='checker'?JSON.stringify({...approved,fixes:[{agent:'analyst',fix:'Sửa lại đơn vị'}]}):null)
 const plan=(await (await save()).json()).config
 const events=await read(await post(start(plan)))
 const writers=calls.filter(x=>x.role==='writer')
 assert.equal(writers.length,3)
 assert.equal(writers[1].data.peerFeedback,null)
 assert.equal(calls.filter(x=>x.role==='branch').length,4)
 assert.ok(events.find(x=>x.draft));assert.match(events.find(x=>x.review).review,/Bản nháp.*2 lần sửa/)
})
test('J06 · stop both live peer reviews and block writer',async t=>{
 let cancelled=0,ready
 const peers=new Promise(r=>{ready=r})
 const {post,save,calls}=prepare(t,({role,opts},list)=>{
  if(role==='peer')return new Promise((_,reject)=>{
    opts.signal.addEventListener('abort',()=>{cancelled++;reject(opts.signal.reason)},{once:true})
    if(list.filter(x=>x.role==='peer').length===2)ready()
  })
 })
 const data=start((await (await save()).json()).config)
 const result=read(await post(data))
 await peers
 assert.equal((await post({action:'stop',ticket:data.ticket})).status,200)
 assert.equal((await result).at(-1).code,'STOPPED');await settle()
 assert.equal(cancelled,2);assert.equal(calls.length,5)
})
test('C08 · exclude duplicate, auto and unknown metadata and strip unsafe notes',()=>{
 const members={}
 for(const [agent,m] of Object.entries({lead:'model',analyst:'model:free',planner:'auto',writer:'kilo-auto/free',checker:''}))members[agent]={model:m,confirmed:true}
 const m=sanitizeMeeting({members,distinct:5,notes:[{agent:'writer',text:'<think>hidden</think>ok'},{agent:'planner',text:'api_key='+key('fake')}]})
 assert.equal(m.distinct,1)
 assert.deepEqual(m.notes.map(n=>n.text),['ok',''])
})
test('C12 · queued Monday suggestions, rejection, approval, idle week',()=>{
 let now=Date.parse('2026-12-27T16:59:59Z')
 const db=store(),team=teamMemory(db,()=>now)
 const add=role=>team.record({trace:[{[role]:6}],passed:false,round:1})
 add('analyst');now+=1000
 const a=team.status().pending
 add('writer');now+=604800000
 assert.deepEqual(team.status().pending,a);assert.deepEqual(team.memory(),{})
 assert.ok(team.decide(a.id,false));assert.deepEqual(team.memory(),{})
 const b=team.status().pending;assert.equal(b.agent,'writer')
 assert.ok(team.decide(b.id,true));assert.equal(team.memory().writer,b.change)
 now+=604800000;assert.equal(team.status().pending,null)
 team.stop()
})
