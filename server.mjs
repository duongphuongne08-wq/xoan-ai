import http from 'node:http'
import {fileURLToPath} from 'node:url'
import {extname,join} from 'node:path'
import {createReadStream,existsSync} from 'node:fs'
import {Readable} from 'node:stream'
import {createHash,createHmac,randomBytes} from 'node:crypto'
import {ownerConfig,ownerRoute,isOwner} from './owner.mjs'
import {scopedEnv} from './server-keys.mjs'
import {loginRoute} from './openrouter-login.mjs'
import {cache,teamMemory} from './memory.mjs'
import {jobs} from './jobs.mjs'
import {handle} from './fosta.mjs'

const root=fileURLToPath(new URL('./dist/',import.meta.url))
if(!existsSync(join(root,'index.html')))throw Error('Chạy npm ci && npm run build trước.')
const port=Number(process.env.PORT||3000)
const host=process.env.HOST||(process.env.PORT?'0.0.0.0':'127.0.0.1')
const local=['localhost','127.0.0.1','::1'].includes(host)
const config=ownerConfig(process.env)
const secret=process.env.XOAN_SESSION_SECRET||randomBytes(32).toString('hex')
const guest=scopedEnv(process.env,secret,false,!!config)
const privateEnv=scopedEnv(process.env,secret,true,!!config)
if(secret.length<32)throw Error('XOAN_SESSION_SECRET phải dài ít nhất 32 ký tự.')
const store=cache(process.env.XOAN_CACHE_URL,secret)
const team=teamMemory(store)
const work=jobs(store,team,secret)
const mime={'.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.html':'text/html; charset=utf-8','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8'}
const queue=new Map()
setInterval(()=>{const now=Date.now();for(const [addr,s] of queue)if(s.until<now)queue.delete(addr)},60_000).unref()
function overLimit(req){
  const via=req.headers['x-forwarded-for']?.split(',').at(-1)?.trim()
  const k=(process.env.RENDER&&via)||req.socket.remoteAddress||'local', now=Date.now()
  if(!queue.has(k)&&queue.size>=20000)return true
  let s=queue.get(k)
  if(!s||s.until<=now)s={until:now+60_000,count:0}
  queue.set(k,s)
  return ++s.count>90
}
const server=http.createServer(async(req,res)=>{
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; font-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; object-src 'none'; form-action 'self'; frame-ancestors 'none'")
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','no-referrer')
  const error=(status,msg)=>{if(!res.headersSent)res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify({error:msg,origin:'web',code:'WEB_'+status,status,...(status===429?{retryAfter:60}:{})}))}
  try{
    const path=new URL(req.url,'http://localhost').pathname
    const tls=req.headers['x-forwarded-proto']==='https'||!!req.socket.encrypted
    if(path.startsWith('/openrouter/'))return await loginRoute(req,res,tls,secret)
    if(path.startsWith('/owner/'))return ownerRoute(req,res,config,tls)
    if(path==='/api/xoan'||path==='/api/work'){
      if(req.method!=='POST')return error(405,'Chỉ chấp nhận POST.')
      if(overLimit(req))return error(429,'Hãy chờ một phút rồi thử lại.')
      if(!local&&!tls)return error(403,'Máy chủ công khai cần HTTPS.')
      const origin=req.headers.origin
      if(origin&&origin!==(tls?'https':'http')+'://'+req.headers.host)return error(403,'Nguồn yêu cầu không hợp lệ.')
      if(req.headers['sec-fetch-site']&&!['same-origin','none'].includes(req.headers['sec-fetch-site']))return error(403,'Nguồn yêu cầu không hợp lệ.')
      const loopback=local&&/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(req.headers.host)
      const verified=(loopback&&process.env.XOAN_LOCAL_GUEST!=='1')||(tls&&req.headers.host==='xoan-ai.onrender.com'&&isOwner(req,config))
      const device=req.headers.cookie?.split(/;\s*/).find(x=>/^xoan_device=[a-f0-9]{64}$/.test(x))?.slice(12)
      const token=device||randomBytes(32).toString('hex')
      const viewer=createHmac('sha256',secret).update('viewer|'+token).digest('hex')
      const env={...(verified?privateEnv:guest),viewer:device?viewer:undefined,browserId:createHash('sha256').update('guest-history|'+token).digest('hex').slice(0,32)}
      if(!device&&path==='/api/xoan')res.setHeader('Set-Cookie','xoan_device='+token+'; HttpOnly; Path=/api; Max-Age=2592000; SameSite=Strict'+(tls?'; Secure':''))
      const controller=new AbortController()
      res.on('close',()=>{if(!res.writableEnded)controller.abort()})
      const headers=new Headers()
      for(const k of ['cookie','content-type','content-length','x-xoan-client','sec-fetch-site','accept'])if(req.headers[k])headers.set(k,req.headers[k])
      const request=new Request((tls?'https':'http')+'://localhost/api/xoan',{method:'POST',headers,body:Readable.toWeb(req),duplex:'half',signal:controller.signal})
      const result=path==='/api/work'?await work.request(request,env):await handle(request,{...env,team})
      if(res.destroyed){await result.body?.cancel();return}
      const outgoing=Object.fromEntries(result.headers.entries())
      if(result.headers.has('set-cookie')&&res.hasHeader('set-cookie'))outgoing['set-cookie']=[res.getHeader('set-cookie'),result.headers.get('set-cookie')]
      res.writeHead(result.status,outgoing)
      if(result.headers.get('content-type')?.startsWith('text/event-stream')){
        res.socket?.setNoDelay(true)
        res.flushHeaders()
      }
      if(!result.body)return res.end()
      Readable.fromWeb(result.body).on('error',()=>res.destroy()).pipe(res)
      return
    }
    if(!['GET','HEAD'].includes(req.method))return error(405,'Phương thức không hợp lệ.')
    if(path==='/healthz'){
      res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'})
      return res.end('ok')
    }
    const file=path==='/'?'index.html':path.slice(1)
    if(!/^(?:assets\/)?[a-zA-Z0-9_-]+\.(?:js|css|html|svg|woff2|txt)$/.test(file))return error(404,'Không tìm thấy.')
    const full=join(root,file)
    if(!existsSync(full))return error(404,'Không tìm thấy.')
    res.setHeader('Content-Type',mime[extname(file)])
    res.setHeader('Cache-Control',file.startsWith('assets/')?'public,max-age=31536000,immutable':'no-cache')
    if(req.method==='HEAD')return res.end()
    createReadStream(full).on('error',()=>res.destroy()).pipe(res)
  }catch{error(500,'Máy chủ gặp lỗi.')}
})
server.listen(port,host,()=>console.log('XOAN AI đang chạy ở cổng '+port))

