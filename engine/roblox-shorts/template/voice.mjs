// Voice pipeline (Phase F):
// Supports user-generated segmented voiceovers with emotion & delivery directions (`segments` + `import`),
// as well as batched API synthesis (`make`) and energy-onset / ElevenLabs forced alignment (`align.mjs`).
//
// Commands (run inside project folder):
//   node voice.mjs segments [--tags fish|plain]   export script in expressive emotion segments for manual generation
//   node voice.mjs import [folder] [--wait]       import, split, align, and stitch user-generated segment audio
//   node voice.mjs check | voices | sample | make | chunks
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { ffmpeg, ffmpegPath } from './lib/ffmpeg.mjs'
import { energyAlignWords } from './audio/align.mjs'

const ENGINE = path.dirname(fileURLToPath(import.meta.url))
const PROJECT = process.cwd()
const DEFAULT_VOICE = { fish: process.env.FISH_VOICE_ID, elevenlabs: process.env.ELEVENLABS_VOICE_ID, free: 'en-US-AnaNeural' }
const FREE_VOICES = [
  ['en-US-AnaNeural', 'Ana: a kid, US (the default)'], ['en-US-ChristopherNeural', 'Christopher: man, US, calm'], ['en-US-GuyNeural', 'Guy: man, US'],
  ['en-US-JennyNeural', 'Jenny: woman, US'], ['en-US-AriaNeural', 'Aria: woman, US, lively'], ['en-GB-RyanNeural', 'Ryan: man, UK'],
  ['en-GB-MaisieNeural', 'Maisie: a kid, UK'], ['en-AU-WilliamNeural', 'William: man, Australia'],
]
const PAUSE_MAP = { tight: 0.04, breath: 0.12, beat: 0.28, twist: 0.44 }
const resolvePause = (v, fallback) => typeof v === 'string' && v in PAUSE_MAP ? PAUSE_MAP[v] : Number(v ?? fallback)

function die(msg) { console.error(msg); process.exit(1) }
function loadEnv() {
  for (const f of [path.join(PROJECT, '.env'), path.join(ENGINE, '.env'), path.join(os.homedir(), '.env'), path.join(os.homedir(), '.config', 'roblox-shorts', '.env')]) {
    if (!fs.existsSync(f)) continue
    for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/)
      const v = m && m[2].trim().replace(/^["']|["']$/g, ''); if (m && v && !process.env[m[1]]) process.env[m[1]] = v
    }
  }
}
const keyOf = (p) => (p === 'fish' ? process.env.FISH_AUDIO_API_KEY || process.env.FISH_API_KEY : p === 'elevenlabs' ? process.env.ELEVENLABS_API_KEY : 'free')
function needKey(p) {
  const k = keyOf(p)
  if (!k) die(`NO_KEY: no ${p === 'fish' ? 'FISH_AUDIO_API_KEY' : 'ELEVENLABS_API_KEY'} found in .env.`)
  return k
}
async function http(method, url, headers, body, raw = false) {
  let r
  try { r = await fetch(url, { method, headers: { 'User-Agent': 'roblox-shorts/2.0', ...headers }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(180000) }) }
  catch (e) { die(`NETWORK: could not reach ${new URL(url).host}: ${e.message}`) }
  if (!r.ok) {
    const detail = (await r.text()).slice(0, 400)
    if (r.status === 401 || r.status === 403) die(`AUTH_FAILED (${r.status}): ${detail}`)
    if (r.status === 402 || /quota|credit|balance/i.test(detail)) die(`OUT_OF_CREDITS (${r.status}): ${detail}`)
    die(`HTTP ${r.status} from ${url.split('?')[0]}: ${detail}`)
  }
  return raw ? Buffer.from(await r.arrayBuffer()) : r.json()
}

async function fishTts(text, voice) {
  const audio = await http('POST', 'https://api.fish.audio/v1/tts', { Authorization: `Bearer ${needKey('fish')}`, 'Content-Type': 'application/json', model: process.env.FISH_MODEL || 's2.1-pro' }, { text, format: 'mp3', reference_id: voice }, true)
  return { audio, words: null }
}
async function elevenTts(text, voice, speed, extra = {}) {
  const body = { text, model_id: process.env.ELEVENLABS_MODEL || 'eleven_multilingual_v2', ...extra }
  const vs = {}
  if (speed !== 1) vs.speed = Math.max(0.7, Math.min(1.2, speed))
  if (extra.emotion) {
    if (/shout|excited|angry|panic/i.test(extra.emotion)) { vs.stability = 0.35; vs.style = 0.65 }
    else if (/whisper|sad|quiet|cry/i.test(extra.emotion)) { vs.stability = 0.65; vs.style = 0.35 }
    delete body.emotion
  }
  Object.assign(vs, extra.settings ?? {}); delete body.settings
  if (Object.keys(vs).length) body.voice_settings = vs
  const d = await http('POST', `https://api.elevenlabs.io/v1/text-to-speech/${voice}/with-timestamps?output_format=mp3_44100_128`, { 'xi-api-key': needKey('elevenlabs'), 'Content-Type': 'application/json' }, body)
  const al = d.alignment || d.normalized_alignment || {}
  const words = []; let cur = '', ws = null, we = null
  ;(al.characters || []).forEach((c, i) => {
    if (/\s/.test(c)) { if (cur) words.push([cur, ws, we]); cur = ''; ws = null; return }
    if (ws === null) ws = al.character_start_times_seconds[i]
    cur += c; we = al.character_end_times_seconds[i]
  })
  if (cur) words.push([cur, ws, we])
  return { audio: Buffer.from(d.audio_base64, 'base64'), words }
}
async function freeTts(text, voice, speed = 1) {
  let mod
  try { mod = await import('msedge-tts') } catch { die('NOT_SET_UP: run node setup.mjs') }
  const tts = new mod.MsEdgeTTS()
  try {
    await tts.setMetadata(voice, mod.OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3, { wordBoundaryEnabled: true })
    const rate = speed !== 1 ? { rate: `${speed > 1 ? '+' : '-'}${Math.round(Math.abs(speed - 1) * 100)}%` } : undefined
    const { audioStream, metadataStream } = await tts.toStream(text, rate)
    const chunks = [], meta = []
    metadataStream?.on('data', (d) => meta.push(d.toString()))
    await new Promise((res, rej) => { audioStream.on('data', (c) => chunks.push(c)); audioStream.on('end', res); audioStream.on('close', res); audioStream.on('error', rej) })
    const bounds = []
    for (const m of meta) { try { for (const x of JSON.parse(m).Metadata || []) if (x.Type === 'WordBoundary') bounds.push([x.Data.text.Text, x.Data.Offset / 1e7, (x.Data.Offset + x.Data.Duration) / 1e7]) } catch {} }
    return { audio: Buffer.concat(chunks), words: alignTokens(text, bounds) }
  } catch (e) { die(`NETWORK: free voice failed (${e.message})`) } finally { try { tts.close() } catch {} }
}
function alignTokens(text, bounds) {
  const toks = text.split(/\s+/).filter(Boolean), bare = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
  const out = []; let j = 0
  for (const tok of toks) {
    const want = bare(tok)
    if (!want) { if (out.length) out[out.length - 1][0] += ' ' + tok; continue }
    let got = '', s = null, e = null
    while (j < bounds.length && got.length < want.length) { got += bare(bounds[j][0]); s ??= bounds[j][1]; e = bounds[j][2]; j++ }
    if (s === null) return null
    out.push([tok, s, e])
  }
  return out.length ? out : null
}
const TTS = { fish: fishTts, elevenlabs: elevenTts, free: freeTts }

const clean = (t) => t.replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim()
function wavSeconds(file) { const buf = fs.readFileSync(file), at = buf.indexOf('data', 12, 'latin1'); return (buf.length - (at + 8)) / (44100 * 2) }
// Gentle -45dB trim preserves natural breath tails without hard word chopping
const TRIM = 'silenceremove=start_periods=1:start_duration=0:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_duration=0:start_threshold=-45dB,areverse'
// tape > 1: speed up like a tape played faster, so the pitch rises with the speed (the sped-up narrator these videos use).
// (asetrate is a no-op in some ffmpeg builds, so the samples are re-read at the faster rate instead: exactly a tape.)
async function tapeFile(src, dst, k, codec = ['-c:a', 'pcm_s16le']) {
  const raw = dst + '.raw'
  await ffmpeg('-i', src, '-f', 's16le', '-ac', '1', '-ar', '44100', raw)
  await ffmpeg('-f', 's16le', '-ar', String(Math.round(44100 * k)), '-ac', '1', '-i', raw, '-ar', '44100', ...codec, dst)
  fs.rmSync(raw, { force: true })
}
async function toWav(src, dst, speed, cut, tape = 1) {
  const af = [cut ? null : TRIM, speed !== 1 ? `atempo=${speed}` : null, 'afade=t=in:d=0.012'].filter(Boolean).join(',')
  const first = tape !== 1 ? dst + '.pre.wav' : dst
  await ffmpeg('-i', src, ...(cut ? ['-ss', cut[0].toFixed(3), '-to', cut[1].toFixed(3)] : []), ...(af ? ['-af', af] : []), '-ar', '44100', '-ac', '1', '-c:a', 'pcm_s16le', first)
  if (tape !== 1) { await tapeFile(first, dst, tape); fs.rmSync(first, { force: true }) }
}
async function silence(cache, sec) {
  const f = path.join(cache, `silence_${sec.toFixed(3)}.wav`)
  if (!fs.existsSync(f)) await ffmpeg('-f', 'lavfi', '-t', sec.toFixed(3), '-i', 'anullsrc=r=44100:cl=mono', '-c:a', 'pcm_s16le', f)
  return f
}
const args = process.argv.slice(3)
const opt = (name, dflt) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : dflt }
function readStory() {
  const f = path.join(PROJECT, 'story.json')
  if (!fs.existsSync(f)) die('NO_STORY: story.json missing in current folder.')
  return JSON.parse(fs.readFileSync(f, 'utf8'))
}
function pickProvider(story) {
  const p = opt('--provider') || story?.voice?.provider || (keyOf('fish') ? 'fish' : keyOf('elevenlabs') ? 'elevenlabs' : 'free')
  if (!TTS[p]) die(`Unknown provider "${p}".`)
  return p
}

async function mouthData(vdir, fps = 30) {
  const SR = 16000, r = spawnSync(await ffmpegPath(), ['-v', 'error', '-i', path.join(vdir, 'voice.mp3'), '-f', 'f32le', '-ac', '1', '-ar', String(SR), '-'], { maxBuffer: 1 << 30 })
  if (r.status !== 0) return
  const x = new Float32Array(r.stdout.buffer, r.stdout.byteOffset, Math.floor(r.stdout.length / 4))
  const biquad = (x0, type, f) => {
    const w = (2 * Math.PI * f) / SR, al = Math.sin(w) / (2 * 0.707), c = Math.cos(w), a0 = 1 + al
    const b = type === 'lp' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : [(1 + c) / 2, -(1 + c), (1 + c) / 2], a1 = -2 * c, a2 = 1 - al
    const y = new Float32Array(x0.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0
    for (let i = 0; i < x0.length; i++) { const v = x0[i], o = (b[0] * v + b[1] * x1 + b[2] * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = v; y2 = y1; y1 = o; y[i] = o }
    return y
  }
  const low = biquad(biquad(x, 'hp', 200), 'lp', 900), high = biquad(biquad(x, 'hp', 2200), 'lp', 5500)
  const hop = SR / fps, n = Math.ceil(x.length / hop), rms = [], lo = [], hi = []
  for (let f = 0; f < n; f++) {
    let a = 0, b = 0, c = 0; const s = Math.floor(f * hop), e = Math.min(x.length, Math.floor(s + hop * 1.5))
    for (let i = s; i < e; i++) { a += x[i] * x[i]; b += low[i] * low[i]; c += high[i] * high[i] }
    const m = Math.max(1, e - s); rms.push(Math.sqrt(a / m)); lo.push(Math.sqrt(b / m)); hi.push(Math.sqrt(c / m))
  }
  const sorted = [...rms].sort((p, q) => p - q), top = sorted[Math.floor(sorted.length * 0.97)] || 1, floor = sorted[Math.floor(sorted.length * 0.3)] * 1.5
  const frames = [], r2 = (v) => Math.round(Math.min(1, Math.max(0, v)) * 100) / 100; let jaw = 0
  for (let f = 0; f < n; f++) {
    const v = Math.max(0, (rms[f] - floor) / Math.max(1e-6, top - floor)), target = Math.min(1, v ** 0.8)
    jaw += (target - jaw) * (target > jaw ? 0.7 : 0.45)
    const bright = hi[f] / Math.max(1e-6, lo[f] + hi[f]), round = jaw * Math.max(0, 0.5 - bright) * 1.4
    frames.push(jaw > 0.06 ? [r2(jaw * 0.88 + jaw * (1 - bright) * 0.45 + round * 0.3 + Math.min(1, v) * 0.55), r2(Math.min(1, bright * 1.6) * jaw), r2(round)] : [0, 0, 0])
  }
  fs.writeFileSync(path.join(vdir, 'mouth.json'), JSON.stringify({ fps, frames }))
}

async function alignWords(file, text) {
  const key = keyOf('elevenlabs'); if (!key) return null
  const form = new FormData(); form.append('file', new Blob([fs.readFileSync(file)]), path.basename(file)); form.append('text', text)
  const r = await fetch('https://api.elevenlabs.io/v1/forced-alignment', { method: 'POST', headers: { 'xi-api-key': key }, body: form })
  if (!r.ok) return null
  const d = await r.json()
  return (d.words || []).filter((w) => w.text.trim()).map((w) => [w.text.trim(), w.start, w.end])
}

// ---------- User-Generated Expressive Segments (Primary Manual Workflow) ----------
const CHUNK_MAX = 460
function buildSegmentPlan(story) {
  const out = []
  let cur = null
  for (const [i, beat] of story.beats.entries()) {
    const line = clean(beat.line)
    const segKey = beat.segment ?? `${beat.speaker ?? 'narrator'}|${beat.emotion ?? 'default'}`
    const sep = ' [long pause]\n'
    const fitsLen = cur && (cur.rawText + sep + line).length <= CHUNK_MAX
    const sameGroup = cur && cur.key === segKey && beat.newSegment !== true
    if (!cur || !fitsLen || !sameGroup) {
      cur = { key: segKey, speaker: beat.speaker ?? 'Narrator', emotion: beat.emotion ?? 'engaging storytime', delivery: beat.delivery ?? '', beats: [], lines: [], rawText: '' }
      out.push(cur)
    }
    cur.beats.push(i)
    cur.lines.push({ index: i, text: line, emotion: beat.emotion, delivery: beat.delivery, pause: beat.pause })
    cur.rawText = cur.rawText ? cur.rawText + sep + line : line
  }
  return out
}

async function segments() {
  const story = readStory(), plan = buildSegmentPlan(story)
  const tags = opt('--tags', 'fish')
  const dir = path.join(PROJECT, 'voice', 'segments')
  const pasteDir = path.join(PROJECT, 'voice', 'paste')
  fs.mkdirSync(dir, { recursive: true }); fs.mkdirSync(pasteDir, { recursive: true })
  fs.mkdirSync(path.join(dir, 'audio'), { recursive: true })

  let md = `# Voice Script Segments — ${story.title ?? 'Untitled'}\n\n`
  md += `Generate one audio file per segment in order (\`01.mp3\`, \`02.mp3\`, ...) and drop them into \`voice/segments/audio/\` (or leave them in Downloads in order).\n`
  md += `Then run: \`node voice.mjs import voice/segments/audio\`\n\n---\n\n`

  plan.forEach((seg, k) => {
    const nn = String(k + 1).padStart(2, '0')
    const fishLines = seg.lines.map((l) => (l.emotion && tags === 'fish' ? `[${l.emotion}] ${l.text}` : l.text))
    const pasteText = fishLines.join(' [long pause]\n')
    const plainText = seg.lines.map((l) => l.text).join('\n')

    fs.writeFileSync(path.join(dir, `${nn}.txt`), pasteText + '\n')
    fs.writeFileSync(path.join(pasteDir, `${nn}.txt`), pasteText + '\n')

    md += `## Segment ${nn} (${seg.speaker} — ${seg.emotion})\n`
    if (seg.delivery) md += `- **Delivery Notes:** ${seg.delivery}\n`
    md += `- **Beats:** ${seg.beats.map((b) => b + 1).join(', ')} (${pasteText.length} chars)\n\n`
    md += `\`\`\`text\n${tags === 'plain' ? plainText : pasteText}\n\`\`\`\n\n`
  })

  fs.writeFileSync(path.join(dir, 'segments.md'), md)
  const beatList = plan.map((c) => c.beats)
  fs.writeFileSync(path.join(dir, 'plan.json'), JSON.stringify(beatList))
  fs.writeFileSync(path.join(pasteDir, 'plan.json'), JSON.stringify(beatList))
  console.log(`Generated ${plan.length} expressive segment(s) in voice/segments/segments.md (and voice/segments/01..${String(plan.length).padStart(2, '0')}.txt).`)
  console.log(`Put your generated audio files in voice/segments/audio/ (in order) and run: node voice.mjs import voice/segments/audio`)
}

// ---------- Existing chunks alias (redirects to segment plan) ----------
async function chunks() { return segments() }

function silentRuns(x, sr, minGap = 0.12) {
  const hop = Math.round(sr * 0.01), n = Math.floor(x.length / hop), env = new Float32Array(n)
  let peak = 1e-6
  for (let f = 0; f < n; f++) { let a = 0; for (let i = f * hop; i < (f + 1) * hop; i++) a += x[i] * x[i]; env[f] = Math.sqrt(a / hop); peak = Math.max(peak, env[f]) }
  const thr = peak * 0.0126, runs = []; let s = -1
  for (let f = 0; f <= n; f++) {
    const quiet = f < n && env[f] < thr
    if (quiet && s < 0) s = f
    if (!quiet && s >= 0) { if ((f - s) * 0.01 >= minGap) runs.push([s * 0.01, f * 0.01]); s = -1 }
  }
  return runs
}

async function importVoice() {
  const story = readStory(), vdir = path.join(PROJECT, 'voice'), cache = path.join(vdir, 'cache')
  const segAudio = path.join(vdir, 'segments', 'audio')
  const argDir = args[0] && !args[0].startsWith('--') ? path.resolve(args[0]) : null
  const from = argDir ?? (fs.existsSync(segAudio) && fs.readdirSync(segAudio).some((f) => /\.(mp3|wav|m4a|ogg|opus|flac)$/i.test(f)) ? segAudio : path.join(vdir, 'fish'))
  const planFile = fs.existsSync(path.join(vdir, 'segments', 'plan.json')) ? path.join(vdir, 'segments', 'plan.json') : path.join(vdir, 'paste', 'plan.json')
  if (!fs.existsSync(planFile)) die('NO_PLAN: run "node voice.mjs segments" first.')
  const plan = JSON.parse(fs.readFileSync(planFile, 'utf8'))
  if (plan.flat().length !== story.beats.length) die('Story changed after "segments". Run "node voice.mjs segments" again.')

  const audioIn = (dir, after = 0) => {
    if (!fs.existsSync(dir)) return []
    const list = fs.readdirSync(dir)
      .filter((f) => /\.(mp3|wav|m4a|ogg|opus|flac)$/i.test(f))
      .map((f) => { const full = path.join(dir, f); return { f, full, mtime: fs.statSync(full).mtimeMs } })
      .filter((x) => x.mtime > after)
    const numOf = (name) => { const m = name.match(/^(?:seg[_-]?)?(\d+)(?:\D|$)/i); return m ? Number(m[1]) : null }
    const allNumbered = list.length > 0 && list.every((x) => numOf(x.f) !== null)
    list.sort((a, b) => allNumbered
      ? (numOf(a.f) - numOf(b.f)) || a.f.localeCompare(b.f, undefined, { numeric: true })
      : (a.mtime - b.mtime) || a.f.localeCompare(b.f, undefined, { numeric: true }))
    return list.map((x) => x.full)
  }

  let files = audioIn(from)
  if (args.includes('--wait') && files.length < plan.length) {
    const dl = path.join(os.homedir(), 'Downloads'), t0 = Date.now(); let seen = -1
    console.log(`Waiting for ${plan.length} audio file(s) in Downloads or ${path.relative(PROJECT, from)}...`)
    while (Date.now() - t0 < 30 * 60 * 1000) {
      const now = audioIn(dl, fs.statSync(planFile).mtimeMs).filter((f) => !/\.(crdownload|download|part)$/i.test(f))
      if (now.length !== seen) { seen = now.length; if (seen) console.log(`  ${seen} of ${plan.length} ready`) }
      if (now.length >= plan.length) { await new Promise((r) => setTimeout(r, 1200)); break }
      await new Promise((r) => setTimeout(r, 2000))
    }
  }
  if (!files.length && !argDir) files = audioIn(path.join(os.homedir(), 'Downloads'), fs.statSync(planFile).mtimeMs)
  if (!files.length) die(`NO_FILES: place the ${plan.length} audio file(s) in ${path.relative(PROJECT, from)}/ or Downloads.`)
  if (files.length !== plan.length) die(`Found ${files.length} audio file(s), expected ${plan.length}.`)

  fs.mkdirSync(cache, { recursive: true })
  const speed = Number(opt('--speed', 1)), defPause = Number(opt('--pause', 0.1)), SR = 16000
  const lines = [], parts = []; let t = 0

  for (const [k, beats] of plan.entries()) {
    const r = spawnSync(await ffmpegPath(), ['-v', 'error', '-i', files[k], '-af', TRIM, '-f', 'f32le', '-ac', '1', '-ar', String(SR), '-'], { maxBuffer: 1 << 30 })
    if (r.status !== 0) die(`Could not read ${path.basename(files[k])}.`)
    const x = new Float32Array(r.stdout.buffer, r.stdout.byteOffset, Math.floor(r.stdout.length / 4)), total = x.length / SR
    const texts = beats.map((i) => clean(story.beats[i].line))

    const aligned = await alignWords(files[k], texts.join(' '))
    const toks = texts.map((tx) => tx.split(/\s+/).filter(Boolean).length)
    let segs = null
    if (aligned && aligned.length === toks.reduce((p, q) => p + q, 0)) {
      segs = []; let w0 = 0
      for (const n of toks) { const ws = aligned.slice(w0, w0 + n); w0 += n; const a = Math.max(0, ws[0][1] - 0.04), b = ws[n - 1][2] + 0.08; segs.push({ a, b, words: ws.map(([w, s1, e1]) => [w, s1 - a, e1 - a]), trim: false }) }
      console.log(`segment ${k + 1}: word times from ElevenLabs alignment`)
    } else {
      const lens = texts.map((s) => s.length + 4), sum = lens.reduce((a, b) => a + b, 0)
      const runs = silentRuns(x, SR, 0.25), cuts = []; let acc = 0, after = 0
      for (let j = 0; j < beats.length - 1; j++) {
        acc += lens[j]; const want = (total * acc) / sum
        let best = null, score = -1e9
        for (const [a, b] of runs) {
          const c = (a + b) / 2; if (c <= after + 0.18) continue
          const remLines = beats.length - 1 - j - 1
          const remRuns = runs.filter(([ra, rb]) => (ra + rb) / 2 > c + 0.18).length
          if (remRuns < remLines) continue
          const sc = Math.min(1.2, b - a) * 6 - Math.abs(c - want)
          if (sc > score) { score = sc; best = [a, b] }
        }
        // Fallback: split proportionally if user didn't put long pauses between sentences inside one segment
        cuts.push(best ?? [Math.max(after + 0.1, want - 0.02), Math.max(after + 0.12, want + 0.02)])
        after = (cuts[cuts.length - 1][0] + cuts[cuts.length - 1][1]) / 2
      }
      segs = [[0, cuts[0]?.[0] ?? total], ...cuts.map((c, j) => [c[1], cuts[j + 1]?.[0] ?? total])].map(([a, b]) => ({ a, b, words: null, trim: true }))
    }

    for (const [j, i] of beats.entries()) {
      const { a, b, words, trim } = segs[j], wav = path.join(cache, `import_${k}_${j}.wav`)
      await ffmpeg('-i', files[k], '-af', `${trim ? TRIM + ',' : ''}atrim=${Math.max(0, a - (trim ? 0.03 : 0)).toFixed(3)}:${(b + (trim ? 0.06 : 0)).toFixed(3)},asetpts=PTS-STARTPTS${speed !== 1 ? `,atempo=${speed}` : ''},afade=t=in:d=0.01`, '-ar', '44100', '-ac', '1', '-c:a', 'pcm_s16le', wav)
      const dur = wavSeconds(wav), r3 = (v) => Math.round(v * 1000) / 1000
      const timed = words ? words.map(([w, s1, e1]) => [w, s1 / speed, e1 / speed]) : await energyAlignWords(wav, texts[j], dur)
      lines.push({ index: i, text: texts[j], start: r3(t), end: r3(t + dur), words: timed.map(([w, s1, e1]) => ({ word: w, start: r3(t + s1), end: r3(t + e1) })) })
      parts.push(wav); t += dur
      if (i < story.beats.length - 1) {
        const pz = resolvePause(story.beats[i].pause, defPause)
        if (pz > 0) { parts.push(await silence(cache, pz)); t += pz }
      }
    }
  }
  parts.push(await silence(cache, 0.55)); t += 0.55
  const list = path.join(vdir, 'concat.txt')
  fs.writeFileSync(list, parts.map((f) => `file '${f.replace(/\\/g, '/').replace(/'/g, "'\\''")}'\n`).join(''))
  await ffmpeg('-f', 'concat', '-safe', '0', '-i', list, '-c:a', 'libmp3lame', '-q:a', '2', path.join(vdir, 'voice.mp3'))
  fs.rmSync(list, { force: true })
  fs.writeFileSync(path.join(vdir, 'timing.json'), JSON.stringify({ provider: 'user-segments', voice: 'custom', duration: Math.round(t * 1000) / 1000, lines }, null, 1))
  await mouthData(vdir, story.fps ?? 30)
  const wCount = lines.reduce((n, l) => n + l.text.split(/\s+/).length, 0)
  console.log(`Done: voice/voice.mp3 (${t.toFixed(1)}s, ${Math.round((wCount / t) * 60)} WPM) from ${files.length} segment(s) -> timing.json & mouth.json.`)
}

async function check() {
  console.log(`Fish Audio key: ${keyOf('fish') ? 'set' : 'missing'}`)
  console.log(`ElevenLabs key: ${keyOf('elevenlabs') ? 'set' : 'missing'}`)
  console.log('User-generated segments workflow: always ready (`node voice.mjs segments` -> `node voice.mjs import`)')
}
async function voices() {
  const p = opt('--provider') || (keyOf('fish') ? 'fish' : keyOf('elevenlabs') ? 'elevenlabs' : 'free')
  if (p === 'free') { for (const [id, what] of FREE_VOICES) console.log(`${id} | ${what}`); return }
  if (p === 'fish') {
    console.log(`${DEFAULT_VOICE.fish} | Roblox Rant (default)`)
    const d = await http('GET', 'https://api.fish.audio/model?self=true&page_size=50', { Authorization: `Bearer ${needKey('fish')}` })
    for (const m of d.items || []) console.log(`${m._id} | ${m.title}`)
    return
  }
  const d = await http('GET', 'https://api.elevenlabs.io/v1/voices', { 'xi-api-key': needKey('elevenlabs') })
  for (const v of d.voices || []) console.log(`${v.voice_id} | ${v.name}`)
}
async function sample() {
  const text = opt('--text') || die('Give --text "..."')
  const p = pickProvider(null), voice = opt('--voice') || DEFAULT_VOICE[p], speed = Number(opt('--speed', 1))
  const out = path.resolve(opt('--out', 'voice-sample.mp3')), tmp = out + '.raw.mp3'
  const { audio } = await TTS[p](text, voice, speed)
  fs.writeFileSync(tmp, audio)
  const tape = Number(opt('--tape', 1))
  if (tape !== 1) { await tapeFile(tmp, out, tape, ['-c:a', 'libmp3lame', '-q:a', '2']) }
  else await ffmpeg('-i', tmp, ...(p === 'fish' && speed !== 1 ? ['-af', `atempo=${speed}`] : []), '-c:a', 'libmp3lame', '-q:a', '2', out)
  fs.rmSync(tmp, { force: true })
  console.log(`Done: ${path.relative(PROJECT, out)}`)
}
async function make() {
  const story = readStory(), p = pickProvider(story)
  const main = opt('--voice') || story.voice?.id || DEFAULT_VOICE[p], defPause = Number(opt('--pause', 0.1)), speed = Number(opt('--speed', 1))
  const vdir = path.join(PROJECT, 'voice'), cache = path.join(vdir, 'cache')
  fs.mkdirSync(cache, { recursive: true })
  const tape = Number(opt('--tape', story.voice?.tape ?? 1)), post = (p === 'fish' ? speed : 1) * tape
  const lines = [], parts = []; let t = 0
  for (const [i, beat] of story.beats.entries()) {
    const text = clean(beat.tts ?? beat.line), voice = beat.voice || main   // beat.tts: how to say it ("nineteen ninety-eight" for 1998)
    const spoken = beat.emotion && p === 'fish' ? `[${beat.emotion.replace(/[\[\]]/g, '').trim()}] ${text}` : text
    const prevTxt = i > 0 ? clean(story.beats[i - 1].line) : undefined
    const nextTxt = i < story.beats.length - 1 ? clean(story.beats[i + 1].line) : undefined
    const h = crypto.createHash('sha1').update([p, process.env.FISH_MODEL || '', voice, speed, tape, JSON.stringify(story.voice?.settings ?? {}), spoken, beat.emotion || ''].join('|')).digest('hex').slice(0, 16)
    const wav = path.join(cache, `${h}.wav`), meta = path.join(cache, `${h}.json`)
    if (!(fs.existsSync(wav) && fs.existsSync(meta))) {
      // the provider's raw audio is kept apart from the tape speed: trying another tape (pace) is local and free
      const hr = crypto.createHash('sha1').update([p, process.env.FISH_MODEL || '', voice, speed, JSON.stringify(story.voice?.settings ?? {}), spoken, beat.emotion || ''].join('|')).digest('hex').slice(0, 16)
      const rawMp3 = path.join(cache, `${hr}.raw.mp3`), rawMeta = path.join(cache, `${hr}.raw.json`)
      let audio, words
      if (fs.existsSync(rawMp3) && fs.existsSync(rawMeta)) { audio = fs.readFileSync(rawMp3); words = JSON.parse(fs.readFileSync(rawMeta, 'utf8')).words; console.log(`re-timing ${i + 1}/${story.beats.length} from the saved voice (free)`) }
      else {
        console.log(`voicing ${i + 1}/${story.beats.length}: ${text.slice(0, 60)}`)
        ;({ audio, words } = await TTS[p](spoken, voice, speed, { previous_text: prevTxt, next_text: nextTxt, emotion: beat.emotion, settings: story.voice?.settings }))
        fs.writeFileSync(rawMp3, audio); fs.writeFileSync(rawMeta, JSON.stringify({ words: words ?? null }))
      }
      const mp3 = path.join(cache, `${h}.mp3`); fs.writeFileSync(mp3, audio)
      const cut = words?.length ? [Math.max(0, words[0][1] - 0.04), words[words.length - 1][2] + 0.1] : null
      await toWav(mp3, wav, p === 'fish' ? speed : 1, cut, tape); fs.rmSync(mp3, { force: true })
      const dur = wavSeconds(wav)
      const aligned = !cut && p === 'fish' && tape === 1 ? await alignWords(wav, text) : null
      const timed = cut ? words.map(([w, s, e]) => [w, (s - cut[0]) / post, (e - cut[0]) / post]).filter(([w]) => clean(w)) : aligned?.length ? aligned : await energyAlignWords(wav, text, dur)
      fs.writeFileSync(meta, JSON.stringify({ words: timed }))
    }
    const dur = wavSeconds(wav), words = JSON.parse(fs.readFileSync(meta, 'utf8')).words
    const r3 = (v) => Math.round(v * 1000) / 1000
    lines.push({ index: i, text, start: r3(t), end: r3(t + dur), words: words.map(([w, s, e]) => ({ word: w, start: r3(t + s), end: r3(t + e) })) })
    parts.push(wav); t += dur
    if (i < story.beats.length - 1) { const pz = resolvePause(beat.pause, defPause); if (pz > 0) { parts.push(await silence(cache, pz)); t += pz } }
  }
  parts.push(await silence(cache, 0.55)); t += 0.55
  const list = path.join(vdir, 'concat.txt')
  fs.writeFileSync(list, parts.map((f) => `file '${f.replace(/\\/g, '/').replace(/'/g, "'\\''")}'\n`).join(''))
  await ffmpeg('-f', 'concat', '-safe', '0', '-i', list, '-c:a', 'libmp3lame', '-q:a', '2', path.join(vdir, 'voice.mp3'))
  fs.rmSync(list, { force: true })
  fs.writeFileSync(path.join(vdir, 'timing.json'), JSON.stringify({ provider: p, voice: main, duration: Math.round(t * 1000) / 1000, lines }, null, 1))
  await mouthData(vdir, story.fps ?? 30)
  const wCount = lines.reduce((n, l) => n + l.text.split(/\s+/).length, 0)
  console.log(`Done: voice/voice.mp3 (${t.toFixed(1)}s, ${Math.round((wCount / t) * 60)} WPM)`)
}

loadEnv()
const cmd = process.argv[2]
const run = { check, voices, sample, make, chunks, segments, import: importVoice }[cmd]
if (!run) die('Usage: node voice.mjs segments | import [folder] | check | voices | sample | make')
await run()
