import test from 'node:test'
import assert from 'node:assert/strict'
import {handle,decodeStream} from './fosta.mjs'
const env={XOAN_SESSION_SECRET:'A'.repeat(64)}
const fake='example-placeholder-for-offline-tests'
const mock=(parts,options={})=>new Response(new ReadableStream({start(c){for(const p of parts)c.enqueue(new TextEncoder().encode(p));c.close()}}),options)
const req=(payload,cookie='',opts={})=>new Request('https://example.test/api/xoan',{method:'POST',headers:{'content-type':'application/json','x-xoan-client':'chat',cookie,...opts},body:JSON.stringify(payload)})
const act=(payload,cookie='',headers)=>handle(req(payload,cookie,headers),env)
const m={action:'chat',model:'gpt-6.2-sol',messages:[{role:'user',content:'Xin chào'}]}
const getText=async r=>{let s='';for await(const chunk of decodeStream(r))s+=chunk;return s}
test('no access without credentials and no cross-origin login',async()=>{
 assert.equal((await act(m)).status,401)
 assert.equal((await act({action:'connect',key:fake},'',{'sec-fetch-site':'cross-site'})).status,403)
 assert.equal((await act({action:'connect',key:'xx'})).status,400)
 assert.equal((await act({action:'session'})).headers.get('cache-control'),'private, no-store')
})
test('streaming Responses, Chat Completions and JSON',async()=>{
 assert.equal(await getText(mock(['data: {"type":"response.output_text.de','lta","delta":"Chào "}\r','\ndata: {"type":"response.output_text.delta","delta":"Phương"}\n','data: {"type":"response.completed"}\n'])),'Chào Phương')
 assert.equal(await getText(mock(['data: {"choices":[{"delta":{"content":"a"}}]}\n\n','data: {"choices":[{"delta":{"content":"b"}}]}\ndata: [DONE]\n'])),'ab')
 assert.equal(await getText(Response.json({output:[{content:[{text:'học'}]}]})),'học')
 assert.equal(await getText(Response.json({choices:[{message:{content:'Được'}}]})),'Được')
 await assert.rejects(getText(mock(['data: {"type":"response.output_text.delta","delta":"x"}\n'])))
 await assert.rejects(getText(mock(['data: {"error":{"message":"ignored"}}\n'])))
})
test('secret is not returned, scope enforced, fallback works without resending denied requests',async t=>{
 const calls=[]
 let result=()=>Response.json({data:[{id:'gpt-6.2-sol'},{id:'claude-sonnet-5'},{id:'bad id'}]})
 t.mock.method(globalThis,'fetch',async(url,o)=>{
   assert.equal(o.headers.Authorization,'Bearer '+fake)
   assert.equal(o.redirect,'error')
   assert.ok(url.startsWith('https://codex.fosta.app/v1/'))
   calls.push(url)
   return result(url,o)
 })
 const con=await act({action:'connect',key:fake})
 const set=con.headers.get('set-cookie')
 assert.match(set,/HttpOnly; SameSite=Strict; Secure/)
 assert.ok(!set.includes(fake))
 assert.deepEqual((await con.json()).models,['gpt-6.2-sol','claude-sonnet-5'])
 const c=set.split(';')[0]
 assert.equal((await act(m,c,{'oai-authenticated-user-id':'another'})).status,401)
 assert.equal((await act(m,c.slice(0,-4)+'xxxx')).status,401)
 assert.equal((await act({...m,messages:[{role:'system',content:'x'}]},c)).status,400)
 assert.equal((await act({...m,model:'url?key=x'},c)).status,400)
 result=(url,opts)=>{
   if(url.endsWith('responses'))return Response.json({error:{code:'endpoint_not_found'}},{status:404})
   assert.equal(JSON.parse(opts.body).messages.at(-1).content,'Xin chào')
   return mock(['data: {"choices":[{"delta":{"content":"chào"}}]}\n\ndata: [DONE]\n'])
 }
 const reply=await act(m,c)
 const data=await reply.text()
 assert.match(data,/chào/);assert.match(data,/"done":true/);assert.ok(!data.includes(fake))
 assert.equal(calls.length,3)
 for(const s of [401,403,429,502]){
   result=()=>new Response('sensitive response '+fake,{status:s})
   const n=calls.length
   const err=await act({...m,model:'claude-sonnet-5'},c)
   assert.equal(err.status,s)
   assert.equal(calls.length,n+1)
   assert.ok(!(await err.text()).includes(fake))
 }
 result=()=>Response.json({output_text:'OK'})
 assert.match(await (await act({action:'test',model:'claude-opus-5-5'},c)).text(),/done/)
 result=()=>new Response('no',{status:401})
 assert.equal((await act({action:'connect',key:fake})).status,401)
 assert.match((await act({action:'disconnect'},c)).headers.get('set-cookie'),/Max-Age=0/)
})

test('restored session can send without waiting for the catalog',async t=>{
 const calls=[]
 t.mock.method(globalThis,'fetch',async url=>{
   calls.push(url)
   return Response.json(url.endsWith('/models')?{data:[{id:m.model}]}:{output_text:'OK'})
 })
 const con=await act({action:'connect',key:fake})
 const c=con.headers.get('set-cookie').split(';')[0]
 assert.deepEqual(await (await act({action:'session',quick:true},c)).json(),{connected:true,source:'session',models:[],deferred:true})
 assert.equal((await (await act({action:'session',quick:true})).json()).connected,false)
 assert.match(await (await act(m,c)).text(),/OK/)
 assert.deepEqual(calls.map(u=>u.split('/').at(-1)),['models','responses'])
 assert.deepEqual((await (await act({action:'refresh'},c)).json()).models,[m.model])
})

const withLocalKey=(data,headers={})=>handle(req(data,'',headers),{...env,FOSTA_API_KEY:fake})
test('SSE sends the first text while the upstream stream is still open',{timeout:3000},async t=>{
 const enc=new TextEncoder(),dec=new TextDecoder()
 let controller,options
 t.mock.method(globalThis,'fetch',async (url,o)=>{
   options=o
   return new Response(new ReadableStream({start(c){controller=c}}),{headers:{'content-type':'text/event-stream'}})
 })
 const response=await withLocalKey({...m,style:'fast'},{accept:'text/event-stream'})
 const reader=response.body.getReader()
 try{
   assert.match(response.headers.get('content-type'),/^text\/event-stream/)
   assert.match(response.headers.get('cache-control'),/no-transform/)
   assert.equal(response.headers.get('x-accel-buffering'),'no')
   assert.equal(options.headers['Accept-Encoding'],'identity')
   assert.deepEqual(JSON.parse(options.body).reasoning,{effort:'low'})
   assert.match(dec.decode((await reader.read()).value),/protocol/)
   controller.enqueue(enc.encode('data: {"type":"response.output_text.delta","delta":"Chào"}\n\n'))
   assert.equal(dec.decode((await reader.read()).value),'data: {"delta":"Chào"}\n\n')
   controller.enqueue(enc.encode('data: {"type":"response.output_text.done","text":"Chào"}\n\ndata: [DONE]\n\n'))
   assert.equal(dec.decode((await reader.read()).value),'data: {"done":true}\n\n')
   assert.equal((await reader.read()).done,true)
 }finally{await reader.cancel()}
 assert.equal(await getText(mock(['data: {"type":"response.output_text.done","text":"Xin chào"}\n\ndata: [DONE]\n\n'])),'Xin chào')
})

test('fast keeps the selected model, respects protocol and skips unsupported models',async t=>{
 const calls=[]
 t.mock.method(globalThis,'fetch',async (url,o)=>{
   calls.push({url,body:JSON.parse(o.body)})
   return Response.json({output_text:'OK'})
 })
 for(const opts of [{style:'fast',model:'gpt-6-luna',preferChat:true},{style:'fast',model:'claude-sonnet-5'},{style:'normal',protocol:'responses',preferChat:true}]){
   assert.match(await (await withLocalKey({...m,...opts})).text(),/OK/)
 }
 assert.match(calls[0].url,/chat\/completions$/)
 assert.equal(calls[0].body.reasoning_effort,'none')
 assert.equal(calls[1].body.model,'claude-sonnet-5')
 for(const {url,body} of calls.slice(1)){
   assert.match(url,/\/responses$/)
   assert.ok(!body.reasoning&&!body.reasoning_effort)
 }
})

test('only retry for explicit validation failures on the optional effort hint',async t=>{
 const calls=[]
 let status=400,problem={error:{message:'Unsupported parameter: reasoning.effort'}}
 t.mock.method(globalThis,'fetch',async (url,o)=>{
   const data=JSON.parse(o.body)
   calls.push(data)
   if(data.reasoning||data.reasoning_effort)return Response.json(problem,{status})
   return Response.json({output_text:'OK'})
 })
 const fast={...m,style:'fast'}
 assert.match(await (await withLocalKey(fast)).text(),/OK/)
 assert.equal(calls.length,2)
 assert.deepEqual(calls[0].reasoning,{effort:'low'})
 assert.equal(calls[1].reasoning,undefined)
 assert.deepEqual(calls[1].input,calls[0].input)
 status=422
 problem={error:{code:'unsupported_value',param:'reasoning_effort'}}
 assert.match(await (await withLocalKey({...fast,protocol:'chat'})).text(),/OK/)
 assert.equal(calls.length,4)
 assert.equal(calls[3].reasoning_effort,undefined)
 for(status of [401,402,403,429,502,400,422]){
   if(status===400)problem={error:{message:'Invalid value for input'}}
   const n=calls.length
   assert.equal((await withLocalKey(fast)).status,status)
   assert.equal(calls.length,n+1)
 }
})

