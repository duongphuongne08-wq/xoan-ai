import {providers} from './providers.mjs'
// Explicit allowlist. These aliases belong to the same endpoint as the primary key.
const aliases={
 gemini:['GOOGLE_API_KEY'],grok:['XAI_API_KEY'],kimi:['MOONSHOT_API_KEY'],qwen:['DASHSCOPE_API_KEY'],
 cloudflare:['CLOUDFLARE_API_TOKEN'],huggingface:['HF_TOKEN','HUGGINGFACEHUB_API_TOKEN'],
 vercel:['AI_GATEWAY_API_KEY','VERCEL_AI_GATEWAY_KEY'],together:['TOGETHERAI_API_KEY'],
 fireworks:['FIREWORKS_AI_API_KEY'],samba:['SAMBANOVA_API_KEY'],silicon:['SILICONFLOW_API_KEY'],
 modelscope:['MODELSCOPE_API_TOKEN'],pollinations:['POLLINATIONS_SECRET_KEY']
}
export const variableNames=id=>[id.toUpperCase()+'_API_KEY',...(aliases[id]||[])]
export function scopedEnv(input,secret,allowed,login){
  const result={XOAN_SESSION_SECRET:secret,owner:allowed,login}
  if(!allowed)return result
  for(const p of providers){
    const names=variableNames(p.id)
    const value=names.map(k=>input[k]?.trim()).find(Boolean)
    if(value)result[names[0]]=value
  }
  result.CLOUDFLARE_ACCOUNT_ID=input.CLOUDFLARE_ACCOUNT_ID?.trim()
  result.XOAN_DEFAULT_PROVIDER=input.XOAN_DEFAULT_PROVIDER?.trim().toLowerCase()
  return result
}
