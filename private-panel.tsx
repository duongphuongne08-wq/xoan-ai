import React,{useEffect,useState} from 'react'
import {roles} from './roles.mjs'
import {providers,getProvider,pinned,secretLike} from './providers.mjs'
import {validModel} from './models.mjs'
import {work} from './team-panel'
type Slot={provider:string,model:string,protocol?:string}
type Plan=Record<string,Slot>
export type PrivateConfig={id:string,version:number,roles:Plan}
const ids=Object.keys(roles)
const name=(id:string)=>roles[id as keyof typeof roles].name
export function Recipients({plan}:{plan:Plan}){
 return <div className="recipients">
  {ids.map(id=>{
    const slot=plan[id]
    return <p key={id}><strong>{name(id)}</strong> · {slot?getProvider(slot.provider)?.name+' / '+slot.model+(slot.protocol?' / '+slot.protocol:''):'Chưa chọn'}</p>
  })}
  <p>Khoảng 7 lượt đầu, tối đa 20 lượt trong 5 phút. Mỗi dịch vụ có thể tính phí. Các vai nhận câu hỏi, tệp, ngữ cảnh liên quan và phần việc cần đối chiếu. Ghi nhớ đã lưu được gửi cho Trưởng nhóm và Biên soạn.</p>
 </div>
}
export function PrivatePanel({active,onUse,onKeys}:{active:string[],onUse:(c:PrivateConfig)=>void,onKeys:()=>void}){
 const [plan,setPlan]=useState<Plan>({}),[waiting,wait]=useState(true),[error,say]=useState(''),[agree,consent]=useState(false)
 const destinations=providers.filter(p=>active.includes(p.id))
 useEffect(()=>{
   const ctrl=new AbortController()
   void work({action:'loadCouncil'},ctrl.signal).then(r=>r.json()).then(j=>{if(j.config)setPlan(j.config.roles)})
   .catch(()=>say('Chưa tải được cấu hình đã lưu.')).finally(()=>wait(false))
   return ()=>ctrl.abort()
 },[])
 function change(id:string,slot:Slot){
  setPlan(old=>({...old,[id]:slot}));consent(false);say('')
 }
 function invalid(id:string){
   const slot=plan[id]
   return !slot||!active.includes(slot.provider)||!validModel(slot.model)||secretLike(slot.model)
 }
 const missing=ids.filter(invalid)
 async function use(){
   if(missing.length||waiting||!agree)return
   wait(true)
   try{
     const data=await (await work({action:'configureCouncil',roles:plan,consent:true})).json()
     onUse(data.config)
   }catch(e:any){say(e.message);wait(false)}
 }
 return <div className="privatePanel">
  <p>Chỉ chủ trang dùng được. Bạn có thể giao nhiều vai cho cùng một model. Mỗi cấu hình mới mở một chat riêng.</p>
  <button className="subbtn" onClick={onKeys}>Quản lý kết nối</button>
  {ids.map(id=>{
    const slot=plan[id],p=destinations.find(x=>x.id===slot?.provider)
    return <fieldset key={id} disabled={waiting}>
     <legend>{name(id)}</legend>
     <select aria-label={name(id)+' · API'} value={p?.id||''} onChange={e=>{
        const selected=getProvider(e.target.value)
        if(selected)change(id,{provider:selected.id,model:selected.models[0],...(selected.id==='fosta'?{protocol:'auto'}:{})})
     }}>
      <option value="" disabled>Chọn API đã kết nối</option>
      {destinations.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}
     </select>
     {p&&<>
      <select aria-label={name(id)+' · Model'} value={p.models.includes(slot.model)?slot.model:''} onChange={e=>change(id,{...slot,model:e.target.value})}>
       {p.models.map(m=><option key={m}>{m}</option>)}
       {!pinned(p.id)&&<option value="">Nhập ID khác</option>}
      </select>
      {!pinned(p.id)&&!p.models.includes(slot.model)&&<input aria-label={name(id)+' · ID'} value={slot.model} placeholder="ID model" autoCapitalize="none" autoCorrect="off" onChange={e=>change(id,{...slot,model:e.target.value})}/>}
      {p.id==='fosta'&&<select aria-label={name(id)+' · Giao thức'} value={slot.protocol||'auto'} onChange={e=>change(id,{...slot,protocol:e.target.value})}>
        <option value="auto">Tự động</option><option value="responses">Responses</option><option value="chat">Chat Completions</option>
      </select>}
     </>}
    </fieldset>
  })}
  {missing.length?<p role="status">Cần cấu hình · {missing.map(name).join(', ')}</p>:<>
    <Recipients plan={plan}/>
    <label className="consent"><input type="checkbox" checked={agree} onChange={e=>consent(e.target.checked)}/>Tôi đồng ý chia sẻ với các API trên và hiểu có thể phát sinh phí.</label>
  </>}
  {error&&<p role="alert">{error}</p>}
  <button className="primary" onClick={use} disabled={waiting||!agree||!!missing.length}>Lưu và mở Hội đồng riêng</button>
 </div>
}
