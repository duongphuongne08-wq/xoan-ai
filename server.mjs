import http from 'node:http'
import {fileURLToPath} from 'node:url'
import {extname,join} from 'node:path'
import {createReadStream,existsSync} from 'node:fs'
import {Readable} from 'node:stream'
import {randomBytes} from 'node:crypto'
import {handle} from './fosta.mjs'

const root=fileURLToPath(new URL('./dist/',import.meta.url))
if(!existsSync(join(root,'index.html')))throw Error('Chạy npm ci && npm run build trước.')
const port=Number(process.env.PORT||3000)
const host=process.env.HOST||(process.env.PORT?'0.0.0.0':'127.0.0.1')
const local=['localhost','127.0.0.1','::1'].includes(host)
const env={
  XOAN_SESSION_SECRET:process.env.XOAN_SESSION_SECRET||randomBytes(32).toString('hex'),
  FOSTA_API_KEY:local?process.env.FOSTA_API_KEY:undefined
}
if(env.XOAN_SESSION_SECRET.length<32)throw Error('XOAN_SESSION_SECRET phải dài ít nhất 32 ký tự.')
const mime={'.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.html':'text/html; charset=utf-8','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8'}
const queue=new Map()
setInterval(()=>{const now=Date.now();for(const [addr,s] of queue)if(s.until<now)queue.delete(addr)},60_000).unref()
function overLimit(socket){
  const k=socket.remoteAddress||'local', now=Date.now()
  let s=queue.get(k)
  if(!s||s.until<=now)s={until:now+60_000,count:0}
  queue.set(k,s)
  return ++s.count>90
}
const server=http.createServer(async(req,res)=>{
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; font-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; object-src 'none'; form-action 'self'; frame-ancestors 'none'")
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','no-referrer')
  const error=(status,msg)=>{if(!res.headersSent)res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify({error:msg}))}
  try{
    const path=new URL(req.url,'http://localhost').pathname
    if(path==='/api/xoan'){
      if(req.method!=='POST')return error(405,'Chỉ chấp nhận POST.')
      if(overLimit(req.socket))return error(429,'Hãy chờ một phút rồi thử lại.')
      const tls=req.headers['x-forwarded-proto']==='https'||req.socket.encrypted
      if(!local&&!tls)return error(403,'Máy chủ công khai cần HTTPS.')
      const controller=new AbortController()
      res.on('close',()=>{if(!res.writableEnded)controller.abort()})
      const headers=new Headers()
      for(const k of ['cookie','content-type','content-length','x-xoan-client','sec-fetch-site','accept'])if(req.headers[k])headers.set(k,req.headers[k])
      const request=new Request((tls?'https':'http')+'://localhost/api/xoan',{method:'POST',headers,body:Readable.toWeb(req),duplex:'half',signal:controller.signal})
      const result=await handle(request,env)
      if(res.destroyed){await result.body?.cancel();return}
      res.writeHead(result.status,Object.fromEntries(result.headers.entries()))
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

