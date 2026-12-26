import Redis from 'ioredis'
import {createCipheriv,createDecipheriv,randomBytes,createHmac} from 'node:crypto'
import {roles,refinements} from './roles.mjs'

const day=86400000
export function cache(url,secret){
 const redis=url?new Redis(url,{maxRetriesPerRequest:1,enableOfflineQueue:false,connectTimeout:2500,commandTimeout:2000,retryStrategy:n=>Math.min(300*n,10000)}):null
 redis?.on('error',()=>{})
 redis?.on('ready',()=>console.log('XOAN response cache connected'))
 const ready=()=>redis?.status==='ready'
 const key=createHmac('sha256',secret).update('xoan-cache-v1').digest()
 const ns='xoan:v1:'
 const encrypt=(id,value)=>{
   const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv)
   cipher.setAAD(Buffer.from(id))
   return Buffer.concat([iv,cipher.update(JSON.stringify(value),'utf8'),cipher.final(),cipher.getAuthTag()]).toString('base64')
 }
 const decrypt=(id,s)=>{
   const buf=Buffer.from(s,'base64')
   const cipher=createDecipheriv('aes-256-gcm',key,buf.subarray(0,12))
   cipher.setAAD(Buffer.from(id));cipher.setAuthTag(buf.subarray(-16))
   return JSON.parse(Buffer.concat([cipher.update(buf.subarray(12,-16)),cipher.final()]).toString('utf8'))
 }
 return {
   ready,
   configured:!!redis,
   async get(id){if(!ready())return;const val=await redis.get(ns+id);return val?decrypt(id,val):null},
   async set(id,value,ttl){if(!ready())return;await redis.set(ns+id,encrypt(id,value),...(ttl?['EX',ttl]:[]));return true},
   async del(id){if(ready())await redis.del(ns+id)},
   onReady(fn){redis?.on('ready',fn)},
   close(){redis?.disconnect()}
 }
}
const weekStart=time=>{
 const d=new Date(time+7*3600000)
 d.setUTCHours(0,0,0,0)
 return +d-(d.getUTCDay()+6)%7*day-7*3600000
}
function fresh(start){return {start,total:0,passed:0,points:{}}}
export function propose(log,memory){
 const weakest=Object.keys(roles).filter(id=>log.points[id]?.n).sort((a,b)=>{
   const x=log.points[a],y=log.points[b]
   return x.sum/x.n-y.sum/y.n
 })[0]
 if(!weakest)return null
 const change=refinements[weakest].find(s=>s!==memory[weakest])
 return {id:String(log.start)+'-'+weakest,week:new Date(log.start+7*3600000).toISOString().slice(0,10),total:log.total,percent:Math.round(100*log.passed/log.total),agent:weakest,name:roles[weakest].name,change}
}
// Single Render process. Only counters and allowlisted text can enter team memory.
export function teamMemory(storage,now=Date.now){
 let state={current:fresh(weekStart(now())),memory:{},pending:null,previous:null}
 let loaded=!storage.configured,busy=false,dirty=false
 const persist=()=>{
  if(!loaded)return
  dirty=true
  if(busy)return
  busy=true
  void (async()=>{
    while(dirty){
     dirty=false
     if(!await storage.set('lead',state).catch(()=>false))break
    }
    busy=false
  })()
 }
 const flush=async()=>{
  if(!loaded){
    try{
      const previous=await storage.get('lead')
      if(previous===undefined||loaded)return
      if(previous){
        const local=state.current
        state=previous
        tick()
        state.current.total+=local.total
        state.current.passed+=local.passed
        for(const [id,row] of Object.entries(local.points)){
          const r=state.current.points[id]??={sum:0,n:0};r.n+=row.n;r.sum+=row.sum
        }
      }
      loaded=true
    }catch{return}
  }
  tick()
  persist()
 }
 function tick(){
   const start=weekStart(now())
   if(state.current.start>=start)return
   const suggestion=propose(state.current,state.memory)
   if(suggestion){
      // Keep an outstanding decision even if a new week starts.
      if(!state.pending)state.pending=suggestion
      else state.queued=suggestion
   }
   state.current=fresh(start)
   persist()
 }
 storage.onReady(()=>{void flush()})
 if(storage.ready())void flush()
 const timer=setInterval(()=>{tick();if(!loaded&&storage.ready())void flush()},60000)
 timer.unref()
 return {
   memory(){tick();return {...state.memory}},
   record({trace,round,passed}){
    tick()
    const log=state.current
    log.total++
    if(round===0&&passed)log.passed++
    for(const data of trace)for(const [id,score] of Object.entries(data)){
      if(!Object.hasOwn(roles,id)||!Number.isInteger(score)||score<0||score>10)continue
      const row=log.points[id]??={sum:0,n:0}
      row.sum+=score;row.n++
    }
    persist()
   },
   status(){
    tick()
    const {current:c,pending,previous,memory}=state
    return {total:c.total,percent:c.total?Math.round(100*c.passed/c.total):null,pending,previous,memory:{...memory},online:!!storage.ready()}
   },
   decide(id,approved){
    tick()
    const p=state.pending
    if(!loaded||!p||p.id!==id||typeof approved!=='boolean'||(storage.configured&&!storage.ready()))return false
    if(approved)state.memory[p.agent]=p.change
    state.previous={...p,approved}
    state.pending=state.queued&&state.queued.change!==state.memory[state.queued.agent]?state.queued:null
    state.queued=null
    persist()
    return true
   },
   stop(){clearInterval(timer)}
 }
}

