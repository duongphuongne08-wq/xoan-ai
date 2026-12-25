import { copyFileSync } from 'node:fs'
for (const file of ['orb.svg', 'wave.svg', 'Manrope-LICENSE.txt']) {
  copyFileSync(file, 'dist/' + file)
}
