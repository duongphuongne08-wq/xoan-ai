import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac,createHash} from 'node:crypto'
import {handle} from './fosta.mjs'
import {providers} from './providers.mjs'
import {isOwner,ownerRoute,ownerConfig} from './owner.mjs'
import {loginRoute} from './openrouter-login.mjs'
import {variableNames,scopedEnv} from './server-keys.mjs'
import {runReview} from './review.mjs'

const secret='session-test-not-valid-in-production'.repeat(2)
const bridge='bridge-test-not-valid-in-production'.repeat(2)
const origin='https://xoan-ai.onrender.com',host='xoan-ai.onrender.com'
const config=ownerConfig({XOAN_SESSION_SECRET:secret,XOAN_BRIDGE_SECRET:bridge,XOAN_SIGN_IN_URL:'https://test.chatgpt.site/api/render'})
function request(url,cookie='',method='GET'){
 return {url,method,headers:{host,cookie,origin,'x-xoan-client':'chat'}}
}
function stub(){
 return {writeHead(status,h){this.status=status;this.headers=h},end(body){this.body=body}}
}
const args={action:'chat',model:'openrouter/free',provider:'openrouter',messages:[{role:'user',content:'Giúp mình tính 8 chia 2'}]}
const key='sk-or-'+'fake-unit-only'.repeat(3)
const api=(data,env,cookie='')=>handle(new Request(origin+'/api/xoan',{method:'POST',headers:{'x-xoan-client':'chat','content-type':'application/json',accept:'text/event-stream',cookie},body:JSON.stringify(data)}),env)
test('Private keys are invisible to anonymous visitors and cannot be injected in requests',async()=>{
 const input={OPENROUTER_API_KEY:key,XOAN_SESSION_SECRET:secret}
 const unknown=scopedEnv(input,secret,false,true)
 assert.equal(unknown.OPENROUTER_API_KEY,undefined)
 const j=await (await api({action:'connections',owner:true,env:input},unknown)).json()
 assert.deepEqual(j.server,[])
 assert.equal(j.owner,false)
 assert.equal((await api({...args,owner:true},unknown)).status,401)
})
test('All 33 server key slots, aliases, default and Cloudflare validation',async()=>{
 const input={CLOUDFLARE_ACCOUNT_ID:'f'.repeat(32),XOAN_DEFAULT_PROVIDER:'fosta',DATABASE_URL:'ignored'}
 for(const p of providers)input[variableNames(p.id).at(-1)]='test-credential-'+p.id
 const owner=scopedEnv(input,secret,true,true)
 assert.equal(owner.DATABASE_URL,undefined)
 const r=await api({action:'connections'},owner)
 const j=await r.json()
 assert.equal(j.server.length,33)
 assert.equal(j.preferred,'fosta')
 assert.ok(!JSON.stringify(j).includes('test-credential'))
 for(const p of providers){
   const r=await api({action:'session',provider:p.id,quick:true},owner)
   assert.equal(r.headers.get('set-cookie'),null)
   assert.equal((await r.json()).source,'server')
 }
 delete owner.CLOUDFLARE_ACCOUNT_ID
 owner.GEMINI_API_KEY=key
 const bad=await (await api({action:'connections'},owner)).json()
 assert.equal(bad.server.length,31)
})
test('Owner proof is bound to this browser, time, trusted site and HTTPS host',()=>{
 assert.equal(ownerConfig({XOAN_SESSION_SECRET:secret,XOAN_BRIDGE_SECRET:bridge,XOAN_SIGN_IN_URL:'https://test.chatgpt.site.example.com/api/render'}),null)
 const start=stub()
 ownerRoute(request('/owner/start'),start,config,true)
 const state=start.headers['set-cookie'][0].split(';')[0]
 const c=new URL(start.headers.location).searchParams.get('challenge')
 assert.equal(c,createHash('sha256').update(state.split('=')[1]).digest('hex'))
 function finish(cookie,age,secure=true){
   const t=Math.floor(Date.now()/1000)-age
   const sig=createHmac('sha256',bridge).update('xoan-render-v1|'+c+'|'+t).digest('hex')
   const r=stub()
   ownerRoute(request('/owner/finish?t='+t+'&s='+sig,cookie),r,config,secure)
   return r
 }
 assert.equal(finish('',0).status,403)
 assert.equal(finish(state,130).status,403)
 assert.equal(finish(state,0,false).status,403)
 assert.equal(finish('__Host-xoan-state='+'b'.repeat(64),0).status,403)
 const r=finish(state,0)
 assert.equal(r.status,303)
 assert.equal(r.headers.location,'/?connected=owner')
 const cookie=r.headers['set-cookie'][1].split(';')[0]
 assert.ok(isOwner(request('/',cookie),config))
 assert.ok(!isOwner(request('/',cookie+'1'),config))
 const logout=stub()
 ownerRoute(request('/owner/logout',cookie,'POST'),logout,config,true)
 assert.equal(logout.status,204);assert.match(logout.headers['set-cookie'][0],/Max-Age=0/)
})
test('Authorization through OpenRouter uses PKCE and keeps key out of redirects and JS',async t=>{
 const start=stub()
 await loginRoute(request('/openrouter/start'),start,true,secret)
 const url=new URL(start.headers.location),session=start.headers['set-cookie'][0].split(';')[0]
 assert.equal(url.origin,'https://openrouter.ai')
 assert.equal(url.searchParams.get('callback_url'),origin+'/openrouter/finish')
 assert.equal(url.searchParams.get('code_challenge_method'),'S256')
 assert.equal(url.searchParams.get('code_challenge'),createHash('sha256').update(session.split('=')[1]).digest('base64url'))
 let count=0
 t.mock.method(globalThis,'fetch',async(u,opt)=>{
   assert.equal(u,'https://openrouter.ai/api/v1/auth/keys')
   assert.equal(JSON.parse(opt.body).code_verifier,session.split('=')[1])
   count++;return Response.json({key})
 })
 const fail=stub()
 await loginRoute(request('/openrouter/finish?code=example'),fail,true,secret)
 assert.equal(count,0)
 const r=stub()
 await loginRoute(request('/openrouter/finish?code=example',session),r,true,secret)
 assert.equal(count,1)
 assert.equal(r.headers.location,'/?connected=openrouter')
 assert.ok(!JSON.stringify(r.headers).includes(key))
 const personal=r.headers['set-cookie'][1]
 assert.match(personal,/HttpOnly/);assert.match(personal,/Secure/);assert.match(personal,/2592000/)
 const res=await api({provider:'openrouter',action:'session',quick:true},scopedEnv({},secret,false,true),personal.split(';')[0])
 assert.equal((await res.json()).source,'session')
})
const owner=scopedEnv({OPENROUTER_API_KEY:key},secret,true,true)
test('Review calls the same provider and model, sends back exact fixes, hides draft, stops on pass',async t=>{
 const records=[],parts=['Ba','{"score":4,"fixes":["Sửa phép chia"]}','Bốn','{"score":10,"fixes":[]}']
 t.mock.method(globalThis,'fetch',async(url,opt)=>{
   const payload=JSON.parse(opt.body);records.push({url,auth:opt.headers.Authorization,payload})
   return Response.json({choices:[{message:{content:parts.shift()}}]})
 })
 const r=await api({...args,style:'review'},owner)
 const text=await r.text()
 assert.match(text,/Bốn/);assert.match(text,/10\/10/);assert.doesNotMatch(text,/"Ba"/)
 assert.equal(records.length,4)
 assert.ok(records.every(x=>x.url==='https://openrouter.ai/api/v1/chat/completions'&&x.auth==='Bearer '+key&&x.payload.model===args.model))
 assert.match(JSON.stringify(records[2].payload),/Sửa phép chia/)
 assert.ok(!text.includes(key))
})
test('Review iteration limit is two revisions. Failure is visible and abort stops the run',async()=>{
 let calls=0
 const ctrl=new AbortController()
 const result=await runReview(args.messages,async()=>++calls%2?'draft':'{"score":3,"fixes":["Còn thiếu chi tiết"]}',()=>{},ctrl.signal)
 assert.equal(result.round,2);assert.equal(calls,6);assert.equal(result.report.score,3)
 const invalid=await runReview(args.messages,async()=>'invalid',()=>{},ctrl.signal)
 assert.ok(invalid.warning)
 ctrl.abort()
 await assert.rejects(runReview(args.messages,async()=>{calls++;return 'unused'},()=>{},ctrl.signal))
 assert.equal(calls,6)
})
test('Fast path streams one request by default',async t=>{
 let n=0
 t.mock.method(globalThis,'fetch',async()=>{n++;return Response.json({choices:[{message:{content:'Bốn'}}]})})
 assert.match(await (await api({...args,style:'fast'},owner)).text(),/Bốn/)
 assert.equal(n,1)
})

test('Anonymous chat never contacts a keyed service or forwards secrets',async t=>{
 const {freeChats}=await import('./providers.mjs')
 const calls=[]
 t.mock.method(globalThis,'fetch',async (url,opt)=>{
   calls.push([url,opt])
   return Response.json({choices:[{message:{content:'Có 7 ngày'}}]})
 })
 for(const provider of freeChats){
   const id=provider.id
   const r=await api({action:'session',provider:id},owner)
   assert.equal((await r.json()).source,'free')
   assert.equal(r.headers.get('set-cookie'),null)
   for(const model of provider.models){
     const reply=await api({...args,provider:id,model,style:'fast',baseURL:'https://test.invalid',protocol:'responses'},owner,'xoan_key_openrouter=ignored')
     assert.equal(reply.status,200)
     assert.match(await reply.text(),/Có 7 ngày/)
     const [url,opts]=calls.at(-1)
     assert.equal(url,provider.base+'/chat/completions')
     assert.equal(opts.headers.Authorization,undefined)
     assert.equal(opts.headers['x-api-key'],undefined)
     assert.equal(opts.headers.cookie,undefined)
     assert.equal(opts.redirect,'error')
     assert.equal(JSON.parse(opts.body).model,model)
     assert.ok(!JSON.stringify(opts).includes(key))
   }
 }
 assert.equal(calls.length,freeChats.reduce((n,p)=>n+p.models.length,0))
})
test('Reject rogue models, pasted keys and authentication on public routes before fetch',async t=>{
 const {freeChats}=await import('./providers.mjs')
 const mock=t.mock.method(globalThis,'fetch',async()=>{throw Error()})
 for(const provider of freeChats){
   const data={...args,provider:provider.id,model:provider.models[0]}
   for(const update of [{model:'openai/gpt-5'},{action:'connect',key},{key},{messages:[{role:'user',content:key}]},{model:'stranger:free',style:'review'}]){
     const r=await api({...data,...update},owner)
     assert.equal(r.status,400)
   }
 }
 assert.equal(mock.mock.callCount(),0)
})
test('Free request limit never triggers cross-service retries or billing prompts',async t=>{
 const mock=t.mock.method(globalThis,'fetch',async()=>new Response('limit',{status:429}))
 const r=await api({...args,provider:'kilo',model:'kilo-auto/free'},owner)
 assert.equal(r.status,429)
 assert.match((await r.json()).error,/giới hạn miễn phí/)
 assert.equal(mock.mock.callCount(),1)
})

test('Private DeepSeek key is bound to SakaRouter and to the supplied model',async t=>{
 const {checkSaka}=await import('./verify-saka.mjs')
 const input={XOAN_SESSION_SECRET:secret,SAKAROUTER_API_KEY:'unit-token-not-a-real-credential',XOAN_DEFAULT_PROVIDER:'sakarouter'}
 const owner=scopedEnv(input,secret,true,true)
 const guest=scopedEnv(input,secret,false,true)
 const sak={...args,provider:'sakarouter',model:'sh/deepseek-v4.1-flash-1214-free',style:'fast'}
 const requests=[]
 t.mock.method(globalThis,'fetch',async (url,opt)=>{
   requests.push([url,opt])
   return Response.json({choices:[{message:{content:'42'}}]})
 })
 assert.equal((await api(sak,guest)).status,401)
 const summary=await (await api({action:'connections'},owner)).json()
 assert.equal(summary.preferred,'sakarouter')
 assert.ok(!JSON.stringify(summary).includes(input.SAKAROUTER_API_KEY))
 for(const id of ['fosta','hms','zenmux']){
   assert.equal((await api({...sak,provider:id,model:providers.find(p=>p.id===id).models[0]},owner)).status,401)
   assert.equal((await api({provider:id,action:'connect',key:input.SAKAROUTER_API_KEY},owner)).status,400)
 }
 assert.equal((await api({...sak,model:'other'},owner)).status,400)
 assert.equal((await api({...sak,style:'review',model:'other'},owner)).status,400)
 assert.equal(requests.length,0)
 assert.equal(await checkSaka(input),'verified 18 + 24 = 42')
 const r=await api({...sak,protocol:'responses',endpoint:'https://invalid.example'},owner)
 assert.equal(r.status,200);assert.equal(r.headers.get('set-cookie'),null)
 const result=await r.text()
 assert.ok(!result.includes(input.SAKAROUTER_API_KEY))
 assert.equal(requests.length,2)
 for(const [url,opt] of requests){
   assert.equal(url,'https://sakarouter.tech/v1/chat/completions')
   assert.equal(opt.headers.Authorization,'Bearer '+input.SAKAROUTER_API_KEY)
   assert.equal(opt.redirect,'error')
   assert.equal(JSON.parse(opt.body).model,sak.model)
 }
})
test('Owner can open the preferred provider directly during an active session',()=>{
 const r=stub()
 ownerRoute(request('/owner/start'),r,config,true)
 const nonce=r.headers['set-cookie'][0].split(';')[0]
 const challenge=new URL(r.headers.location).searchParams.get('challenge')
 const t=Math.floor(Date.now()/1000)
 const proof=createHmac('sha256',bridge).update('xoan-render-v1|'+challenge+'|'+t).digest('hex')
 const finish=stub()
 ownerRoute(request('/owner/finish?t='+t+'&s='+proof,nonce),finish,config,true)
 const cookie=finish.headers['set-cookie'][1].split(';')[0]
 const repeat=stub()
 ownerRoute(request('/owner/start',cookie),repeat,config,true)
 assert.equal(repeat.status,303)
 assert.equal(repeat.headers.location,'/?connected=owner')
})
