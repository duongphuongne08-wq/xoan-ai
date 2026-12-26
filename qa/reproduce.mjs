// Run from this tree or copy qa/reproduce.mjs into the same path in the base tree.
import test from 'node:test'
import {randomBytes} from 'node:crypto'
import {jobs} from '../jobs.mjs'
import {scopedEnv} from '../server-keys.mjs'
import {handle} from '../fosta.mjs'
const packet={provider:'fosta',model:'gpt-6-luna',style:'fast',protocol:'auto',preferChat:false,messages:[{role:'user',content:'hi'}]}
const env=scopedEnv({FOSTA_API_KEY:'offline-only-fosta-key'},'X'.repeat(64),true,false)
const request=body=>new Request('https://localhost/api/work',{method:'POST',headers:{'content-type':'application/json','x-xoan-client':'chat'},body:JSON.stringify(body)})
const delay=()=>new Promise(r=>setImmediate(r))
const encoder=new TextEncoder()
const token=delta=>'data: '+JSON.stringify({type:'response.output_text.delta',delta})+'\n\n'
for(const scenario of ['F02','F07','F09','F10','F11','F12','J02','F14'])test(scenario,async t=>{
 t.mock.timers.enable({apis:['Date','setTimeout','setInterval'],now:1800000000000})
 t.mock.method(performance,'now',()=>Date.now()-1800000000000)
 const calls=[],events=[],aborts=[],cancel=[]
 let upstream,closed=false
 const push=s=>{if(!closed)upstream.enqueue(encoder.encode(s))}
 t.mock.method(globalThis,'fetch',async(url,o)=>{
   calls.push({ms:performance.now(),path:new URL(url).pathname,model:JSON.parse(o.body).model})
   if(scenario==='F07')return Response.json({error:{code:'model_not_found',message:'Model unavailable'}},{status:404})
   if(['F14','F02'].includes(scenario))return Response.json({output_text:'OK'})
   return new Promise((resolve,reject)=>{
     o.signal.addEventListener('abort',()=>{aborts.push(performance.now());reject(o.signal.reason);if(upstream&&!closed){upstream.error(o.signal.reason);closed=true}},{once:true})
     if(scenario!=='F09')resolve(new Response(new ReadableStream({start(c){upstream=c},cancel(){closed=true;cancel.push(performance.now())}}),{headers:{'content-type':'text/event-stream'}}))
   })
 })
 const store={get:async()=>null,set:async()=>true,del:async()=>{}}
 const q=jobs(store,null,'X'.repeat(64))
 const ticket=randomBytes(32).toString('hex')
 const read=async res=>{for await(const data of res.body){
   for(const line of new TextDecoder().decode(data).split('\n').filter(x=>x.trim()&&!x.startsWith(':'))){
     const {stage,error,code,done,protocol,delta,snapshot,metrics,firstMs}=JSON.parse(line.replace(/^data: /,''))
     events.push({ms:performance.now(),stage,code,error,done,protocol,chars:delta?.length,snapshot,firstMs,metrics})
   }
 }}
 if(scenario==='F14')await read(await handle(request({...packet,action:'test'}),env))
 else{
   const r=await q.request(request({...packet,ticket,action:'start'}),env)
   let reading
   if(scenario==='J02'){await r.body.cancel();await delay();push(token('Chào'));await delay();reading=read(await q.request(request({action:'watch',ticket}),env));push(token(' bạn')+'data: [DONE]\n\n')}
   else reading=read(r)
   await delay()
   for(const target of [9999,10000,20000,29000,29999,30000,60000,74000,90000,119999,120000,130000]){
     if(scenario==='F10')push(': ping\n\n')
     t.mock.timers.tick(target-performance.now());await delay()
     if(['F11','F12'].includes(scenario)&&target===29000)push(token('A'))
     if(scenario==='F11'&&[60000,90000,119999].includes(target))push(token('B'))
     if(target===130000&&scenario==='F11')push('data: [DONE]\n\n')
     await delay()
   }
   await reading
 }
 q.stop()
 console.log(JSON.stringify({scenario,calls,aborts,cancel,events}))
})
