// The final sound under a silent render: narration + a quiet ambience bed + sound effects for what happens on screen.
// Never music (CLAUDE.md): story.sound.music is forced off here, whatever story.json says.
// Run inside the engine workspace after `node render.mjs video --silent`: node <kit>/tools/mix_audio.mjs [story-folder]
// Writes out/final.wav (-15 LUFS, voice on top, SFX ~6 dB under their natural level, bed 26-32 LU under the voice).
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
const ENGINE = process.cwd()
const ROOT = path.resolve(ENGINE, process.argv[2] ?? '.')
const story = JSON.parse(fs.readFileSync(path.join(ROOT, 'story.json'), 'utf8'))
story.sound = { ...(typeof story.sound === 'object' ? story.sound : {}), music: false }
delete story.music
const eng = (f) => import(pathToFileURL(path.join(ENGINE, f)).href)
const { soundtrack } = await eng('audio/soundtrack.mjs')
const { planSfx, savePlan } = await eng('audio/sfx-plan.mjs')
const { mixSfx } = await eng('audio/sfx-mix.mjs')
const base = await soundtrack(ROOT, story)
if (!base) { console.error('no soundtrack made (is voice/voice.mp3 there?)'); process.exit(1) }
const evf = path.join(ROOT, 'out', 'events.json'), events = fs.existsSync(evf) ? JSON.parse(fs.readFileSync(evf, 'utf8')) : []
const plan = story.sfx === false ? [] : planSfx(events); savePlan(ROOT, plan)
const final = path.join(ROOT, 'out', 'final.wav')
const out = plan.length ? mixSfx(base, path.join(ROOT, 'voice', 'voice.mp3'), plan, final) : base
if (out !== final) fs.copyFileSync(out, final)
console.log(`final mix: ${final} (${plan.length} event sounds)`)
