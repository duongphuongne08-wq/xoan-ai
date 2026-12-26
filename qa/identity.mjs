// Local Node HTTP harness for the production host checks. No external DNS or accounts.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {request} from 'node:http'
import {createHmac,randomBytes} from 'node:crypto'
import assert from 'node:assert/strict'
import {packet,secret,key} from './fixture.mjs'
const domain='xoan-ai.onrender.com',port=4395
const bridge='test-bridge-secret-only-'.repeat(3)
const child=spawn(process.execPath,['--import','./qa/mock-gateway.mjs','server.mjs'],{
 env:{...process.env,PORT:String(port),QA_IDENTITY:'1'},stdio:['ignore','pipe','inherit']})
function send(path,cookie='',body){
 return new Promise((resolve,reject)=>{
  const headers={host:domain,origin:'https://'+domain,'x-forwarded-proto':'https',cookie,'content-type':'application/json','x-xoan-client':'chat'}
  const req=request({host:'127.0.0.1',port,path,method:body?'POST':'GET',headers},r=>{
   let data=''
   r.on('data',x=>data+=x)
   r.on('end',()=>resolve({data,status:r.statusCode,h:r.headers,cookies:(r.headers['set-cookie']||[]).map(x=>x.split(';')[0])}))
  })
  req.on('error',reject);req.end(body?JSON.stringify(body):undefined)
 })
}
try{
 await once(child.stdout,'data')
 const handshake=await send('/owner/start')
 const challenge=new URL(handshake.h.location).searchParams.get('challenge')
 const t=Math.floor(Date.now()/1000),sig=createHmac('sha256',bridge).update('xoan-render-v1|'+challenge+'|'+t).digest('hex')
 const done=await send('/owner/finish?t='+t+'&s='+sig,handshake.cookies[0])
 assert.equal(done.status,303)
 const session=done.cookies[1]
 const inspect={action:'connections',history:true,owner:true}
 const [owner,guest]=await Promise.all([send('/api/xoan',session,inspect),send('/api/xoan','',inspect)])
 assert.ok(JSON.parse(owner.data).owner)
 assert.equal(JSON.parse(guest.data).owner,false)
 assert.deepEqual(JSON.parse(guest.data).server,[])
 assert.ok(owner.h['x-xoan-history']&&!guest.h['x-xoan-history'])
 assert.ok(!owner.data.includes(key('fosta'))&&!guest.data.includes(key('fosta')))
 const who=session+'; '+owner.cookies[0],anon=guest.cookies[0]
 const ticket=randomBytes(32).toString('hex')
 const work=(cookie,data)=>send('/api/work',cookie,{ticket,...data})
 const out=await work(who,{...packet,action:'start'})
 assert.match(out.data,/"done":true/)
 for(const action of ['watch','stop','forget','weekly','loadCouncil','decide'])assert.equal((await work(anon,{owner:true,action})).status,403)
 assert.equal((await work(who,{action:'watch'})).status,200)
 const logout=await send('/owner/logout',who,{})
 assert.equal(logout.status,204)
 assert.ok(logout.h['set-cookie'].every(x=>x.includes('Max-Age=0')))
 const again=await send('/api/xoan',owner.cookies[0],inspect)
 assert.equal(JSON.parse(again.data).owner,false)
 assert.equal((await work(owner.cookies[0],{action:'watch'})).status,403)
 console.log('U08 C11 · Node HTTP with simulated forward headers, authenticated owner and independent guest; owner-only history, job, config and weekly results; cookies cleared on logout.')
 const cancel=await send('/openrouter/finish?error=access_denied')
 assert.equal(cancel.h.location,'/?connected=failed')
 const start=await send('/openrouter/start')
 const oauth=await send('/openrouter/finish?code=synthetic',start.cookies[0])
 assert.equal(oauth.h.location,'/?connected=openrouter')
 const personal=await send('/api/xoan',oauth.cookies[1],{action:'session',provider:'openrouter',quick:true})
 assert.equal(JSON.parse(personal.data).source,'session')
 assert.ok(!JSON.stringify(oauth.h).includes('sk-or-'))
 console.log('S09 · mock PKCE exchange, session restoration, denial redirect.')
}finally{child.kill()}
