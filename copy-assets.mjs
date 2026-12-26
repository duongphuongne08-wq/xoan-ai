import { copyFileSync } from 'node:fs'
for (const file of ['orb.svg', 'wave.svg', 'Manrope-LICENSE.txt']) {
  copyFileSync(file, 'dist/' + file)
}

const verifyCommit=process.env.XOAN_CHECK_SAKA_COMMIT
if(verifyCommit&&verifyCommit===process.env.RENDER_GIT_COMMIT){
  const {checkSaka,checkTeam}=await import('./verify-saka.mjs')
  const status=await checkSaka(process.env)
  console.log('SakaRouter integration check · '+status)
  if(status.startsWith('verified'))console.log('SakaRouter 5 agents · '+await checkTeam(process.env))
}
