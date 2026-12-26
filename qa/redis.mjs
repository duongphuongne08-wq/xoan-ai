// Local disposable Redis, never reads the production connection string.
import assert from 'node:assert/strict'
import {createServer} from 'node:net'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'
import {mkdtemp,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import Redis from 'ioredis'
import {jobs} from '../jobs.mjs'
import {cache} from '../memory.mjs'
import {request,config,packet,ticket,secret,read} from './fixture.mjs'
const dir=await mkdtemp(join(tmpdir(),'xoan-test-'))
const dummy=createServer()
dummy.listen(0,'127.0.0.1')
await once(dummy,'listening')
const port=dummy.address().port
dummy.close()
await once(dummy,'close')
const url='redis://127.0.0.1:'+port
const server=spawn('redis-server',['--bind','127.0.0.1','--port',String(port),'--save','','--appendonly','no','--dir',dir],{stdio:'ignore'})
let db,queue,inspector
const id=ticket(),env=config()
let count=0
function init(){
 db=cache(url,secret)
 queue=jobs(db,null,secret,async()=>{count++;return new Response('{"delta":"sensitive-demo-text","protocol":"responses","review":"demo-review"}\n{"done":true}\n')})
}
async function ready(){
 for(let i=0;i<80&&!db.ready();i++)await wait(50)
 assert.ok(db.ready())
}
const post=(action,who=env,tag=id)=>queue.request(request({...packet,ticket:tag,action}),who)
try{
 await wait(300)
 init();await ready()
 const original=await read(await post('start'))
 inspector=new Redis(url,{enableOfflineQueue:false})
 await once(inspector,'ready')
 const keys=await inspector.keys('xoan:v1:*')
 assert.equal(keys.length,1)
 const [record]=keys
 assert.ok(!record.includes(id))
 const raw=await inspector.get(record)
 assert.ok(!raw.includes('sensitive-demo')&&!raw.includes('demo-review'))
 const ttl=await inspector.ttl(record)
 assert.ok(ttl>0&&ttl<=86400)
 queue.stop();db.close()
 init();await ready()
 assert.equal((await post('watch',{owner:false})).status,403)
 const replay=await read(await post('watch'))
 assert.equal(replay[0].delta,'sensitive-demo-text')
 assert.equal(replay[0].review,'demo-review')
 assert.deepEqual(replay.at(-1).metrics,original.at(-1).metrics)
 assert.equal(count,1)
 console.log('J03 J09 U08 · Redis ciphertext, TTL',ttl,'s, fresh job manager replayed review/protocol/timing; guest denied. One adapter call.')
 const other=ticket()
 await read(await post('start',env,other))
 await post('forget',env,other)
 assert.equal(await inspector.dbsize(),1)
 await inspector.pexpire(record,10)
 await wait(55)
 assert.equal((await post('watch')).status,404)
 console.log('J08 J09 · targeted removal and forced expiry confirmed.')
 inspector.disconnect()
 server.kill('SIGTERM');await once(server,'exit');await wait(200)
 assert.equal(db.ready(),false)
 const current=ticket()
 const ram=await read(await post('start',env,current))
 assert.equal(ram[0].storage,'degraded')
 assert.ok(ram.at(-1).done)
 assert.equal((await read(await post('watch',env,current)))[0].delta,'sensitive-demo-text')
 console.log('J09 · Redis offline; degraded marker, RAM replay successful.')
}finally{
 inspector?.disconnect();queue?.stop();db?.close()
 if(server.exitCode===null&&!server.killed)server.kill()
 await rm(dir,{recursive:true,force:true})
}
