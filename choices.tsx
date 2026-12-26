import React,{useState} from 'react'
import {Check,ChevronRight,KeyRound,Search,RefreshCw,LoaderCircle,X,Plug} from 'lucide-react'
import {providers,freeChats,pinned,tiers,publicCatalogs,secretLike} from './providers.mjs'
import {backup} from './snapshot.mjs'
import {label,freeRoute,validModel} from './models.mjs'

type Provider=typeof providers[number]
const norm=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/đ/g,'d')
const matches=(v:string,q:string)=>norm(v).includes(norm(q.trim()))
const names=(p:Provider)=>[p.name,p.id,...p.models,...p.models.map(label),...(backup[p.id]||[])].join(' ')
const tag=(p:Provider)=>tiers[p.tier as keyof typeof tiers]
const tierColor=(p:Provider)=>p.tier==='free'?' free':p.tier==='trial'?' trial':''
export function Badge({p}:{p:Provider}){
 return <div aria-hidden className="provMark" style={{backgroundColor:p.color}}>{p.mark}</div>
}
function Filter({q,update,placeholder}:{q:string,update:(q:string)=>void,placeholder:string}){
 return <label className="find"><Search size={19}/><input autoComplete="off" spellCheck={false} autoCorrect="off" autoCapitalize="none" aria-label={placeholder} placeholder={placeholder} value={q} onChange={e=>update(e.target.value)}/>{q&&<button type="button" aria-label="Xóa tìm kiếm" className="plain" onClick={()=>update('')}><X size={17}/></button>}</label>
}
export function Providers({selected,active,pick,blocked,hasThread}:{selected:string,active:string[],pick:(id:string)=>void,blocked:boolean,hasThread:boolean}){
 const [q,setQ]=useState(''),[filter,setFilter]=useState('all')
 const ids=[...providers].sort((a,b)=>Number(b.id==='fosta')-Number(a.id==='fosta')).filter(p=>matches(names(p),q)&&(filter==='all'||(filter==='linked'?active.includes(p.id):p.tier===filter)))
 return <>
  <div className="pickHead">
   <Filter q={q} update={setQ} placeholder="Tìm API hoặc mô hình…"/>
   <div className="filters">{[['all','Tất cả'],['free','Miễn phí'],['trial','Dùng thử'],['linked','Có khóa']].map(([id,name])=>
    <button key={id} type="button" aria-pressed={filter===id} onClick={()=>setFilter(id)}>{name}</button>)}</div>
  </div>
  <div className="shortline"><b>{ids.length} nhà cung cấp</b><span>{filter==='free'?'Có hạn mức':filter==='trial'?'Tùy điều kiện':'Khóa cá nhân'}</span></div>
  {hasThread&&<p className="switchNote">Đổi API sẽ mở chat mới. Lịch sử cũ vẫn ở đây.</p>}
  <div className="providerList">{[['Đã kết nối',ids.filter(p=>active.includes(p.id))],['Chưa kết nối',ids.filter(p=>!active.includes(p.id))],['Công khai · Chỉ gửi văn bản',['all','free'].includes(filter)?freeChats.filter(p=>matches(names(p),q)):[]]].map(([title,group]:any)=>group.length>0&&<React.Fragment key={title}><h3>{title}</h3>{group.map((p:Provider)=><button key={p.id} aria-label={p.name} disabled={blocked} className={'provRow '+(selected===p.id?'current':'')} onClick={()=>pick(p.id)}>
   <Badge p={p}/><span className="provBrief"><b>{p.name}</b><small>{p.id==='fosta'?'GPT · Claude':label(p.models[0])}</small></span>
   {active.includes(p.id)?<span className="tier linked"><KeyRound size={13}/> Có khóa</span>:<span className={'tier'+tierColor(p)}>{p.tier==='free'?'Miễn phí':p.tier==='trial'?'Dùng thử':tag(p)}</span>}
   <ChevronRight size={16}/></button>)}</React.Fragment>)}</div>
  {!ids.length&&!freeChats.some(p=>matches(names(p),q)&&['all','free'].includes(filter))&&<div className="emptyAPI"><Plug size={23}/><p>{filter==='linked'&&!q?'Chưa lưu khóa API nào.':'Chưa có kết quả phù hợp.'}</p><button className="subbtn" onClick={()=>{setFilter('all');setQ('')}}>Xem tất cả API</button></div>}
 </>
}

type ModelProps={
 p:Provider,model:string,connected:boolean,passed:string[],received:string[],onMore:()=>Promise<void>,
 choose:(id:string)=>void,openKeys:()=>void,openList:()=>void
}
export function Models({p,model,connected,passed,received,onMore,choose,openKeys,openList}:ModelProps){
 const [q,setQ]=useState(''),[free,setFree]=useState(false),[limit,setLimit]=useState(60),[sync,setSync]=useState(false)
 const query=q.trim()
 const fallback=received.length===0&&!!backup[p.id]
 const all=Array.from(new Set([...p.models,model,...(fallback?backup[p.id]:received)])) as string[]
 const rows=all.filter(id=>matches(id+' '+label(id),q)&&(!free||freeRoute(id)))
 const custom=!pinned(p.id)&&(!rows.length||query.includes('/')||query.includes('-'))&&validModel(query)&&!secretLike(query)&&!all.includes(query)&&(!free||freeRoute(query))
 const canList=connected?p.list:publicCatalogs.has(p.id)
 return <>
  <div className="pickHead">
   <button className="scopeBtn" onClick={openList}><Badge p={p}/><b>{p.name}</b><span>Đổi API</span><ChevronRight size={17}/></button>
   {!pinned(p.id)&&<Filter q={q} update={x=>{setQ(x);setLimit(60)}} placeholder="Tìm hoặc nhập ID mô hình…"/>}
   {fallback&&<div className="backup">Danh mục lưu ngày 26/12/2026 · {rows.length} kết quả</div>}
   <div className="shortline">
    {p.id==='openrouter'?<button className={'smartFilter '+(free?'on':'')} aria-pressed={free} onClick={()=>setFree(x=>!x)}>{free&&<Check size={14}/>}Chỉ miễn phí</button>:<b>{rows.length} mô hình</b>}
    {canList&&<button className="syncLink" disabled={sync} onClick={async()=>{setSync(true);try{await onMore()}finally{setSync(false)}}}>{sync?<LoaderCircle className="spin" size={15}/>:<RefreshCw size={15}/>}{connected?'Đồng bộ':'Tải danh mục'}</button>}
   </div>
  </div>
  {!connected&&<button className="subbtn keysQuick" onClick={openKeys}><KeyRound size={16}/>Nhập khóa {p.name}</button>}
  {custom&&<button className="entry customID" onClick={()=>choose(query)}><span>Dùng ID này<small>{query}</small></span><ChevronRight size={17}/></button>}
  {!rows.length&&!custom&&<p>Không thấy mô hình. Kiểm tra lại ID.</p>}
  {rows.slice(0,limit).map(id=>{
   const freeTag=p.id==='openrouter'&&freeRoute(id)
   const status=passed.includes(id)?'Đã trả lời':freeTag?'Miễn phí':id==='gemini-4-neon'?'Trả phí':id==='gemini-helium'?'Có gói miễn phí':received.includes(id)?'Từ API':'Gợi ý'
   return <button key={id} className={'entry modelRow '+(id===model?'chosen':'')} aria-pressed={id===model} onClick={()=>choose(id)}>
    <span>{label(id)}{label(id)!==id&&<small>{id}</small>}</span><small className={freeTag?'good':''}>{status}</small>{id===model&&<Check size={18} className="tick"/>}
   </button>
  })}
  {rows.length>limit&&<button className="subbtn" onClick={()=>setLimit(n=>n+100)}>Xem thêm · Còn {rows.length-limit}</button>}
  <p className="fineprint">{pinned(p.id)?'Chỉ gửi tới mô hình đã cấu hình. Khi hết lượt, ứng dụng sẽ báo lỗi.':'Danh sách có thể gồm mô hình chưa được cấp quyền. Chọn mô hình không gửi câu hỏi.'}</p>
  {connected&&<button className="subbtn" onClick={openKeys}><KeyRound size={16}/>Quản lý khóa và thử mô hình</button>}
 </>
}
