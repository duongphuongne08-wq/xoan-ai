import React,{useEffect,useMemo,useRef,useState} from 'react'
import Markdown from 'react-markdown'
import gfm from 'remark-gfm'
import {
  PanelLeft, Menu, SquarePen, Search, Check, X, Plus, Bookmark, MessageSquare, Copy, RefreshCw,
  Paperclip, SlidersHorizontal, Send, Square, ChevronDown, ChevronRight, CodeXml, FileText, Lightbulb, Languages,
  Settings2, Sun, Moon, Trash2, Plug, KeyRound, Eye, EyeOff, LoaderCircle, BookOpen, Bot,
  CircleAlert, FileCode2, MessagesSquare, Pencil, Monitor, RotateCcw, CheckCircle2, Cable, Ellipsis, Link2, Zap
} from 'lucide-react'
import {catalog,label,family,demoQuery,demoAnswer} from './models.mjs'

type FileData={name:string,text:string}
type Message={role:'user'|'assistant',content:string,model?:string,file?:FileData,star?:boolean,error?:string,firstMs?:number}
type Conversation={id:string,title:string,time:number,items:Message[],sample?:boolean}
type Panel=''|'model'|'style'|'connection'|'search'|'saved'|'ideas'|'settings'|'delete'|'rename'|'menu'|'clear'
type Session={connected:boolean,source?:'session'|'server',models:string[],listed?:boolean,deferred?:boolean}
const basics=catalog.map(x=>x[0])
const styles=[['fast','Nhanh','Dùng tối đa 12 tin gần nhất. Giảm mức suy luận nếu GPT hỗ trợ.'],['normal','Cân bằng','Mức suy luận mặc định, tối đa 32 tin gần nhất.'],['brief','Ngắn gọn','Ưu tiên câu trả lời ngắn'],['detail','Chi tiết','Giải thích từng bước, kèm ví dụ']]
const protocols=[['auto','Tự động'],['responses','Responses'],['chat','Chat Completions']]
const cards=[
  {icon:CodeXml,name:'Viết code',color:'#2459ff',starter:'Viết giúp mình ',ex:'Viết hàm JavaScript kiểm tra địa chỉ email và minh họa bằng 3 ví dụ.'},
  {icon:Lightbulb,name:'Lên ý tưởng',color:'#f7a400',starter:'Gợi ý 5 ý tưởng cho ',ex:'Gợi ý 5 ý tưởng làm website hữu ích cho sinh viên chỉ dùng điện thoại.'},
  {icon:FileText,name:'Viết nội dung',color:'#9951ff',starter:'Viết một bài đăng về ',ex:'Viết lời mời sinh nhật câu lạc bộ theo phong cách gần gũi, khoảng 100 chữ.'},
  {icon:Languages,name:'Dịch thuật',color:'#03b979',starter:'Dịch sang tiếng Anh tự nhiên: ',ex:'Dịch sang tiếng Anh tự nhiên: Mình sẽ gửi lại bản hoàn chỉnh vào tối nay.'}
]
const example:Conversation={id:'sample',title:'Ví dụ · Viết hàm cộng hai số',time:0,items:[{role:'user',content:demoQuery},{role:'assistant',content:demoAnswer,model:'gpt-6.2-sol'}],sample:true}
const read=(k:string,f:any)=>{try{return JSON.parse(localStorage.getItem('xoan.2.'+k)||'null')??f}catch{return f}}
const save=(k:string,v:any)=>{try{localStorage.setItem('xoan.2.'+k,JSON.stringify(v));return true}catch{return false}}
const uuid=()=>crypto.randomUUID()
const match=(t:string,q:string)=>t.toLocaleLowerCase('vi').includes(q.trim().toLocaleLowerCase('vi'))
const api=async(data:{action:string,[key:string]:unknown},signal?:AbortSignal)=>{
  let r
  const accept=data.action==='chat'||data.action==='test'?'text/event-stream':'application/json'
  try{r=await fetch('/api/xoan',{method:'POST',headers:{'content-type':'application/json','x-xoan-client':'chat',accept},body:JSON.stringify(data),signal,cache:'no-store',credentials:'same-origin'})}
  catch{throw Error('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.')}
  if(!r.ok){const j:any=await r.json().catch(()=>null);throw Object.assign(Error(j?.error||'Yêu cầu thất bại. Hãy thử lại.'),{status:r.status})}
  return r
}
async function receive(r:Response,onText:(s:string)=>void,onProtocol?:(p:string)=>void){
  if(!r.body)throw Error('Máy chủ chưa gửi phản hồi.')
  const reader=r.body.getReader(),d=new TextDecoder()
  let rest='',whole='',done=false
  while(true){
    const part=await reader.read()
    if(part.done)break
    rest+=d.decode(part.value,{stream:true})
    const rows=rest.split('\n')
    rest=rows.pop()||''
    for(const row of rows){
      const line=row.trim()
      if(!line||line.startsWith(':'))continue
      const ev=JSON.parse(line.startsWith('data:')?line.slice(5):line)
      if(ev.protocol)onProtocol?.(ev.protocol)
      if(ev.error)throw Error(ev.error)
      if(ev.delta){whole+=ev.delta;onText(whole)}
      if(ev.done)done=true
    }
  }
  if(!done)throw Error('Phản hồi bị gián đoạn.')
}
function Logo({cls=''}:{cls?:string}){return <img className={'orb '+cls} alt="" src="/orb.svg" draggable="false"/>}
function ModelIcon({id}:{id:string}){
  const f=family(id)
  return f==='Claude'?<svg width="25" height="25" viewBox="0 0 24 24" aria-hidden>{Array.from({length:12},(_,i)=><path key={i} fill="#ed774d" d="M11.1 12L10.8 1.6Q11 .6 12.4 1.1L12.8 12Z" transform={'rotate('+(i*30+(i%3)*2)+' 12 12)'}/>)}</svg>:f==='GPT'?<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" aria-hidden>{Array.from({length:6},(_,i)=><path d="M9.1 13.65V6.95C9.1 1.35 16.8 .3 18.75 5.55" transform={'rotate('+60*i+' 12 12)'} key={i}/>)}</svg>:<Bot size={23}/>
}
const copy=async(text:string)=>{try{await navigator.clipboard.writeText(text);return true}catch{const el=document.createElement('textarea');el.value=text;el.style.position='fixed';el.style.opacity='0';document.body.appendChild(el);el.select();let ok=false;try{ok=document.execCommand('copy')}catch{}el.remove();return ok}}
function CopyButton({text}:{text:string}){
  const [ok,set]=useState(false)
  return <button type="button" className="plain copy" aria-label={ok?'Đã sao chép':'Sao chép'} title="Sao chép" onClick={async()=>{set(await copy(text));setTimeout(()=>set(false),1800)}}>{ok?<Check size={18}/>:<Copy size={18}/>}</button>
}
function CodeBox({children}:any){
  const node=React.Children.toArray(children)[0] as any
  const text=String(node?.props?.children||'').replace(/\n$/,'')
  const lang=String(node?.props?.className||'').replace('language-','')||'Code'
  const tokens=text.split(/(\/\/[^\n]*|#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:function|class|export|const|let|async|await|import|from|return|if|var|in|for|else|def|print|while|new|true|false|null|None|try|catch|throw|void|public|private|type)\b|\b\d+(?:\.\d+)?\b|[a-zA-Z_]\w*(?=\())/g)
  return <div className="codebox"><div>{lang==='javascript'?'JavaScript':lang}<CopyButton text={text}/></div><pre><code>{tokens.map((t,i)=>i%2?<span key={i} className={/^(?:\/\/|#)/.test(t)?'gray':/^['"]/.test(t)?'green':/^\d/.test(t)?'orange':tokens[i+1]?.startsWith('(')?'cyan':'purple'}>{t}</span>:t)}</code></pre></div>
}
const mdWidgets={pre:CodeBox,img:({alt}:any)=><span>{alt||'Hình ảnh'}</span>,a:({href,children}:any)=>/^https?:\/\//i.test(href||'')?<a href={href} target="_blank" rel="noopener noreferrer nofollow">{children}</a>:<span>{children}</span>,table:({children}:any)=><div className="tablebox"><table>{children}</table></div>}
const titles:Record<string,string>={model:'Chọn mô hình',style:'Cách trả lời',connection:'Kết nối Fosta',search:'Tìm cuộc trò chuyện',saved:'Tin nhắn đã lưu',ideas:'Thư viện câu hỏi',settings:'Cài đặt',clear:'Xóa toàn bộ lịch sử?',delete:'Xóa cuộc trò chuyện?',rename:'Đổi tên',menu:'Cuộc trò chuyện'}
const emptySession:Session={connected:false,models:[]}
const RichText=React.memo(function RichText({text,live}:{text:string,live:boolean}){
  return <div className="markdown">{live&&text.length>6500?<div className="live-text">{text}</div>:<Markdown skipHtml remarkPlugins={[gfm]} components={mdWidgets}>{text}</Markdown>}</div>
})
function PendingReply({ready}:{ready:boolean}){
  const [seconds,setSeconds]=useState(0)
  useEffect(()=>{
    const start=performance.now()
    const id=setInterval(()=>setSeconds(Math.floor((performance.now()-start)/1000)),1000)
    return ()=>clearInterval(id)
  },[])
  const stage=seconds>=15?'Vẫn đang chờ phản hồi':ready?'Đang chờ chữ đầu tiên':'Đang chờ Fosta'
  return <div className="wait-row"><div className="dots" aria-hidden><i/><i/><i/></div><span className="wait-label">{stage}</span><span aria-hidden>{seconds} giây</span></div>
}
const normalize=(items:Message[],fast:boolean)=>{
  let chars=0
  const result=[]
  for(const m of items.filter(x=>x.content.trim()&&!x.error).slice(fast?-12:-32).reverse()){
    const content=m.content+(m.file?'\n\nTệp văn bản '+m.file.name+':\n'+m.file.text:'')
    if(result.length&&chars+content.length>(fast?32000:90000))break
    result.unshift({role:m.role,content})
    chars+=content.length
  }
  while(result[0]?.role==='assistant')result.shift()
  return result
}

export default function Chat(){
  const [loaded,init]=useState(false),[threads,setThreads]=useState<Conversation[]>([])
  const [active,setActive]=useState(''),[draft,setDraft]=useState(''),[file,setFile]=useState<FileData>()
  const [left,setLeft]=useState(false),[fold,setFold]=useState(false),[panel,setPanel]=useState<Panel>(''),[query,setQuery]=useState('')
  const [model,setModel]=useState('gpt-6.2-sol'),[style,setStyle]=useState('fast'),[protocol,setProtocol]=useState('auto')
  const [theme,setTheme]=useState('light'),[busy,setBusy]=useState(false),[waiting,setWait]=useState(false),[loading,setLoading]=useState(true)
  const [upstreamReady,setUpstreamReady]=useState(false)
  const catalogVersion=useRef(0),chatRoutes=useRef(new Map<string,number>())
  const [session,setSession]=useState<Session>(emptySession),[note,setNote]=useState(''),[alert,setAlert]=useState(''),[reveal,setReveal]=useState(false)
  const [focusId,target]=useState(''),[newName,setNewName]=useState(''),[passed,setPassed]=useState<string[]>([])
  const input=useRef<HTMLTextAreaElement>(null),pick=useRef<HTMLInputElement>(null),pass=useRef<HTMLInputElement>(null)
  const scroll=useRef<HTMLDivElement>(null),run=useRef<AbortController|null>(null),stick=useRef(true)
  const modal=useRef<HTMLDialogElement>(null),notifyTimer=useRef<any>(null)
  const current=active==='sample'?example:threads.find(x=>x.id===active)
  const selected=threads.find(x=>x.id===focusId)
  const models=useMemo(()=>Array.from(new Set([...session.models,...basics])),[session.models])
  const favorites=panel==='saved'?threads.flatMap(t=>t.items.filter(m=>m.star).map(m=>({thread:t,msg:m}))):[]
  const labelStyle=styles.find(x=>x[0]===style)?.[1]
  function notify(s:string){setNote(s);clearTimeout(notifyTimer.current);notifyTimer.current=setTimeout(()=>setNote(''),3200)}
  function show(next:Panel){setLeft(false);setAlert('');setReveal(false);setQuery('');setPanel(next)}
  function jump(id:string){
    if(active!==id){run.current?.abort();run.current=null;setBusy(false);setDraft('');setFile(undefined);setActive(id)}
    setLeft(false);show('');stick.current=true
    requestAnimationFrame(()=>{if(scroll.current)scroll.current.scrollTop=scroll.current.scrollHeight})
  }
  function start(){jump('');setDraft('');setFile(undefined);input.current?.focus()}
  function seed(s:string){if(active==='sample')jump('');show('');setDraft(s);input.current?.focus()}
  async function configure(action:string,key?:string){
    const version=++catalogVersion.current
    setWait(true);setAlert('')
    try{
      const r=await api({action,key,quick:action==='session'}),j=await r.json() as Session
      if(version!==catalogVersion.current)return
      if(action==='connect'||action==='disconnect')chatRoutes.current.clear()
      if(j.deferred){
        // The cookie is valid locally. Model discovery must not block sending.
        void api({action:'refresh'}).then(res=>res.json()).then(catalog=>{
          if(version===catalogVersion.current)setSession(catalog)
        }).catch(e=>{
          if(version===catalogVersion.current&&e.status===401){setSession(emptySession);notify(e.message)}
        })
      }
      if(action==='disconnect'){setSession(emptySession);setPassed([]);show('');notify('Đã ngắt kết nối');return}
      setSession(j)
      if(action==='connect'){
        if(pass.current)pass.current.value=''
        setPassed([]);show('');notify(j.listed?'Đã nhận danh sách model từ Fosta':'Đã lưu cho phiên này. Hãy thử model để kiểm tra khóa.')
      }
      if(action==='refresh')setAlert(j.listed?'Đã đồng bộ danh sách Fosta.':'Không nhận được danh sách. Đang dùng danh mục công khai.')
    }catch(e:any){
      if(version!==catalogVersion.current)return
      if(action==='session')notify(e.message);else setAlert(e.message)
    }finally{if(version===catalogVersion.current){setWait(false);setLoading(false)}}
  }
  useEffect(()=>{
    const saved=read('threads',[])
    setThreads(Array.isArray(saved)?saved:[])
    setTheme(read('theme','light'));setModel(read('model','gpt-6.2-sol'));setStyle(read('replyStyle', ['detail','brief'].includes(read('style',''))?read('style',''):'fast'));setProtocol(read('protocol','auto'))
    init(true);void configure('session')
    const keys=(e:KeyboardEvent)=>{
      if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();show('search')}
      if(e.key==='Escape')setLeft(false)
    }
    window.addEventListener('keydown',keys)
    const vv=window.visualViewport
    const resize=()=>{if(vv&&vv.scale===1){document.documentElement.style.setProperty('--vh',vv.height+'px');document.documentElement.style.setProperty('--vtop',vv.offsetTop+'px')}}
    resize();vv?.addEventListener('resize',resize);vv?.addEventListener('scroll',resize)
    return ()=>{window.removeEventListener('keydown',keys);vv?.removeEventListener('resize',resize);vv?.removeEventListener('scroll',resize)}
  },[])
  useEffect(()=>{if(loaded){save('theme',theme);save('model',model);save('replyStyle',style);save('protocol',protocol)}},[loaded,theme,model,style,protocol])
  useEffect(()=>{if(loaded&&!busy&&!save('threads',threads))notify('Bộ nhớ thiết bị đầy. Lịch sử mới chưa được lưu.')},[loaded,threads,busy])
  useEffect(()=>{if(panel){if(!modal.current?.open)modal.current?.showModal()}else modal.current?.close()},[panel])
  useEffect(()=>{if(input.current){input.current.style.height='auto';input.current.style.height=Math.min(146,input.current.scrollHeight)+'px'}},[draft])
  useEffect(()=>{if(stick.current&&scroll.current)scroll.current.scrollTop=scroll.current.scrollHeight},[threads,active])
  function toggleSave(i:number){setThreads(ts=>ts.map(t=>t.id===active?{...t,items:t.items.map((x,k)=>k===i?{...x,star:!x.star}:x)}:t))}
  async function checkModel(){
    if(!session.connected){show('connection');return}
    setWait(true);setAlert('')
    try{
      const start=performance.now()
      const r=await api({action:'test',model,protocol,style,preferChat:preferChat()})
      await receive(r,()=>{},rememberRoute)
      setPassed(x=>[...x,model]);setAlert(label(model)+' đã phản hồi sau '+((performance.now()-start)/1000).toFixed(1).replace('.',',')+' giây.')
    }catch(e:any){setAlert(e.message)}finally{setWait(false)}
  }
  function preferChat(){return protocol==='auto'&&(chatRoutes.current.get(model)||0)>Date.now()}
  function rememberRoute(selected:string){
    if(protocol!=='auto')return
    if(selected==='chat')chatRoutes.current.set(model,Date.now()+10*60*1000)
    else chatRoutes.current.delete(model)
  }
  async function ask(retry=false){
    if(run.current||busy||loading||(!retry&&!draft.trim()&&!file))return
    if(!session.connected){show('connection');return}
    if(/sk-[a-z0-9_-]{16,}/i.test(draft+(file?.text||''))){notify('Hãy bỏ khóa bí mật khỏi nội dung trước khi gửi.');return}
    const previous=current?.items||[]
    const msg:Message={role:'user',content:draft.trim()||'Tóm tắt nội dung của tệp này.',file}
    const history=retry?previous.slice(0,-1):[...previous,msg]
    if(history.at(-1)?.role!=='user')return
    const id=current&&!current.sample?current.id:uuid()
    const c:Conversation={id,title:current&&!current.sample?current.title:(msg.content||file?.name||'Trò chuyện mới').slice(0,70),time:Date.now(),items:[...history,{role:'assistant',content:'',model}]}
    const ctrl=new AbortController()
    run.current=ctrl;setBusy(true);setUpstreamReady(false);stick.current=true
    setActive(id);setThreads(ts=>[c,...ts.filter(t=>t.id!==id)].slice(0,100))
    if(!retry){setDraft('');setFile(undefined)}
    const started=performance.now()
    let received='',firstMs:number|undefined,timer:ReturnType<typeof setTimeout>|undefined
    function paint(error?:string){
      if(timer!==undefined){clearTimeout(timer);timer=undefined}
      const text=firstMs===undefined?'':received
      const latency=firstMs
      setThreads(ts=>ts.map(t=>{
        if(t.id!==id||t.items.at(-2)!==history.at(-1))return t
        return {...t,items:[...t.items.slice(0,-1),{...t.items.at(-1)!,content:text,model,error,firstMs:latency}]}
      }))
    }
    try{
      const response=await api({action:'chat',model,protocol,style,preferChat:preferChat(),messages:normalize(history,style==='fast')},ctrl.signal)
      if(run.current===ctrl)setUpstreamReady(true)
      await receive(response,s=>{
        received=s
        if(firstMs===undefined){
          if(!s.trim())return
          firstMs=Math.round(performance.now()-started)
          paint()
        }else if(timer===undefined)timer=setTimeout(()=>paint(),s.length>3000?100:48)
      },rememberRoute)
      paint(firstMs===undefined?'Fosta chưa trả về văn bản. Hãy thử lại.':undefined)
      if(run.current===ctrl)setPassed(ids=>ids.includes(model)?ids:[...ids,model])
    }catch(e:any){
      if(e.status===401&&run.current===ctrl){catalogVersion.current++;setSession(emptySession)}
      paint(ctrl.signal.aborted?'Đã dừng tạo câu trả lời.':e.message)
    }finally{
      if(timer!==undefined)clearTimeout(timer)
      if(run.current===ctrl){setBusy(false);run.current=null}
    }
  }
  async function attach(f?:File){
    if(!f)return
    if(f.size>32000||!/\.(txt|md|css|json|py|html|js|mjs|csv|ts|tsx|jsx|yaml|yml)$/i.test(f.name)){notify('Chọn tệp văn bản hoặc mã nguồn tối đa 32 KB.');return}
    try{const text=await f.text();if(!text.trim()||text.includes('\0'))throw Error();setFile({name:f.name,text});input.current?.focus()}catch{notify('Không đọc được tệp. Hãy chọn tệp văn bản UTF-8.')}
  }
  const select=(id:string)=>{setModel(id);show('')}
  const chatRow=(t:Conversation)=><div className={'chatrow '+(active===t.id?'active':'')} key={t.id}><button onClick={()=>jump(t.id)}><MessageSquare size={17}/><span>{t.title}</span></button><button aria-label={'Tùy chọn '+t.title} onClick={()=>{target(t.id);setNewName(t.title);show('menu')}}><Ellipsis size={18}/></button></div>
  const connectLabel=session.connected?(passed.includes(model)?'Đã phản hồi':session.listed?'Đã kết nối':'Đã có khóa'):'Kết nối Fosta'
  return <div className={'app '+(fold?'fold ':'')+(left?'opened ':'')+(current?'onchat ':'')} data-theme={theme}>
    {left&&<button className="back" onClick={()=>setLeft(false)} aria-label="Đóng thanh bên"/>}
    <aside>
      <header className="brand"><Logo/><span>XOAN <b>AI</b></span><button aria-label="Thu gọn thanh bên" className="plain" onClick={()=>{setFold(true);setLeft(false)}}><PanelLeft size={19}/></button></header>
      <button className="new" onClick={start}><Plus size={20}/>Trò chuyện mới</button>
      <nav>
        <button onClick={()=>show('search')}><Search/>Tìm kiếm<kbd>⌘ K</kbd></button>
        <button onClick={()=>show('saved')}><Bookmark/>Đã lưu{favorites.length>0&&<small>{favorites.length}</small>}</button>
        <button onClick={()=>show('ideas')}><BookOpen/>Thư viện câu hỏi</button>
      </nav>
      <div className="history"><h3>Gần đây</h3>{threads.length?threads.map(chatRow):<div className="emptyHist">Chưa có cuộc trò chuyện nào.</div>}</div>
      <div className="sidefoot">
        <button onClick={()=>show('connection')} className="connectrow"><Plug/>{connectLabel}<ChevronRight/></button>
        <button className="user" onClick={()=>show('settings')}><span className="avatar">P</span><div>Phương Xoăn<small>Không gian cá nhân</small></div><Settings2/></button>
      </div>
    </aside>
    <main>
      <header className="top">
        <button className="plain mobile" aria-label="Mở thanh bên" onClick={()=>setLeft(true)}><Menu size={25}/></button>
        {fold&&<button className="plain desk" aria-label="Mở thanh bên" onClick={()=>setFold(false)}><PanelLeft size={20}/></button>}
        <button className="model" disabled={busy} onClick={()=>show('model')}><span>{label(model)}</span><ChevronDown size={17} strokeWidth={2.4}/></button>
        <div className="right">
          <button aria-label="Đổi giao diện" className="plain desk" onClick={()=>setTheme(theme==='light'?'dark':'light')}>{theme==='dark'?<Sun size={20}/>:<Moon size={19}/>}</button>
          <button className="plain create" onClick={start} aria-label="Cuộc trò chuyện mới"><SquarePen size={22}/></button>
        </div>
      </header>
      <div className="waves"/>
      {!current?<div className="intro">
        <div className="heroIcon"><Logo/></div>
        <h1>Chào <span>Phương!</span></h1>
        <p>Hôm nay mình giúp gì cho bạn?</p>
        <div className="cards">{cards.map(({icon:I,name,color,starter})=><button key={name} onClick={()=>seed(starter)}><I color={color} strokeWidth={1.9}/>{name}</button>)}</div>
      </div>:<div className="conversation" ref={scroll} onScroll={e=>{const el=e.currentTarget;stick.current=el.scrollHeight-el.scrollTop-el.clientHeight<110}}>
        <div className="messages" aria-live="polite">
        {current.sample&&<div className="example">Bản xem mẫu · Không dùng token</div>}
        {current.items.map((m,i)=>m.role==='user'?<div key={i} className="outgoing"><div>{m.file&&<small><FileText size={16}/>{m.file.name}</small>}{m.content}</div></div>:
          <article key={i}>
            <div className="assistant"><Logo/>XOAN AI{m.model&&m.model!==model&&<small>{label(m.model)}</small>}</div>
            {m.content?<RichText text={m.content} live={busy&&i===current.items.length-1}/>:!m.error&&busy&&i===current.items.length-1?<PendingReply ready={upstreamReady}/>:null}
            {m.error&&<div className="error"><CircleAlert size={18}/>{m.error}</div>}
            <div className="actions">
              {m.content&&<CopyButton text={m.content}/>}
              {m.content&&<button className="plain" aria-label={m.star?'Bỏ lưu':'Lưu câu trả lời'} onClick={()=>{if(current.sample){const id=uuid();setThreads(ts=>[{...example,time:Date.now(),sample:false,id,items:example.items.map(x=>({...x,star:x.role==='assistant'}))},...ts]);setActive(id)}else toggleSave(i)}}><Bookmark size={18} fill={m.star?'currentColor':'none'}/></button>}
              {i===current.items.length-1&&!busy&&<button className="plain" aria-label="Tạo lại" onClick={()=>ask(true)}><RefreshCw size={17}/>{m.error&&'Thử lại'}</button>}
              {m.error&&<button onClick={()=>show('connection')}>Kiểm tra kết nối</button>}
              {!m.error&&m.firstMs!=null&&<small className="timing">Chữ đầu sau {(m.firstMs/1000).toFixed(1).replace('.',',')} s</small>}
            </div>
          </article>)}
        </div>
      </div>}
      <section className="bottom">
        <div className="composer">
          {file&&<div className="file"><FileCode2 size={18}/><span>{file.name}</span><button className="plain" onClick={()=>setFile(undefined)} aria-label="Gỡ tệp"><X size={17}/></button></div>}
          <textarea ref={input} rows={1} maxLength={14000} value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Nhắn cho XOAN AI…" aria-label="Tin nhắn" onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&window.matchMedia('(pointer:fine)').matches){e.preventDefault();void ask()}}}/>
          <div className="tools">
            <input type="file" hidden ref={pick} accept=".txt,.md,.css,.json,.py,.html,.js,.mjs,.csv,.ts,.tsx,.jsx,.yaml,.yml" onChange={e=>{void attach(e.currentTarget.files?.[0]);e.currentTarget.value=''}}/>
            <button title="Đính kèm tệp văn bản, tối đa 32 KB" aria-label="Đính kèm tệp" className="plain" onClick={()=>pick.current?.click()}><Paperclip size={21}/></button>
            <span className="divider"/>
            <button className="preset" onClick={()=>show('style')}>{style==='fast'?<Zap size={18} className="fast-icon"/>:<SlidersHorizontal size={19}/>}{labelStyle}<ChevronDown size={15}/></button>
            {busy?<button className="send" onClick={()=>run.current?.abort()} aria-label="Dừng trả lời"><Square size={16} fill="currentColor"/></button>:
            <button className="send" aria-label="Gửi tin nhắn" disabled={loading} onClick={()=>{if(!draft.trim()&&!file){if(!session.connected)show('connection');else input.current?.focus()}else void ask()}}><Send size={21}/></button>}
          </div>
        </div>
        <div className="signature">{!session.connected&&!loading?<button onClick={()=>show('connection')}><Plug size={14}/> Kết nối Fosta</button>:<button onClick={()=>show('connection')}>XOAN AI</button>}</div>
      </section>
    </main>
    {note&&<div role="status" className="notice">{note}</div>}
    <dialog ref={modal} aria-label={titles[panel]} onCancel={e=>{e.preventDefault();show('')}} onClick={e=>{if(e.target===modal.current)show('')}}>
      <section className="sheet" key={panel}>
        <div className="handle"/>
        <header><h2>{titles[panel]}</h2><button className="plain" aria-label="Đóng" onClick={()=>show('')}><X size={23}/></button></header>
        <div className="sheetBody">
          {['model','search','saved'].includes(panel)&&<label className="find"><Search size={20}/><input value={query} placeholder={panel==='model'?'Tìm mô hình':'Tìm tin nhắn'} onChange={e=>setQuery(e.target.value)}/>{query&&<button className="plain" onClick={()=>setQuery('')}><X size={16}/></button>}</label>}
          {panel==='model'&&<>
            {['GPT','Claude','Khác'].map(name=>{
              const ids=models.filter(id=>family(id)===name&&match(id+' '+label(id),query))
              return ids.length?<section className="family" key={name}><h3>{name}{name==='Claude'&&<small>Cần nạp tiền trên Fosta</small>}</h3>{ids.map(id=><button className={'entry '+(id===model?'chosen':'')} onClick={()=>select(id)} key={id}><ModelIcon id={id}/><span>{label(id)}</span>{passed.includes(id)?<small>Đã thử</small>:session.models.includes(id)?<small>Từ API</small>:null}{model===id&&<Check className="tick" size={21}/>}</button>)}</section>:null
            })}
            {!models.some(id=>match(id+' '+label(id),query))&&<p>Không tìm thấy mô hình.</p>}
            <button className="subbtn" onClick={()=>show('connection')}><Cable size={17}/>{session.connected?'Kiểm tra quyền dùng model':'Kết nối khóa Fosta'}</button>
          </>}
          {panel==='style'&&styles.map(([k,v,d])=><button key={k} className={'entry big '+(k===style?'chosen':'')} onClick={()=>{setStyle(k);show('')}}><span>{v}<small>{d}</small></span>{k===style&&<Check size={19}/>}</button>)}
          {panel==='ideas'&&<><button className="entry big" onClick={()=>jump('sample')}><MessagesSquare/><span>Xem hội thoại mẫu<small>Phản hồi có mã JavaScript · Không dùng token</small></span><ChevronRight size={17}/></button>{cards.map(({name,ex,icon:I,color})=><button className="entry big" key={name} onClick={()=>seed(ex)}><I color={color}/><span>{name}<small>{ex}</small></span></button>)}</>}
          {panel==='search'&&<div className="results">{threads.filter(t=>match(t.title+' '+t.items.map(m=>m.content).join(' '),query)).map(chatRow)}<p className="none">Không có cuộc trò chuyện phù hợp.</p></div>}
          {panel==='saved'&&<div className="results">{favorites.filter(x=>match(x.msg.content,query)).map(({thread,msg},i)=><button className="entry big" key={i} onClick={()=>jump(thread.id)}><Bookmark size={17}/><span>{thread.title}<small>{msg.content.slice(0,120)}</small></span></button>)}<p className="none">Chưa có tin nhắn phù hợp. Bấm biểu tượng đánh dấu dưới câu trả lời để lưu.</p></div>}
          {panel==='connection'&&<>
            <div className="info"><div className="plugicon"><KeyRound size={20}/></div><div><strong>{session.connected?connectLabel:'Khóa API cá nhân'}</strong><p>{session.connected?'Đang chọn '+label(model):'Dùng khóa từ Fosta để trò chuyện với GPT và Claude.'}</p></div></div>
            {session.connected&&<>
              <div className="stack">
                <button className="entry" onClick={()=>show('model')}><ModelIcon id={model}/><span>{label(model)}</span><ChevronRight size={18}/></button>
                <button disabled={waiting||busy} className="entry" onClick={checkModel}><CheckCircle2 size={18}/>Thử model này</button>
                <button disabled={waiting} className="entry" onClick={()=>configure('refresh')}><RefreshCw size={17}/>Đồng bộ mô hình</button>
              </div>
              <p>{session.listed?'Fosta trả về '+session.models.length+' model.':'Đang dùng danh mục công khai của Fosta.'} Nút thử gửi một câu ngắn và có thể tốn token. Việc có tên trong danh sách chưa đảm bảo khóa có quyền sử dụng.</p>
            </>}
            <form onSubmit={e=>{e.preventDefault();const key=pass.current?.value.trim();if(key)void configure('connect',key)}}>
              <label className="tiny" htmlFor="fkey">{session.connected?'Thay khóa':'API key Fosta'}</label>
              <label className="find"><KeyRound size={19}/><input autoComplete="off" autoCapitalize="none" spellCheck={false} type={reveal?'text':'password'} id="fkey" placeholder="Dán khóa mới tại đây" ref={pass} maxLength={512} required/><button type="button" className="plain" onClick={()=>setReveal(x=>!x)} aria-label={reveal?'Ẩn khóa':'Hiện khóa'}>{reveal?<EyeOff size={19}/>:<Eye size={19}/>}</button></label>
              <p>Khóa được mã hóa trong cookie riêng của trình duyệt trong 12 giờ. Khi bạn gửi, máy chủ chuyển nội dung và tệp văn bản đến Fosta.</p>
              <button className="primary" disabled={waiting||busy}>{waiting?<LoaderCircle className="spin" size={18}/>:<Plug size={18}/>} {session.connected?'Thay khóa':'Kết nối Fosta'}</button>
            </form>
            <div className="secondary"><a target="_blank" rel="noreferrer" href="https://dashboard.fosta.app/"><Link2 size={16}/> Bảng điều khiển</a><a href="https://t.me/mmo_api_codex_bot" target="_blank" rel="noreferrer">Lấy khóa</a></div>
            {session.source==='session'&&<button className="subbtn red" disabled={waiting||busy} onClick={()=>configure('disconnect')}>Ngắt kết nối</button>}
            <button className="subbtn" onClick={()=>jump('sample')}><BookOpen size={17}/> Xem hội thoại mẫu</button>
          </>}
          {panel==='settings'&&<>
            <button className="entry big" onClick={()=>show('connection')}><Plug/><span>Fosta<small>{connectLabel}</small></span><ChevronRight size={18}/></button>
            <h3>Giao diện</h3><div className="segment">{[['light','Sáng'],['dark','Tối'],['auto','Hệ thống']].map(([k,v],i)=>{const I=[Sun,Moon,Monitor][i];return <button key={k} className={theme===k?'chosen':''} onClick={()=>setTheme(k)}><I size={17}/>{v}</button>})}</div>
            <h3>Giao thức API</h3>
            {protocols.map(([k,v])=><button className="entry" key={k} onClick={()=>setProtocol(k)}><span>{v}</span>{protocol===k&&<Check className="tick" size={20}/>}</button>)}
            <p>Tự động ưu tiên Responses và chỉ đổi sang Chat Completions khi đường dẫn không được hỗ trợ.</p>
            <h3>Dữ liệu</h3><p>Lưu tối đa 100 cuộc trò chuyện trên trình duyệt này. Chế độ Nhanh gửi tối đa 12 tin nhắn gần nhất. Các chế độ khác gửi tối đa 32 tin.</p>
            <button disabled={!threads.length||busy} className="entry red" onClick={()=>show('clear')}><Trash2 size={18}/>Xóa lịch sử</button><p className="credit">XOAN AI · By Phương Xoăn</p>
          </>}
          {panel==='menu'&&<><p>{selected?.title}</p><button className="entry" onClick={()=>show('rename')}><Pencil size={18}/>Đổi tên</button><button disabled={busy&&focusId===active} className="entry red" onClick={()=>show('delete')}><Trash2 size={18}/>Xóa cuộc trò chuyện</button></>}
          {panel==='rename'&&<form onSubmit={e=>{e.preventDefault();if(!newName.trim())return;setThreads(ts=>ts.map(t=>t.id===focusId?{...t,title:newName.trim()}:t));show('')}}><label className="find"><input aria-label="Tên mới" value={newName} onChange={e=>setNewName(e.target.value)} maxLength={80}/></label><button className="primary" disabled={!newName.trim()}>Lưu tên</button></form>}
          {(panel==='delete'||panel==='clear')&&<><p>{panel==='clear'?'Tất cả cuộc trò chuyện và tin nhắn đã lưu sẽ bị xóa khỏi trình duyệt này.':selected?.title} Thao tác này không thể hoàn tác.</p><button className="primary danger" onClick={()=>{const all=panel==='clear';setThreads(ts=>all?[]:ts.filter(t=>t.id!==focusId));if(all||active===focusId)jump('');else show('')}}>Xác nhận xóa</button><button className="subbtn" onClick={()=>show('')}>Hủy</button></>}
          {alert&&<div role="status" className="feedback">{alert}</div>}
        </div>
      </section>
    </dialog>
  </div>
}
