import {PrivatePanel,Recipients,type PrivateConfig} from './private-panel'
import {openHistory,saveHistory,savePreferences,forgetBackup,read,save} from './history'
import {sanitizeMeeting,actualModel} from './notes.mjs'
import {followJob,stopJob} from './watch'
import {frames,visible} from './wire.mjs'
import {Meeting,type MeetingData} from './meeting'
import {work,TeamPanel} from './team-panel'
import React,{useEffect,useRef,useState} from 'react'
import Markdown from 'react-markdown'
import gfm from 'remark-gfm'
import {
  PanelLeft, Menu, SquarePen, Search, Check, X, Plus, Bookmark, MessageSquare, Copy, RefreshCw,
  Paperclip, SlidersHorizontal, Send, Square, ChevronDown, ChevronRight, CodeXml, FileText, Lightbulb, Languages,
  Settings2, Sun, Moon, Trash2, Plug, KeyRound, Eye, EyeOff, LoaderCircle, BookOpen, Bot,
  Users, Share2, CircleAlert, FileCode2, MessagesSquare, Pencil, Monitor, CheckCircle2, Ellipsis, Link2, Zap, Download, GraduationCap, ArrowUpRight, Activity, RefreshCcw
} from 'lucide-react'
import {label,demoQuery,demoAnswer,validModel} from './models.mjs'
import {getProvider,pinned,secretLike,protocolsByMode,providers,kilo,freeChats,isFreeChat} from './providers.mjs'
import {Providers,Models,Badge} from './choices'

type FileData={size?:number,name:string,text:string}
type Message={demo?:boolean,requestId?:string,clock?:Record<string,number>,retryAt?:number,metrics?:any,paused?:boolean,code?:string,served?:string,protocol?:string,draft?:boolean,refusal?:boolean,storage?:string,meeting?:MeetingData,pending?:string,receipt?:string,role:'user'|'assistant',content:string,model?:string,file?:FileData,star?:boolean,review?:string,error?:string,firstMs?:number}
type Conversation={model?:string,protocol?:string,mode?:string,id:string,title:string,time:number,provider?:string,items:Message[],sample?:boolean}
type Panel=''|'private'|'team'|'providers'|'model'|'style'|'connection'|'search'|'saved'|'ideas'|'settings'|'delete'|'rename'|'menu'|'clear'
type Session={connected:boolean,source?:'session'|'server'|'free',models:string[],listed?:boolean,deferred?:boolean}
function savedModel(id:string){
  const p=getProvider(id)!
  const value=read('model.'+id,id==='fosta'?read('model',''):'')
  if((pinned(id)||isFreeChat(id))&&!p.models.includes(value))return p.models[0]
  return validModel(value)&&!secretLike(value)?value:p.models[0]
}
const styles=[['council','Hội đồng AI','Nhiều mô hình cùng xử lý qua Kilo. Chậm hơn chế độ Nhanh. Lời chào chỉ cần một AI.'],['team','Nhóm 5 AI','Một Trưởng nhóm, hai vai trò làm song song, một người soạn, một người kiểm tra. Từ 5 đến 15 lượt gọi cùng mô hình. Có thể tốn thêm phí.'],['fast','Nhanh','Dùng tối đa 12 tin gần nhất. Giảm suy luận cho các mô hình có hỗ trợ.'],['normal','Cân bằng','Mức suy luận mặc định, tối đa 32 tin gần nhất.'],['brief','Ngắn gọn','Ưu tiên câu trả lời ngắn'],['detail','Chi tiết','Giải thích từng bước, kèm ví dụ'],['review','Kiểm tra kỹ','Cùng mô hình soạn, tự chấm và sửa tối đa 2 lần. Dùng 2–6 lượt xử lý, có thể chậm và tốn phí hơn.']]
const protocols=[['auto','Tự động'],['responses','Responses'],['chat','Chat Completions']]
const cards=[
  {icon:GraduationCap,name:'Học tập',color:'#2664ea',hint:'Giải thích bài khó',starter:'Giải thích từng bước, kèm một ví dụ dễ hiểu về ',ex:'Giải thích cách dùng đồng hồ vạn năng đo điện trở trên mạch đã ngắt nguồn.'},
  {icon:Lightbulb,name:'Lên ý tưởng',color:'#c46c0e',hint:'Kịch bản, video',starter:'Gợi ý 5 ý tưởng mới, mỗi ý một câu, cho ',ex:'Gợi ý 5 kịch bản video 30 giây cho một câu lạc bộ sinh viên.'},
  {icon:CodeXml,name:'Viết code',color:'#7955d8',hint:'Lập trình, sửa lỗi',starter:'Viết mã và hướng dẫn mình chạy thử cho yêu cầu sau. ',ex:'Viết một trang web đếm ngược đến Tết bằng HTML, CSS và JavaScript.'},
  {icon:Languages,name:'Dịch thuật',color:'#008879',hint:'Dịch theo ngữ cảnh',starter:'Dịch sang tiếng Việt tự nhiên, giữ nguyên tên riêng và con số. ',ex:'Dịch đoạn sau sang tiếng Việt và giải thích các cụm từ khó.'},
  {icon:FileText,name:'Viết nội dung',color:'#724fcd',hint:'Tin nhắn, email',starter:'Viết lại giúp mình thật tự nhiên và ngắn gọn. ',ex:'Soạn một lời mời tham gia sự kiện thật ngắn gọn, thân thiện.'},
  {icon:BookOpen,name:'Ôn thi',color:'#197273',hint:'Câu hỏi, đáp án',starter:'Tạo 5 câu hỏi ôn tập, để đáp án và giải thích ở cuối. Chủ đề là ',ex:'Tạo 5 câu trắc nghiệm về mạch điện một chiều, có đáp án ở cuối.'}
]
const example:Conversation={id:'sample',title:'Ví dụ · Viết hàm cộng hai số',time:0,items:[{role:'user',content:demoQuery},{role:'assistant',content:demoAnswer,model:'gpt-6.2-sol'}],sample:true}
const uuid=()=>crypto.randomUUID()
const match=(t:string,q:string)=>t.toLocaleLowerCase('vi').includes(q.trim().toLocaleLowerCase('vi'))
const api=async(data:{action:string,[key:string]:unknown},signal?:AbortSignal)=>{
  let r
  const accept=data.action==='chat'||data.action==='test'?'text/event-stream':'application/json'
  try{r=await fetch('/api/xoan',{method:'POST',headers:{'content-type':'application/json','x-xoan-client':'chat',accept},body:JSON.stringify(data),signal,cache:'no-store',credentials:'same-origin'})}
  catch{throw Error('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.')}
  if(!r.ok){const j:any=await r.json().catch(()=>null);throw Object.assign(Error(j?.error||'Yêu cầu thất bại. Hãy thử lại.'),{status:r.status,code:j?.code})}
  return r
}
function Logo({cls=''}:{cls?:string}){return <img className={'orb '+cls} alt="" src="/orb.svg" draggable="false"/>}
const copy=async(text:string)=>{try{await navigator.clipboard.writeText(text);return true}catch{const el=document.createElement('textarea');el.value=text;el.style.position='fixed';el.style.opacity='0';document.body.appendChild(el);el.select();let ok=false;try{ok=document.execCommand('copy')}catch{}el.remove();return ok}}
function CopyButton({text}:{text:string}){
  const [ok,set]=useState(false)
  return <button type="button" className="plain copy" aria-label={ok?'Đã sao chép':'Sao chép'} title="Sao chép" onClick={async()=>{set(await copy(text));setTimeout(()=>set(false),1800)}}>{ok?<Check size={18}/>:<Copy size={18}/>}</button>
}
function SaveText({text,code=false}:{text:string,code?:boolean}){
  // Local text only. A downloaded answer must never run as markup or a script.
  function download(){
    const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}))
    const a=document.createElement('a')
    a.href=url;a.download=code?'xoan-code.txt':'xoan-ai.txt'
    document.body.append(a);a.click();a.remove()
    setTimeout(()=>URL.revokeObjectURL(url),60000)
  }
  const title=code?'Tải mã dạng văn bản':'Tải câu trả lời'
  return <button type="button" className="plain saveText" onClick={download} aria-label={title} title={title}><Download size={17}/></button>
}
function CodeBox({children}:any){
  const node=React.Children.toArray(children)[0] as any
  const text=String(node?.props?.children||'').replace(/\n$/,'')
  const lang=String(node?.props?.className||'').replace('language-','')||'Code'
  const tokens=text.split(/(\/\/[^\n]*|#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:function|class|export|const|let|async|await|import|from|return|if|var|in|for|else|def|print|while|new|true|false|null|None|try|catch|throw|void|public|private|type)\b|\b\d+(?:\.\d+)?\b|[a-zA-Z_]\w*(?=\())/g)
  return <div className="codebox"><div>{lang==='javascript'?'JavaScript':lang}<span className="codeTools"><SaveText text={text} code/><CopyButton text={text}/></span></div><pre><code>{tokens.map((t,i)=>i%2?<span key={i} className={/^(?:\/\/|#)/.test(t)?'gray':/^['"]/.test(t)?'green':/^\d/.test(t)?'orange':tokens[i+1]?.startsWith('(')?'cyan':'purple'}>{t}</span>:t)}</code></pre></div>
}
const mdWidgets={pre:CodeBox,img:({alt}:any)=><span>{alt||'Hình ảnh'}</span>,a:({href,children}:any)=>/^https?:\/\//i.test(href||'')?<a href={href} target="_blank" rel="noopener noreferrer nofollow">{children}</a>:<span>{children}</span>,table:({children}:any)=><div className="tablebox"><table>{children}</table></div>}
const titles:Record<string,string>={private:'Hội đồng riêng',team:'Đội AI của bạn',model:'Chọn mô hình',style:'Cách trả lời',providers:'Chọn API',connection:'Kết nối API',search:'Tìm cuộc trò chuyện',saved:'Tin nhắn đã lưu',ideas:'Thư viện câu hỏi',settings:'Cài đặt',clear:'Xóa toàn bộ lịch sử?',delete:'Xóa cuộc trò chuyện?',rename:'Đổi tên',menu:'Cuộc trò chuyện'}
const openSession=(id:string):Session=>({connected:true,source:'free',models:getProvider(id)!.models})
const emptySession:Session={connected:false,models:[]}
const MathText=React.lazy(()=>import('./math-text'))
class TextFallback extends React.Component<{children:React.ReactNode,text:string},{failed:boolean}>{
 state={failed:false}
 static getDerivedStateFromError(){return {failed:true}}
 render(){return this.state.failed?<div className="live-text">{this.props.text}</div>:this.props.children}
}
const RichText=React.memo(function RichText({text,live}:{text:string,live:boolean}){
  const plain=<div className="live-text">{text}</div>
  const basic=<Markdown skipHtml remarkPlugins={[gfm]} components={mdWidgets}>{text}</Markdown>
  return <div className="markdown"><TextFallback text={text}>{live&&text.length>6500?plain:
    /\$[^\n]*\$|\$\$/.test(text)?<React.Suspense fallback={basic}><MathText widgets={mdWidgets} text={text}/></React.Suspense>:basic}</TextFallback></div>
})
function PendingReply({ready,name,status}:{ready:boolean,name:string,status:string}){
  const [seconds,setSeconds]=useState(0)
  useEffect(()=>{
    const start=performance.now()
    const id=setInterval(()=>setSeconds(Math.floor((performance.now()-start)/1000)),1000)
    return ()=>clearInterval(id)
  },[])
  const stage=ready?'Đang chờ chữ đầu tiên':'Đang kết nối tới web'
  return <div className="wait-row"><div className="dots" aria-hidden><i/><i/><i/></div><span className="wait-label" role="status">{status||stage}</span><span aria-hidden>{seconds} giây</span></div>
}
const normalize=(items:Message[],fast:boolean)=>{
  let chars=0
  const result=[]
  for(const m of items.filter((x,i)=>x.content.trim()&&!x.demo&&!x.error&&!x.pending&&!x.draft&&!x.refusal&&!(x.role==='user'&&items[i+1]?.role==='assistant'&&(items[i+1].error||items[i+1].draft||items[i+1].refusal||items[i+1].pending))).slice(fast?-12:-32).reverse()){
    const content=m.content+(m.file?'\n\nTệp văn bản '+m.file.name+':\n'+m.file.text:'')
    if(result.length&&chars+content.length>(fast?32000:90000))break
    result.unshift({role:m.role,content})
    chars+=content.length
  }
  while(result[0]?.role==='assistant')result.shift()
  return result
}

export default function Chat(){
  const [preferences,setPreferences]=useState(''),[editPref,setEditPref]=useState('')
  const [bootError,setBootError]=useState(false),[backToEnd,setBackToEnd]=useState(false)
  const [editing,edit]=useState<number|null>(null)
  const composing=useRef(false),attachment=useRef(0)
  const [loaded,init]=useState(false),[threads,setThreads]=useState<Conversation[]>([])
  const [active,setActive]=useState(''),[draft,setDraft]=useState(''),[file,setFile]=useState<FileData>()
  const [left,setLeft]=useState(false),[fold,setFold]=useState(false),[panel,setPanel]=useState<Panel>(''),[query,setQuery]=useState('')
  const [provider,setProvider]=useState('kilo'),[linked,setLinked]=useState<string[]>([])
  const prov=getProvider(provider)!
  const free=isFreeChat(provider)
  const [model,setModel]=useState('kilo-auto/free'),[style,setStyle]=useState('fast'),[protocol,setProtocol]=useState('auto')
  const [privateConfig,setPrivateConfig]=useState<PrivateConfig>()
  const privateMode=style==='privateCouncil'
  const council=provider==='kilo'&&style==='council'
  const modelLabel=privateMode?'Hội đồng riêng':council?'Hội đồng AI':model==='kilo-auto/free'?'XOAN AI':provider==='vireonix'?'Vireonix Free':label(model)
  const backup=provider==='kilo'?getProvider('vireonix')!:kilo
  const [theme,setTheme]=useState('light'),[busy,setBusy]=useState(false),[waiting,setWait]=useState(false),[loading,setLoading]=useState(true)
  const [upstreamReady,setUpstreamReady]=useState(false)
  const [stage,setStage]=useState('')
  const [access,setAccess]=useState({owner:false,login:false,server:[] as string[]})
  const [liveApp,setLiveApp]=useState(false)
  const canSignIn=access.login&&!access.owner
  const signIn=canSignIn?<a href="/owner/start" target="_top" className="unlock"><KeyRound size={16}/>Mở khóa riêng</a>:null
  const logout=async()=>{
    try{
      const r=await fetch('/owner/logout',{method:'POST',headers:{'x-xoan-client':'chat'}})
      if(!r.ok)throw Error()
      run.current?.abort('leave');run.current=null
      setThreads([]);setAccess({owner:false,login:true,server:[]});setLinked([]);setSession(emptySession)
      if('BroadcastChannel' in window)new BroadcastChannel('xoan-session').postMessage('logout')
      location.replace('/')
    }catch{notify('Chưa đăng xuất được. Hãy thử lại.')}
  }
  const catalogVersion=useRef(0),chatRoutes=useRef(new Map<string,number>())
  const [session,setSession]=useState<Session>(emptySession),[note,setNote]=useState(''),[alert,setAlert]=useState(''),[reveal,setReveal]=useState(false)
  const [focusId,target]=useState(''),[newName,setNewName]=useState(''),[passed,setPassed]=useState<string[]>([])
  const input=useRef<HTMLTextAreaElement>(null),pick=useRef<HTMLInputElement>(null),pass=useRef<HTMLInputElement>(null)
  const scroll=useRef<HTMLDivElement>(null),run=useRef<AbortController|null>(null),stick=useRef(true)
  const returnFocus=useRef<HTMLElement|null>(null)
  const modal=useRef<HTMLDialogElement>(null),notifyTimer=useRef<any>(null)
  const activeRef=useRef('');activeRef.current=active
  const current=active==='sample'?example:threads.find(x=>x.id===active)
  const selected=threads.find(x=>x.id===focusId)
  const viewAPI=()=>show(free?'model':session.connected?'connection':'providers')
  async function connections(){
    const ctrl=new AbortController(),deadline=setTimeout(()=>ctrl.abort(),12000)
    const response=await api({action:'connections',history:!loaded},ctrl.signal).finally(()=>clearTimeout(deadline))
    const j=await response.json() as {active:string[],server:string[],preferred?:string,owner:boolean,login:boolean}
    if(!loaded){
      const restored=await openHistory(j.owner,response.headers.get('x-xoan-history'),j.login,response.headers.get('x-xoan-partition'))
      if(restored.blocked)notify('Chưa mở được lịch sử trên thiết bị. Bản cũ được giữ nguyên.')
      if(restored.legacy)notify('Có lịch sử cũ chưa phân loại. Mở khóa chủ trang để xem.')
      setPreferences(restored.preferences);setEditPref(restored.preferences)
      Object.assign(j,{history:restored.threads})
    }
    setLinked(j.active)
    setAccess({owner:j.owner,login:j.login,server:j.server||[]})
    return j as typeof j & {history:Conversation[]}
  }
  function chooseProvider(next:string,fromHistory=false){
    attachment.current++
    if(!getProvider(next))return
    if(!fromHistory){edit(null);if(next!==provider||privateMode){setFile(undefined);setDraft('');setActive('');setBackToEnd(false)}}
    if(!fromHistory){setPrivateConfig(undefined);setStyle(read('style.'+next,'fast'))}
    init(true)
    if(!fromHistory){
      save('chosenByUser',true)
      save('preferFree',isFreeChat(next))
      if(isFreeChat(next)){setFile(undefined);if(style!=='team')setStyle('fast')}
    }
    if(next!==provider){
      if(!fromHistory&&current){setActive('');setDraft('');setFile(undefined)}
      setProvider(next);setModel(savedModel(next));setSession(emptySession);setPassed([])
      setLoading(true)
      void configure('session',undefined,next)
    }
    if(!fromHistory)show(isFreeChat(next)||access.server.includes(next)?'':'connection')
  }
  async function loadModels(){
    if(session.connected){await configure('refresh');return}
    const version=++catalogVersion.current
    setAlert('')
    try{
      const result=await (await api({provider,action:'discover'})).json() as {models:string[]}
      if(version===catalogVersion.current){
        setSession(s=>({...s,models:result.models}))
        setAlert('Đã tải '+result.models.length+' mô hình công khai. Chưa dùng khóa.')
      }
    }catch(e:any){if(version===catalogVersion.current)setAlert(e.message)}
  }
  const favorites=panel==='saved'?threads.flatMap(t=>t.items.filter(m=>m.star).map(m=>({thread:t,msg:m}))):[]
  const labelStyle=privateMode?'5 vai':styles.find(x=>x[0]===style)?.[1]
  function notify(s:string){setNote(s);clearTimeout(notifyTimer.current);notifyTimer.current=setTimeout(()=>setNote(''),3200)}
  function show(next:Panel){if(next&&!panel)returnFocus.current=document.activeElement as HTMLElement;setLeft(false);setAlert('');setReveal(false);setQuery('');setPanel(next)}
  function jump(id:string){
    attachment.current++
    const t=threads.find(x=>x.id===id)
    edit(null);setBackToEnd(false)
    if(t){
      setPrivateConfig(undefined)
      chooseProvider(t.provider||'fosta',true)
      if(t.mode!=='privateCouncil'&&t.model&&validModel(t.model)&&!secretLike(t.model))setModel(t.model)
      if(t.protocol&&(t.provider||'fosta')==='fosta')setProtocol(t.protocol)
      if(t.provider==='kilo'&&t.mode==='council')setStyle('council')
      else if(t.mode&&t.mode!=='council')setStyle(t.mode)
      else setStyle(read('style.'+(t.provider||'fosta'),'fast'))
    }
    if(active!==id){run.current?.abort('leave');run.current=null;setBusy(false);setDraft('');setFile(undefined);setActive(id)}
    setLeft(false);show('');stick.current=true
    requestAnimationFrame(()=>{if(scroll.current)scroll.current.scrollTop=scroll.current.scrollHeight})
  }
  function start(){
    if(free){setStyle('fast');save('mode5','fast')}
    if(privateMode&&!privateConfig)setStyle('fast')
    jump('');setDraft('');setFile(undefined)
    if(!session.connected&&!loading&&!waiting)show('connection')
    input.current?.focus()
  }
  function editMessage(i:number){
    const m=current?.items[i]
    if(!m||m.role!=='user'||busy||current?.sample)return
    edit(i);setDraft(m.content);setFile(m.file);input.current?.focus()
  }
  function seed(s:string){
    if(active==='sample')jump('')
    show('')
    if(!draft.trim()||cards.some(c=>c.starter===draft||c.ex===draft))setDraft(s)
    else notify('Đã giữ nguyên nội dung bạn đang soạn.')
    input.current?.focus()
  }
  async function configure(action:string,key?:string,id=provider,account=''){
    const name=getProvider(id)!.name
    const version=++catalogVersion.current
    if(isFreeChat(id)){
      setSession(openSession(id));setWait(false);setLoading(false);setAlert('')
      return
    }
    setWait(true);setAlert('')
    try{
      const r=await api({action,key,provider:id,account,quick:action==='session'}),j=await r.json() as Session
      if(version!==catalogVersion.current)return
      if(action==='connect'||action==='disconnect'){chatRoutes.current.clear();void connections().catch(()=>{})}
      if(j.deferred&&getProvider(id)!.list){
        // The cookie is valid locally. Model discovery must not block sending.
        void api({action:'refresh',provider:id}).then(res=>res.json() as Promise<Session>).then(catalog=>{
          if(version===catalogVersion.current&&catalog.models.length)setSession(catalog)
        }).catch(e=>{
          if(version===catalogVersion.current&&e.status===401){setPassed([]);notify(e.message)}
        })
      }
      if(action==='disconnect'){setSession(emptySession);setPassed([]);show('');notify('Đã ngắt kết nối');return}
      setSession(old=>action==='refresh'&&!j.models.length?{...j,models:old.models}:j)
      if(action==='connect'){
        save('preferFree',false)
        if(pass.current)pass.current.value=''
        setPassed([]);setReveal(false)
        setAlert('Đã lưu khóa '+name+' trong phiên này. Bấm Thử mô hình để xác nhận quyền chat.')
      }
      if(action==='refresh')setAlert(pinned(id)?'Model cố định theo cấu hình.':j.listed?'Đã tải '+j.models.length+' mô hình từ '+name+'.':'Không lấy được danh sách. Bạn vẫn có thể thử một ID mô hình.')
    }catch(e:any){
      if(version!==catalogVersion.current)return
      if(action==='session')notify(e.message);else setAlert(e.message)
    }finally{if(version===catalogVersion.current){setWait(false);setLoading(false)}}
  }
  useEffect(()=>{
    setLiveApp(location.origin==='https://xoan-ai.onrender.com')
    const params=new URLSearchParams(location.search)
    const linkedProvider=params.get('connected')
    const direct=params.get('provider')
    const shared=params.get('team')==='1'||params.get('council')==='1'
    const requested=shared?'1':params.get('free')
    const forceFree=requested==='1'||isFreeChat(requested)
    if(forceFree){window.history.replaceState(null,'','/')}
    if(linkedProvider||direct){
      window.history.replaceState(null,'','/')
      if(linkedProvider==='failed')notify('Chưa kết nối OpenRouter. Bạn có thể thử lại.')
    }
    let live=true
    const version=++catalogVersion.current
    const channel='BroadcastChannel' in window?new BroadcastChannel('xoan-session'):null
    if(channel)channel.onmessage=()=>location.reload()
    const verify=(e:PageTransitionEvent)=>{if(e.persisted)void api({action:'connections'}).then(r=>r.json()).then(j=>{if(j.owner!==bootOwner)location.reload()}).catch(()=>location.reload())}
    let bootOwner=false
    window.addEventListener('pageshow',verify)
    void connections().then(j=>{
    if(!live||version!==catalogVersion.current)return
    bootOwner=j.owner
    if(forceFree)save('preferFree',true)
    const saved=j.history
    setThreads(Array.isArray(saved)?saved:[])
    const old=read('provider','')
    const wasFree=isFreeChat(old)
    setTheme(read('theme','light'));setProtocol(read('protocol','auto'))
    const previousStyle=read('mode5',read('replyStyle',''))
    const last:Conversation|undefined=Array.isArray(saved)?saved.find(t=>t?.id===read('last','')):undefined
    const restore=(id:string)=>{
      if(!direct&&linkedProvider!=='openrouter'&&last&&!forceFree&&(last.provider||'fosta')===id){setActive(last.id);if(last.mode!=='privateCouncil'&&!forceFree&&last.model&&validModel(last.model)&&!secretLike(last.model))setModel(last.model);if(id==='fosta'&&last.protocol)setProtocol(last.protocol)}
    }
    const pickFree=()=>{
      const activeFree=forceFree?(getProvider(requested)?.id||kilo.id):wasFree?old:kilo.id
      setProvider(activeFree);setModel(forceFree?getProvider(activeFree)!.models[0]:savedModel(activeFree))
      restore(activeFree)
      // Resume a conversation's mode, but never bring an old council default to a new chat.
      const restored=!forceFree&&last?.provider===activeFree?last.mode:''
      const canResume=restored&&styles.some(([k])=>k===restored)&&(restored!=='council'||activeFree===kilo.id)
      setStyle(shared?'council':canResume?restored!:'fast')
      if(shared)setModel(kilo.models[0])
      setSession(openSession(activeFree));setWait(false);setLoading(false);init(true)
    }
    if(forceFree){pickFree();return}
      const ownerLogin=linkedProvider==='owner'&&j.owner
      const directAPI=direct&&['fosta','hms','zenmux','sakarouter'].includes(direct)?direct:null
      if(directAPI){
        setProvider(directAPI);setModel(savedModel(directAPI));setStyle('fast');init(true)
        if(!j.active.includes(directAPI))show('connection')
        else {save('preferFree',false);save('chosenByUser',true)}
        void configure('session',undefined,directAPI)
        return
      }
      const newLogin=linkedProvider==='openrouter'&&j.active.includes('openrouter')
      if(!newLogin&&(!j.active.length||(!ownerLogin&&read('preferFree',false))||linkedProvider==='failed')){pickFree();return}
      const preferred=j.preferred&&getProvider(j.preferred)?j.preferred:j.active[0]
      const next=newLogin?'openrouter':j.active.includes(old)&&read('chosenByUser',false)?old:preferred
      setProvider(next);setModel(newLogin?'openrouter/free':savedModel(next));setStyle(newLogin?'fast':last&&(last.provider||'fosta')===next&&last.mode&&last.mode!=='council'?last.mode:read('style.'+next,old===next&&previousStyle&&previousStyle!=='council'?previousStyle:'fast'));restore(next);init(true)
      if(ownerLogin&&j.server.length){save('preferFree',false);save('chosenByUser',true);notify('Đã chọn '+getProvider(next)!.name+' trên Render.')}
      if(newLogin){save('preferFree',false);notify('Đã kết nối OpenRouter · Mô hình miễn phí')}
      void configure('session',undefined,next)
    }).catch(()=>{if(live&&version===catalogVersion.current)setBootError(true)})
    const keys=(e:KeyboardEvent)=>{
      if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();show('search')}
      if(e.key==='Escape')setLeft(false)
    }
    window.addEventListener('keydown',keys)
    const vv=window.visualViewport
    const resize=()=>{if(vv&&vv.scale===1){document.documentElement.style.setProperty('--vh',vv.height+'px');document.documentElement.style.setProperty('--vtop',vv.offsetTop+'px')}}
    resize();vv?.addEventListener('resize',resize);vv?.addEventListener('scroll',resize)
    return ()=>{live=false;channel?.close();window.removeEventListener('pageshow',verify);window.removeEventListener('keydown',keys);vv?.removeEventListener('resize',resize);vv?.removeEventListener('scroll',resize)}
  },[])
  useEffect(()=>{if(loaded){save('last',active==='sample'?'':active);save('theme',theme);save('provider',provider);save('model.'+provider,model);save('replyStyle',privateMode?'fast':style);save('protocol',protocol)}},[loaded,theme,model,style,protocol,provider,active])
  // Persist a first partial answer and periodic checkpoints, not every token.
  // A server restart can lose the running job even if the browser still has its ticket.
  const checkpoint=useRef({ticket:'',at:0})
  useEffect(()=>{
    if(!loaded)return
    if(busy){
      const last=current?.items.at(-1),now=performance.now()
      if(!last?.pending||!visible(last.content))return
      if(checkpoint.current.ticket===last.pending&&now-checkpoint.current.at<2000)return
      checkpoint.current={ticket:last.pending,at:now}
    }
    void saveHistory(threads).then(ok=>{if(!ok)notify('Chưa lưu được trên thiết bị. Đóng trang có thể làm mất kết quả.')})
  },[loaded,threads,busy,active])
  useEffect(()=>{
    const m=current?.items.at(-1)
    if(!m?.metrics||!m.clock)return
    window.dispatchEvent(new CustomEvent('xoan-timing',{detail:{clock:m.clock,metrics:m.metrics,protocol:m.protocol,firstMs:m.firstMs}}))
  },[threads,active])
  useEffect(()=>{if(panel){if(!modal.current?.open)modal.current?.showModal()}else if(modal.current?.open){modal.current.close();const el=returnFocus.current;if(el?.isConnected&&el.offsetWidth)el.focus({preventScroll:true});else document.querySelector<HTMLElement>('button.model')?.focus({preventScroll:true})}},[panel])
  useEffect(()=>{if(input.current){input.current.style.height='auto';input.current.style.height=Math.min(146,input.current.scrollHeight)+'px'}},[draft])
  useEffect(()=>{if(stick.current&&scroll.current)scroll.current.scrollTop=scroll.current.scrollHeight},[threads,active])
  function toggleSave(i:number){setThreads(ts=>ts.map(t=>t.id===active?{...t,items:t.items.map((x,k)=>k===i?{...x,star:!x.star}:x)}:t))}
  async function checkModel(){
    if(!session.connected){show('connection');return}
    const checkVersion=catalogVersion.current
    setWait(true);setAlert('');setPassed(ids=>ids.filter(x=>x!==model))
    try{
      const start=performance.now()
      const r=await api({action:'test',provider,model,protocol,style:'fast',preferChat:preferChat()})
      let selected='',served='',firstMs,done=false,refused=false
      for await(const event of frames(r)){
        if(event.error)throw Error(event.error)
        if(event.protocol)selected=event.protocol
        if(event.served)served=event.served
        if(event.firstMs!=null)firstMs=event.firstMs
        if(event.refusal)refused=true
        if(event.done)done=true
      }
      if(!done)throw Error('Thử mô hình bị gián đoạn.')
      if(checkVersion!==catalogVersion.current)return
      if(!refused)rememberRoute(selected)
      if(!refused&&actualModel(served)&&served===model)setPassed(x=>Array.from(new Set([...x,model])))
      setAlert((refused?'Mô hình từ chối. ':actualModel(served)&&served===model?'Đã trả lời. ':served?'API báo '+served+'. ':'Chưa xác nhận model. ')+
        'Hoàn tất sau '+Math.round(performance.now()-start)+' ms. '+(firstMs==null?'Chữ đầu chưa đo.':'Chữ đầu tại máy chủ sau '+firstMs+' ms.'))
    }catch(e:any){if(checkVersion===catalogVersion.current){setPassed(x=>x.filter(id=>id!==model));setAlert(e.message)}}finally{if(checkVersion===catalogVersion.current)setWait(false)}
  }
  function preferChat(){return protocol==='auto'&&(chatRoutes.current.get(provider+'|'+model)||0)>Date.now()}
  function rememberRoute(selected:string){
    if(provider!=='fosta'||protocol!=='auto')return
    if(selected==='chat')chatRoutes.current.set(provider+'|'+model,Date.now()+10*60*1000)
    else chatRoutes.current.delete(provider+'|'+model)
  }
  function openQuick(id=kilo.id,text=''){
    if(!isFreeChat(id)||waiting||busy||loading)return
    chooseProvider(id)
    setModel(getProvider(id)!.models[0]);setStyle('fast');save('mode5','fast')
    setActive('');setBackToEnd(false);setFile(undefined);setDraft(text);edit(null)
  }
  function switchFree(){
    if(!free||privateMode)return
    const last=current?.items.at(-2)
    const text=draft||(last?.role==='user'&&!last.file?last.content:'')
    openQuick(backup.id,text)
    notify('Đã mở '+backup.name+'. Xem lại tin nhắn rồi bấm Gửi.')
  }
  function useFast(){
    setStyle('fast');save('style.'+provider,'fast');save('mode5','fast')
    show('')
  }
  const jobId=useRef(''),stopping=useRef(false)
  const lastReply=current?.items.at(-1)
  const lastTicket=lastReply?.pending
  const share=async()=>{
    const url=location.origin+(council||privateMode||panel==='team'?'/?council=1':'/?free='+(free&&provider!==kilo.id?provider:'1'))
    if(navigator.share)try{await navigator.share({title:'XOAN AI · By Phương Xoăn',url});return}catch(e:any){if(e.name==='AbortError')return}
    if(await copy(url))notify('Đã sao chép link chat miễn phí.')
    else window.prompt('Chép link XOAN AI',url)
  }
  async function stop(){
    const ticket=jobId.current,ctrl=run.current
    if(!ticket||!ctrl||stopping.current)return
    stopping.current=true;setStage('Đang xác nhận dừng')
    try{
      const stopped=await stopJob(ticket)
      if(run.current!==ctrl)return
      if(stopped)ctrl.abort('stop')
      else setStage('Đang kiểm tra kết quả đã hoàn tất')
    }catch{
      if(run.current===ctrl){setStage('Chưa xác nhận được lệnh dừng.');notify('Chưa xác nhận được lệnh dừng. Hãy kiểm tra mạng.')}
    }finally{if(run.current===ctrl)stopping.current=false}
  }
  const purge=(list:Conversation[])=>{
    for(const t of list)for(const m of t.items){
      const ticket=m.pending||m.receipt
      if(ticket)void work({action:'forget',ticket}).catch(()=>notify('Đã xóa trên thiết bị. Chưa xác nhận xóa bản tạm trên máy chủ.'))
    }
  }
  async function follow(c:Conversation,ticket:string,payload?:object,started=performance.now(),stored?:Promise<boolean>){
    if(run.current)return
    const ctrl=new AbortController(),original=!!payload,prev=c.items.at(-1)!
    run.current=ctrl;jobId.current=ticket;stopping.current=false;setBusy(true);setUpstreamReady(false)
    setStage(original?'Đang gửi câu hỏi':'Đang nối lại câu trả lời');stick.current=true
    const clock:Record<string,number>={...prev.clock}
    const elapsed=()=>Math.round(performance.now()-started)
    // Keep the original C3 in clock. A replay has no latency of its own.
    const updates:Partial<Message>={...prev,firstMs:original?prev.firstMs:undefined,paused:false,error:undefined,code:undefined}
    let timer:ReturnType<typeof setTimeout>|undefined
    function frame(key:string){
      if(!original||document.hidden)return
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        if(ctrl.signal.aborted||document.hidden||activeRef.current!==c.id)return
        const region=scroll.current?.querySelector(key==='C1'?'.outgoing:last-of-type':'article:last-child .markdown')
        if(!region||!region.textContent?.trim())return
        const rect=region.getBoundingClientRect()
        if(rect.bottom<0||rect.top>window.innerHeight)return
        clock[key]??=elapsed()
        setThreads(rows=>rows.map(row=>{
          const last=row.items.at(-1)
          return row.id===c.id&&last&&(last.pending||last.receipt)===ticket?
            {...row,items:[...row.items.slice(0,-1),{...last,clock:{...clock}}]}:row
        }))
      }))
    }
    if(original){clock.C0=0;frame('C1')}
    function paint(final=false,error?:any){
      if(timer!==undefined){clearTimeout(timer);timer=undefined}
      if(run.current!==ctrl)return
      if(final&&original)clock.C5=elapsed()
      const last={...updates,clock:{...clock},error:error?.message,code:error?.code,retryAt:error?.retryAfter?Date.now()+error.retryAfter*1000:undefined,
        paused:!!error?.pause,pending:final?undefined:ticket,receipt:final?ticket:undefined}
      setThreads(ts=>ts.map(t=>{
        if(t.id!==c.id||t.items.at(-1)?.pending!==ticket)return t
        const old=t.items.at(-1)!
        return {...t,items:[...t.items.slice(0,-1),{...old,...last,star:old.star}]}
      }))
    }
    try{
      if(stored&&!await stored)notify('Chưa lưu được trên thiết bị. Đóng trang có thể làm mất kết quả.')
      if(!original)paint()
      await followJob(ticket,payload,ctrl.signal,(ev,starting)=>{
        if(run.current!==ctrl)return
        if(ev.snapshot||ev.stage){
          if(starting)clock.C2??=elapsed()
          setUpstreamReady(true)
          if(ev.stage)setStage(ev.stage)
        }
        if(ev.meeting)ev.meeting=sanitizeMeeting(ev.meeting)
        if(ev.requestId)updates.requestId=ev.requestId
        for(const key of ['protocol','review','meeting','served','refusal','draft','metrics','storage'] as const)
          if(ev[key]!==undefined)(updates as any)[key]=ev[key]
        if(ev.snapshot||ev.delta){
          updates.content=ev.snapshot?(ev.delta||''):(updates.content||'')+ev.delta
          if(starting&&!ev.snapshot&&visible(updates.content)&&clock.C3==null){
            clock.C3=elapsed();updates.firstMs=clock.C3;paint();frame('C4')
          }else if(ev.snapshot)paint()
          else if(timer===undefined)timer=setTimeout(()=>paint(),(updates.content?.length||0)>4000?90:40)
        }
        if(ev.meeting)paint()
      },msg=>{if(run.current===ctrl)setStage(msg)})
      if(!visible(updates.content))throw Error('Chưa nhận được văn bản.')
      paint(true)
      if(original&&run.current===ctrl&&!['council','team','review','privateCouncil'].includes(style)&&!updates.refusal){
        if(updates.protocol)rememberRoute(updates.protocol)
        if(actualModel(updates.served)&&updates.served===model)setPassed(ids=>ids.includes(model)?ids:[...ids,model])
      }
    }catch(e:any){
      if(!ctrl.signal.aborted){
        if(e.code==='PROVIDER_401'){setPassed([]);chatRoutes.current.clear()}
        paint(!e.pause,e)
      }
      else if(ctrl.signal.reason==='stop')paint(true,{message:'Đã dừng',code:'STOPPED'})
    }finally{
      if(timer!==undefined)clearTimeout(timer)
      if(run.current===ctrl){run.current=null;jobId.current='';setBusy(false);stopping.current=false;setStage('')}
    }
  }
  useEffect(()=>{
    if(loaded&&current&&lastTicket&&!lastReply?.paused&&!run.current&&!loading&&!waiting)void follow(current,lastTicket)
  },[loaded,active,lastTicket,loading,waiting])
  async function ask(retry=false){
    const started=performance.now()
    if(privateMode&&(!privateConfig||!access.owner)){show('private');return}
    if(!navigator.onLine){notify('Thiết bị đang ngoại tuyến. Tin chưa gửi.');return}
    if(composing.current||!loaded||run.current||busy||waiting||loading||lastTicket||(!retry&&!draft.trim()&&!file))return
    if(retry&&lastReply?.retryAt&&Date.now()<lastReply.retryAt){notify('Hãy chờ '+Math.ceil((lastReply.retryAt-Date.now())/1000)+' giây.');return}
    if(!session.connected){show('connection');return}
    if(secretLike(draft+(file?.text||''))){notify('Hãy bỏ khóa bí mật khỏi nội dung trước khi gửi.');return}
    if(current&&!current.sample&&(current.provider||'fosta')!==provider){notify('Hãy mở chat mới khi đổi API.');return}
    if(free&&file){notify('Hãy gỡ tệp trước khi chat miễn phí.');return}
    attachment.current++
    const previous=current&&!current.sample?current.items:[]
    if(retry&&!privateMode&&current?.model&&current.model!==model){
      editMessage(previous.length-2);notify('Đã đổi model. Kiểm tra nội dung và bấm Gửi để tạo nhánh.');return
    }
    const msg:Message={role:'user',content:draft.trim()||'Tóm tắt nội dung của tệp này.',file}
    const fork=editing!==null&&!retry
    const before=fork?previous.slice(0,editing!).map(({pending,receipt,...rest})=>rest):previous
    const history=retry?previous.slice(0,-1):[...before,msg]
    if(secretLike(JSON.stringify(history.map(m=>[m.content,m.file?.text])))){notify('Hãy bỏ khóa bí mật trước khi gửi.');return}
    if(history.at(-1)?.role!=='user')return
    const id=current&&!current.sample&&!fork?current.id:uuid()
    const ticket=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join(''),requestId=uuid()
    const messages=normalize(history,style==='fast'||style==='team'||council||privateMode)
    if(style==='team'||council||privateMode){
      while(messages.length>1&&JSON.stringify(messages).length>24000){messages.shift();while(messages[0]?.role==='assistant')messages.shift()}
      if(JSON.stringify(messages).length>24000){notify('Tin quá dài cho nhóm. Rút gọn hoặc chọn Nhanh.');return}
    }
    if(messages.length<history.filter((m,i)=>m.content.trim()&&!m.error&&!m.draft&&!m.refusal&&!(m.role==='user'&&(history[i+1]?.error||history[i+1]?.draft||history[i+1]?.refusal))).length)notify('Một phần lịch sử cũ vượt giới hạn ngữ cảnh và chưa được gửi.')
    if(!messages.length||messages.at(-1)!.content.length>48000){notify('Tin cuối vượt 48.000 ký tự. Hãy rút gọn hoặc gỡ tệp.');return}
    const c:Conversation={id,provider,model:privateMode?privateConfig!.roles.lead.model:model,protocol,mode:style,title:fork?'Nhánh · '+msg.content.slice(0,55):current&&!current.sample?current.title:(msg.content||file?.name||'Trò chuyện mới').slice(0,70),time:Date.now(),items:[...history,{role:'assistant',content:'',model:privateMode?privateConfig!.roles.lead.model:model,pending:ticket,requestId}]}
    const rows=[c,...threads.filter(t=>t.id!==id)].slice(0,100)
    const stored=save('last',id)
    const persisted=saveHistory(rows).then(ok=>ok&&stored)
    edit(null);setBackToEnd(false)
    setActive(id);setThreads(rows)
    if(!retry){setDraft('');setFile(undefined)}
    await follow(c,ticket,{requestId,provider,model:privateMode?privateConfig!.roles.lead.model:council?'kilo-auto/free':model,protocol,style,
      ...(privateMode?{configId:privateConfig!.id,version:privateConfig!.version,consent:true}:{}),preferChat:preferChat(),messages,preferences:!free&&preferences?preferences:undefined},started,persisted)
  }

  async function attach(f?:File){
    if(!f)return
    const version=++attachment.current
    if(f.size>32000||!/\.(txt|md|css|json|py|html|js|mjs|csv|ts|tsx|jsx|yaml|yml)$/i.test(f.name)){notify('Chọn tệp văn bản hoặc mã nguồn tối đa 32 KB.');return}
    try{const text=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer())
      if(version!==attachment.current)return
      if(!text.trim()||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text))throw Error()
      if(secretLike(text)||secretLike(f.name)||/(^|\.)env(\.|$)/i.test(f.name)){notify('Tệp có thể chứa khóa bí mật. Chưa đính kèm.');return}
      setFile({name:f.name,text,size:f.size});input.current?.focus()}catch{notify('Không đọc được tệp. Hãy chọn tệp văn bản UTF-8.')}
  }
  function activate(plan:PrivateConfig){
    if(busy||!access.owner)return
    const lead=plan.roles.lead
    chooseProvider(lead.provider)
    setPrivateConfig(plan);setActive('');setDraft('');setFile(undefined);edit(null)
    setStyle('privateCouncil')
    show('');notify('Đã mở Hội đồng riêng. Xem lại nơi nhận trước khi gửi.')
  }
  function openCouncil(){
    if(busy||waiting||loading)return
    if(provider!=='kilo'){
      chooseProvider('kilo')
      setActive('');setDraft('');setFile(undefined)
    }
    setModel('kilo-auto/free');setStyle('council');save('mode5','council');save('preferFree',true)
    show('')
  }
  const select=(id:string)=>{if(privateMode){show('private');return}if(current&&id!==model&&current.items.length){notify('Đã đổi model. Bấm Sửa tin để xem lại trước khi gửi.')}if(council){setStyle('fast');save('mode5','fast')}setModel(id);show(session.connected?'':'connection')}
  const chatRow=(t:Conversation)=><div className={'chatrow '+(active===t.id?'active':'')} key={t.id}><button onClick={()=>jump(t.id)}>{t.items.at(-1)?.pending?<LoaderCircle className="spin" size={17}/>:<MessageSquare size={17}/>}<span>{t.title}</span></button><button aria-label={'Tùy chọn '+t.title} onClick={()=>{target(t.id);setNewName(t.title);show('menu')}}><Ellipsis size={18}/></button></div>
  const connectLabel=free?'Miễn phí · Không cần khóa':session.connected?(passed.includes(model)?'Đã phản hồi':session.source==='server'?'Đã cấu hình trên Render':'Đã lưu khóa'):'Kết nối API'
  const accountInput=useRef<HTMLInputElement>(null)
  const [ideas,nextIdeas]=useState(0)
  const featured=Array.from({length:4},(_,i)=>cards[(i+ideas)%cards.length])
  const dual=provider==='kilo'&&(council||style==='fast')
  const freeCTA=<button className="entry big freePick" disabled={busy||waiting||loading} onClick={()=>openQuick()}><Zap size={20}/><span>Chat miễn phí<small>Mở chat nhanh mới, không cần khóa</small></span><ChevronRight size={17}/></button>
  if(bootError)return <div className="app"><main className="intro"><h1>XOAN AI</h1><p>Chưa kết nối được tới web. Lịch sử trên thiết bị vẫn được giữ.</p><button className="entry" onClick={()=>location.reload()}>Nối lại</button></main></div>
  return <div className={'app '+(fold?'fold ':'')+(left?'opened ':'')+(current?'onchat ':'')} data-theme={theme}>
    {left&&<button className="back" onClick={()=>setLeft(false)} aria-label="Đóng thanh bên"/>}
    <aside>
      <header className="brand"><Logo/><span>XOAN <b>AI</b></span><button aria-label="Thu gọn thanh bên" className="plain" onClick={()=>{setFold(true);setLeft(false)}}><PanelLeft size={19}/></button></header>
      <button className="new" onClick={start}><Plus size={20}/>Trò chuyện mới</button>
      <nav>
        <button onClick={()=>show('search')}><Search/>Tìm kiếm<kbd>⌘ K</kbd></button>
        <button onClick={()=>show('saved')}><Bookmark/>Đã lưu{favorites.length>0&&<small>{favorites.length}</small>}</button>
        <button onClick={()=>show('ideas')}><BookOpen/>Thư viện câu hỏi</button>
        <button disabled={busy||waiting||loading} onClick={()=>openQuick()}><Zap/>Chat nhanh miễn phí</button>
        <button onClick={()=>show('team')}><Users/>Hội đồng AI</button>
        {access.owner&&<button disabled={busy||waiting} onClick={()=>show('private')}><KeyRound/>Hội đồng riêng</button>}
      </nav>
      <div className="history"><h3>Gần đây</h3>{threads.length?threads.map(chatRow):<div className="emptyHist">Chưa có cuộc trò chuyện nào.</div>}</div>
      <div className="sidefoot">
        <button onClick={()=>show('providers')} disabled={busy||waiting} className="connectrow"><Plug/>API riêng<ChevronRight size={16}/></button>
        <button className="user" onClick={()=>show('settings')}><span className="avatar">{access.owner?'P':'X'}</span><div>{access.owner?'Phương Xoăn':'XOAN AI'}<small>{access.owner?'Chủ trang':'Lịch sử trên thiết bị này'}</small></div><Settings2/></button>
      </div>
    </aside>
    <main>
      <header className="top">
        <button className="plain mobile" aria-label="Mở thanh bên" onClick={()=>setLeft(true)}><Menu size={25}/></button>
        {fold&&<button className="plain desk" aria-label="Mở thanh bên" onClick={()=>setFold(false)}><PanelLeft size={20}/></button>}
        <button className="model" disabled={busy||waiting||loading} onClick={()=>show(privateMode?'private':council?'team':'model')}><span>{modelLabel}<small>{prov.name} · {council?'Phản biện':labelStyle}{provider==='fosta'&&!privateMode?' · '+(protocols.find(x=>x[0]===protocol)?.[1]||''):''}</small></span><ChevronDown size={17} strokeWidth={2.4}/></button>
        <div className="right">
          <button aria-label="Đổi giao diện" className="plain desk" onClick={()=>setTheme(theme==='light'?'dark':'light')}>{theme==='dark'?<Sun size={20}/>:<Moon size={19}/>}</button>
          <button className="plain" aria-label="Chia sẻ XOAN AI" title="Chia sẻ XOAN AI" onClick={share}><Share2 size={20}/></button>
          <button className="plain create"  onClick={start} aria-label="Cuộc trò chuyện mới"><SquarePen size={22}/></button>
        </div>
      </header>
      <div className="waves"/>
      {!current?<div className="intro">
        <div className="heroIcon"><Logo/></div>
        <h1>{access.owner?<>Chào <span>Phương!</span></>:<>Chào <span>bạn!</span></>}</h1>
        <p>{council?'Các AI sẽ cùng xem xét và phản biện.':style==='team'?'Một câu hỏi, năm vai trò cùng xử lý.':'Hôm nay mình giúp gì cho bạn?'}</p>
        {council&&<button className="teamBadge councilBadge" onClick={()=>show('team')}><span className="councilDots" aria-hidden><i/><i/><i/><i/><i/></span>5 vai trò cùng phản biện<ChevronRight size={14}/></button>}
        {style==='team'&&<button className="teamBadge" onClick={()=>show('team')}><Users size={16}/>Nhóm 5 AI<ChevronRight size={14}/></button>}
        <div className="cards">{featured.map(({name,icon:I,color,starter,hint})=><button key={name} onClick={()=>seed(starter)} style={{'--accent':color} as React.CSSProperties}>
          <span className="cardIcon"><I strokeWidth={1.85}/></span>
          <span className="cardTitle">{name}<small>{hint}</small></span>
          <ArrowUpRight className="cardGo" aria-hidden/>
        </button>)}</div>
        <button className="moreIdeas" onClick={()=>nextIdeas(n=>(n+2)%cards.length)}><RefreshCcw size={14}/>Đổi gợi ý</button>
      </div>:<div className="conversation" ref={scroll} onScroll={e=>{const el=e.currentTarget;stick.current=el.scrollHeight-el.scrollTop-el.clientHeight<90;setBackToEnd(!stick.current)}}>
        <div className="messages" aria-live="off" key={current.id}>
        {current.sample&&<div className="example">Bản xem mẫu · Không dùng token</div>}
        {current.items.map((m,i)=>m.role==='user'?<div key={i} className="outgoing"><div>{m.file&&<small><FileText size={16}/>{m.file.name}</small>}{m.content}</div>
          <section className="userTools"><CopyButton text={m.content}/>{!current.sample&&<button aria-label="Sửa tin" disabled={busy} onClick={()=>editMessage(i)}><Pencil size={16}/></button>}</section></div>:
          <article key={i}>
            <div className="assistant"><Logo/>XOAN AI{m.model&&m.model!==model&&<small>{label(m.model)}</small>}</div>
            {m.meeting&&<Meeting data={m.meeting} live={busy&&i===current.items.length-1}/>}
            {m.content?<RichText text={m.content} live={busy&&i===current.items.length-1}/>:!m.error&&busy&&i===current.items.length-1?<PendingReply ready={upstreamReady} name={prov.name} status={stage}/>:null}
            {m.review&&(m.review.includes('\n')?<details className="reviewNote" open={m.review.includes('Cần bạn')}><summary>{m.review.split('\n')[0]}</summary>{m.review.split('\n').slice(1).join('\n')}</details>:<p className="reviewNote">{m.review}</p>)}
            {m.storage==='degraded'&&<small>Bộ đệm đang gián đoạn. Chỉ có thể khôi phục khi máy chủ còn chạy.</small>}
            {!m.pending&&m.metrics?.attempts&&<details className="measurement"><summary><Activity size={14}/>{m.meeting?m.meeting.distinct+' model đã xác nhận':'Chi tiết phản hồi'} · {m.metrics.attempts.length} lượt gọi</summary>
            <div>{m.protocol&&m.protocol+' · '}{actualModel(m.served)?'API báo '+m.served+' · ':''}{m.code&&<b>{m.code} · </b>}{m.clock?.C3!=null?'Trình duyệt nhận chữ sau '+m.clock.C3+' ms. ':'Chưa đo trên trình duyệt. '}
            {m.clock?.C4!=null&&'Ước tính hiển thị sau '+m.clock.C4+' ms.'}
            {m.metrics.attempts.map((a:any,i:number)=><p key={i}>{a.provider} · {a.protocol} · HTTP {a.status??'chưa nhận'} · Headers {a.S2==null?'chưa đo':Math.round(a.S2-a.S1)+' ms'} · Chữ đầu {a.S4==null?'chưa đo':Math.round(a.S4-a.S1)+' ms'}</p>)}
            {m.storage==='ram'&&'Bản tạm nằm trong RAM, có thể mất khi máy chủ khởi động lại.'}</div></details>}
            {m.refusal&&<div className="reviewNote">Mô hình từ chối yêu cầu.</div>}
            {m.pending&&m.content&&stage.includes('nối lại')&&<p role="status">{stage}</p>}
            {m.error&&<div className="error" role="alert"><CircleAlert size={18}/>{m.content&&'Chưa hoàn tất · '}{m.error}</div>}
            <div className="actions">
              {m.content&&<CopyButton text={m.content}/>}
              {m.content&&!m.pending&&<SaveText text={m.content}/>}
              {m.content&&<button className="plain" aria-label={m.star?'Bỏ lưu':'Lưu câu trả lời'} onClick={()=>{if(current.sample){const id=uuid();setThreads(ts=>[{...example,provider,time:Date.now(),sample:false,id,items:example.items.map(x=>({...x,demo:true,star:x.role==='assistant'}))},...ts]);setActive(id)}else toggleSave(i)}}><Bookmark size={18} fill={m.star?'currentColor':'none'}/></button>}
              {m.paused&&m.pending&&!busy&&<button onClick={()=>follow(current,m.pending!)}>Nối lại</button>}
              {m.error&&(m.code==='OWNER_REQUIRED'||!free&&canSignIn&&session.source==='server')&&<a href="/owner/start">Đăng nhập lại</a>}
              {i===current.items.length-1&&!busy&&!m.pending&&!m.demo&&!current.sample&&<button className="plain" aria-label="Tạo lại"  onClick={()=>ask(true)}><RefreshCw size={17}/>{m.error&&'Thử lại'}</button>}
              {m.error&&(style==='team'||council)&&!busy&&i===current.items.length-1&&<button onClick={()=>{useFast();notify('Đã chọn Nhanh. Bấm Thử lại để gửi.')}}>Chọn Nhanh</button>}
              {m.error&&!m.pending&&free&&!busy&&i===current.items.length-1&&<button className="tryFree" onClick={switchFree}>Đổi sang {backup.name}</button>}
              {m.error&&!free&&!busy&&i===current.items.length-1&&<button onClick={()=>show(privateMode?'private':'model')}>Đổi model</button>}
              {m.error&&!free&&!busy&&i===current.items.length-1&&<button onClick={()=>show('connection')}>Kiểm tra kết nối</button>}
              {m.error&&!free&&!busy&&!m.pending&&i===current.items.length-1&&<button className="tryFree" onClick={()=>openQuick()}><Zap size={16}/>Mở chat miễn phí mới</button>}
              {!m.error&&m.firstMs!=null&&<small className="timing">Nhận chữ sau {(m.firstMs/1000).toFixed(1).replace('.',',')} s</small>}
            </div>
          </article>)}
        </div>
      </div>}
      <section className="bottom">
        {backToEnd&&current&&<button className="toEnd" onClick={()=>{stick.current=true;setBackToEnd(false);if(scroll.current)scroll.current.scrollTop=scroll.current.scrollHeight}}>Về cuối <ChevronDown size={16}/></button>}
        {privateMode&&<details className="summaryPlan"><summary>{privateConfig?'Nơi nhận · Tối đa 20 lượt, có thể tính phí':'Cần xác nhận lại đội hình trước khi gửi'}</summary>
        {privateConfig?<Recipients plan={privateConfig.roles}/>:<button onClick={()=>show('private')}>Xem đội hình</button>}</details>}
        <div className="composer">
          {editing!==null&&<div className="file"><span>Đang sửa · Bản cũ vẫn được giữ</span><button className="plain" aria-label="Hủy sửa" onClick={()=>{edit(null);setDraft('');setFile(undefined)}}><X size={17}/></button></div>}
          {file&&<div className="file"><FileCode2 size={18}/><span>{file.name} · {file.size??new TextEncoder().encode(file.text).length} byte</span><button className="plain" onClick={()=>setFile(undefined)} aria-label="Gỡ tệp"><X size={17}/></button></div>}
          <textarea ref={input} rows={1} onCompositionStart={()=>{composing.current=true}} onCompositionEnd={()=>{composing.current=false}} value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Nhắn cho XOAN AI…" aria-label="Tin nhắn" onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&e.nativeEvent.keyCode!==229&&window.matchMedia('(pointer:fine)').matches){e.preventDefault();void ask()}}}/>
          <div className="tools">
            {!free&&<><input type="file" hidden ref={pick} accept=".txt,.md,.css,.json,.py,.html,.js,.mjs,.csv,.ts,.tsx,.jsx,.yaml,.yml" onChange={e=>{void attach(e.currentTarget.files?.[0]);e.currentTarget.value=''}}/>
            <button title="Đính kèm tệp văn bản, tối đa 32 KB" aria-label="Đính kèm tệp" className="plain" onClick={()=>pick.current?.click()}><Paperclip size={21}/></button>
            <span className="divider"/></>}
            <div className={dual?'modePicker':'moreStyles'}>
            {council&&<button type="button" aria-label="Chuyển sang Nhanh" onClick={useFast} disabled={busy||waiting||loading}><Zap size={16}/>Nhanh</button>}
            <button disabled={busy||loading||waiting} className="preset" onClick={()=>show('style')}>{(style==='team'||council||privateMode)?<Users size={18} className="fast-icon"/>:style==='fast'?<Zap size={18} className="fast-icon"/>:<SlidersHorizontal size={19}/>}{privateMode?'Hội đồng riêng':council?'Phản biện':labelStyle}<ChevronDown size={15}/></button>
            {dual&&!council&&<button type="button" aria-label="Chuyển sang Hội đồng AI" title="Nhiều AI cùng phản biện, mất nhiều thời gian hơn" onClick={openCouncil} disabled={busy||waiting||loading}><Users size={17}/>Hội đồng</button>}
            </div>
            {busy?<button className="send" onClick={stop} aria-label="Dừng trả lời"><Square size={16} fill="currentColor"/></button>:
            <button className="send" aria-label={lastTicket?"Nối lại luồng":"Gửi tin nhắn"} disabled={loading||waiting||!loaded} onClick={()=>{if(lastTicket&&!busy&&current){void follow(current,lastTicket);return}if(!draft.trim()&&!file){if(!session.connected)show('providers');else input.current?.focus()}else void ask()}}>{lastTicket?<RefreshCw size={19}/>:<Send size={21}/>}</button>}
          </div>
        </div>
        <div className="signature">
          {free?<button onClick={viewAPI} className="freeInfo" disabled={busy}>
            <span>Miễn phí</span> {prov.name==='AI Horde'?'Máy tình nguyện xử lý.':prov.name+' có thể lưu tin.'} Chỉ gửi nội dung công khai.
          </button>:<>
          {!loading&&!session.connected&&signIn}
          {liveApp&&!loading&&!session.connected&&!canSignIn&&!linked.includes('openrouter')&&<a className="unlock" href="/openrouter/start" target="_top">Dùng OpenRouter</a>}
          <button disabled={busy||waiting} onClick={viewAPI} className={session.connected?'online':'invite'}>
            {session.connected?<><Plug size={15}/>{prov.name}{session.source==='server'&&<span className="count">Render</span>}<ChevronDown size={15}/></>:<><Plug size={15}/>{canSignIn||access.owner?'Chọn API':'Kết nối API'}<span className="count">{providers.length}</span></>}
          </button>
          </>}
        </div>
      </section>
    </main>
    {note&&<div role="status" className="notice">{note}</div>}
    <dialog ref={modal} aria-label={free&&['connection','model'].includes(panel)?'Chat miễn phí':titles[panel]} onCancel={e=>{e.preventDefault();show('')}} onClick={e=>{if(e.target===modal.current)show('')}}>
      <section className="sheet" key={panel}>
        <div className="handle"/>
        <header><h2>{free&&['connection','model'].includes(panel)?'Chat miễn phí':titles[panel]}</h2><button className="plain" aria-label="Đóng" onClick={()=>show('')}><X size={23}/></button></header>
        <div className="sheetBody">
          {['search','saved'].includes(panel)&&<label className="find"><Search size={20}/><input value={query} aria-label="Tìm tin nhắn" placeholder="Tìm tin nhắn" onChange={e=>setQuery(e.target.value)}/>{query&&<button className="plain" aria-label="Xóa tìm kiếm" onClick={()=>setQuery('')}><X size={16}/></button>}</label>}
          {(panel==='providers'||panel==='connection'&&!free||panel==='settings'&&!free||panel==='model'&&!free)&&freeCTA}
          {free&&(panel==='model'||panel==='connection')&&<>
            {prov.models.map((id,i)=><button key={id} className={'entry big '+(model===id?'chosen':'')} disabled={busy} onClick={()=>select(id)}>
              <span>{provider==='vireonix'?modelLabel:label(id)}<small>{prov!==kilo?'Đang dùng · Miễn phí':i===0?'Tự chọn mô hình miễn phí · Mặc định':'Mô hình khác qua Kilo'}</small></span>{model===id&&<Check size={18}/>}</button>)}
            <p className="fineprint">{prov.note} <a href={prov.docs} target="_blank" rel="noreferrer">Tìm hiểu</a></p>
            <details className="backups" open><summary>Dịch vụ dự phòng</summary>
              <p className="fineprint">Đổi dịch vụ sẽ mở chat mới và giữ lịch sử cũ ở đây.</p>
              {freeChats.filter(p=>p!==prov).map(p=><button key={p.id} className="entry big" disabled={busy||waiting} onClick={()=>openQuick(p.id)}><Badge p={p}/><span>{p.name}<small>{p===kilo?'Tự chọn mô hình miễn phí':p.id==='horde'?'Máy của tình nguyện viên xử lý tin nhắn':'Có thể dùng tin nhắn để huấn luyện'}</small></span><ChevronRight size={17}/></button>)}
            </details>
            {access.server.includes('sakarouter')&&<button className="entry big" onClick={()=>chooseProvider('sakarouter')}><Badge p={getProvider('sakarouter')!}/><span>DeepSeek V4.1 Flash<small>SakaRouter · Khóa riêng trên Render</small></span><ChevronRight size={17}/></button>}
            <button className="entry big" onClick={()=>show('providers')}><Plug size={19}/><span>API riêng<small>Tùy chọn cho người đã có khóa</small></span><ChevronRight size={17}/></button>
          </>}
          {(panel==='providers'||panel==='connection'&&!free||panel==='settings')&&canSignIn&&<div className="gate">{signIn}<small>Xác nhận tài khoản chủ để dùng khóa trên Render.</small></div>}
          {panel==='connection'&&provider==='openrouter'&&liveApp&&!linked.includes('openrouter')&&<div className="gate"><a href="/openrouter/start" target="_top" className="unlock">Dùng OpenRouter</a><small>Chỉ kết nối nếu muốn dùng tài khoản OpenRouter. Hãy kiểm tra hạn mức trước khi cấp quyền.</small></div>}
          {panel==='providers'&&<Providers selected={provider} active={linked} pick={chooseProvider} blocked={busy||waiting} hasThread={!!current}/>}
          {panel==='model'&&!free&&<Models p={prov} model={model} connected={session.connected} passed={passed} received={session.models} onMore={loadModels} choose={select} openKeys={()=>show('connection')} openList={()=>show('providers')}/>}
          {panel==='private'&&access.owner&&<PrivatePanel active={linked} onKeys={()=>show('providers')} onUse={activate}/>}
          {panel==='private'&&!access.owner&&<p>Hãy đăng nhập chủ trang. {signIn}</p>}
          {(panel==='style'||panel==='team')&&access.owner&&<button className="entry big" disabled={busy||waiting} onClick={()=>show('private')}><KeyRound/><span>Hội đồng riêng<small>Chọn API cho 5 vai · Tối đa 20 lượt, có thể tính phí.</small></span></button>}
          {panel==='style'&&styles.map(([k,v,d])=><button key={k} className={'entry big '+(k===style?'chosen':'')} onClick={()=>{if(k==='council'){openCouncil();return}if(privateMode){setActive('');setDraft('');setFile(undefined);setPrivateConfig(undefined)}save('style.'+provider,k);save('mode5',k);setStyle(k);show('')}}><span>{v}<small>{k==='council'&&provider!=='kilo'?'Mở chat miễn phí mới qua Kilo. Không chuyển tin nhắn hoặc khóa hiện tại.':free&&k==='review'?'Tự chấm và sửa tối đa 2 lần. Tốn 2–6 lượt miễn phí.':d}</small></span>{k===style&&<Check size={19}/>}</button>)}
          {panel==='team'&&<TeamPanel busy={busy||waiting} council={council} openCouncil={openCouncil} changeModel={()=>show('model')} owner={access.owner} choose={()=>{save('style.'+provider,'team');save('mode5','team');if(privateMode){setActive('');setDraft('');setFile(undefined);setPrivateConfig(undefined)}setStyle('team');show('')}} share={share}/>}
          {panel==='ideas'&&<><button className="entry big" onClick={()=>jump('sample')}><MessagesSquare/><span>Xem hội thoại mẫu<small>Phản hồi có mã JavaScript · Không dùng token</small></span><ChevronRight size={17}/></button>{cards.map(({name,ex,icon:I,color})=><button className="entry big" key={name} onClick={()=>seed(ex)}><I color={color}/><span>{name}<small>{ex}</small></span></button>)}</>}
          {panel==='search'&&<div className="results">{threads.filter(t=>match(t.title+' '+t.items.map(m=>m.content).join(' '),query)).map(chatRow)}<p className="none">Không có cuộc trò chuyện phù hợp.</p></div>}
          {panel==='saved'&&<div className="results">{favorites.filter(x=>match(x.msg.content,query)).map(({thread,msg},i)=><button className="entry big" key={i} onClick={()=>jump(thread.id)}><Bookmark size={17}/><span>{thread.title}<small>{msg.content.slice(0,120)}</small></span></button>)}<p className="none">Chưa có tin nhắn phù hợp. Bấm biểu tượng đánh dấu dưới câu trả lời để lưu.</p></div>}
          {panel==='connection'&&!free&&<>
            <button className="scopeBtn" disabled={busy||waiting} onClick={()=>show('providers')}><Badge p={prov}/><b>{prov.name}</b><span>Đổi API</span><ChevronRight size={16}/></button>
            <div className="origin">{new URL(prov.base).hostname}</div>
            <p className="provNote">{prov.note}</p>
            <button className="entry modelChoice" disabled={waiting||busy} onClick={()=>show('model')}><Bot size={20}/><span>{label(model)}<small>{session.connected?connectLabel:'Chọn mô hình'}</small></span><ChevronRight size={17}/></button>
            {session.connected&&<>
              <div className="probeRow">
               <button disabled={waiting||busy} onClick={checkModel}><CheckCircle2 size={17}/>Thử mô hình</button>
               {pinned(provider)&&<small>Model cố định</small>}
               {prov.list&&<button disabled={waiting||busy} onClick={()=>configure('refresh')}><RefreshCw size={16}/>Đồng bộ</button>}
              </div>
              <p className="fineprint">{session.listed?'Đã nhận '+session.models.length+' mô hình. ':''}Nút thử gửi một câu ngắn, có thể tốn phí. Kết quả lấy danh mục chưa xác nhận quyền chat.</p>
              <button className="primary" disabled={waiting} onClick={()=>show('')}>Vào trò chuyện</button>
            </>}
            {provider==='sakarouter'&&canSignIn&&!session.connected?<p className="fineprint">Chủ trang chọn Mở khóa riêng để dùng cấu hình trên Render.</p>:session.source==='server'?<p className="fineprint">Đã dùng khóa lưu trên Render. Khi bạn gửi, nội dung được chuyển đến {prov.name}. Khóa được giữ trên máy chủ.</p>:<>
            {access.login&&access.owner&&<p className="fineprint">Chưa có khóa Render hợp lệ cho {prov.name}. Bạn có thể thêm một lần trong Environment hoặc kết nối tạm bên dưới.</p>}
            <form autoComplete="off" key={provider} onSubmit={e=>{e.preventDefault();const key=pass.current?.value.trim();if(key&&!waiting&&!busy)void configure('connect',key,provider,accountInput.current?.value.trim()||'')}}>
              {provider==='cloudflare'&&<><label className="tiny" htmlFor="cfid">Account ID</label><label className="find"><input autoComplete="off" spellCheck={false} id="cfid" pattern="[0-9A-Fa-f]{32}" ref={accountInput} type="text" placeholder="32 ký tự" required maxLength={32}/></label></>}
              <div className="keyRow"><label htmlFor="fkey">{session.connected?'Thay khóa':'Khóa API'}</label><a target="_blank" rel="noopener noreferrer" href={prov.keys}><Link2 size={16}/>Lấy khóa</a></div>
              <label className="find"><KeyRound size={18}/><input autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} type={reveal?'text':'password'} id="fkey" placeholder={'Dán khóa '+prov.name} ref={pass} maxLength={512} required/><button type="button" className="plain" onClick={()=>setReveal(x=>!x)} aria-label={reveal?'Ẩn khóa':'Hiện khóa'}>{reveal?<EyeOff size={19}/>:<Eye size={19}/>}</button></label>
              <button className={session.connected?'subbtn':'primary'} disabled={waiting||busy}>{waiting?<LoaderCircle className="spin" size={18}/>:<Plug size={18}/>} {session.connected?'Thay khóa':'Kết nối '+prov.name}</button>
            </form>
            <p className="fineprint">Phiên nhập tay được mã hóa trong cookie tối đa 30 ngày. Đăng nhập OpenRouter giữ phiên tối đa 30 ngày. Máy chủ XOAN AI chuyển khóa, tin nhắn và tệp đến {prov.name} khi bạn gửi. <a href={prov.docs} target="_blank" rel="noopener noreferrer">Tài liệu API</a></p></>}
            {session.source==='session'&&<button className="subbtn red" disabled={waiting||busy} onClick={()=>configure('disconnect')}>Ngắt kết nối {prov.name}</button>}
            {!session.connected&&<button className="subbtn" onClick={()=>jump('sample')}><BookOpen size={17}/> Xem hội thoại mẫu</button>}
          </>}
          {panel==='settings'&&<>
            {access.login&&access.owner&&<button className="entry big red" disabled={waiting||busy} onClick={logout}><KeyRound/><span>Đăng xuất khỏi Render<small>{access.server.length} API đã cấu hình · Lịch sử vẫn nằm trên thiết bị</small></span></button>}
            <button className="entry big" disabled={waiting||busy} onClick={()=>show('connection')}><Plug/><span>{prov.name}<small>{connectLabel}</small></span><ChevronRight size={18}/></button>
            <h3>Giao diện</h3><div className="segment">{[['light','Sáng'],['dark','Tối'],['auto','Hệ thống']].map(([k,v],i)=>{const I=[Sun,Moon,Monitor][i];return <button key={k} className={theme===k?'chosen':''} onClick={()=>setTheme(k)}><I size={17}/>{v}</button>})}</div>
            <h3>Giao thức API</h3>
            {provider==='fosta'?<>{protocols.map(([k,v])=><button className="entry" key={k} disabled={waiting||busy} onClick={()=>{setProtocol(k);setPassed([])}}><span>{v}</span>{protocol===k&&<Check className="tick" size={20}/>}</button>)}
            <p>Tự động ưu tiên Responses và chỉ đổi sang Chat Completions khi đường dẫn không được hỗ trợ.</p></>:<p>{protocolsByMode[prov.mode as keyof typeof protocolsByMode]} · {prov.name}</p>}
            <h3>Ghi nhớ cá nhân</h3><p>Chỉ gửi sở thích đã lưu tới API riêng đã chọn. Giữ trống để tắt. Nội dung này tách khỏi báo cáo tuần.</p>
            <textarea className="preferences" value={editPref} onChange={e=>setEditPref(e.target.value)} maxLength={600} aria-label="Sở thích trả lời"/>
            <button className="entry" onClick={async()=>{if(await savePreferences(editPref.trim())){setPreferences(editPref.trim());setAlert('Đã lưu theo yêu cầu.')}else setAlert('Chưa lưu được. Kiểm tra nội dung và bộ nhớ thiết bị.')}}>Lưu ghi nhớ</button>
            <button className="entry red" onClick={async()=>{if(await savePreferences('')){setPreferences('');setEditPref('');setAlert('Đã quên.')}else setAlert('Chưa xóa được ghi nhớ.')}}>Quên ghi nhớ</button>
            <h3>Dữ liệu</h3><p>Lưu tối đa 100 cuộc trò chuyện trên trình duyệt này. Chế độ Nhanh gửi tối đa 12 tin nhắn gần nhất. Hội đồng và Nhóm 5 AI đọc tối đa 12 tin gần nhất, giới hạn 24.000 ký tự. Các chế độ khác gửi tối đa 32 tin. Khi rời trang, máy chủ tiếp tục xử lý và giữ tạm kết quả đã mã hóa tối đa 24 giờ. Dùng cùng trình duyệt để mở lại.</p>
            <button disabled={!threads.length||busy} className="entry red" onClick={()=>show('clear')}><Trash2 size={18}/>Xóa lịch sử</button><p className="credit">XOAN AI · By Phương Xoăn</p>
          </>}
          {panel==='menu'&&<><p>{selected?.title}</p><button className="entry" onClick={()=>show('rename')}><Pencil size={18}/>Đổi tên</button><button className="entry red" onClick={()=>show('delete')}><Trash2 size={18}/>Xóa cuộc trò chuyện</button></>}
          {panel==='rename'&&<form onSubmit={e=>{e.preventDefault();if(!newName.trim())return;setThreads(ts=>ts.map(t=>t.id===focusId?{...t,title:newName.trim()}:t));show('')}}><label className="find"><input aria-label="Tên mới" value={newName} onChange={e=>setNewName(e.target.value)} maxLength={80}/></label><button className="primary" disabled={!newName.trim()}>Lưu tên</button></form>}
          {(panel==='delete'||panel==='clear')&&<><p>{panel==='clear'?'Tất cả cuộc trò chuyện và tin nhắn đã lưu sẽ bị xóa khỏi trình duyệt này.':selected?.title} Thao tác này không thể hoàn tác.</p><button className="primary danger" onClick={()=>{const all=panel==='clear';forgetBackup();purge(all?threads:threads.filter(t=>t.id===focusId));setThreads(ts=>all?[]:ts.filter(t=>t.id!==focusId));if(all||active===focusId)jump('');else show('')}}>Xác nhận xóa</button><button className="subbtn" onClick={()=>show('')}>Hủy</button></>}
          {alert&&<div role="status" className="feedback">{alert}</div>}
        </div>
      </section>
    </dialog>
  </div>
}
