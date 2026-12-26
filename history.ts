// Provider keys and cookies never enter this module. The owner gets a purpose-specific
// encryption key only during an authenticated session. Never write it to storage.
import {secretLike} from './providers.mjs'
import {sanitizeMeeting} from './notes.mjs'
let prefix='xoan.2.',owner=false,key:CryptoKey|undefined,blocked=false
let queue=Promise.resolve(true)
const enc=new TextEncoder()
const storage=()=>prefix+'threads'
const decode=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
function encode(bytes:Uint8Array){
 let s=''
 for(let n=0;n<bytes.length;n+=32768)s+=String.fromCharCode(...bytes.subarray(n,n+32768))
 return btoa(s)
}
export const read=(k:string,f:any)=>{
 try{
  const legacy=owner||(!localStorage.getItem('xoan.2.owner.threads')&&!localStorage.getItem('xoan.2.threads'))
  return JSON.parse(localStorage.getItem(prefix+k)??(legacy?localStorage.getItem('xoan.2.'+k):null)??'null')??f
 }catch{return f}
}
export const save=(k:string,v:any)=>{
 try{localStorage.setItem(prefix+k,JSON.stringify(v));return true}catch{return false}
}
async function seal(text:string){
 if(!key){if(owner)throw Error('no owner key');return text}
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(text))
 return encode(iv)+'.'+encode(new Uint8Array(bytes))
}
async function open(text:string){
 if(!key){if(owner)throw Error('no owner key');return text}
 const [iv,body]=text.split('.')
 return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(iv)},key,decode(body)))
}
export async function openHistory(isOwner:boolean,deviceKey:string|null,login:boolean,partition:string|null){
 owner=isOwner
 prefix='xoan.2.'+(owner?'owner.':'guest.'+(partition||'local')+'.')
 try{
  if(owner){
   if(!deviceKey)throw Error()
   key=await crypto.subtle.importKey('raw',decode(deviceKey),'AES-GCM',false,['encrypt','decrypt'])
  }
  let raw=localStorage.getItem(storage())
  const legacy=localStorage.getItem('xoan.2.threads')
  if(raw==null&&legacy&&(owner||!login)){
    // Copy, authenticate and compare before removing any plaintext legacy copy.
    const original=JSON.parse(legacy)
    if(!Array.isArray(original))throw Error()
    const copy=await seal(legacy)
    if(await open(copy)!==legacy)throw Error()
    localStorage.setItem(prefix+'backup',copy)
    localStorage.setItem(storage(),copy)
    if(await open(localStorage.getItem(storage())!)!==legacy)throw Error()
    localStorage.removeItem('xoan.2.threads')
    raw=copy
  }
  const threads=raw?JSON.parse(await open(raw)):[]
  if(!Array.isArray(threads)||threads.some(t=>typeof t?.id!=='string'||!Array.isArray(t.items)||t.items.some((m:any)=>typeof m?.content!=='string')))throw Error()
  for(const t of threads)for(const m of t.items)if(m.meeting)m.meeting=sanitizeMeeting(m.meeting)
  const memory=localStorage.getItem(prefix+'preferences')
  return {threads,preferences:memory?await open(memory):'',legacy:!!legacy&&login&&!owner}
 }catch{
  blocked=true
  return {threads:[],preferences:'',blocked:true}
 }
}
export function saveHistory(rows:any[]){
 const write=async()=>{
  if(blocked)return false
  try{
    const serialized=JSON.stringify(rows)
    const value=await seal(serialized)
    localStorage.setItem(storage(),value)
    return true
  }catch{return false}
 }
 return queue=queue.then(write,write)
}
export function forgetBackup(){
 try{localStorage.removeItem(prefix+'backup')}catch{}
}
export async function savePreferences(value:string){
 if(blocked||secretLike(value)||value.length>600)return false
 try{
  if(value)localStorage.setItem(prefix+'preferences',await seal(value))
  else localStorage.removeItem(prefix+'preferences')
  return true
 }catch{return false}
}
