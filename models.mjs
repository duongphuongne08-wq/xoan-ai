export const catalog=[
 ['gpt-6.3-astra','GPT 6.3 Astra'],
 ['gpt-6.2-astra','GPT 6.2 Astra'],
 ['gpt-6.2-sol','GPT 6.2 Sol'],
 ['gpt-6-luna','GPT 6 Luna'],
 ['claude-sonnet-5','Claude Sonnet 5'],
 ['claude-opus-5-5','Claude Opus 5.5'],
 ['claude-fable-5-1','Claude Fable 5.1']
]
export const label=id=>catalog.find(x=>x[0]===id)?.[1] || id
export const family=id=>/claude/i.test(id)?'Claude':/gpt|^o[1-9]/i.test(id)?'GPT':'Khác'
export const validModel=id=>typeof id==='string' && /^[0-9a-zA-Z][a-zA-Z0-9_./:-]{0,99}$/.test(id)
export const demoQuery='Viết hàm cộng hai số bằng JS'
export const demoAnswer=['Bạn có thể viết như sau','','```javascript','function sum(a, b) {','  return a + b;','}','```','','Ví dụ, `sum(2, 3)` trả về **5**.'].join('\n')
