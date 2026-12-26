import {sanitizeMeeting} from './notes.mjs'
import React,{useState} from 'react'
import {ChevronDown,Check,Users,MessagesSquare,LoaderCircle,ClipboardList,ScanSearch,PenLine,ShieldCheck,Calculator} from 'lucide-react'
import {roles} from './roles.mjs'
import {assign,known} from './roster.mjs'

export type MeetingData={
 round?:number
 states?:Record<string,string>
 distinct:number
 members:Record<string,{model:string,provider?:string,requested?:string,label:string,confirmed:boolean}>
 active:string[]
 notes:Array<{agent:string,action:string,text:string,model?:string}>
}
const icons=[Users,ScanSearch,ClipboardList,PenLine,ShieldCheck]
const ids=Object.keys(roles)
const role=(id:string)=>roles[id as keyof typeof roles]?.name||'Kiểm tra'
const mark=(id:string)=>Math.max(0,ids.indexOf(id))
export function CouncilNames(){
 const general=assign('Xin chào')
 return <div className="councilNames">
   {Object.entries(general).map(([id,model],i)=>{
    const Icon=icons[i]
    return <div key={id}><span className={'tile tile'+i}><Icon size={16}/></span>
    <span><b>{role(id)}</b><small>{known[model as keyof typeof known]}</small></span></div>
   })}
 </div>
}
export function Meeting({data,live}:{data:MeetingData,live:boolean}){
 const [open,toggle]=useState(false)
 data=sanitizeMeeting(data)
 const last=data.notes.at(-1)
 const names:Record<string,string>={working:'Đang làm',done:'Đã xong',fix:'Chờ sửa',error:'Lỗi',pending:'Chờ'}
 return <div className={'meeting'+(open?' expanded':'')}>
  <button type="button" className="meetingHead" aria-label="Phòng họp AI" aria-expanded={open} onClick={()=>toggle(!open)}>
    <MessagesSquare size={17}/><span>Phòng họp{data.distinct>0?' · '+data.distinct+' mô hình':''}</span>
    {live&&<LoaderCircle size={15} className="spin"/>}<ChevronDown size={15}/>
  </button>
  {live&&!open&&<div className="phaseRow">{ids.map(id=><span key={id} title={role(id)} className={data.active.includes(id)?'doing':data.members[id]?'ready':''}/>)}</div>}
  {live&&!open&&last&&<div className="latest">{last.model||role(last.agent)} · {last.action}</div>}
  {open&&<div className="meetingInside">
   <p className="meetingFoot">Vòng {(data.round||0)+1} · {data.distinct} model đã xác nhận</p>
   {ids.map(id=>{
    const m=data.members[id]
    return <div className="member" key={id}>
      <b>{role(id)}</b> · {names[data.states?.[id]||'']|| (m?'Đã xong':'Chờ')}
      {m&&<small>{m.provider} · Yêu cầu {m.requested||m.model}<br/>{m.confirmed?'API báo '+m.model:'Chưa xác nhận model'}</small>}
    </div>
   })}
   {data.notes.map((n,i)=>{
     const Icon=n.agent==='tool'?Calculator:icons[mark(n.agent)]
     return <div className="rowNote" key={i}>
       <span className={'tile tile'+(n.agent==='tool'?3:mark(n.agent))}><Icon size={15}/></span>
       <div><b>{role(n.agent)}</b>{n.model&&<small>{n.model}</small>}<strong>{n.action}</strong>{n.text&&<p>{n.text}</p>}</div>
     </div>
   })}
   {live&&data.active.map(id=><div key={id} className="agentWait"><LoaderCircle size={14} className="spin"/>{role(id)} đang làm việc</div>)}
   {!live&&<div className="meetingFoot"><Check size={14}/>Đếm theo mã mô hình do dịch vụ trả về, mỗi vai trò lấy lần thành công gần nhất.</div>}
  </div>}
 </div>
}
