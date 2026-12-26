import {providers} from './providers.mjs'
import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto'

const stateName='__Host-xoan-state',ownerName='__Host-xoan-owner'
const month=30*24*60*60
const now=()=>Math.floor(Date.now()/1000)
const mac=(secret,value)=>createHmac('sha256',secret).update(value).digest('hex')
const challenge=nonce=>createHash('sha256').update(nonce).digest('hex')
const isHex=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)
const matches=(s,expected)=>isHex(s)&&timingSafeEqual(Buffer.from(s),Buffer.from(expected))
const read=(req,k)=>req.headers.cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith(k+'='))?.slice(k.length+1)||''
const cookie=(k,v,ttl)=>k+'='+v+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+ttl
export function ownerConfig(env){
  if(!env.XOAN_BRIDGE_SECRET||env.XOAN_BRIDGE_SECRET.length<32||!env.XOAN_SESSION_SECRET||env.XOAN_SESSION_SECRET.length<32)return null
  try{
    const u=new URL(env.XOAN_SIGN_IN_URL)
    if(u.protocol!=='https:'||!u.hostname.endsWith('.chatgpt.site')||u.port||u.username||u.password||u.pathname!=='/api/render'||u.search||u.hash)return null
    return {endpoint:u.href,bridge:env.XOAN_BRIDGE_SECRET,session:env.XOAN_SESSION_SECRET}
  }catch{return null}
}
export function isOwner(req,config){
  if(!config)return false
  const [exp,signature,extra]=read(req,ownerName).split('.')
  return extra===undefined&&/^\d{10}$/.test(exp)&&Number(exp)>now()&&matches(signature,mac(config.session,'xoan-owner-v1|'+exp))
}
export function ownerRoute(req,res,config,secure){
  const url=new URL(req.url,'https://xoan-ai.onrender.com')
  const end=(status,body,extra={})=>{
    res.writeHead(status,{'Cache-Control':'private, no-store','Content-Type':'text/plain; charset=utf-8',...extra})
    res.end(body)
  }
  const redirect=(location,cookies=[])=>end(303,'',{location,'set-cookie':cookies})
  if(!secure||!config||req.headers.host!=='xoan-ai.onrender.com')return end(403,'Hãy mở https://xoan-ai.onrender.com bằng HTTPS.')
  if(url.pathname==='/owner/logout'&&req.method==='POST'&&req.headers['x-xoan-client']==='chat'&&req.headers.origin==='https://xoan-ai.onrender.com')
    return end(204,'',{'set-cookie':[cookie(ownerName,'',0),cookie(stateName,'',0),...providers.map(p=>(p.id==='fosta'?'xoan_session':'xoan_key_'+p.id)+'=; Path=/api; Secure; HttpOnly; SameSite=Strict; Max-Age=0')]})
  if(req.method!=='GET')return end(405,'Phương thức không hợp lệ.')
  if(url.pathname==='/owner/start'){
    if(isOwner(req,config))return redirect('/?connected=owner')
    const nonce=randomBytes(32).toString('hex')
    const target=new URL(config.endpoint)
    target.searchParams.set('challenge',challenge(nonce))
    return redirect(target.href,[cookie(stateName,nonce,600)])
  }
  if(url.pathname==='/owner/finish'){
    const t=url.searchParams.get('t'),sig=url.searchParams.get('s'),state=read(req,stateName)
    const age=now()-Number(t)
    if(!isHex(state)||!/^\d{10}$/.test(t)||age< -15||age>120||!matches(sig,mac(config.bridge,'xoan-render-v1|'+challenge(state)+'|'+t)))
      return end(403,'Phiên xác nhận không hợp lệ hoặc đã hết hạn. Vui lòng mở lại https://xoan-ai.onrender.com/owner/start trong cùng trình duyệt.')
    const exp=String(now()+month)
    return redirect('/?connected=owner',[cookie(stateName,'',0),cookie(ownerName,exp+'.'+mac(config.session,'xoan-owner-v1|'+exp),month)])
  }
  return end(404,'Không tìm thấy.')
}
