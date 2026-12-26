import {evidence} from './evidence.mjs'
import {cleanNote} from './notes.mjs'
import {createCouncil} from './council.mjs'
import {Annotation,StateGraph,START,END} from '@langchain/langgraph'
import {z} from 'zod'
import {roles,authors,prompt} from './roles.mjs'
import {secretLike} from './providers.mjs'

const grade=z.number().int().min(0).max(10)
export const reportSchema=z.object({
 scores:z.object({lead:grade,analyst:grade,planner:grade,writer:grade}).strict(),
 fixes:z.array(z.object({agent:z.enum(authors),fix:z.string().trim().min(3).max(300)}).strict()).max(6)
}).strict()
const rubric=Object.fromEntries(authors.map(id=>[id,roles[id].checks]))
const judge='\nChấm theo từng tiêu chí. Mọi lỗi cần sửa phải có agent và fix cụ thể bằng tiếng Việt. Mỗi điểm dưới 8 cần có góp ý. Chỉ trả JSON hợp lệ, không Markdown. Ví dụ khi tất cả đã đạt {"scores":{"lead":9,"analyst":9,"planner":9,"writer":9},"fixes":[]}.'
export function routeFor(text){
 if(/\b(code|javascript|python|sql|typescript|api|html|css|debug)\b|lập trình|hàm |mã nguồn|sửa lỗi/i.test(text))return 'Mã nguồn. Kiểm tra đầu vào, trường hợp biên và ví dụ chạy.'
 if(/tính |bằng mấy|bao nhiêu|\d\s*[-+*÷×/]\s*\d/i.test(text))return 'Tính toán. Kiểm tra lại kết quả và đơn vị.'
 if(/dịch |translate|biên dịch/i.test(text))return 'Dịch. Giữ nghĩa, tên riêng và sắc thái.'
 if(/soạn |viết |lên ý tưởng|tóm tắt/i.test(text))return 'Nội dung. Giữ đúng đối tượng đọc, giọng và độ dài.'
 return 'Hỏi đáp. Trả lời trực tiếp, nêu điểm chưa chắc nếu có.'
}
function parseReview(raw){
 const x=reportSchema.parse(JSON.parse(raw.trim().replace(/^\x60{3}(?:json)?\s*/i,'').replace(/\s*\x60{3}$/,'')))
 if(authors.some(id=>x.scores[id]<8&&!x.fixes.some(f=>f.agent===id))||x.fixes.some(f=>secretLike(f.fix)||!cleanNote(f.fix)||/<(?:think|analysis|reasoning)\b/i.test(f.fix)))throw Error('invalid feedback')
 return x
}
const state=Annotation.Root(Object.fromEntries([...authors.map(id=>'out_'+id),'report','round','invalid','failed','comments'].map(k=>[k,Annotation()])))
const target=s=>{
 if(s.failed||s.round>=2||!s.report?.fixes.length)return END
 const ids=new Set(s.report.fixes.map(x=>x.agent))
 if(ids.has('lead'))return 'lead'
 const parallel=['analyst','planner'].filter(x=>ids.has(x))
 return parallel.length?parallel:'writer'
}
export async function runTeam(messages,generate,emit,signal,memory={},council=null){
 const route=routeFor(messages.at(-1).content)
 const trace=[]
 const context={recent:messages.slice(0,-1),request:messages.at(-1).content,route}
 // Aggregated scores only. Prompts, revisions and questions stay out of analytics.
 let weak='lead',round=0,answer='',lastFixes=[]
 const work=id=>async s=>{
   signal.throwIfAborted()
   const fixes=(s.report?.fixes||[]).filter(x=>x.agent===id).map(x=>x.fix)
   const input={...context}
   if(id!=='lead')input.lead=s.out_lead
   if(id==='writer'){
     input.analyst=s.out_analyst;input.planner=s.out_planner
     if(council){
       input.peerFeedback=s.comments
       input.verification=council.verify('').proof
     }
   }

   if(s['out_'+id]&&fixes.length){input.previous=s['out_'+id];input.corrections=fixes}
   if(id==='lead')emit('Trưởng nhóm · Đọc ghi nhớ và giao việc')
   if(id==='analyst'||id==='planner')emit(s.round?'Đang sửa · '+roles[id].name:'Phân tích và lập kế hoạch song song')
   if(id==='writer')emit('Biên soạn · Tổng hợp hai phần')
   try{
     const add=council&&id==='writer'?'\nSo sánh hai phương án và phản biện, áp dụng góp ý đúng, bỏ nhận xét sai. Ưu tiên kiểm chứng cụ thể so với biểu quyết. Chỉ trả lời người dùng.':''
     const text=await generate(id,input,prompt(id,memory)+add)
     if(!text?.trim()||secretLike(text)||/<(?:think|analysis|reasoning)\b/i.test(text))throw Error('invalid role output')
     if(id==='writer')answer=text
     return {['out_'+id]:text}
   }catch(e){weak=id;throw e}
 }
 const compare=async s=>{
   if(s.round>0)return {comments:null}
   emit('Hai AI đang đọc và phản biện bài của nhau')
   weak='analyst'
   return {comments:await council.compare({context,analyst:s.out_analyst,planner:s.out_planner})}
 }
 const check=async s=>{
   emit('Kiểm định · Lần '+(s.round+1)+' trong tối đa 3')
   signal.throwIfAborted()
   const data={...context,rubric,results:Object.fromEntries(authors.map(id=>[id,s['out_'+id]]))}
   let report
   try{
     const verification=council?.verify(s.out_writer)||evidence(context.request,s.out_writer)
     if(council){
       data.peerFeedback=s.comments
       data.verification=verification.proof
     }
     const instruction=prompt('checker',memory)+judge
     report=parseReview(await (council?council.ask('checker',data,instruction,'main',parseReview):generate('checker',data,instruction)))
     if(verification?.fixes.length){
       report.scores.writer=Math.min(report.scores.writer,6)
       for(const fix of verification.fixes){
         if(report.fixes.length===6){
           const i=report.fixes.findIndex((v,i,a)=>a.findIndex(w=>w.agent===v.agent)!==i)
           report.fixes.splice(i,1)
         }
         report.fixes.unshift({agent:'writer',fix})
       }
     }
     council?.audit(report)
   }
   catch(e){
     signal.throwIfAborted()
     weak='checker'
     trace.push({checker:0})
     return {invalid:true,failed:true}
   }
   trace.push({...report.scores,checker:10})
   lastFixes=report.fixes
   return {report}
 }
 const begin=s=>{
   round=s.round+1
   council?.revise?.(round,s.report.fixes)
   emit('Trưởng nhóm · Gửi đúng phần cần sửa, vòng '+round+'/2')
   return {round}
 }
 const graph=new StateGraph(state)
 for(const id of authors)graph.addNode(id,work(id))
 // Separate incoming edges let the writer run once after both peers on the same
 // superstep, and once after a single peer when only that peer receives fixes.
 graph.addNode('checker',check).addNode('revise',begin)
  .addEdge(START,'lead').addEdge('lead','analyst').addEdge('lead','planner')
  .addEdge('writer','checker')
  .addConditionalEdges('checker',s=>target(s)===END?END:'revise')
  .addConditionalEdges('revise',s=>target({...s,round:s.round-1}))
 if(council)graph.addNode('compare',compare).addEdge('analyst','compare').addEdge('planner','compare').addEdge('compare','writer')
 else graph.addEdge('analyst','writer').addEdge('planner','writer')
 const runner=graph.compile()
 try{
   const result=await runner.invoke({round:0},{signal,recursionLimit:22})
   const report=result.report
   if(result.invalid||!report)return {answer,trace,passed:false,round,info:'Trưởng nhóm · Đây là bản nháp. Kiểm định chưa trả đủ điểm hợp lệ. Hãy xem lại trước khi dùng.'}
   const ok=!report.fixes.length
   const detail=authors.map(id=>roles[id].name+' '+report.scores[id]+'/10').join(' · ')
   const issues=report.fixes.map(x=>roles[x.agent].name+' cần '+x.fix).join(' · ')
   return {answer:result.out_writer,trace,passed:ok,round,info:'Trưởng nhóm · '+(ok?'Đã đạt':'Bản nháp · Cần bạn xem lại')+' · '+round+' lần sửa\n'+detail+(ok?'':'\n'+issues)}
 }catch(e){
   trace.push({[weak]:0})
   if(signal.aborted)throw e
   const info='Trưởng nhóm · '+roles[weak].name+' chưa hoàn tất. '+(lastFixes.length?'Còn cần sửa '+lastFixes.map(f=>f.fix).join(' · '):'Hãy kiểm tra kỹ bản nháp.')
   return {answer,trace,passed:false,round,info,error:answer?undefined:e}
 }
}
class ProviderError extends Error{
 constructor(message,status,detail={}){super(message);this.status=status;this.code=detail.code;this.noRetry=detail.noRetry;this.retryAfter=detail.retryAfter;this.origin=detail.origin}
}
export function teamResponse(req,p,call,team,privateRoster=null){
 const sse=req.headers.get('accept')?.includes('text/event-stream')
 const controller=new AbortController()
 const deadline=setTimeout(()=>controller.abort('timeout'),300000)
 const signal=AbortSignal.any([controller.signal,req.signal])
 const siblings=new AbortController()
 const calls=AbortSignal.any([signal,siblings.signal])
 let firstError
 const abortPeers=error=>{firstError??=error;siblings.abort(error)}
 const enc=new TextEncoder()
 const stream=new ReadableStream({
  async start(c){
   const emit=event=>c.enqueue(enc.encode((sse?'data: ':'')+JSON.stringify(event)+(sse?'\n\n':'\n')))
   const ticker=sse?setInterval(()=>{try{c.enqueue(enc.encode(': keep-alive\n\n'))}catch{controller.abort()}},12000):null
   let last=''
   const stage=msg=>{if(msg!==last){emit({stage:msg});last=msg}}
   const generate=async(id,data,instruction,model,onModel)=>{
    signal.throwIfAborted()
    calls.throwIfAborted()
    const body=JSON.stringify(data)
    if(body.length>48000)throw new ProviderError('Hội thoại quá dài cho nhóm. Hãy rút gọn hoặc mở chat mới.',413)
    const response=await call(new Request(req.url,{method:'POST',signal:calls}),[{role:'user',content:body}],instruction,id,typeof onModel==='function'?model:undefined)
    if(!response.ok){
      const problem=await response.json()
      const e=new ProviderError(problem.error,response.status,problem)
      if(p.style!=='council'||problem.noRetry||[400,401,402,403,408,413,422,429].includes(response.status))abortPeers(e)
      throw e
    }
    let text='',done=false
    for(const line of (await response.text()).trim().split('\n')){
      const ev=JSON.parse(line)
      if(ev.error)throw new ProviderError(ev.error,ev.status,ev)
      if(ev.served&&typeof onModel==='function')onModel(ev.served)
      if(ev.protocol&&id==='writer')emit({protocol:ev.protocol})
      if(ev.delta)text+=ev.delta
      if(ev.done)done=true
    }
    if(privateRoster?.includesKey(text))throw new ProviderError('Đầu ra chứa dữ liệu nhạy cảm.',400)
    if(!done||!text.trim())throw new ProviderError('Mô hình chưa trả lời đủ.')
    return text
   }
   try{
    const memory=await team?.memory()||{}
    const council=['council','privateCouncil'].includes(p.style)?createCouncil(p.messages.at(-1).content,generate,emit,signal,memory,privateRoster?.choices,abortPeers):null
    const result=await runTeam(p.messages,council?council.ask:generate,stage,signal,memory,council)
    signal.throwIfAborted()
    team?.record(result)
    if(result.error||firstError&&!result.answer)throw firstError||result.error
    const review=result.passed?result.info:'Bản nháp · '+result.info+(firstError?' · '+firstError.message:'')
    emit({delta:result.answer,review,draft:!result.passed})
    emit({done:true})
   }catch(e){
    try{emit({status:e.status,code:e.code||'TEAM_ERROR',origin:e.origin,retryAfter:e.retryAfter,error:signal.aborted?'Nhóm đã dừng hoặc hết 5 phút.':e instanceof ProviderError?e.message:'Nhóm chưa hoàn tất. Hãy thử lại hoặc chọn Nhanh.'})}catch{}
   }finally{
    clearTimeout(deadline);clearInterval(ticker);controller.abort()
    try{c.close()}catch{}
   }
  },cancel(){controller.abort()}
 })
 return new Response(stream,{headers:{'cache-control':'private, no-store, no-transform','content-type':(sse?'text/event-stream':'application/x-ndjson')+'; charset=utf-8','x-accel-buffering':'no'}})
}

