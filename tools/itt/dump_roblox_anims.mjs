// Dump every animation listed in assets/animations/roblox_source/sources.json to <group>.json via Studio.
// Small batches (≤8 ids per execute_luau call). Skips groups whose file already exists (resumable).
import { readFileSync, existsSync, writeFileSync, unlinkSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const dir = 'assets/animations/roblox_source'
const src = JSON.parse(readFileSync(`${dir}/sources.json`, 'utf8'))
const groups = { default_r15: src.default_r15, default_r6: src.default_r6 }
for (const [k, v] of Object.entries(src.packs_r15)) groups[`pack_${k}`] = v
for (const [g, ids] of Object.entries(groups)) {
  const file = `${dir}/${g}.json`
  if (existsSync(file)) { console.log(`skip ${g}`); continue }
  const names = Object.keys(ids)
  const merged = {}
  for (let i = 0; i < names.length; i += 8) {
    const batch = [...new Set(names.slice(i, i + 8).map(n => ids[n]))]
    const tmp = `${dir}/.tmp.json`
    let text = '', pages = 1
    for (let page = 0; page < pages; page++) {
      execFileSync('node', ['tools/itt/studio.mjs', 'luau', 'tools/itt/luau/dump_anim.luau', tmp, '--arg', `ids=${batch.join(',')}`, '--arg', `page=${page}`, '--timeout', '180'], { stdio: 'ignore' })
      const raw = readFileSync(tmp, 'utf8')
      const nl = raw.indexOf('\n')
      pages = Number(raw.slice(0, nl))
      text += raw.slice(nl + 1)
    }
    unlinkSync(tmp)
    const data = JSON.parse(text)
    for (const n of names.slice(i, i + 8)) merged[n] = { id: ids[n], ...data[String(ids[n])] }
  }
  writeFileSync(file, JSON.stringify(merged))
  const bad = Object.entries(merged).filter(([, v]) => v.error || !v.keyframes?.length).map(([n, v]) => `${n}:${v.error || 'empty'}`)
  console.log(`${g}: ${names.length} clips${bad.length ? ' PROBLEMS ' + bad.join(' ') : ''}`)
}
