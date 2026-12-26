import React,{useState,useEffect} from 'react'
import {Users,Check,Share2,ChevronDown} from 'lucide-react'
import {roles} from './roles.mjs'

type Proposal={id:string,name:string,change:string,percent:number,total:number,week:string,approved?:boolean}
type Summary={online:boolean,total:number,percent:number|null,pending?:Proposal,previous?:Proposal,memory:Record<string,string>}
export async function work(data:object,signal?:AbortSignal){
 const r=await fetch('/api/work',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'content-type':'application/json','x-xoan-client':'chat'},body:JSON.stringify(data),signal})
 if(!r.ok){
   const j=await r.json().catch(()=>({}))
   throw Object.assign(Error(j.error||'Máy chủ chưa phản hồi.'),{status:r.status})
 }
 return r
}
export function TeamPanel({owner,choose,share,busy}:{owner:boolean,choose:()=>void,share:()=>void,busy:boolean}){
 const [stats,set]=useState<Summary>()
 const [pending,wait]=useState(false),[error,alert]=useState('')
 const get=async(approved?:boolean)=>{
   wait(true);alert('')
   try{
    set(await (await work(approved===undefined?{action:'weekly'}:{action:'decide',id:stats?.pending?.id,approved})).json())
   }catch(e:any){alert(e.message)}
   finally{wait(false)}
 }
 useEffect(()=>{if(owner)void get()},[owner])
 const p=stats?.pending
 return <div className="team-panel">
  <p>Bạn trao đổi với Trưởng nhóm. Năm vai trò dùng chung mô hình đã chọn. Mỗi câu cần 5–15 lượt xử lý và có thể dùng thêm hạn mức.</p>
  <button className="primary" disabled={busy} onClick={choose}><Users size={18}/>Dùng nhóm 5 AI</button>
  <button className="subbtn" onClick={share}><Share2 size={16}/>Chia sẻ link chat miễn phí</button>
  <p className="fineprint">Link chỉ mở XOAN AI. Người nhận dùng phiên riêng, không thấy khóa hoặc lịch sử của bạn.</p>
  {owner&&<section className="weekly">
   <h3>Đánh giá mỗi thứ Hai</h3>
   <p>{stats?stats.total?'Tuần này có '+stats.percent+'% câu đạt ngay lần đầu trong '+stats.total+' lượt.':'Tuần này chưa có lượt đánh giá.':'Đang tải tổng kết…'}</p>
   {stats&&!stats.online&&<p>Bộ nhớ đệm chưa kết nối. Số liệu tạm có thể mất khi máy chủ khởi động lại.</p>}
   {p?<><b>Đề xuất tuần {p.week} · {p.name}</b>
     <p>{p.percent}% đạt lần đầu trên {p.total} lượt. Trưởng nhóm đề xuất thêm một chỉ dẫn cho vai trò có điểm thấp nhất.</p>
     <blockquote>{p.change}</blockquote>
     <button className="primary" disabled={pending} onClick={()=>get(true)}><Check size={17}/>Duyệt thay đổi này</button>
     <button className="subbtn" disabled={pending} onClick={()=>get(false)}>Giữ nguyên</button>
   </>:stats&&<p>Chưa có đề xuất cần duyệt. Nhóm chỉ đổi chỉ dẫn sau khi bạn đồng ý.</p>}
   {stats?.previous&&<p>{stats.previous.approved?'Đã duyệt':'Đã giữ nguyên'} · {stats.previous.name}</p>}
   {stats&&Object.entries(stats.memory).map(([key,v])=><p key={key}><b>{roles[key as keyof typeof roles]?.name}</b> · {v}</p>)}
   {error&&<p role="alert">{error}</p>}
  </section>}
  {Object.entries(roles).map(([id,r],i)=><details key={id} className="agentCard">
   <summary><b>0{i+1}</b>{r.name}<ChevronDown size={17}/></summary>
   <p>{r.job}</p><p><b>Nhận</b> · {r.input}</p><p><b>Trả</b> · {r.output}</p>
   <ul>{r.checks.map(c=><li key={c}>{c}</li>)}</ul>
   <p>{r.never}</p><p><b>Hỏi trước</b> · {r.ask}</p><p><b>Chuyển cho</b> · {r.next}</p>
  </details>)}
 </div>
}

