// Runs every regression scene through the validator and checks the result against its story.json "expect":
// [] = must be clean (no errors), ["pop-in", ...] = broken on purpose, must be rejected with at least these error types.
//   node tests/regress/run.mjs            (all)      node tests/regress/run.mjs handover broken-car   (some)
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
const HERE = path.dirname(new URL(import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, '$1'), ROOT = path.resolve(HERE, '../..')
const only = process.argv.slice(2)
const dirs = fs.readdirSync(HERE).filter((d) => fs.existsSync(path.join(HERE, d, 'story.json')) && (!only.length || only.includes(d)))
let fail = 0; const rows = []
for (const d of dirs) {
  const story = JSON.parse(fs.readFileSync(path.join(HERE, d, 'story.json'), 'utf8')), expect = story.expect ?? []
  const t0 = Date.now(), r = spawnSync(process.execPath, ['render.mjs', 'validate', '--story', `tests/regress/${d}`], { cwd: ROOT, encoding: 'utf8' })
  const f = path.join(HERE, d, 'out', 'validate.json')
  if (r.status !== 0 && !fs.existsSync(f)) { rows.push([d, 'CRASH', (r.stderr || r.stdout).split('\n').slice(-4).join(' ')]); fail++; continue }
  const rep = JSON.parse(fs.readFileSync(f, 'utf8')), errs = [...rep.static, ...rep.findings].filter((x) => x.sev === 'error'), types = [...new Set(errs.map((x) => x.type))]
  const warns = [...rep.static, ...rep.findings].filter((x) => x.sev === 'warn').length
  let ok, why
  if (!expect.length) { ok = errs.length === 0; why = ok ? `clean (${warns} warnings)` : `expected clean, got ${errs.length} errors: ${types.join(', ')}` }
  else { const miss = expect.filter((e) => !types.includes(e)); ok = miss.length === 0; why = ok ? `rejected as expected: ${types.join(', ')}` : `NOT caught: ${miss.join(', ')} (got ${types.join(', ') || 'nothing'})` }
  // clean scenes must also be deterministic: the same state in any frame order and after a fresh load (resume)
  if (ok && !expect.length && !process.argv.includes('--fast')) {
    spawnSync(process.execPath, ['render.mjs', 'determinism', '--story', `tests/regress/${d}`], { cwd: ROOT, encoding: 'utf8' })
    const dj = JSON.parse(fs.readFileSync(path.join(HERE, d, 'out', 'determinism.json'), 'utf8')), bad = dj.shuffled + dj.backward + dj.resumed
    if (bad) { ok = false; why += `; NOT deterministic (shuffled ${dj.shuffled}, backward ${dj.backward}, resumed ${dj.resumed} frames differ)` } else why += '; deterministic'
  }
  if (!ok) fail++
  rows.push([d, ok ? 'pass' : 'FAIL', `${why}  [${rep.frames} frames, ${((Date.now() - t0) / 1000).toFixed(0)} s]`])
}
for (const [d, s, w] of rows) console.log(`${s.padEnd(5)} ${d.padEnd(18)} ${w}`)
console.log(fail ? `\n${fail} of ${rows.length} failed` : `\nall ${rows.length} passed`)
process.exit(fail ? 1 : 0)
