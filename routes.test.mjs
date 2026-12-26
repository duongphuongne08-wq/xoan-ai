import test from 'node:test'
import assert from 'node:assert/strict'
import {handle} from './fosta.mjs'
import {providers,freeChats,getProvider,pinned} from './providers.mjs'
import {variableNames} from './server-keys.mjs'
import {key,config,packet,request,read,sse,delta} from './qa/fixture.mjs'
import matrix from './qa/routes.json' with {type:'json'}
const env=config(providers.map(x=>x.id))
env.CLOUDFLARE_ACCOUNT_ID='a'.repeat(32)
const ask=(id,model,protocol)=>handle(request({...packet,action:'chat',provider:id,model,protocol}),env)
test('S01 · exact reference provider registry and all aliases',()=>{
 assert.equal(matrix.length,36)
 assert.equal(matrix.flatMap(row=>row.urls).length,37)
 assert.deepEqual(matrix.map(x=>x.id).sort(),[...providers,...freeChats].map(x=>x.id).sort())
 for(const {id,models,keys} of matrix){
  assert.deepEqual(getProvider(id).models,models)
  if(keys.length)assert.deepEqual(variableNames(id),keys)
 }
})
for(const {id,urls,models,keys} of matrix)for(const endpoint of urls){
 const wire=endpoint.endsWith('/responses')?'responses':id==='anthropic'?'messages':id==='ollama'?'ollama':'chat'
 test('S01 S07 · '+id+' · '+wire,async t=>{
  const calls=[]
  t.mock.method(globalThis,'fetch',async(url,o)=>{
   calls.push({url,...o})
   if(wire==='ollama')return new Response('{"message":{"content":"Đ"},"done":false}\n{"message":{"content":"ủ"},"done":true}',{headers:{'content-type':'application/x-ndjson'}})
   if(wire==='messages')return new Response(sse({type:'content_block_delta',delta:{type:'text_delta',text:'Đủ'}},{type:'message_stop'}))
   if(wire==='responses')return new Response(sse(delta('Đủ'),{type:'response.completed'}))
   return new Response(sse({choices:[{delta:{content:'Đủ'},finish_reason:'stop'}]},'[DONE]'))
  })
  const events=await read(await ask(id,models[0],wire))
  assert.equal(calls.length,1)
  const {url,body,method,headers,redirect}=calls[0]
  assert.equal(url,endpoint.replace('{account}',env.CLOUDFLARE_ACCOUNT_ID))
  assert.equal(method,'POST');assert.equal(redirect,'error')
  assert.equal(headers['Content-Type'],'application/json')
  assert.equal(headers.Authorization,keys.length&&id!=='anthropic'?'Bearer '+key(id):undefined)
  assert.equal(headers['x-api-key'],id==='anthropic'?key(id):undefined)
  if(id==='anthropic')assert.equal(headers['anthropic-version'],'2026-10-21')
  assert.ok(!headers.cookie&&!headers.Cookie&&!body.includes('unit-sentinel'))
  const b=JSON.parse(body)
  assert.equal(b.model,models[0]);assert.ok(b.stream)
  assert.equal((wire==='responses'?b.input:b.messages).at(-1).content,'hi')
  assert.equal(events[0].protocol,wire);assert.equal(events.map(e=>e.delta).join(''),'Đủ')
  assert.deepEqual(events.filter(e=>e.error||e.done),[{done:true}])
 })
}
test('S02 S07 C01 · reject wrong account, unlisted fixed ID and public file before network',async t=>{
 const fail=t.mock.method(globalThis,'fetch',()=>{throw Error()})
 for(const p of providers.filter(p=>pinned(p.id)))assert.equal((await ask(p.id,'other')).status,400)
 assert.equal((await handle(request({...packet,action:'chat',provider:'cloudflare'}),{...env,CLOUDFLARE_ACCOUNT_ID:'xxx'})).status,401)
 for(const p of freeChats)assert.equal((await handle(request({...packet,provider:p.id,model:p.models[0],action:'chat',file:{name:'fake.txt'}}),env)).status,400)
 assert.equal(fail.mock.callCount(),0)
})
test('S10 · refusal, reported model and no synthetic metadata',async t=>{
 let model
 t.mock.method(globalThis,'fetch',async()=>Response.json({model,choices:[{message:{refusal:'Tôi từ chối.'},finish_reason:'stop'}]}))
 for(model of [undefined,'other/model']){
  const events=await read(await ask('fosta','gpt-6-luna','chat'))
  assert.equal(events.find(e=>e.served)?.served,model)
  assert.ok(events.some(e=>e.refusal));assert.equal(events.find(e=>e.delta).delta,'Tôi từ chối.')
 }
})
