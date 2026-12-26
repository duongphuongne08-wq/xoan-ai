import {z} from 'zod'
import {roles} from './roles.mjs'
import {getProvider,isFreeChat,pinned,secretLike} from './providers.mjs'
import {validModel} from './models.mjs'
const ids=Object.keys(roles)
const entry=z.object({
 provider:z.string().max(32),
 model:z.string().max(180),
 protocol:z.enum(['auto','responses','chat']).optional()
}).strict()
const plan=z.object(Object.fromEntries(ids.map(id=>[id,entry]))).strict()
const error=(id,reason)=>({error:(roles[id]?.name||'Hội đồng riêng')+' · '+reason,code:'INVALID_ROSTER'})
// Resolve every role BEFORE starting the graph. Credentials live only in this closure.
export async function preflight(raw,resolve){
 const result=plan.safeParse(raw)
 if(!result.success)return error(result.error.issues[0].path[0],'Cấu hình thiếu hoặc sai định dạng.')
 const channels={},choices={}
 for(const id of ids){
   const slot=result.data[id]
   const p=getProvider(slot.provider)
   if(!p||isFreeChat(slot.provider))return error(id,'Hãy chọn kết nối API riêng.')
   if(!validModel(slot.model)||secretLike(slot.model)||pinned(p.id)&&!p.models.includes(slot.model))return error(id,'Model không hợp lệ.')
   if(slot.protocol&&p.id!=='fosta')return error(id,'Chỉ Fosta được chọn giao thức.')
   const connection=await resolve(slot.provider)
   if(!connection?.auth)return error(id,'Chưa kết nối '+p.name+'.')
   choices[id]=Object.freeze({...slot,...(p.id==='fosta'?{protocol:slot.protocol||'auto'}:{})})
   channels[id]=Object.freeze({provider:p,...connection,...{slot:choices[id]}})
 }
 const includesKey=value=>Object.values(channels).some(c=>value.includes(c.auth.key))
 if(includesKey(JSON.stringify(choices)))return error('','Không được đặt khóa trong cấu hình.')
 return Object.freeze({choices:Object.freeze(choices),forRole:id=>channels[id],includesKey})
}
