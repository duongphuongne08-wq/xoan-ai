import {randomBytes} from 'node:crypto'
import {scopedEnv} from '../server-keys.mjs'
export const secret='offline-session'.repeat(4)
export const key=id=>'unit-sentinel-'+id+'-offline'
export const config=(ids=['fosta'],owner=true)=>scopedEnv(Object.fromEntries(ids.map(id=>[id.toUpperCase()+'_API_KEY',key(id)])),secret,owner,true)
export const packet={provider:'fosta',model:'gpt-6-luna',style:'fast',protocol:'auto',preferChat:false,messages:[{role:'user',content:'hi'}]}
export const request=(data,signal,cookie='')=>new Request('https://localhost/api/work',{method:'POST',headers:{'content-type':'application/json','x-xoan-client':'chat',cookie},signal,body:JSON.stringify(data)})
export const ticket=()=>randomBytes(32).toString('hex')
export const store=()=>{const db=new Map();return {db,get:async id=>db.get(id),set:async(id,v)=>db.set(id,structuredClone(v)),del:async id=>db.delete(id),onReady(){},ready:()=>true}}
export const settle=()=>new Promise(resolve=>setImmediate(resolve))
export const read=async(response,events=[])=>{
 for await(const chunk of response.body)for(const line of new TextDecoder().decode(chunk).split('\n')){
   if(line&&!line.startsWith(':'))events.push(JSON.parse(line.replace(/^data: /,'')))
 }
 return events
}
export const sse=(...events)=>events.map(e=>'data: '+(typeof e==='string'?e:JSON.stringify(e))+'\n\n').join('')
export const delta=text=>({type:'response.output_text.delta',delta:text})
