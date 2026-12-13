// Export an owned MeshPart from Studio to <outdir>/<name>.obj + .mtl + .png (+ .json metadata).
//   node tools/itt/export_meshpart.mjs <Workspace.Path.To.Part> <outdir> <name>
// Uses tools/itt/luau/export_meshpart.luau (EditableMesh/EditableImage; no GUI export, no freeze risk).
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdirSync, unlinkSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { join } from 'node:path'

const [path, outdir, name] = process.argv.slice(2)
if (!name) throw new Error('usage: export_meshpart.mjs <path> <outdir> <name>')
mkdirSync(outdir, { recursive: true })
const tmp = join(outdir, `.${name}.page`)
let text = '', pages = 1
for (let page = 0; page < pages; page++) {
  execFileSync('node', ['tools/itt/studio.mjs', 'luau', 'tools/itt/luau/export_meshpart.luau', tmp,
    '--arg', `path=${path}`, '--arg', `page=${page}`, '--timeout', '240'], { stdio: ['ignore', 'ignore', 'inherit'] })
  const raw = readFileSync(tmp, 'utf8')
  const nl = raw.indexOf('\n')
  if (!/^\d+$/.test(raw.slice(0, nl))) throw new Error(`Studio error: ${raw.slice(0, 500)}`)
  pages = Number(raw.slice(0, nl))
  text += raw.slice(nl + 1)
  process.stdout.write(`\rpage ${page + 1}/${pages}`)
}
unlinkSync(tmp)
process.stdout.write('\n')

const texAt = text.indexOf('#TEX ')
const objPart = texAt >= 0 ? text.slice(0, texAt) : text
const metaLine = objPart.slice(0, objPart.indexOf('\n'))
const meta = JSON.parse(metaLine.slice(6))
let obj = objPart.slice(metaLine.length + 1)
if (texAt >= 0) {
  const rest = text.slice(texAt)
  const nl = rest.indexOf('\n')
  const [, w, h] = rest.slice(0, nl).split(' ').map(Number)
  const rgba = Buffer.from(rest.slice(nl + 1), 'base64')
  if (rgba.length !== w * h * 4) throw new Error(`texture size mismatch ${rgba.length} vs ${w * h * 4}`)
  writeFileSync(join(outdir, `${name}.png`), png(w, h, rgba))
  writeFileSync(join(outdir, `${name}.mtl`), `newmtl ${name}\nKd 1 1 1\nmap_Kd ${name}.png\n`)
  obj = `mtllib ${name}.mtl\nusemtl ${name}\n` + obj
  meta.texture = `${name}.png`; meta.textureSize = [w, h]
}
writeFileSync(join(outdir, `${name}.obj`), `# exported from Roblox Studio (${meta.meshId}), Roblox Y-up mesh space\n` + obj)
meta.exported = new Date().toISOString()
writeFileSync(join(outdir, `${name}.json`), JSON.stringify(meta, null, 2))
console.log(`${name}: ${(obj.match(/\nv /g) || []).length} verts, ${(obj.match(/\nf /g) || []).length} faces, tex ${meta.textureSize || 'none'}`)

function png(w, h, rgba) {
  const crcTable = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c })
  const crc = b => { let c = -1; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0 }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
    const td = Buffer.concat([Buffer.from(type), data])
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td))
    return Buffer.concat([len, td, c])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6
  const raw = Buffer.alloc((w * 4 + 1) * h)
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4) }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))])
}
