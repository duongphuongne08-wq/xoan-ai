import test from 'node:test'
import assert from 'node:assert/strict'
import {jobs} from './jobs.mjs'
import {handle,decodeStream} from './fosta.mjs'
import {secret,config,packet,request,ticket,store,settle,read,sse,delta} from './qa/fixture.mjs'
const env=config()
const ask=(p={})=>handle(request({...packet,action:'chat',...p}),env)
const text=async r=>(await Array.fromAsync(decodeStream(r))).join('')
for(const id of ['F02','F09','F10','F11','F12','J02','J06','F06 late','F08 stop'])test(id+' · Luna, real job relay, virtual clock',async t=>{
 t.mock.timers.enable({apis:['setTimeout','setInterval','Date'],now:1700000000000})
 t.mock.method(performance,'now',()=>Date.now()-1700000000000)
 const queue=jobs(store(),null,secret),tag=ticket(),calls=[],aborts=[],events=[]
 t.after(()=>queue.stop())
 let upstream,release,cancelled=0
 const send=(...v)=>upstream.enqueue(new TextEncoder().encode(sse(...v)))
 const tick=async ms=>{t.mock.timers.tick(ms);await settle()}
 const post=(action,more={})=>queue.request(request({action,ticket:tag,...more}),env)
 t.mock.method(globalThis,'fetch',async (url,o)=>{
  calls.push([new URL(url).pathname,JSON.parse(o.body)])
  return new Promise((resolve,reject)=>{
   const abort=()=>{aborts.push(performance.now());reject(o.signal.reason)}
   o.signal.addEventListener('abort',abort,{once:true})
   release=value=>{o.signal.removeEventListener('abort',abort);resolve(value)}
   if(!['F09','F06 late','F08 stop'].includes(id))resolve(new Response(new ReadableStream({start(c){upstream=c},cancel(){cancelled++}})))
  })
 })
 const response=await post('start',packet)
 const controller=response.body.getReader()
 const initial=JSON.parse(new TextDecoder().decode((await controller.read()).value).slice(6))
 assert.equal(initial.stage,'Đã nhận câu hỏi')
 controller.releaseLock()
 await settle()
 assert.equal(calls.length,1)
 assert.equal(calls[0][0],'/v1/responses')
 assert.equal(calls[0][1].model,packet.model)
 assert.deepEqual(calls[0][1].input,packet.messages)
 assert.equal(calls[0][1].store,false)
 if(id==='J02'){
   await response.body.cancel();send(delta('Chào'));await settle()
   const watching=read(await post('watch'))
   send(delta(' bạn'),'[DONE]')
   const out=await watching
   assert.equal(out[0].snapshot,true);assert.equal(out[0].delta,'Chào')
   assert.equal(out.map(e=>e.delta).join(''),'Chào bạn');assert.equal(calls.length,1)
   return
 }
 const reading=read(response,events)
 if(id==='F02'){
  send(delta('OK'),'[DONE]');await reading
  assert.equal(events.filter(e=>e.delta).length,1);assert.equal(events.at(-1).done,true)
  assert.equal(events.at(-1).metrics.attempts.length,1);return
 }
 if(id==='J06'||id==='F08 stop'){
   if(id==='J06'){send(delta('Chào'));await settle()}
   const result=await (await post('stop')).json()
   assert.ok(result.stopped);assert.ok((await (await post('stop')).json()).stopped)
   if(id==='F08 stop')release(Response.json({error:{message:'unsupported reasoning.effort'}},{status:400}))
   await reading;await settle()
   assert.equal(events.at(-1).code,'STOPPED');assert.equal(calls.length,1);assert.equal(aborts.length,1)
   return
 }
 if(id==='F10')send({choices:[{delta:{role:'assistant',reasoning_content:'invisible'}}]},delta('  '))
 await tick(9999);assert.ok(!events.some(e=>e.stage?.includes('chậm')))
 await tick(1);assert.match(events.at(-1).stage,/chậm/)
 if(id==='F10')send({type:'ping'})
 if(id==='F06 late')release(Response.json({error:{code:'endpoint_not_found'}},{status:404}))
 await settle();await tick(19000)
 if(id==='F11'||id==='F12')send(delta('A'))
 if(id==='F10')send({type:'ping'},delta('\n'))
 await settle();await tick(999);assert.equal(aborts.length,0)
 await tick(1)
 if(id==='F11'){
   for(let i=0;i<4;i++){await tick(25000);send(delta(' A'));await settle()}
   send({type:'response.completed',response:{output_text:'A A A A A'}})
   await reading
   assert.equal(events.map(e=>e.delta).join(''),'A A A A A')
   assert.equal(events.at(-1).done,true);assert.equal(events.at(-1).metrics.S6,130000)
   assert.deepEqual(aborts,[])
 }else{
   if(id==='F12'){
    await tick(43000);send(delta(' '),{type:'ping'});await settle()
    await tick(999);assert.equal(aborts.length,0);await tick(1)
    assert.equal(events.map(e=>e.delta).join(''),'A ')
   }
   await reading
   assert.equal(events.at(-1).code,id==='F12'?'IDLE_TIMEOUT':'FIRST_TIMEOUT')
   assert.deepEqual(aborts,[id==='F12'?74000:30000])
   if(id==='F10'||id==='F12')assert.equal(cancelled,1)
 }
 assert.equal(calls.length,id==='F06 late'?2:1)
 assert.equal(events.filter(e=>e.done||e.error).length,1)
 await tick(320000)
 assert.equal(events.filter(e=>e.done||e.error).length,1)
})
test('F05 F06 F07 F08 F13 · bounded retry policy and safe messages',async t=>{
 let list=[],calls=[]
 t.mock.method(globalThis,'fetch',async (url,o)=>{calls.push([url,JSON.parse(o.body)]);return list.shift()||Response.json({output_text:'ok'})})
 for(const status of [404,405,501]){
  for(const protocol of ['auto','responses','chat']){
   calls=[];list=[Response.json({error:{code:'endpoint_not_found'}},{status})]
   const r=await ask({protocol});await r.text()
   assert.equal(calls.length,protocol==='auto'?2:1)
   if(protocol==='auto')assert.match(calls[1][0],/chat\/completions$/)
  }
 }
 for(const status of [400,401,402,403,404,405,408,413,422,429,500,501,502,503]){
   calls=[];list=[new Response('no',{status,headers:status===429?{'retry-after':'51'}:{}})]
   const r=await ask(),body=await r.json()
   assert.equal(r.status,status);assert.equal(body.code,'PROVIDER_'+status)
   assert.equal(calls.length,1)
   if(status===429)assert.equal(body.retryAfter,51)
   if(status===401)assert.equal(body.source,'server')
 }
 calls=[];list=[Response.json({error:{code:'model_not_found',message:'Model unavailable'}},{status:404})]
 assert.equal((await (await ask()).json()).code,'MODEL_NOT_FOUND');assert.equal(calls.length,1)
 for(const status of [400,422]){
  calls=[];list=[Response.json({error:{code:'endpoint_not_found'}},{status:404}),Response.json({error:{message:'Invalid value reasoning_effort'}},{status})]
  assert.equal((await ask()).status,status);assert.equal(calls.length,2)
 }
})
test('F03 F04 S03 S04 S05 · UTF-8, whitespace, one terminal event and complete-only',async()=>{
 const first='Chào ',last='Phương! 🙌\n  x\n'
 const bytes=new TextEncoder().encode(': keep\n\nevent: response.output_text.delta\r\ndata: '+JSON.stringify({delta:first})+'\r\n\r\n'+sse(delta(last))+'data: '+JSON.stringify({type:'response.completed',response:{output_text:first+last}}))
 assert.equal(await text(new Response(new ReadableStream({start(c){for(const b of bytes)c.enqueue(Uint8Array.of(b));c.close()}}))),first+last)
 assert.equal(await text(new Response(sse({choices:[{delta:{content:first}}]},{choices:[{delta:{content:last},finish_reason:'stop'}]},'[DONE]'))),first+last)
 assert.equal(await text(new Response(sse({type:'response.completed',response:{output_text:'Chào Phương!'}}))),'Chào Phương!')
 assert.equal(await text(new Response('data: {"choices":\ndata: [{"delta":{"content":"abc"}}]}\n\ndata: [DONE]')),'abc')
})
test('S06 S10 · reject empty, length, malformed, failed or interrupted; display refusal',async()=>{
 for(const r of [new Response(''),Response.json({output_text:' '}),new Response('<html></html>'),new Response('data: {bad'),new Response(sse(delta('X'))),new Response(sse({type:'response.failed'})),new Response(sse(delta('A'),{type:'response.incomplete'})),Response.json({choices:[{message:{content:'partial'},finish_reason:'length'}]})])await assert.rejects(text(r))
 assert.equal(await text(Response.json({choices:[{message:{refusal:'Từ chối'}}]})),'Từ chối')
})
test('F14 · probe reports server latency, does not stream test content',async t=>{
 t.mock.method(globalThis,'fetch',async()=>Response.json({output_text:'OK'}))
 const events=await read(await ask({action:'test'}))
 assert.ok(events.some(x=>Number.isFinite(x.firstMs)));assert.ok(!events.some(x=>x.delta));assert.ok(events.at(-1).done)
})
test('F06 · preferred protocol isolated by device, key, model and ten-minute expiry',async t=>{
 t.mock.timers.enable({apis:['Date']})
 const routes=[]
 t.mock.method(globalThis,'fetch',async url=>{
  routes.push(new URL(url).pathname)
  return Response.json({output_text:'OK'})
 })
 const probe=async(viewer,p={},change={})=>read(await handle(request({...packet,action:'chat',...p}),{...env,viewer,...change}))
 await probe('a',{protocol:'chat'});await probe('a');await probe('b')
 await probe('a',{model:'gpt-6.2-sol'})
 t.mock.timers.tick(600001);await probe('a')
 await probe('a',{protocol:'chat'})
 await probe('a',{preferChat:true},{FOSTA_API_KEY:'unit-sentinel-new-key'})
 assert.deepEqual(routes.map(x=>x.endsWith('responses')?'r':'c'),['c','c','r','r','r','c','r'])
})

for(const [provider,model,seconds] of [
 ['kilo','kilo-auto/free',20],['vireonix','auto',20],['horde','koboldcpp/Qwen4-35B-A3B',40]
])test(provider+' · quick anonymous chat shows a warning and ends a silent call without a retry',async t=>{
 t.mock.timers.enable({apis:['setTimeout','setInterval','Date'],now:1700000000000})
 const events=[],calls=[]
 const queue=jobs(store(),null,secret)
 t.after(()=>queue.stop())
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
   calls.push(url)
   assert.equal(opts.headers.Authorization,undefined)
   return new Promise((_,reject)=>opts.signal.addEventListener('abort',()=>reject(opts.signal.reason),{once:true}))
 })
 const body={...packet,provider,model,action:'start',ticket:ticket()}
 const stream=read(await queue.request(request(body),env),events)
 const tick=async ms=>{t.mock.timers.tick(ms);await settle()}
 await settle()
 assert.equal(calls.length,1)
 await tick(7999)
 assert.ok(!events.some(e=>e.stage?.includes('chậm')))
 await tick(1)
 assert.ok(events.some(e=>e.stage?.includes('chậm')))
 await tick(seconds*1000-8001)
 assert.ok(!events.some(e=>e.error))
 await tick(1)
 await stream
 assert.equal(events.at(-1).code,'FIRST_TIMEOUT')
 assert.ok(events.at(-1).error.includes(seconds+' giây'))
 assert.equal(calls.length,1)
})
