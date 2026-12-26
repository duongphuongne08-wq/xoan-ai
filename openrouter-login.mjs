import {createHash,randomBytes} from 'node:crypto'
import {openRouterSession} from './fosta.mjs'
const origin='https://xoan-ai.onrender.com'
const verifierName='__Host-xoan-pkce'
const cookie=(value,ttl)=>verifierName+'='+value+'; Secure; HttpOnly; Path=/; SameSite=Lax; Max-Age='+ttl
export async function loginRoute(req,res,secure,secret){
  const url=new URL(req.url,origin)
  function finish(location,cookies=[]){
    res.writeHead(303,{location,'cache-control':'private, no-store','referrer-policy':'no-referrer','set-cookie':cookies})
    res.end()
  }
  if(!secure||req.headers.host!==new URL(origin).host||req.method!=='GET'){
    res.writeHead(403);res.end();return
  }
  if(url.pathname==='/openrouter/start'){
    const verifier=randomBytes(48).toString('base64url')
    const auth=new URL('https://openrouter.ai/auth')
    auth.search=new URLSearchParams({
      callback_url:origin+'/openrouter/finish',code_challenge_method:'S256',
      code_challenge:createHash('sha256').update(verifier).digest('base64url'),key_label:'XOAN AI'
    })
    return finish(auth.href,[cookie(verifier,600)])
  }
  const verifier=req.headers.cookie?.split(/;\s*/).find(s=>s.startsWith(verifierName+'='))?.slice(verifierName.length+1)
  const code=url.searchParams.get('code')
  const clear=cookie('',0)
  const failed=()=>finish('/?connected=failed',[clear])
  if(url.pathname!=='/openrouter/finish'||!code||code.length>2048||!verifier||!/^[-_a-zA-Z0-9]{64}$/.test(verifier))return failed()
  try{
    const r=await fetch('https://openrouter.ai/api/v1/auth/keys',{
      method:'POST',headers:{'content-type':'application/json'},redirect:'error',signal:AbortSignal.timeout(12000),
      body:JSON.stringify({code,code_verifier:verifier,code_challenge_method:'S256'})
    })
    if(!r.ok){await r.body?.cancel();return failed()}
    const {key}=await r.json()
    const session=await openRouterSession(key,secret)
    return finish('/?connected=openrouter',[clear,session])
  }catch{return failed()}
}
