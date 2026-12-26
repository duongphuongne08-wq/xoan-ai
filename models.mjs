export const catalog=[
 ['gpt-6.3-astra','GPT 6.3 Astra'],
 ['gpt-6.2-astra','GPT 6.2 Astra'],
 ['gpt-6.2-sol','GPT 6.2 Sol'],
 ['gpt-6-luna','GPT 6 Luna'],
 ['claude-sonnet-5','Claude Sonnet 5'],
 ['claude-opus-5-5','Claude Opus 5.5'],
 ['claude-fable-5-1','Claude Fable 5.1']
]
const names=new Map([...catalog,
 ['liquid/lfm-3-1.7b:free','LFM 3 · 1.7B'],
 ['@cf/google/gemma-4-26b-a4b-it','Gemma 4 · 26B'],
 ['@cf/meta/llama-3.3-70b-instruct-fp8-fast','Llama 3.3 · 70B'],
 ['@cf/aisingapore/gemma-sea-lion-v4-27b-it','Gemma SEA-LION · 27B'],
 ['sh/deepseek-v4.1-flash-1214-free','DeepSeek V4.1 Flash'],['deepseek-v4.1-flash-free','DeepSeek V4.1 Flash'],
 ['z-ai/glm-4.7-flash-free','GLM 4.7 Flash'],
 ['koboldcpp/Qwen4-35B-A3B','Qwen 4 · AI Horde'],
 ['kilo-auto/free','Kilo Free'],['prime-intellect/intellect-4:free','INTELLECT 4'],
 ['openrouter/free','OpenRouter Free'],['gemini-helium','Gemini Helium'],['gemini-4-neon','Gemini 4 Neon'],
 ['gemini-4-hydrogen','Gemini 4 Hydrogen'],['gemini-3.5-flash-lite','Gemini 3.5 Flash-Lite'],
 ['deepseek-flash','DeepSeek Flash'],['deepseek-v4-pro','DeepSeek V4 Pro'],
 ['openai/gpt-oss-20b','GPT-OSS 20B'],['openai/gpt-oss-120b','GPT-OSS 120B'],
 ['claude-sonnet-5-6','Claude Sonnet 5.6'],['claude-opus-5-6','Claude Opus 5.6'],['claude-fable-5-2','Claude Fable 5.2'],['claude-haiku-5-5','Claude Haiku 5.5'],
 ['grok-4.7','Grok 4.7'],['mistral-small-latest','Mistral Small'],['mistral-large-latest','Mistral Large'],
 ['google/gemma-4-31b-it:free','Gemma 4 31B'],['z-ai/glm-5.3:free','GLM 5.3']
])
export const label=id=>names.get(id) || id
export const family=id=>/claude/i.test(id)?'Claude':/gpt|^o[1-9]/i.test(id)?'GPT':/gemini|gemma/i.test(id)?'Google':/deepseek/i.test(id)?'DeepSeek':'Khác'
export const validModel=id=>typeof id==='string' && /^[0-9a-zA-Z@~][a-zA-Z0-9_.\/:@~-]{0,179}$/.test(id)&&!id.includes('..')&&!id.includes('//')
export const freeRoute=id=>id==='openrouter/free'||id.endsWith(':free')
export const demoQuery='Viết hàm cộng hai số bằng JS'
export const demoAnswer=['Bạn có thể viết như sau','','```javascript','function sum(a, b) {','  return a + b;','}','```','','Ví dụ, `sum(2, 3)` trả về **5**.'].join('\n')
