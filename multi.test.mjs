import test from 'node:test'
import assert from 'node:assert/strict'
import {handle,decodeStream} from './fosta.mjs'
import {providers,getProvider,publicCatalogs,secretLike} from './providers.mjs'
import {validModel} from './models.mjs'

const env={XOAN_SESSION_SECRET:'for-unit-tests-only'.repeat(3)}
const secret='fictional-unit-test-key-only'
const account='f'.repeat(32)
function call(p,cookie='',owner='first',options=env){
 return handle(new Request('https://xoan.example/api/xoan',{method:'POST',headers:{
   'x-xoan-client':'chat','content-type':'application/json',cookie,accept:'text/event-stream','oai-authenticated-user-id':owner
 },body:JSON.stringify(p)}),options)
}
const setup=(provider,key=secret)=>({provider,action:'connect',key,...(provider==='cloudflare'?{account}:{})})
const cookieOf=r=>r.headers.get('set-cookie')?.split(';')[0]
const ask=(p,model=getProvider(p).models[0])=>({provider:p,model,action:'chat',style:'fast',messages:[{role:'user',content:'Chào bạn'}]})
const sse=(...events)=>new Response(events.map(e=>'data: '+JSON.stringify(e)+'\n\n').join(''),{headers:{'Content-Type':'text/event-stream'}})
test('registry: 33 explicit HTTPS destinations with valid models, no URL input',()=>{
 assert.equal(providers.length,33)
 assert.equal(new Set(providers.map(p=>p.id)).size,providers.length)
 for(const p of providers){
  for(const x of [p.base,p.keys,p.docs]){
   const u=new URL(x)
   assert.equal(u.protocol,'https:')
   assert.ok(!u.username&&!u.password&&!u.port)
  }
  assert.ok(p.models.length)
  for(const m of p.models)assert.ok(validModel(m)&&!secretLike(m),m)
 }
})
for(const p of providers)test('chat and connection lifecycle · '+p.id,async t=>{
 const fetched=[]
 t.mock.method(globalThis,'fetch',async(url,opt)=>{
  const body=opt.body?JSON.parse(opt.body):null
  fetched.push({url,opt,body})
  if(!body)return Response.json({data:[{id:p.models[0]}]})
  if(p.id==='anthropic')return sse({type:'content_block_delta',delta:{type:'text_delta',text:'Chào'}},{type:'message_stop'})
  if(p.mode==='ollama')return new Response('{"message":{"content":"Chà"},"done":false}\n{"message":{"content":"o"},"done":true}\n',{headers:{'Content-Type':'application/x-ndjson'}})
  if(p.mode==='responses'||p.mode==='auto')return sse({type:'response.output_text.delta',delta:'Chào'},{type:'response.completed'})
  return sse({choices:[{delta:{content:'Chào'},finish_reason:'stop'}]})
 })
 const conn=await call(setup(p.id))
 assert.equal(conn.status,200)
 const cookie=cookieOf(conn)
 assert.ok(cookie&&!cookie.includes(secret))
 assert.ok(!(await conn.text()).includes(secret))
 assert.equal((await (await call({provider:p.id,action:'session',quick:true},cookie)).json()).connected,true)
 const response=await call({...ask(p.id),baseURL:'https://bad.invalid/',endpoint:'file:///tmp',protocol:p.mode==='auto'?'auto':'responses'},cookie)
 assert.equal(response.status,200)
 const text=await response.text()
 assert.equal(text.split('\n').filter(x=>x.startsWith('data: ')).map(x=>JSON.parse(x.slice(6)).delta||'').join(''),'Chào')
 assert.match(text,/"done":true/)
 assert.ok(!text.includes(secret))
 const auth=p.id==='anthropic'?secret:'Bearer '+secret
 for(const item of fetched){
  assert.equal(item.opt.redirect,'error')
  assert.equal(item.opt.headers[p.id==='anthropic'?'x-api-key':'Authorization'],auth)
  assert.ok(!item.url.includes(secret))
  assert.ok(item.url.startsWith(p.base.replace('{account}',account)+'/'))
 }
 const last=fetched.at(-1)
 const end={chat:'/chat/completions',ollama:'/chat',auto:'/responses',responses:'/responses',messages:'/messages'}[p.mode]
 assert.equal(last.url,p.base.replace('{account}',account)+end)
 assert.ok(last.body.stream)
 assert.equal(last.body.model,p.models[0])
 assert.equal((last.body.input||last.body.messages).at(-1).content,'Chào bạn')
 if(p.id==='gemini')assert.equal(last.body.reasoning_effort,'minimal')
 if(p.id==='anthropic'){assert.ok(last.body.max_tokens>0&&last.body.system);assert.ok(last.opt.headers['anthropic-version']);assert.equal(last.opt.headers.Authorization,undefined)}
 if(p.id==='deepseek')assert.equal(last.body.thinking.type,'disabled')
 const probe=await call({provider:p.id,action:'test',model:p.models[0]},cookie)
 assert.equal(probe.status,200)
 const sample=await probe.text()
 assert.match(sample,/"done":true/);assert.doesNotMatch(sample,/Chào/)
 assert.equal((fetched.at(-1).body.messages||fetched.at(-1).body.input).at(-1).content,'Reply with just OK.')
 assert.match((await call({provider:p.id,action:'disconnect'},cookie)).headers.get('set-cookie'),/Max-Age=0/)
})
test('active keys, renamed cookies, account isolation, Fosta environment isolation',async t=>{
 let calls=0
 t.mock.method(globalThis,'fetch',async()=>{calls++;return Response.json({data:[]})})
 const a=cookieOf(await call(setup('gemini')))
 const b=cookieOf(await call(setup('groq','another-dummy-key')))
 const both=a+'; '+b
 assert.deepEqual((await (await call({action:'connections'},both)).json()).active.sort(),['gemini','groq'])
 assert.equal((await call(ask('openrouter'),both)).status,401)
 assert.equal((await call(ask('groq'),a.replace('xoan_key_gemini','xoan_key_groq'))).status,401)
 assert.equal((await call(ask('groq'),both,'another')).status,401)
 assert.equal((await call(ask('gemini'),'','first',{...env,FOSTA_API_KEY:secret})).status,401)
 assert.equal(calls,2)
})
test('no fetch on invalid provider, wrong recognizable key, bad account or exposed secret',async t=>{
 let calls=0
 t.mock.method(globalThis,'fetch',async()=>{calls++;return Response.json({data:[]})})
 for(const id of ['constructor','__proto__','http://127.0.0.1',[],{},null])assert.equal((await call(setup(id))).status,400)
 for(const account of ['abc','/'.repeat(32),'x'.repeat(32),'a'.repeat(31)+'?'])assert.equal((await call({...setup('cloudflare'),account})).status,400)
 for(const key of ['gsk_','sk-or-','sk-ant-','AIza','hf_','github_pat_'])assert.equal((await call(setup('deepseek',key+secret))).status,400)
 const c=cookieOf(await call(setup('cohere')))
 for(const id of ['../escape','http://x.com','?key=x','sk-ant-'+secret])assert.equal((await call(ask('cohere',id),c)).status,400)
 for(const x of ['gsk_'+secret,'AIza'+secret,secret])assert.equal((await call({...ask('cohere'),messages:[{role:'user',content:x}]},c)).status,400)
 assert.equal(calls,0)
})
test('public discovery uses anonymous allowlist and removes non-chat models',async t=>{
 const calls=[]
 t.mock.method(globalThis,'fetch',async(url,o)=>{
  calls.push([url,o])
  return Response.json({data:[{id:'good'},{id:'model:free'},{id:'image',architecture:{output_modalities:['image']}},{id:'tts-only'},{id:'bad id'},{id:'good'}]})
 })
 const c=cookieOf(await call(setup('cohere')))
 for(const provider of publicCatalogs.keys()){
  const r=await call({action:'discover',provider},c)
  assert.deepEqual((await r.json()).models,['good','model:free'])
 }
 assert.equal((await call({action:'discover',provider:'openai'},c)).status,400)
 assert.equal(calls.length,7)
 for(const [url,o] of calls){
  assert.equal(o.method,'GET')
  assert.equal(o.headers.Authorization,undefined);assert.equal(o.headers['x-api-key'],undefined)
  assert.ok(!url.includes(secret))
 }
})
test('no automatic provider switching on denial, quota exhaustion or outage',async t=>{
 let count=0,status=401
 t.mock.method(globalThis,'fetch',async(url,o)=>{count++;return new Response(secret,{status})})
 const c=cookieOf(await call(setup('cohere')))
 for(status of [400,401,402,403,404,429,500,503]){
  const n=count,r=await call(ask('cohere'),c)
  assert.equal(r.status,status)
  assert.ok(!(await r.text()).includes(secret))
  assert.equal(count,n+1)
 }
})
test('realistic split UTF-8, hidden thoughts and incomplete streams',async()=>{
 const enc=new TextEncoder(),text=async r=>{let value='';for await(const s of decodeStream(r))value+=s;return value}
 const bytes=enc.encode('data: {"choices":[{"delta":{"reasoning_content":"hidden"}}]}\r\ndata: {"choices":[{"delta":{"content":"Tốt 🙌"}}]}\n\ndata: [DONE]\n\n')
 const data=new ReadableStream({start(c){for(const x of bytes)c.enqueue(Uint8Array.of(x));c.close()}})
 assert.equal(await text(new Response(data)),'Tốt 🙌')
 await assert.rejects(text(sse({type:'response.output_text.delta',delta:'partial'})))
 await assert.rejects(text(sse({type:'error',error:{message:secret}})),/upstream/)
})
test('Gemini Neon preserves ID, non-Fosta API cannot be forced to Responses',async t=>{
 let last
 t.mock.method(globalThis,'fetch',async(url,o)=>{last=[url,o];return o.body?Response.json({choices:[{message:{content:'Neon'}}]}):Response.json({data:[]})})
 const c=cookieOf(await call(setup('gemini')))
 const response=await call({...ask('gemini','gemini-4-neon'),protocol:'responses'},c)
 assert.match(await response.text(),/Neon/)
 assert.equal(last[0],'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions')
 assert.equal(JSON.parse(last[1].body).reasoning_effort,'low')
 assert.equal(JSON.parse(last[1].body).model,'gemini-4-neon')
})

