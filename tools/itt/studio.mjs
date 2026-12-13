// Minimal Roblox Studio MCP client: runs a Luau file (or any tool) and writes the text result to disk.
// Adapted from episodes/007-work-for-xqc/revision/studio-probe.mjs.
//
//   node tools/itt/studio.mjs luau <file.luau> <out.json> [--arg key=value ...] [--timeout 120]
//   node tools/itt/studio.mjs call <tool> <args.json> <out.json> [--timeout 600]
//
// In a Luau file, `{{key}}` is replaced by the matching --arg value before it runs.
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createInterface } from 'node:readline'

const argv = process.argv.slice(2)
const opt = (name, def) => {
  const i = argv.indexOf(name)
  if (i < 0) return def
  const v = argv[i + 1]
  argv.splice(i, 2)
  return v
}
const timeout = Number(opt('--timeout', '120')) * 1000
const subs = {}
for (let i = argv.indexOf('--arg'); i >= 0; i = argv.indexOf('--arg')) {
  const [k, ...v] = argv[i + 1].split('=')
  subs[k] = v.join('=')
  argv.splice(i, 2)
}
const [mode, a, b, c] = argv

const roblox = join(process.env.LOCALAPPDATA, 'Roblox')
if (!existsSync(join(roblox, 'mcp.bat'))) throw new Error(`Studio MCP launcher missing from ${roblox}`)
const server = spawn('cmd.exe', ['/d', '/c', join(roblox, 'mcp.bat')], { cwd: roblox, windowsHide: true })
const lines = createInterface({ input: server.stdout })
const pending = new Map()
let count = 0
function request(method, params = {}, ms = 20000) {
  const id = ++count
  const p = new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`Studio did not answer ${method} within ${ms / 1000}s`)) }, ms)
    pending.set(id, { resolve, reject, timer })
  })
  server.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`)
  return p
}
lines.on('line', line => {
  let m
  try { m = JSON.parse(line) } catch { return }
  const e = pending.get(m.id)
  if (!e) return
  clearTimeout(e.timer)
  pending.delete(m.id)
  m.error ? e.reject(new Error(m.error.message)) : e.resolve(m.result)
})
server.stderr.on('data', d => process.stderr.write(d))

const text = r => (r.content || []).filter(x => x.type === 'text').map(x => x.text).join('\n')
let code = 0
try {
  await request('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'itt-studio', version: '1.0.0' } })
  server.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n')
  const studios = JSON.parse(text(await request('tools/call', { name: 'list_roblox_studios', arguments: {} })))
  const studio_id = (studios.studios || [])[0]?.id
  if (!studio_id) throw new Error('No Studio instance connected')
  let name, args, out
  if (mode === 'luau') {
    let src = readFileSync(a, 'utf8')
    for (const [k, v] of Object.entries(subs)) src = src.replaceAll(`{{${k}}}`, v)
    name = 'execute_luau'; args = { code: src, datamodel_type: 'Edit' }; out = b
  } else if (mode === 'call') {
    name = a; args = JSON.parse(readFileSync(b, 'utf8')); out = c
  } else throw new Error('mode must be luau or call')
  args.studio_id = studio_id
  const r = await request('tools/call', { name, arguments: args }, timeout)
  const t = text(r)
  if (r.isError) { console.error(t.slice(0, 2000)); code = 1 }
  if (out) { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, t) }
  console.log(`${name}: ${t.length} chars${out ? ` -> ${out}` : ''}`)
  if (!out) console.log(t.slice(0, 4000))
} catch (e) {
  console.error(e.message); code = 1
} finally {
  lines.close(); server.stdin.end(); server.kill()
  process.exit(code)
}
