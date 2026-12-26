// Only recognize a self-contained integer calculation. No eval, imports or user code execution.
export function calculate(query){
 const match=query.trim().match(/^(?:(?:tính(?: giúp (?:tôi|mình))?|calculate|what is)\s*:?\s*)?([0-9\s()+*/×÷−-]{3,120})(?:\s*(?:=|bằng(?: bao nhiêu| mấy)?|là bao nhiêu)?\s*[?!.]?)(?:\s*(?:chỉ (?:trả lời|ghi|viết|trả về)|trả lời|answer only)\b[^0-9]{0,80})?$/iu)
 if(!match||!/[+*/×÷−-]/u.test(match[1])||/\d\s+\d/.test(match[1]))return
 const tokens=match[1].replaceAll('×','*').replaceAll('÷','/').replaceAll('−','-').match(/[0-9]+|[()+*/-]/g)
 if(!tokens||tokens.length>55)return
 let i=0
 function safe(n){if(!Number.isSafeInteger(n))throw Error();return n}
 function base(){
  const token=tokens[i++]
  if(token==='-')return -base()
  if(token==='('){const n=sum();if(tokens[i++]!==')')throw Error();return n}
  if(!/^\d+$/.test(token))throw Error()
  return safe(Number(token))
 }
 function product(){
   let n=base()
   while(tokens[i]==='*'||tokens[i]==='/'){
     const op=tokens[i++],r=base()
     n=safe(op==='*'?n*r:n/r)
   }
   return n
 }
 function sum(){
   let n=product()
   while(tokens[i]==='+'||tokens[i]==='-'){
     const op=tokens[i++],r=product()
     n=safe(op==='+'?n+r:n-r)
   }
   return n
 }
 try{const n=sum();if(i===tokens.length)return n}catch{}
}
export function evidence(query,answer=''){
 const proof=[],fixes=[]
 const n=calculate(query)
 if(n!==undefined){
  proof.push('Máy tính kiểm tra độc lập được kết quả '+n+'.')
  const raw=answer.replace(/[\x60*_]/g,'').trim()
  const result=raw.match(/(?:^|=|kết quả (?:là|bằng))\s*(-?\d+)\s*[.!]?$/iu)
  if(result&&Number(result[1])!==n)fixes.push('Đối chiếu phép tính. Kết quả đúng là '+n+'.')
 }
 if(answer&&answer.length<=32000){
  const fenced=answer.match(/^\s*\x60{3}json\s*\n([\s\S]*?)\n\x60{3}\s*$/i)
  const jsonOnly=/\bjson\b/i.test(query)&&/chỉ|duy nhất|only|hợp lệ/i.test(query)
  if(fenced||jsonOnly&&/^\s*[\[{]/.test(answer)){
    try{
      JSON.parse(fenced?fenced[1]:answer)
      proof.push('JSON đã qua kiểm tra cú pháp.')
    }catch{
      proof.push('Bộ đọc JSON báo sai cú pháp.')
      fixes.push('Sửa cú pháp JSON để có thể đọc bằng JSON.parse.')
    }
  }
 }
 return {proof,fixes}
}
