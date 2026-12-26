import {createHmac} from 'node:crypto'
import {handle,limitedJSON} from './fosta.mjs'
import {isFreeChat} from './providers.mjs'

const headers={'cache-control':'private, no-store, no-transform','x-content-type-options':'nosniff'}
const json=(body,status=200)=>Response.json(body,{status,headers})
const fail=(msg,status)=>json({error:msg},status)
const encoder=new TextEncoder()
const doneTTL=86400
export function jobs(storage,team,secret,send=handle){
 const all=new Map(),creating=new Set()
 const lookup=id=>createHmac('sha256',secret).update('ticket|'+id).digest('hex')
 const trim=()=>{
   const now=Date.now()
   let size=0,count=0
   for(const [id,j] of [...all].reverse()){
     if(!j.finished)continue
     size+=j.text.length+(j.meeting?JSON.stringify(j.meeting).length:0)
     if(j.expires<now||size>8000000||++count>800)all.delete(id)
   }
 }
 const interval=setInterval(trim,60000);interval.unref()
 function finish(j,error){
   if(j.finished)return
   j.error=error
   j.finished=true
   j.expires=Date.now()+doneTTL*1000
   clearTimeout(j.deadline)
   const {id,owner,text,review,protocol,meeting,expires}=j
   j.ctrl.abort()
   j.ctrl=undefined
   if(!j.deleted)void storage.set(id,{id,owner,text,review,protocol,meeting,finished:true,expires,error},doneTTL).catch(()=>{})
   for(const write of j.listeners)write(error?{error}:{done:true})
   j.listeners.clear()
   trim()
 }
 function follow(j,signal){
   let off=()=>{}
   const body=new ReadableStream({
     start(c){
       let closed=false
       const add=s=>{if(!closed)c.enqueue(encoder.encode(s))}
       const beat=setInterval(()=>{try{add(': keep-alive\n\n')}catch{off()}},10000)
       const push=ev=>{
         try{add('data: '+JSON.stringify(ev)+'\n\n')}catch{off()}
         if(ev.error||ev.done)off()
       }
       off=()=>{
        if(closed)return
        closed=true
        signal.removeEventListener('abort',off)
        clearInterval(beat)
        j.listeners?.delete(push)
        try{c.close()}catch{}
       }
       if(signal.aborted)return off()
       signal.addEventListener('abort',off,{once:true})
       push({stage:j.stage||'Đang khôi phục câu trả lời',delta:j.text,review:j.review,protocol:j.protocol,meeting:j.meeting})
       if(j.finished)push(j.error?{error:j.error}:{done:true})
       else j.listeners.add(push)
     },cancel(){off()}
   })
   return new Response(body,{headers:{...headers,'content-type':'text/event-stream; charset=utf-8','x-accel-buffering':'no'}})
 }
 async function perform(j,p,env,cookie){
   try{
    const inner=new Request('https://localhost/api/xoan',{method:'POST',headers:{'content-type':'application/json','x-xoan-client':'chat',cookie},body:JSON.stringify(p),signal:j.ctrl.signal})
    const result=await send(inner,{...env,team})
    if(!result.ok){finish(j,(await result.json()).error||'Chưa gửi được câu hỏi.');return}
    const d=new TextDecoder()
    let buffer=''
    for await(const chunk of result.body){
      if(j.finished)return
      buffer+=d.decode(chunk,{stream:true})
      const rows=buffer.split('\n')
      buffer=rows.pop()||''
      for(const row of rows){
        if(!row.trim())continue
        const ev=JSON.parse(row)
        if(ev.delta)j.text+=ev.delta
        if(ev.stage)j.stage=ev.stage
        if(ev.meeting)j.meeting=ev.meeting
        if(ev.review)j.review=ev.review
        if(ev.protocol)j.protocol=ev.protocol
        if(ev.error||ev.done){finish(j,ev.error);return}
        for(const write of j.listeners)write(ev)
      }
    }
    finish(j,'Phản hồi bị gián đoạn.')
   }catch{finish(j,'Không thể hoàn thành yêu cầu. Thử lại sau.')}
 }
 async function request(req,env){
   if(req.method!=='POST'||req.headers.get('x-xoan-client')!=='chat'||req.headers.get('content-type')?.split(';')[0]!=='application/json'||req.headers.get('sec-fetch-site')==='cross-site')return fail('Yêu cầu không hợp lệ.',403)
   let body
   try{body=await limitedJSON(req,400000)}catch{return fail('Nội dung quá dài hoặc sai định dạng.',413)}
   if(!body||typeof body!=='object')return fail('Thiếu dữ liệu.',400)
   const {action,ticket}=body
   if(action==='weekly'||action==='decide'){
     if(!env.owner)return fail('Chỉ chủ trang được xem và duyệt.',403)
     if(action==='decide'&&!team.decide(body.id,body.approved))return fail('Đề xuất đã thay đổi hoặc chưa lưu được. Hãy tải lại.',409)
     return json(team.status())
   }
   if(!['start','watch','stop','forget'].includes(action)||typeof ticket!=='string'||!/^[a-f0-9]{64}$/.test(ticket))return fail('Mã nhận kết quả không hợp lệ.',400)
   const id=lookup(ticket)
   if(creating.has(id))return fail('Đang khởi tạo câu trả lời.',425)
   creating.add(id)
   try{
     let j=all.get(id)
     if(j?.expires<Date.now()){all.delete(id);j=null}
     if(!j)j=await storage.get(id).catch(()=>null)
     if(j?.owner&&!env.owner)return fail('Hãy xác nhận lại tài khoản chủ để tiếp tục.',403)
     if(action==='forget'){
       if(j){j.deleted=true;finish(j,'Đã xóa câu trả lời.');all.delete(id)}
       await storage.del(id).catch(()=>{})
       return json({ok:true})
     }
     if(action==='stop'){
       if(j)finish(j,'Đã dừng tạo câu trả lời.')
       return json({ok:true})
     }
     if(!j){
       if(action!=='start')return fail('Không còn bản trả lời tạm. Bạn có thể gửi lại câu hỏi.',404)
       const {provider,model,protocol,preferChat,style,messages}=body
       if(typeof provider!=='string'||typeof model!=='string'||body.key!=null||!Array.isArray(messages))return fail('Thiếu dữ liệu.',400)
       const running=[...all.values()].filter(v=>!v.finished)
       if(running.length>=24||(!env.owner&&running.filter(x=>!x.owner).length>=20))return fail('Nhóm đang bận. Hãy thử lại sau ít phút.',429)
       j={id,ctrl:new AbortController(),text:'',owner:env.owner&&!isFreeChat(provider),listeners:new Set(),stage:'Đã nhận câu hỏi'}
       j.deadline=setTimeout(()=>finish(j,'Đã quá thời gian xử lý.'),315000)
       all.set(id,j)
       void perform(j,{action:'chat',provider,model,style,protocol,preferChat,messages},env,req.headers.get('cookie')||'')
     }
     if(j.listeners?.size>=6)return fail('Hãy đóng bớt các thẻ cùng mở câu trả lời.',429)
     return follow(j,req.signal)
   }finally{creating.delete(id)}
 }
 return {request,stop(){clearInterval(interval);for(const j of all.values())finish(j,'Máy chủ đang khởi động lại.')}}
}

