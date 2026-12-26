import {Meeting,type MeetingData} from './meeting'
import {work,TeamPanel} from './team-panel'
import React,{useEffect,useRef,useState} from 'react'
import Markdown from 'react-markdown'
import gfm from 'remark-gfm'
import {
  PanelLeft, Menu, SquarePen, Search, Check, X, Plus, Bookmark, MessageSquare, Copy, RefreshCw,
  Paperclip, SlidersHorizontal, Send, Square, ChevronDown, ChevronRight, CodeXml, FileText, Lightbulb, Languages,
  Settings2, Sun, Moon, Trash2, Plug, KeyRound, Eye, EyeOff, LoaderCircle, BookOpen, Bot,
  Users, Share2, CircleAlert, FileCode2, MessagesSquare, Pencil, Monitor, CheckCircle2, Ellipsis, Link2, Zap
} from 'lucide-react'
import {label,demoQuery,demoAnswer,validModel} from './models.mjs'
import {getProvider,pinned,secretLike,protocolsByMode,providers,kilo,freeChats,isFreeChat} from './providers.mjs'
import {Providers,Models,Badge} from './choices'

type FileData={name:string,text:string}
type Message={meeting?:MeetingData,pending?:string,receipt?:string,role:'user'|'assistant',content:string,model?:string,file?:FileData,star?:boolean,review?:string,error?:string,firstMs?:number}
type Conversation={mode?:string,id:string,title:string,time:number,provider?:string,items:Message[],sample?:boolean}
type Panel=''|'team'|'providers'|'model'|'style'|'connection'|'search'|'saved'|'ideas'|'settings'|'delete'|'rename'|'menu'|'clear'
type Session={connected:boolean,source?:'session'|'server'|'free',models:string[],listed?:boolean,deferred?:boolean}
function savedModel(id:string){
  const p=getProvider(id)!
  const value=read('model.'+id,id==='fosta'?read('model',''):'')
  if((pinned(id)||isFreeChat(id))&&!p.models.includes(value))return p.models[0]
  return validModel(value)&&!secretLike(value)?value:p.models[0]
}
const styles=[['council','Hội đồng AI','Nhiều mô hình miễn phí qua Kilo cùng giải, phản biện và kiểm tra. Chỉ gửi nội dung công khai.'],['team','Nhóm 5 AI','Một Trưởng nhóm, hai vai trò làm song song, một người soạn, một người kiểm tra. Từ 5 đến 15 lượt gọi cùng mô hình. Có thể tốn thêm phí.'],['fast','Nhanh','Dùng tối đa 12 tin gần nhất. Giảm suy luận cho các mô hình có hỗ trợ.'],['normal','Cân bằng','Mức suy luận mặc định, tối đa 32 tin gần nhất.'],['brief','Ngắn gọn','Ưu tiên câu trả lời ngắn'],['detail','Chi tiết','Giải thích từng bước, kèm ví dụ'],['review','Kiểm tra kỹ','Cùng mô hình soạn, tự chấm và sửa tối đa 2 lần. Dùng 2–6 lượt xử lý, có thể chậm và tốn phí hơn.']]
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
async function receive(r:Response,onText:(s:string)=>void,onProtocol?:(p:string)=>void,onStage?:(s:string)=>void,onReview?:(s:string)=>void,onMeeting?:(s:MeetingData)=>void){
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
      if(ev.meeting)onMeeting?.(ev.meeting)
      if(ev.stage)onStage?.(ev.stage)
      if(ev.review)onReview?.(ev.review)
      if(ev.protocol)onProtocol?.(ev.protocol)
      if(ev.error)throw Object.assign(Error(ev.error),{final:true})
      if(ev.delta){whole+=ev.delta;onText(whole)}
      if(ev.done)done=true
    }
  }
  if(!done)throw Error('Phản hồi bị gián đoạn.')
}
function Logo({cls=''}:{cls?:string}){return <img className={'orb '+cls} alt="" src="/orb.svg" draggable="false"/>}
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
const titles:Record<string,string>={team:'Đội AI của bạn',model:'Chọn mô hình',style:'Cách trả lời',providers:'Chọn API',connection:'Kết nối API',search:'Tìm cuộc trò chuyện',saved:'Tin nhắn đã lưu',ideas:'Thư viện câu hỏi',settings:'Cài đặt',clear:'Xóa toàn bộ lịch sử?',delete:'Xóa cuộc trò chuyện?',rename:'Đổi tên',menu:'Cuộc trò chuyện'}
const openSession=(id:string):Session=>({connected:true,source:'free',models:getProvider(id)!.models})
const emptySession:Session={connected:false,models:[]}
const RichText=React.memo(function RichText({text,live}:{text:string,live:boolean}){
  return <div className="markdown">{live&&text.length>6500?<div className="live-text">{text}</div>:<Markdown skipHtml remarkPlugins={[gfm]} components={mdWidgets}>{text}</Markdown>}</div>
})
function PendingReply({ready,name,status}:{ready:boolean,name:string,status:string}){
  const [seconds,setSeconds]=useState(0)
  useEffect(()=>{
    const start=performance.now()
    const id=setInterval(()=>setSeconds(Math.floor((performance.now()-start)/1000)),1000)
    return ()=>clearInterval(id)
  },[])
  const stage=seconds>=15?'Vẫn đang chờ phản hồi':ready?'Đang chờ chữ đầu tiên':'Đang chờ '+name
  return <div className="wait-row"><div className="dots" aria-hidden><i/><i/><i/></div><span className="wait-label">{status||stage}</span><span aria-hidden>{seconds} giây</span></div>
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
  const [provider,setProvider]=useState('kilo'),[linked,setLinked]=useState<string[]>([])
  const prov=getProvider(provider)!
  const free=isFreeChat(provider)
  const [model,setModel]=useState('kilo-auto/free'),[style,setStyle]=useState('council'),[protocol,setProtocol]=useState('auto')
  const council=provider==='kilo'&&style==='council'
  const modelLabel=council?'Hội đồng AI':provider==='vireonix'?'Vireonix Free':label(model)
  const backup=freeChats[(freeChats.indexOf(prov)+1)%freeChats.length]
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
      location.replace('/')
    }catch{notify('Chưa đăng xuất được. Hãy thử lại.')}
  }
  const catalogVersion=useRef(0),chatRoutes=useRef(new Map<string,number>())
  const [session,setSession]=useState<Session>(emptySession),[note,setNote]=useState(''),[alert,setAlert]=useState(''),[reveal,setReveal]=useState(false)
  const [focusId,target]=useState(''),[newName,setNewName]=useState(''),[passed,setPassed]=useState<string[]>([])
  const input=useRef<HTMLTextAreaElement>(null),pick=useRef<HTMLInputElement>(null),pass=useRef<HTMLInputElement>(null)
  const scroll=useRef<HTMLDivElement>(null),run=useRef<AbortController|null>(null),stick=useRef(true)
  const modal=useRef<HTMLDialogElement>(null),notifyTimer=useRef<any>(null)
  const current=active==='sample'?example:threads.find(x=>x.id===active)
  const selected=threads.find(x=>x.id===focusId)
  const viewAPI=()=>show(free?'model':session.connected?'connection':'providers')
  async function connections(){
    const j=await (await api({action:'connections'})).json() as {active:string[],server:string[],preferred?:string,owner:boolean,login:boolean}
    setLinked(j.active)
    setAccess({owner:j.owner,login:j.login,server:j.server||[]})
    return j
  }
  function chooseProvider(next:string,fromHistory=false){
    if(!getProvider(next))return
    if(next!=='kilo'&&style==='council')setStyle('team')
    init(true)
    if(!fromHistory){
      save('chosenByUser',true)
      save('preferFree',isFreeChat(next))
      if(isFreeChat(next)){setFile(undefined);if(style!=='team')setStyle('fast')}
    }
    if(next!==provider){
      if(!fromHistory&&current){setActive('');setDraft('');setFile(undefined)}
      setProvider(next);setModel(savedModel(next));setSession(emptySession);setPassed([])
      setLoading(true);chatRoutes.current.clear()
      void configure('session',undefined,next)
    }
    if(!fromHistory)show(isFreeChat(next)||access.server.includes(next)?'':'connection')
  }
  async function loadModels(){
    if(session.connected){await configure('refresh');return}
    const version=catalogVersion.current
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
  const labelStyle=styles.find(x=>x[0]===style)?.[1]
  function notify(s:string){setNote(s);clearTimeout(notifyTimer.current);notifyTimer.current=setTimeout(()=>setNote(''),3200)}
  function show(next:Panel){setLeft(false);setAlert('');setReveal(false);setQuery('');setPanel(next)}
  function jump(id:string){
    const t=threads.find(x=>x.id===id)
    if(t){
      chooseProvider(t.provider||'fosta',true)
      if(t.provider==='kilo'&&t.mode==='council')setStyle('council')
      else if(t.mode&&t.mode!=='council')setStyle(t.mode)
      else if(style==='council')setStyle('team')
    }
    if(active!==id){run.current?.abort('leave');run.current=null;setBusy(false);setDraft('');setFile(undefined);setActive(id)}
    setLeft(false);show('');stick.current=true
    requestAnimationFrame(()=>{if(scroll.current)scroll.current.scrollTop=scroll.current.scrollHeight})
  }
  function start(){
    jump('');setDraft('');setFile(undefined)
    if(!session.connected&&!loading&&!waiting)chooseProvider(kilo.id)
    input.current?.focus()
  }
  function seed(s:string){if(active==='sample')jump('');show('');setDraft(s);input.current?.focus()}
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
          if(version===catalogVersion.current)setSession(catalog)
        }).catch(e=>{
          if(version===catalogVersion.current&&e.status===401){setPassed([]);notify(e.message)}
        })
      }
      if(action==='disconnect'){setSession(emptySession);setPassed([]);show('');notify('Đã ngắt kết nối');return}
      setSession(j)
      if(action==='connect'){
        save('preferFree',false)
        if(pass.current)pass.current.value=''
        setPassed([]);setReveal(false)
        setAlert('Đã lưu khóa '+name+' trong phiên này. Bấm Thử mô hình để xác nhận quyền chat.')
      }
      if(action==='refresh')setAlert(j.listed?'Đã tải '+j.models.length+' mô hình từ '+name+'.':'Không lấy được danh sách. Bạn vẫn có thể thử một ID mô hình.')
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
    if(forceFree){save('preferFree',true);window.history.replaceState(null,'','/')}
    if(linkedProvider||direct){
      window.history.replaceState(null,'','/')
      if(linkedProvider==='failed')notify('Chưa kết nối OpenRouter. Bạn có thể thử lại.')
    }
    const saved=read('threads',[])
    setThreads(Array.isArray(saved)?saved:[])
    const old=read('provider','')
    const wasFree=isFreeChat(old)
    setTheme(read('theme','light'));setProtocol(read('protocol','auto'))
    const previousStyle=read('mode5','')
    const last:Conversation|undefined=Array.isArray(saved)?saved.find(t=>t?.id===read('last','')):undefined
    const restore=(id:string)=>{
      if(!direct&&last&&(!forceFree||!!last.items.at(-1)?.pending)&&(last.provider||'fosta')===id)setActive(last.id)
    }
    const pickFree=()=>{
      const activeFree=forceFree?(getProvider(requested)?.id||kilo.id):wasFree?old:kilo.id
      setProvider(activeFree);setModel(forceFree?getProvider(activeFree)!.models[0]:savedModel(activeFree))
      restore(activeFree)
      const restored=last?.provider===activeFree&&last?.mode&&(!forceFree||last.items.at(-1)?.pending)?last.mode:''
      const preferred=restored||previousStyle
      setStyle(shared?'council':forceFree?'fast':activeFree==='kilo'?preferred||'council':preferred&&preferred!=='council'?preferred:'team')
      if(shared)save('mode5','council')
      setSession(openSession(activeFree));setWait(false);setLoading(false);init(true)
    }
    const version=++catalogVersion.current
    let live=true
    if(forceFree)pickFree()
    void connections().then(j=>{
      if(!live||version!==catalogVersion.current||forceFree)return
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
      const next=ownerLogin&&j.server.length?preferred:newLogin?'openrouter':j.server.length?(j.server.includes(old)&&read('chosenByUser',false)?old:preferred):j.active.includes(old)?old:preferred
      setProvider(next);setModel(newLogin?'openrouter/free':savedModel(next));setStyle(newLogin?'fast':previousStyle&&previousStyle!=='council'?previousStyle:'team');restore(next);init(true)
      if(ownerLogin&&j.server.length){save('preferFree',false);save('chosenByUser',true);notify('Đã chọn '+getProvider(next)!.name+' trên Render.')}
      if(newLogin){save('preferFree',false);notify('Đã kết nối OpenRouter · Mô hình miễn phí')}
      void configure('session',undefined,next)
    }).catch(()=>{if(live&&version===catalogVersion.current&&!forceFree)pickFree()})
    const keys=(e:KeyboardEvent)=>{
      if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();show('search')}
      if(e.key==='Escape')setLeft(false)
    }
    window.addEventListener('keydown',keys)
    const vv=window.visualViewport
    const resize=()=>{if(vv&&vv.scale===1){document.documentElement.style.setProperty('--vh',vv.height+'px');document.documentElement.style.setProperty('--vtop',vv.offsetTop+'px')}}
    resize();vv?.addEventListener('resize',resize);vv?.addEventListener('scroll',resize)
    return ()=>{live=false;window.removeEventListener('keydown',keys);vv?.removeEventListener('resize',resize);vv?.removeEventListener('scroll',resize)}
  },[])
  useEffect(()=>{if(loaded){save('last',active==='sample'?'':active);save('theme',theme);save('provider',provider);save('model.'+provider,model);save('replyStyle',style);save('protocol',protocol)}},[loaded,theme,model,style,protocol,provider,active])
  useEffect(()=>{if(loaded&&!busy&&!save('threads',threads))notify('Bộ nhớ thiết bị đầy. Lịch sử mới chưa được lưu.')},[loaded,threads,busy])
  useEffect(()=>{if(panel){if(!modal.current?.open)modal.current?.showModal()}else modal.current?.close()},[panel])
  useEffect(()=>{if(input.current){input.current.style.height='auto';input.current.style.height=Math.min(146,input.current.scrollHeight)+'px'}},[draft])
  useEffect(()=>{if(stick.current&&scroll.current)scroll.current.scrollTop=scroll.current.scrollHeight},[threads,active])
  function toggleSave(i:number){setThreads(ts=>ts.map(t=>t.id===active?{...t,items:t.items.map((x,k)=>k===i?{...x,star:!x.star}:x)}:t))}
  async function checkModel(){
    if(!session.connected){show('connection');return}
    const checkVersion=catalogVersion.current
    setWait(true);setAlert('')
    try{
      const start=performance.now()
      const r=await api({action:'test',provider,model,protocol,style,preferChat:preferChat()})
      await receive(r,()=>{},rememberRoute)
      if(checkVersion!==catalogVersion.current)return
      setPassed(x=>Array.from(new Set([...x,model])));setAlert(label(model)+' đã phản hồi sau '+((performance.now()-start)/1000).toFixed(1).replace('.',',')+' giây.')
    }catch(e:any){if(checkVersion===catalogVersion.current){setPassed(x=>x.filter(id=>id!==model));setAlert(e.message)}}finally{if(checkVersion===catalogVersion.current)setWait(false)}
  }
  function preferChat(){return protocol==='auto'&&(chatRoutes.current.get(model)||0)>Date.now()}
  function rememberRoute(selected:string){
    if(provider!=='fosta'||protocol!=='auto')return
    if(selected==='chat')chatRoutes.current.set(model,Date.now()+10*60*1000)
    else chatRoutes.current.delete(model)
  }
  function switchFree(){
    const last=current?.items.at(-2)
    const text=draft||(last?.role==='user'?last.content:'')
    chooseProvider(backup.id)
    setDraft(text)
    notify('Đã chuyển sang '+backup.name+'. Kiểm tra lại tin nhắn rồi bấm Gửi.')
  }
  const jobId=useRef(''),transport=useRef<AbortController|null>(null)
  const lastTicket=current?.items.at(-1)?.pending
  const share=async()=>{
    const url=location.origin+'/?council=1'
    if(navigator.share)try{await navigator.share({title:'XOAN AI · Nhóm 5 AI',url});return}catch(e:any){if(e.name==='AbortError')return}
    if(await copy(url))notify('Đã sao chép link chat miễn phí.')
    else window.prompt('Chép link XOAN AI',url)
  }
  function stop(){
    const ticket=jobId.current
    if(ticket)void work({action:'stop',ticket}).catch(()=>notify('Mạng đang gián đoạn. Chưa xác nhận được lệnh dừng.'))
    run.current?.abort('stop')
  }
  const purge=(list:Conversation[])=>{
    for(const t of list)for(const m of t.items){
      const ticket=m.pending||m.receipt
      if(ticket)void work({action:'forget',ticket}).catch(()=>{})
    }
  }
  async function follow(c:Conversation,ticket:string,payload?:object){
    if(run.current)return
    const ctrl=new AbortController()
    run.current=ctrl;jobId.current=ticket;setBusy(true);setUpstreamReady(false)
    setStage(payload?'Đang gửi câu hỏi':'Đang nối lại câu trả lời');stick.current=true
    const started=performance.now()
    let meeting=c.items.at(-1)?.meeting,received='',reviewInfo:string|undefined,firstMs:number|undefined,timer:ReturnType<typeof setTimeout>|undefined
    function paint(final=false,error?:string){
      if(timer!==undefined){clearTimeout(timer);timer=undefined}
      const text=received,latency=firstMs
      setThreads(ts=>ts.map(t=>{
        if(t.id!==c.id||t.items.at(-1)?.pending!==ticket)return t
        const last={...t.items.at(-1)!,meeting,content:text,error,review:reviewInfo,firstMs:latency,pending:final?undefined:ticket,receipt:final?ticket:undefined}
        return {...t,items:[...t.items.slice(0,-1),last]}
      }))
    }
    let tries=0
    const reconnect=()=>{if(document.visibilityState==='visible'&&run.current===ctrl)transport.current?.abort()}
    window.addEventListener('online',reconnect)
    window.addEventListener('pageshow',reconnect)
    document.addEventListener('visibilitychange',reconnect)
    try{
      for(;;){
        if(ctrl.signal.aborted)break
        const connection=new AbortController()
        transport.current=connection
        const detach=()=>connection.abort()
        ctrl.signal.addEventListener('abort',detach,{once:true})
        const watchdog=setTimeout(detach,330000)
        try{
          // Only the first request may create a job. Recovery never submits the prompt twice.
          const request=payload?{...payload,action:'start',ticket}:{action:'watch',ticket}
          payload=undefined
          const response=await work(request,connection.signal)
          if(run.current!==ctrl)return
          setUpstreamReady(true)
          await receive(response,s=>{
            received=s
            if(firstMs===undefined&&s.trim()){firstMs=Math.round(performance.now()-started);paint()}
            else if(timer===undefined)timer=setTimeout(()=>paint(),s.length>3000?100:52)
          },rememberRoute,status=>{if(run.current===ctrl)setStage(status)},value=>{reviewInfo=value},m=>{meeting=m;if(run.current===ctrl)paint()})
          paint(true,received.trim()?undefined:'Chưa nhận được văn bản. Hãy thử lại.')
          if(run.current===ctrl)setPassed(ids=>ids.includes(model)?ids:[...ids,model])
          return
        }catch(e:any){
          if(ctrl.signal.aborted)break
          if(e.final||[400,401,403,413,429].includes(e.status)||(e.status===404&&tries>=2)){
            paint(true,e.message)
            return
          }
          if(++tries>10){
            setStage('Đang chờ mạng. Mở lại cuộc trò chuyện để nối tiếp.')
            tries=5
          }else setStage('Đang nối lại · Không cần gửi lần nữa')
          await new Promise(resolve=>setTimeout(resolve,Math.min(10000,500*2**Math.min(tries,5))))
        }finally{clearTimeout(watchdog);ctrl.signal.removeEventListener('abort',detach)}
      }
      if(ctrl.signal.reason==='stop')paint(true,'Đã dừng tạo câu trả lời.')
    }finally{
      window.removeEventListener('online',reconnect);window.removeEventListener('pageshow',reconnect);document.removeEventListener('visibilitychange',reconnect)
      if(timer!==undefined)clearTimeout(timer)
      if(run.current===ctrl){run.current=null;jobId.current='';transport.current=null;setBusy(false)}
    }
  }
  useEffect(()=>{
    if(loaded&&current&&lastTicket&&!run.current&&!loading&&!waiting)void follow(current,lastTicket)
  },[loaded,active,lastTicket,loading,waiting])
  async function ask(retry=false){
    if(run.current||busy||waiting||loading||lastTicket||(!retry&&!draft.trim()&&!file))return
    if(!session.connected){show('connection');return}
    if(secretLike(draft+(file?.text||''))){notify('Hãy bỏ khóa bí mật khỏi nội dung trước khi gửi.');return}
    if(current&&!current.sample&&(current.provider||'fosta')!==provider){notify('Hãy mở chat mới khi đổi API.');return}
    if(free&&file){notify('Hãy gỡ tệp trước khi chat miễn phí.');return}
    const previous=current?.items||[]
    const msg:Message={role:'user',content:draft.trim()||'Tóm tắt nội dung của tệp này.',file}
    const history=retry?previous.slice(0,-1):[...previous,msg]
    if(history.at(-1)?.role!=='user')return
    const id=current&&!current.sample?current.id:uuid()
    const ticket=(uuid()+uuid()).replaceAll('-','')
    const messages=normalize(history,style==='fast'||style==='team'||council)
    if(style==='team'||council){
      while(messages.length>1&&JSON.stringify(messages).length>24000){messages.shift();while(messages[0]?.role==='assistant')messages.shift()}
      if(JSON.stringify(messages).length>24000){notify('Tin quá dài cho nhóm. Rút gọn hoặc chọn Nhanh.');return}
    }
    const c:Conversation={id,provider,mode:style,title:current&&!current.sample?current.title:(msg.content||file?.name||'Trò chuyện mới').slice(0,70),time:Date.now(),items:[...history,{role:'assistant',content:'',model,pending:ticket}]}
    const rows=[c,...threads.filter(t=>t.id!==id)].slice(0,100)
    save('last',id)
    if(!save('threads',rows))notify('Bộ nhớ trình duyệt đầy. Chưa thể khôi phục khi đóng trang.')
    setActive(id);setThreads(rows)
    if(!retry){setDraft('');setFile(undefined)}
    await follow(c,ticket,{provider,model:council?'kilo-auto/free':model,protocol,style:style==='council'&&!council?'team':style,preferChat:preferChat(),messages})
  }

  async function attach(f?:File){
    if(!f)return
    if(f.size>32000||!/\.(txt|md|css|json|py|html|js|mjs|csv|ts|tsx|jsx|yaml|yml)$/i.test(f.name)){notify('Chọn tệp văn bản hoặc mã nguồn tối đa 32 KB.');return}
    try{const text=await f.text();if(!text.trim()||text.includes('\0'))throw Error();setFile({name:f.name,text});input.current?.focus()}catch{notify('Không đọc được tệp. Hãy chọn tệp văn bản UTF-8.')}
  }
  function openCouncil(){
    if(busy||waiting)return
    if(provider!=='kilo'){
      chooseProvider('kilo')
      setActive('');setDraft('');setFile(undefined)
    }
    setStyle('council');save('mode5','council');save('preferFree',true)
    show('')
  }
  const select=(id:string)=>{if(council){setStyle('fast');save('mode5','fast')}setModel(id);show(session.connected?'':'connection')}
  const chatRow=(t:Conversation)=><div className={'chatrow '+(active===t.id?'active':'')} key={t.id}><button onClick={()=>jump(t.id)}>{t.items.at(-1)?.pending?<LoaderCircle className="spin" size={17}/>:<MessageSquare size={17}/>}<span>{t.title}</span></button><button aria-label={'Tùy chọn '+t.title} onClick={()=>{target(t.id);setNewName(t.title);show('menu')}}><Ellipsis size={18}/></button></div>
  const connectLabel=free?'Miễn phí · Không cần khóa':session.connected?(passed.includes(model)?'Đã phản hồi':session.source==='server'?'Đã cấu hình trên Render':'Đã lưu khóa'):'Kết nối API'
  const accountInput=useRef<HTMLInputElement>(null)
  return <div className={'app '+(fold?'fold ':'')+(left?'opened ':'')+(current?'onchat ':'')} data-theme={theme}>
    {left&&<button className="back" onClick={()=>setLeft(false)} aria-label="Đóng thanh bên"/>}
    <aside>
      <header className="brand"><Logo/><span>XOAN <b>AI</b></span><button aria-label="Thu gọn thanh bên" className="plain" onClick={()=>{setFold(true);setLeft(false)}}><PanelLeft size={19}/></button></header>
      <button className="new" onClick={start}><Plus size={20}/>Trò chuyện mới</button>
      <nav>
        <button onClick={()=>show('search')}><Search/>Tìm kiếm<kbd>⌘ K</kbd></button>
        <button onClick={()=>show('saved')}><Bookmark/>Đã lưu{favorites.length>0&&<small>{favorites.length}</small>}</button>
        <button onClick={()=>show('ideas')}><BookOpen/>Thư viện câu hỏi</button>
        <button onClick={()=>show('team')}><Users/>Hội đồng AI</button>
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
        <button className="model" disabled={busy||waiting||loading} onClick={()=>show(council?'team':'model')}><span>{modelLabel}</span><ChevronDown size={17} strokeWidth={2.4}/></button>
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
        <p>{council?'Nhiều góc nhìn, một câu trả lời.':style==='team'?'Một câu hỏi, năm vai trò cùng xử lý.':free?'Nhắn ngay, không cần đăng nhập.':'Hôm nay mình giúp gì cho bạn?'}</p>
        {council&&<button className="teamBadge councilBadge" onClick={()=>show('team')}><span className="councilDots" aria-hidden><i/><i/><i/><i/><i/></span>5 vai trò cùng phản biện<ChevronRight size={14}/></button>}
        {style==='team'&&<button className="teamBadge" onClick={()=>show('team')}><Users size={16}/>Nhóm 5 AI<ChevronRight size={14}/></button>}
        <div className="cards">{cards.map(({icon:I,name,color,starter})=><button key={name} onClick={()=>seed(starter)}><I color={color} strokeWidth={1.9}/>{name}</button>)}</div>
      </div>:<div className="conversation" ref={scroll} onScroll={e=>{const el=e.currentTarget;stick.current=el.scrollHeight-el.scrollTop-el.clientHeight<110}}>
        <div className="messages" aria-live="polite">
        {current.sample&&<div className="example">Bản xem mẫu · Không dùng token</div>}
        {current.items.map((m,i)=>m.role==='user'?<div key={i} className="outgoing"><div>{m.file&&<small><FileText size={16}/>{m.file.name}</small>}{m.content}</div></div>:
          <article key={i}>
            <div className="assistant"><Logo/>XOAN AI{m.model&&m.model!==model&&<small>{label(m.model)}</small>}</div>
            {m.meeting&&<Meeting data={m.meeting} live={busy&&i===current.items.length-1}/>}
            {m.content?<RichText text={m.content} live={busy&&i===current.items.length-1}/>:!m.error&&busy&&i===current.items.length-1?<PendingReply ready={upstreamReady} name={prov.name} status={stage}/>:null}
            {m.review&&(m.review.includes('\n')?<details className="reviewNote" open={m.review.includes('Cần bạn')}><summary>{m.review.split('\n')[0]}</summary>{m.review.split('\n').slice(1).join('\n')}</details>:<p className="reviewNote">{m.review}</p>)}
            {m.error&&<div className="error"><CircleAlert size={18}/>{m.error}</div>}
            <div className="actions">
              {m.content&&<CopyButton text={m.content}/>}
              {m.content&&<button className="plain" aria-label={m.star?'Bỏ lưu':'Lưu câu trả lời'} onClick={()=>{if(current.sample){const id=uuid();setThreads(ts=>[{...example,provider,time:Date.now(),sample:false,id,items:example.items.map(x=>({...x,star:x.role==='assistant'}))},...ts]);setActive(id)}else toggleSave(i)}}><Bookmark size={18} fill={m.star?'currentColor':'none'}/></button>}
              {i===current.items.length-1&&!busy&&<button className="plain" aria-label="Tạo lại" onClick={()=>ask(true)}><RefreshCw size={17}/>{m.error&&'Thử lại'}</button>}
              {m.error&&(style==='team'||council)&&!busy&&i===current.items.length-1&&<button onClick={()=>{setStyle('fast');save('mode5','fast');notify('Đã chọn Nhanh. Bấm Thử lại để gửi.')}}>Chọn Nhanh</button>}
              {m.error&&free&&!busy&&i===current.items.length-1&&<button onClick={switchFree}>Đổi sang {backup.name}</button>}
              {m.error&&!free&&<button onClick={()=>show('connection')}>Kiểm tra kết nối</button>}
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
            {!free&&<><input type="file" hidden ref={pick} accept=".txt,.md,.css,.json,.py,.html,.js,.mjs,.csv,.ts,.tsx,.jsx,.yaml,.yml" onChange={e=>{void attach(e.currentTarget.files?.[0]);e.currentTarget.value=''}}/>
            <button title="Đính kèm tệp văn bản, tối đa 32 KB" aria-label="Đính kèm tệp" className="plain" onClick={()=>pick.current?.click()}><Paperclip size={21}/></button>
            <span className="divider"/></>}
            <button disabled={busy} className="preset" onClick={()=>show('style')}>{(style==='team'||council)?<Users size={18} className="fast-icon"/>:style==='fast'?<Zap size={18} className="fast-icon"/>:<SlidersHorizontal size={19}/>}{council?'Phản biện':labelStyle}<ChevronDown size={15}/></button>
            {busy?<button className="send" onClick={stop} aria-label="Dừng trả lời"><Square size={16} fill="currentColor"/></button>:
            <button className="send" aria-label="Gửi tin nhắn" disabled={loading||waiting} onClick={()=>{if(!draft.trim()&&!file){if(!session.connected)show('providers');else input.current?.focus()}else void ask()}}><Send size={21}/></button>}
          </div>
        </div>
        <div className="signature">
          {free?<button onClick={viewAPI} className="freeInfo" disabled={busy}>
            <span>Miễn phí</span> {prov.name} có thể lưu tin. Chỉ gửi nội dung công khai.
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
          {['search','saved'].includes(panel)&&<label className="find"><Search size={20}/><input value={query} placeholder="Tìm tin nhắn" onChange={e=>setQuery(e.target.value)}/>{query&&<button className="plain" onClick={()=>setQuery('')}><X size={16}/></button>}</label>}
          {(panel==='providers'||panel==='connection'&&!free||panel==='settings'&&!free)&&<button className="entry big freePick" disabled={busy||waiting} onClick={()=>chooseProvider(kilo.id)}><Zap size={20}/><span>Chat miễn phí<small>Không cần khóa · Mở cuộc trò chuyện mới</small></span><ChevronRight size={17}/></button>}
          {free&&(panel==='model'||panel==='connection')&&<>
            {prov.models.map((id,i)=><button key={id} className={'entry big '+(model===id?'chosen':'')} disabled={busy} onClick={()=>select(id)}>
              <span>{provider==='vireonix'?modelLabel:label(id)}<small>{prov!==kilo?'Đang dùng · Miễn phí':i===0?'Tự chọn mô hình miễn phí · Mặc định':'Mô hình khác qua Kilo'}</small></span>{model===id&&<Check size={18}/>}</button>)}
            <p className="fineprint">{prov.note} <a href={prov.docs} target="_blank" rel="noreferrer">Tìm hiểu</a></p>
            <details className="backups"><summary>Dịch vụ dự phòng</summary>
              <p className="fineprint">Đổi dịch vụ sẽ mở chat mới và giữ lịch sử cũ ở đây.</p>
              {freeChats.filter(p=>p!==prov).map(p=><button key={p.id} className="entry big" disabled={busy||waiting} onClick={()=>chooseProvider(p.id)}><Badge p={p}/><span>{p.name}<small>{p===kilo?'Tự chọn mô hình miễn phí':p.id==='horde'?'Máy của tình nguyện viên xử lý tin nhắn':'Có thể dùng tin nhắn để huấn luyện'}</small></span><ChevronRight size={17}/></button>)}
            </details>
            {access.server.includes('sakarouter')&&<button className="entry big" onClick={()=>chooseProvider('sakarouter')}><Badge p={getProvider('sakarouter')!}/><span>DeepSeek V4.1 Flash<small>SakaRouter · Khóa riêng trên Render</small></span><ChevronRight size={17}/></button>}
            <button className="entry big" onClick={()=>show('providers')}><Plug size={19}/><span>API riêng<small>Tùy chọn cho người đã có khóa</small></span><ChevronRight size={17}/></button>
          </>}
          {(panel==='providers'||panel==='connection'&&!free||panel==='settings')&&canSignIn&&<div className="gate">{signIn}<small>Xác nhận tài khoản chủ để dùng khóa trên Render.</small></div>}
          {panel==='connection'&&provider==='openrouter'&&liveApp&&!linked.includes('openrouter')&&<div className="gate"><a href="/openrouter/start" target="_top" className="unlock">Dùng OpenRouter</a><small>Chỉ kết nối nếu muốn dùng tài khoản OpenRouter. Hãy kiểm tra hạn mức trước khi cấp quyền.</small></div>}
          {panel==='providers'&&<Providers selected={provider} active={linked} pick={chooseProvider} blocked={busy||waiting} hasThread={!!current}/>}
          {panel==='model'&&!free&&<Models p={prov} model={model} connected={session.connected} passed={passed} received={session.models} onMore={loadModels} choose={select} openKeys={()=>show('connection')} openList={()=>show('providers')}/>}
          {panel==='style'&&styles.map(([k,v,d])=><button key={k} className={'entry big '+(k===style?'chosen':'')} onClick={()=>{if(k==='council'){openCouncil();return}save('mode5',k);setStyle(k);show('')}}><span>{v}<small>{k==='council'&&provider!=='kilo'?'Mở chat miễn phí mới qua Kilo. Không chuyển tin nhắn hoặc khóa hiện tại.':free&&k==='review'?'Tự chấm và sửa tối đa 2 lần. Tốn 2–6 lượt miễn phí.':d}</small></span>{k===style&&<Check size={19}/>}</button>)}
          {panel==='team'&&<TeamPanel busy={busy||waiting} council={council} openCouncil={openCouncil} changeModel={()=>show('model')} owner={access.owner} choose={()=>{save('mode5','team');setStyle('team');show('')}} share={share}/>}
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
            {provider==='fosta'?<>{protocols.map(([k,v])=><button className="entry" key={k} onClick={()=>setProtocol(k)}><span>{v}</span>{protocol===k&&<Check className="tick" size={20}/>}</button>)}
            <p>Tự động ưu tiên Responses và chỉ đổi sang Chat Completions khi đường dẫn không được hỗ trợ.</p></>:<p>{protocolsByMode[prov.mode as keyof typeof protocolsByMode]} · {prov.name}</p>}
            <h3>Dữ liệu</h3><p>Lưu tối đa 100 cuộc trò chuyện trên trình duyệt này. Chế độ Nhanh gửi tối đa 12 tin nhắn gần nhất. Hội đồng và Nhóm 5 AI đọc tối đa 12 tin gần nhất, giới hạn 24.000 ký tự. Các chế độ khác gửi tối đa 32 tin. Khi rời trang, máy chủ tiếp tục xử lý và giữ tạm kết quả đã mã hóa tối đa 24 giờ. Dùng cùng trình duyệt để mở lại.</p>
            <button disabled={!threads.length||busy} className="entry red" onClick={()=>show('clear')}><Trash2 size={18}/>Xóa lịch sử</button><p className="credit">XOAN AI · By Phương Xoăn</p>
          </>}
          {panel==='menu'&&<><p>{selected?.title}</p><button className="entry" onClick={()=>show('rename')}><Pencil size={18}/>Đổi tên</button><button disabled={busy&&focusId===active} className="entry red" onClick={()=>show('delete')}><Trash2 size={18}/>Xóa cuộc trò chuyện</button></>}
          {panel==='rename'&&<form onSubmit={e=>{e.preventDefault();if(!newName.trim())return;setThreads(ts=>ts.map(t=>t.id===focusId?{...t,title:newName.trim()}:t));show('')}}><label className="find"><input aria-label="Tên mới" value={newName} onChange={e=>setNewName(e.target.value)} maxLength={80}/></label><button className="primary" disabled={!newName.trim()}>Lưu tên</button></form>}
          {(panel==='delete'||panel==='clear')&&<><p>{panel==='clear'?'Tất cả cuộc trò chuyện và tin nhắn đã lưu sẽ bị xóa khỏi trình duyệt này.':selected?.title} Thao tác này không thể hoàn tác.</p><button className="primary danger" onClick={()=>{const all=panel==='clear';purge(all?threads:threads.filter(t=>t.id===focusId));setThreads(ts=>all?[]:ts.filter(t=>t.id!==focusId));if(all||active===focusId)jump('');else show('')}}>Xác nhận xóa</button><button className="subbtn" onClick={()=>show('')}>Hủy</button></>}
          {alert&&<div role="status" className="feedback">{alert}</div>}
        </div>
      </section>
    </dialog>
  </div>
}
