// Public metadata only. Never accept a base URL, path or authorization header from the browser.
import {catalog} from './models.mjs'
/**
 * @typedef {{id:string,name:string,mark:string,color:string,base:string,models:string[],keys:string,docs:string,note:string,tier:'free'|'trial'|'plan',mode:'chat'|'messages'|'auto'|'ollama'|'responses',list:string|null}} Provider
 * @returns {Readonly<Provider>}
 */
const entry=(id,name,mark,color,base,models,keys,docs,note,options={})=>Object.freeze({
 id,name,mark,color,base:'https://'+base,models:models.split(' '),
 keys:'https://'+keys,docs:'https://'+docs,note,tier:'plan',mode:'chat',list:'/models',...options
})
// For these integrations a key only authorizes the explicitly selected free IDs.
export const pinned=id=>['sakarouter','hms','zenmux'].includes(id)
export const providers=Object.freeze([
 entry('sakarouter','SakaRouter','SR','#2450ca','sakarouter.tech/v1','sh/deepseek-v4.1-flash-1214-free','sakarouter.tech/','sakarouter.tech/','DeepSeek V4.1 Flash 1214 qua SakaRouter. Dùng khóa riêng của dịch vụ. Hạn mức phụ thuộc tài khoản.',{list:null,tier:'free'}),
 entry('fosta','Fosta','Fo','#3152c3','codex.fosta.app/v1',['gpt-6.2-sol',...catalog.map(x=>x[0]).filter(x=>x!=='gpt-6.2-sol')].join(' '),'dashboard.fosta.app/','codex.fosta.app/?lang=vi','Giữ kết nối GPT và Claude trên XOAN AI. Dùng riêng khóa do Fosta cấp.',{mode:'auto'}),
 entry('hms','100milionseek','1M','#0a8084','100milionseek.top/v1','deepseek-v4.1-flash-free','100milionseek.top/','100milionseek.top/','Dùng khóa riêng do 100milionseek cấp. Kiểm tra hạn mức tại tài khoản của bạn.',{list:null,tier:'trial'}),
 entry('zenmux','ZenMux','ZM','#7746d5','zenmux.ai/api/v1','z-ai/glm-4.7-flash-free','zenmux.ai/','zenmux.ai/docs/guide/quickstart.html','GLM 4.7 Flash qua ZenMux. Cần khóa API của ZenMux và quyền sử dụng mô hình.',{list:null,tier:'trial'}),
 entry('openrouter','OpenRouter','OR','#535eb6','openrouter.ai/api/v1','openrouter/free google/gemma-4-31b-it:free z-ai/glm-5.3:free','openrouter.ai/settings/keys','openrouter.ai/docs/guides/routing/routers/free-models-router','Chọn openrouter/free để hệ thống chọn một mô hình miễn phí. Mô hình có thể thay đổi sau mỗi lần gửi.',{tier:'free'}),
 entry('groq','Groq','Gq','#d54712','api.groq.com/openai/v1','openai/gpt-oss-20b openai/gpt-oss-120b qwen/qwen3.8-27b','console.groq.com/keys','console.groq.com/docs/rate-limits','Có gói miễn phí theo hạn mức. Thử GPT-OSS 20B cho câu hỏi ngắn.',{tier:'free'}),
 entry('gemini','Google Gemini','Ge','#1468d7','generativelanguage.googleapis.com/v1beta/openai','gemini-helium gemini-4-neon gemini-4-hydrogen gemini-3.5-flash-lite','aistudio.google.com/apikey','aistudio.google.com/docs/pricing','Helium có hạn mức miễn phí. Gemini 4 Neon yêu cầu dự án API trả phí. Kiểm tra gói của khóa trước khi gửi.',{tier:'free'}),
 entry('deepseek','DeepSeek','DS','#135cdf','api.deepseek.com','deepseek-flash deepseek-v4-pro','platform.deepseek.com/api_keys','api-docs.deepseek.com/','Flash dùng tên API deepseek-flash. Chế độ Nhanh tắt suy luận trên Flash.'),
 entry('openai','OpenAI','AI','#087963','api.openai.com/v1','gpt-6.2-sol gpt-6.3-astra gpt-6-luna','platform.openai.com/api-keys','developers.openai.com/api/docs/quickstart','Dùng khóa API của dự án OpenAI. Phí API tính riêng với gói ChatGPT.',{mode:'responses'}),
 entry('anthropic','Anthropic','Cl','#b9502f','api.anthropic.com/v1','claude-sonnet-5-6 claude-haiku-5-5 claude-opus-5-6 claude-fable-5-2','platform.claude.com/settings/keys','platform.claude.com/docs/en/build-with-claude/streaming','Dùng khóa Claude API từ Claude Console.',{mode:'messages'}),
 entry('cerebras','Cerebras','Ce','#ae450e','api.cerebras.ai/v1','qwen-3.8-27b','cloud.cerebras.ai/','inference-docs.cerebras.ai/models/overview','Có gói thử cho một số mô hình. Xem hạn mức trong Cloud Console.',{tier:'trial'}),
 entry('cohere','Cohere','Co','#146659','api.cohere.ai/compatibility/v1','command-a-plus-05-2026','dashboard.cohere.com/api-keys','docs.cohere.com/docs/compatibility-api','Khóa Trial có giới hạn và chỉ dùng để thử nghiệm.',{tier:'trial',list:null}),
 entry('cloudflare','Cloudflare Workers AI','CF','#bc4d10','api.cloudflare.com/client/v4/accounts/{account}/ai/v1','@cf/google/gemma-4-26b-a4b-it @cf/meta/llama-3.3-70b-instruct-fp8-fast @cf/aisingapore/gemma-sea-lion-v4-27b-it','dash.cloudflare.com/profile/api-tokens','developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/','Dùng Account ID và token có quyền Workers AI. Hạn mức miễn phí theo ngày, một số model yêu cầu thanh toán.',{tier:'free',list:null}),
 entry('grok','Grok','Gk','#344261','api.grok.com/v1','grok-4.7','console.grok.com/','docs.grok.com/developers/quickstart','Dùng khóa dự án API Grok.',{mode:'responses'}),
 entry('mistral','Mistral AI','Mi','#c04a13','api.mistral.ai/openai/v1','mistral-small-latest mistral-large-latest','console.mistral.ai/api-keys','docs.mistral.ai/inference/conversations/chat-completion','Dùng khóa có quyền gọi API. Gói Free của Studio không bao gồm lượt gọi API.',{list:null}),
 entry('kimi','Kimi · Moonshot','Ki','#26304a','api.moonshot.ai/v1','kimi-k3.1-pro kimi-k2.6','platform.kimi.ai/','www.kimi.com/en/help/kimi-api/api-overview','Dùng khóa quốc tế, tách biệt với tài khoản nội địa Trung Quốc.'),
 entry('qwen','Alibaba Cloud · Qwen','Qw','#6445cb','dashscope-intl.aliyuncs.com/compatible-mode/v1','qwen-plus qwen-turbo qwen-max','modelstudio.console.alibabacloud.com/','www.alibabacloud.com/help/en/model-studio/singapore-regional-access-information','Dùng khóa DashScope quốc tế, khu vực Singapore. Khóa chỉ dành cho tên miền workspace riêng có thể không dùng được.'),
 entry('zai','Z.AI · GLM','Z','#354569','api.z.ai/api/paas/v4','glm-5.3-flash glm-5.4 glm-4.7','z.ai/manage-apikey/apikey-list','docs.z.ai/api-reference/introduction','Dùng khóa API tiêu chuẩn của Z.AI. Gói Coding có địa chỉ riêng.'),
 entry('minimax','MiniMax','Mx','#a6336c','api.minimax.io/v1','MiniMax-M4 MiniMax-M3.1-Flash','platform.minimax.io/user-center/basic-information/interface-key','platform.minimax.io/docs/guides/text-generation','Dùng khóa nền tảng quốc tế.'),
 entry('perplexity','Perplexity','Pe','#087680','api.perplexity.ai/v1','openai/gpt-6.2-sol openai/gpt-6-luna','console.perplexity.ai/','docs.perplexity.ai/docs/agent-api/openai-compatibility','Trò chuyện qua Agent API. Không tự bật công cụ tìm kiếm.',{mode:'responses',list:null}),
 entry('ollama','Ollama Cloud','Ol','#273851','ollama.com/api','gpt-oss:20b gemma4:31b deepseek-v4.1-flash kimi-k3.1-pro','ollama.com/settings/keys','docs.ollama.com/cloud','Gọi Ollama Cloud bằng khóa của bạn. Không cần cài Ollama lên iPhone.',{mode:'ollama',list:'/tags'}),
 entry('huggingface','Hugging Face','HF','#995617','router.huggingface.co/v1','deepseek-ai/DeepSeek-V4.1-Flash','huggingface.co/settings/tokens','huggingface.co/docs/inference-providers/en/index','Tạo token chỉ có quyền gọi Inference Providers. Cần tín dụng khả dụng.'),
 entry('nvidia','NVIDIA NIM','NV','#44820b','integrate.api.nvidia.com/v1','nvidia/nemotron-3.5-bolt-e4b google/gemma-3-12b-it qwen/qwen4-35b-a3b','build.nvidia.com/explore/discover?modal=api-key','docs.api.nvidia.com/nim/reference/llm-apis','Chọn mô hình ngôn ngữ được hỗ trợ trên NVIDIA Build.'),
 entry('vercel','Vercel AI Gateway','Ve','#242c45','ai-gateway.vercel.sh/v1','anthropic/claude-sonnet-5 openai/gpt-6-astra','vercel.com/dashboard/ai-gateway','vercel.com/docs/ai-gateway/pricing','Tín dụng miễn phí chỉ áp dụng với model đủ điều kiện và có thể cần thẻ. Xem giá trước khi dùng.',{tier:'trial'}),
 entry('together','Together AI','To','#1768bc','api.together.ai/v1','MiniMaxAI/MiniMax-M3.1-Flash','api.together.ai/settings/api-keys','docs.together.ai/docs/openai-api-compatibility','Dùng ID đầy đủ của model Serverless hoặc deployment của bạn.'),
 entry('fireworks','Fireworks AI','Fi','#6634b7','api.fireworks.ai/inference/v1','accounts/fireworks/models/glm-5p3-flash','fireworks.ai/account/api-keys','docs.fireworks.ai/tools-sdks/openai-compatibility','ID mô hình thường bắt đầu bằng accounts/fireworks/models/.'),
 entry('samba','SambaNova','SN','#b13953','api.sambanova.ai/v1','gpt-oss-120b MiniMax-M3.1-Flash','cloud.sambanova.ai/','docs.sambanova.ai/docs/api-reference/chat-completions/create-chat-based-completion','Dùng khóa SambaCloud. Kiểm tra mục Models trước khi thử.'),
 entry('silicon','SiliconFlow','Si','#6143b0','api.siliconflow.com/v1','Qwen/Qwen3-32B','cloud.siliconflow.com/me/account/ak','docs.siliconflow.com/en/api-reference/chat-completions/chat-completions','Dùng tài khoản quốc tế SiliconFlow.'),
 entry('novita','Novita AI','No','#7050bb','api.novita.ai/openai/v1','deepseek/deepseek-v4.1-flash-1214 moonshotai/kimi-k3.1-pro','novita.ai/settings/key-management','docs.novita.ai/api-reference/model-apis-llm-create-chat-completion','Quyền truy cập và giá phụ thuộc từng mô hình.'),
 entry('pollinations','Pollinations','Po','#596e13','gen.pollinations.ai/v1','openai/gpt-5.4-nano openai/gpt-oss-20b','enter.pollinations.ai/','gen.pollinations.ai/docs/tag/text/POST/v1/chat/completions','Dùng khóa cá nhân có quyền tạo văn bản.'),
 entry('modelscope','ModelScope','MS','#285ccc','api-inference.modelscope.ai/v1','deepseek-ai/DeepSeek-V4.1-Flash-1214','www.modelscope.ai/my/myaccesstoken','www.modelscope.ai/docs/model-service/API-Inference/intro','Sử dụng access token của nền tảng quốc tế ModelScope.'),
 entry('nebius','Nebius Token Factory','Ne','#3556c4','api.tokenfactory.nebius.com/v1','deepseek-ai/DeepSeek-R1-0528','tokenfactory.nebius.com/','docs.tokenfactory.nebius.com/quickstart','Sử dụng ID của mô hình đang có trong danh mục Token Factory.'),
 entry('scaleway','Scaleway','Sc','#6432ac','api.scaleway.ai/v1','llama-3.1-8b-instruct','console.scaleway.com/','www.scaleway.com/en/docs/generative-apis/api-cli/using-chat-api/','Chỉ dùng khóa giới hạn quyền Generative APIs cho dự án cần thiết.')
])
// Free anonymous access is separate from all key-bearing integrations.
export const kilo=entry('kilo','Kilo','K','#24305d','ai-gateway.kilo.ai/api/v1',
 'kilo-auto/free liquid/lfm-3-1.7b:free prime-intellect/intellect-4:free',
 'kilo.ai/docs/gateway/authentication','kilo.ai/docs/gateway/models-and-providers',
 'Nhà cung cấp có thể lưu câu hỏi và câu trả lời để cải thiện dịch vụ. Không gửi thông tin cá nhân hay nội dung bí mật. Hạn mức miễn phí được chia sẻ theo IP.',
 {tier:'free',list:null})
const horde=entry('horde','AI Horde','H','#27649a','oai.aihorde.net/v1','koboldcpp/Qwen4-35B-A3B',
 'aihorde.net/terms/','haidra-org.github.io/AI-Horde/tutorial/first_chat_completion/',
 'Máy của tình nguyện viên xử lý câu hỏi. Chỉ gửi nội dung công khai. Có thể cần chờ khi hàng đợi đông.',{tier:'free',list:null})
const vireonix=entry('vireonix','Vireonix','V','#505dba','vireonix.ai/v1','auto',
 'vireonix.ai/docs','vireonix.ai/privacy',
 'Vireonix có thể sử dụng tin nhắn để huấn luyện. Chỉ gửi nội dung công khai.',{tier:'free',list:null})
export const freeChats=Object.freeze([kilo,horde,vireonix])
for(const p of freeChats)Object.freeze(p.models)
export const isFreeChat=id=>freeChats.some(p=>p.id===id)
for(const p of providers)if(pinned(p.id))Object.freeze(p.models)
const byId=new Map([...providers,...freeChats].map(x=>[x.id,x]))
export const getProvider=id=>byId.get(id)
export const tiers={free:'Có gói miễn phí',trial:'Có điều kiện',plan:'Theo gói'}
export const protocolsByMode={chat:'Chat Completions',messages:'Claude Messages',ollama:'Ollama Chat',responses:'Responses',auto:'Responses · Chat Completions'}
export const pathFor=mode=>({messages:'/messages',responses:'/responses',auto:'/responses',ollama:'/chat',chat:'/chat/completions'})[mode]
export function secretLike(value){
 return /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|(?:\b[A-Z0-9_]{1,80}_(?:API_KEY|SECRET|AUTH_TOKEN|PRIVATE_KEY)|password|api[_-]?key|access[_-]?token)["']?\s*[:=]\s*["']?[^\s"']{8,}|(?:hms-|sk-(?:ant-|or-)?|AIza|gsk_|hf_|nvapi-|xai-|xox[baprs]-|gh[pousr]_|github_pat_|AKIA|csk-|kilo_pat_|kilo_bot_|pplx-|vercel_ai_gateway_)[\w-]{14,}|(?:api[_-]?key|authorization|access[_-]?token)\s*[:=]\s*["']?(?:bearer\s+)?[^\s"']{12,}/i.test(value)
}
// The public catalog never receives any credentials, account IDs or prompts.
export const publicCatalogs=new Map([
 ['openrouter','/models'],['ollama','/tags'],['vercel','/models'],['huggingface','/models'],
 ['novita','/models'],['nvidia','/models'],['pollinations','/text/models']
])
