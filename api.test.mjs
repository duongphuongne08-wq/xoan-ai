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
   if(url.endsWith('responses'))return new Response('no',{status:404})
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

