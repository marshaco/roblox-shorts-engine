// Fidelity sheet: stills of every line with the line's text printed under each, so picture and script can be checked
// side by side. Pages of 12 in qa/fidelity_<n>.jpg.
// usage (from the engine template dir): node ../../../tools/fidelity_sheet.mjs [--per 2] [--beats 0-14]
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d }
const per = Number(arg('--per', 2)), [b0, b1] = (arg('--beats', '0-999')).split('-').map(Number)
const FF = fs.existsSync('node_modules/ffmpeg-static/ffmpeg.exe') ? 'node_modules/ffmpeg-static/ffmpeg.exe' : 'ffmpeg'
const lines = JSON.parse(fs.readFileSync('voice/timing.json', 'utf8')).lines
const shots = lines.flatMap((l, i) => (i < b0 || i > (b1 ?? b0) ? [] : Array.from({ length: per }, (_, k) => {
  const t = +(l.start + (l.end - l.start) * (per === 1 ? 0.6 : 0.2 + (0.6 * k) / (per - 1))).toFixed(2)
  return { t, name: `t${t.toFixed(2).padStart(6, '0')}`, text: `b${i}  ${l.text}` }
})))
const dir = 'qa/fid'; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true })
for (let i = 0; i < shots.length; i += 20) {
  const batch = shots.slice(i, i + 20)
  const r = spawnSync(process.execPath, ['render.mjs', 'stills', batch.map((s) => s.t).join(',')], { encoding: 'utf8', maxBuffer: 1 << 26 })
  for (const l of (r.stdout + r.stderr).split('\n')) if (/ISSUE|DARK|Error|FAIL/.test(l)) console.log(l)
  for (const s of batch) fs.copyFileSync(path.join('stills', `${s.name}.jpg`), path.join(dir, `${s.name}.jpg`))
}
const wrap = (s, n = 38) => { const out = []; let cur = ''; for (const w of s.split(' ')) { if ((cur + ' ' + w).trim().length > n) { out.push(cur.trim()); cur = w } else cur += ' ' + w } out.push(cur.trim()); return out.join('\n') }
for (const s of shots) {
  fs.writeFileSync(path.join(dir, `${s.name}.txt`), `${s.t.toFixed(2)} s  ${wrap(s.text)}`)
  spawnSync(FF, ['-v', 'error', '-y', '-i', path.join(dir, `${s.name}.jpg`), '-vf',
    `scale=360:-1,pad=360:ih+96:0:0:0x111111,drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':textfile='${dir}/${s.name}.txt':fontcolor=white:fontsize=17:x=8:y=h-90:line_spacing=3`,
    path.join(dir, `L_${s.name}.jpg`)])
}
fs.readdirSync('qa').filter((f) => /^fidelity_\d+\.jpg$/.test(f)).forEach((f) => fs.rmSync(path.join('qa', f)))
for (let p = 0; p * 12 < shots.length; p++) {
  const page = shots.slice(p * 12, p * 12 + 12), list = path.join(dir, 'list.txt')
  fs.writeFileSync(list, page.map((s) => `file 'L_${s.name}.jpg'`).join('\n'))
  spawnSync(FF, ['-v', 'error', '-y', '-r', '1', '-f', 'concat', '-safe', '0', '-i', list, '-vf', 'tile=6x2:padding=6:color=black', '-frames:v', '1', `qa/fidelity_${p}.jpg`])
  console.log(`qa/fidelity_${p}.jpg`)
}
