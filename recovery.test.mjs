import test from 'node:test'
import assert from 'node:assert/strict'
import {jobs} from './jobs.mjs'
import {secret,config,packet,request,read,ticket,store,settle} from './qa/fixture.mjs'
const result=()=>new Response('{"delta":"Chào Chào","review":"9/10","protocol":"responses"}\n{"done":true}')
function setup(t,db,send){
 const queue=jobs(db,null,secret,send),id=ticket()
 t.after(()=>queue.stop())
 return (action,env={owner:true,viewer:'device-one'})=>queue.request(request({...(action==='start'?packet:{}),ticket:id,action}),env)
}
test('J01 J03 J07 · concurrent start, snapshots, original times and isolation',async t=>{
 const db=store()
 let unblock,requests=0
 db.get=()=>new Promise(resolve=>{unblock=resolve})
 const call=setup(t,db,async()=>{requests++;return result()})
 const a=call('start');await settle()
 assert.equal((await call('start')).status,425)
 unblock(null)
 const events=await read(await a)
 const replay=await read(await call('start'))
 assert.equal(requests,1)
 assert.equal(replay[0].delta,'Chào Chào')
 assert.equal(replay[0].review,'9/10');assert.equal(replay[0].protocol,'responses')
 assert.deepEqual(replay.at(-1).metrics,events.at(-1).metrics)
 assert.equal((await call('watch',{owner:true,viewer:'another-device'})).status,403)
 for(const action of ['watch','stop','forget'])assert.equal((await call(action,{owner:false,viewer:'device-one'})).status,403)
})
test('J08 · delayed cache write is joined before delete',async t=>{
 const db=store()
 let write
 db.set=(id,value)=>new Promise(resolve=>{write=()=>{db.db.set(id,value);resolve(true)}})
 const call=setup(t,db,async()=>result())
 await read(await call('start'))
 const erased=call('forget')
 await settle();write();assert.equal((await erased).status,200)
 assert.equal(db.db.size,0);assert.equal((await call('watch')).status,404)
})
test('J08 J09 · delete during stream, no late output, miss after expiry, temporary cache failure',async t=>{
 const db=store()
 let unlock
 const run=setup(t,db,()=>new Promise(resolve=>{unlock=resolve}))
 const initial=await run('start')
 assert.equal((await run('forget')).status,200)
 unlock(result());await settle()
 assert.equal((await read(initial)).at(-1).code,'DELETED')
 assert.equal((await run('watch')).status,404);assert.equal(db.db.size,0)
 const offline={...db,configured:true,ready:()=>false,get:async()=>{throw Error()},set:async()=>{throw Error()}}
 const ram=setup(t,offline,async()=>result())
 assert.equal((await read(await ram('start')))[0].storage,'degraded')
 assert.equal((await read(await ram('watch')))[0].delta,'Chào Chào')
 const old=setup(t,{...db,get:async()=>({finished:true,text:'expired',expires:Date.now()-1})},async()=>result())
 assert.equal((await old('watch')).status,404)
 assert.equal((await old('stop')).status,404)
})
test('J06 · stop before first text propagates, repeat safely, stop unknown not confirmed',async t=>{
 let stopped=0
 const call=setup(t,store(),req=>new Promise((_,reject)=>req.signal.addEventListener('abort',()=>{stopped++;reject(req.signal.reason)})))
 assert.equal((await call('stop')).status,404)
 const first=await call('start')
 await call('stop');await call('stop')
 assert.equal(stopped,1)
 const events=await read(first)
 assert.equal(events.at(-1).code,'STOPPED');assert.ok(!events.some(e=>e.done))
})
