// Only fixed, zero-priced Kilo chat routes. These never receive a token.
export const models=Object.freeze({
 beam:'reflection/beam-contributor',
 lightning:'nvidia/nemotron-3.5-lightning:free',
 flint:'recursive/flint-v1.1:free',
 solar:'upstage/solar-mini-4-5-free',
 supervl:'nvidia/nemotron-3.5-super-vl:free',
 particle:'particle-ai/particle-1:free',
 auto:'kilo-auto/free'
})
export const known=Object.freeze({
 [models.beam]:'Beam 1.0',[models.lightning]:'Nemotron Lightning',
 [models.flint]:'Flint 1.1',[models.solar]:'Solar Mini 4.5',
 [models.supervl]:'Nemotron Super VL',[models.particle]:'Particle 1',[models.auto]:'Kilo Free'
})
export const isCouncilModel=id=>typeof id==='string'&&Object.hasOwn(known,id)
export function assign(text){
 const {beam,particle,flint,solar,supervl,lightning}=models
 const code=/\b(code|python|javascript|sql|api|html|css|typescript)\b|lập trình|mã nguồn|sửa lỗi/i.test(text)
 const wording=/soạn |biên tập |dịch |viết (bài|nội dung|thư|lời)|tóm tắt/i.test(text)
 if(code)return {lead:flint,analyst:beam,planner:solar,writer:particle,checker:supervl}
 if(wording)return {lead:flint,analyst:lightning,planner:beam,writer:solar,checker:supervl}
 return {lead:flint,analyst:solar,planner:lightning,writer:beam,checker:supervl}
}
