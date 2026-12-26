import {roles} from './roles.mjs'
import {secretLike} from './providers.mjs'
import {validModel} from './models.mjs'
export const actualModel=id=>validModel(id)&&!secretLike(id)&&!/^(?:auto|kilo-auto\/free|openrouter\/(?:auto|free))$/i.test(id)
export function cleanNote(text){
 const s=String(text||'').replace(/<(think|analysis|reasoning)\b[^>]*>[\s\S]*?<\/\1>/gi,'').trim()
 if(!s||secretLike(s)||/<(?:think|analysis|reasoning)\b|(?:cookie|authorization|bearer|private.key)\s*[:=\s]|\b[0-9a-f]{64}\b|https?:\/\/\S+\?/i.test(s))return ''
 const line=s.replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/\s+/g,' ').replace(/[*#\x60]{1,3}/g,'').trim()
 return line.length>260?line.slice(0,256)+'…':line
}
export function sanitizeMeeting(data){
 const ids=Object.keys(roles),members={},states={}
 for(const id of ids){
  const m=data?.members?.[id]
  if(m&&validModel(m.model)&&!secretLike(m.model)){
    members[id]={model:m.model,label:cleanNote(m.label),confirmed:!!m.confirmed&&actualModel(m.model)}
    if(validModel(m.requested)&&!secretLike(m.requested))members[id].requested=m.requested
    if(m.provider)members[id].provider=cleanNote(m.provider)
  }
  if(['working','done','fix','error','pending'].includes(data?.states?.[id]))states[id]=data.states[id]
 }
 const notes=Array.isArray(data?.notes)?data.notes.slice(-30).filter(n=>[...ids,'tool'].includes(n?.agent)).map(n=>({
   agent:n.agent,action:cleanNote(n.action),text:cleanNote(n.text),model:cleanNote(n.model)
 })):[]
 const active=ids.filter(id=>Array.isArray(data?.active)&&data.active.includes(id))
 const distinct=new Set(Object.values(members).filter(m=>m.confirmed).map(m=>m.model.toLowerCase().replace(/:free$/,''))).size
 return {members,active,notes,distinct,states,round:Number.isInteger(data?.round)?data.round:0}
}
