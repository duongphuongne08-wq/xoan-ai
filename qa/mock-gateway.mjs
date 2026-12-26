// Test-only preload. No upstream networking. Only emit non-sensitive counters.
import {config,delta,sse} from './fixture.mjs'
import {setTimeout as delay} from 'node:timers/promises'
import {providers,freeChats} from '../providers.mjs'
import {variableNames} from '../server-keys.mjs'
for(const p of providers)for(const name of variableNames(p.id))delete process.env[name]
for(const name of ['XOAN_CACHE_URL','XOAN_SIGN_IN_URL','XOAN_BRIDGE_SECRET','XOAN_CHECK_SAKA_COMMIT','XOAN_DEFAULT_PROVIDER','RENDER'])delete process.env[name]
const {owner,login,...vars}=config(process.env.QA_GUEST?[]:['fosta','sakarouter','hms','zenmux'])
Object.assign(process.env,vars,{HOST:'127.0.0.1',XOAN_LOCAL_GUEST:process.env.QA_GUEST||'0',XOAN_DEFAULT_PROVIDER:'fosta'})
const enc=new TextEncoder()
globalThis.fetch=async (url,options)=>{
 const p=[...providers,...freeChats].find(p=>url.startsWith(p.base+'/'))
 if(!p)throw Error('Unexpected provider')
 const signal=options.signal
 if(!options.body){
   await delay(Number(process.env.QA_CATALOG_MS||0),null,{signal})
   return Response.json({data:[...p.models,'qa/saved-model'].map(id=>({id}))})
 }
 const b=JSON.parse(options.body),model=b.model
 const res=url.endsWith('/responses')
 const msgs=(b.input||b.messages).filter(m=>m.role!=='system')
 const prompt=msgs.at(-1).content
 const sys=b.instructions||b.messages?.[0]?.content||''
 const protocol=res?'responses':'chat'
 console.log(JSON.stringify({provider:p.id,model,protocol,count:msgs.length}))
 if(prompt==='failure')return Response.json({error:{code:'model_not_found'}},{status:404})
 if(prompt==='switch'&&res)return Response.json({error:{code:'route_not_found'}},{status:404})
 if(prompt==='disconnect')throw Error('Offline')
 let out='Chào bạn!'
 if(prompt==='17 × 24 bằng bao nhiêu?')out='408'
 if(prompt.startsWith('chia kết quả'))out=msgs.at(-2)?.content==='408'?'68':'Thiếu ngữ cảnh'
 if(prompt.startsWith('b sửa đoạn'))out=sys.includes('XOAN AI')&&prompt.includes('function add')?'Giữ API cũ. Đã viết mã, chưa chạy.\n\n~~~js\nfunction add(a,b){return a+b}\n~~~':'Thiếu dữ liệu'
 if(prompt.startsWith('Viết hàm JS'))out='~~~js\nfunction unique(xs) {\n  return [...new Set(xs)]\n}\nconsole.assert(unique([]).length === 0)\n~~~'
 if(prompt==='rich')out='| Cột | Nội dung |\n|---|---|\n| Tên | '+'chữ'.repeat(50)+' |\n\n$$x^2+\\frac{1}{2}$$\n\n[bad](javascript:alert(1)) <script>alert(2)</script>\n\n~~~js\n  '+'x'.repeat(1000)
 if(prompt==='long')out=Array.from({length:130},(_,i)=>'Đoạn '+i+' có chữ tiếng Việt.').join('\n\n')
 if(sys.startsWith('JOB ')){
   out=sys.includes('JSON chứa scores')?JSON.stringify({scores:{lead:9,analyst:9,planner:9,writer:9},fixes:[]}):sys.includes('Viết câu trả lời')?'408':'Đã đối chiếu dữ kiện.'
 }
 if(prompt==='Reply with just OK.')out='OK'
 const slow=prompt==='resume'||prompt==='long'||prompt==='stop'
 const pieces=slow&&prompt==='long'?out.split(/(?=Đoạn )/):[out.slice(0,4),out.slice(4)].filter(Boolean)
 const send=part=>sse(res?{...delta(part),model}:{model,choices:[{delta:{content:part}}]})
 let timer,ended=false
 await delay(35,null,{signal})
 return new Response(new ReadableStream({start(c){
   const next=()=>{
     if(prompt==='silent'&&!ended){c.enqueue(enc.encode(': ping\n\n'));timer=setTimeout(next,1500);return}
     if(ended)return
     if(pieces.length){
       c.enqueue(enc.encode(send(pieces.shift())))
       if(prompt==='hang')return
       timer=setTimeout(next,slow?(prompt==='long'?35:1400):400)
     }else{
       ended=true
       c.enqueue(enc.encode(res?sse({type:'response.completed',response:{output_text:out,model}}):sse('[DONE]')))
       c.close()
     }
   }
   timer=setTimeout(next,65)
   signal.addEventListener('abort',()=>{clearTimeout(timer);if(!ended){ended=true;c.error(signal.reason)}},{once:true})
 },cancel(){ended=true;clearTimeout(timer)}}),{headers:{'content-type':'text/event-stream'}})
}
if(process.env.QA_IDENTITY){
 process.env.XOAN_BRIDGE_SECRET='test-bridge-secret-only-'.repeat(3)
 process.env.XOAN_SIGN_IN_URL='https://test.chatgpt.site/api/render'
 const gateway=globalThis.fetch
 globalThis.fetch=async(url,options)=>url==='https://openrouter.ai/api/v1/auth/keys'?
  Response.json({key:'sk-or-offline-fixture-not-valid'}):gateway(url,options)
}
