// The engine: reads story.json (+ voice/timing.json), loads one style + one scene per beat,
// and draws any moment `t` on demand. render.mjs calls window.frame(t) for every frame.
//
// Open http://localhost:PORT/?play (node render.mjs preview) to watch it live with sound.

import * as util from './lib/util.js'
import { shapes, drawCharacter, basicPainter } from './lib/kit2d.js'
import { makeCharacter } from './lib/kit3d.js'
import { drawReferenceCaptions } from './lib/blocky/overlays.js'
import { drawPhoneGuides } from './lib/phone-guides.js'
import { install as installValidator } from './lib/blocky/validate.js'
installValidator()

const SIZES = { vertical: [1080, 1920], wide: [1920, 1080], square: [1080, 1080] }

async function json(url) {
  const r = await fetch(url, { cache: 'no-store' })
  return r.ok ? r.json() : null
}

function chunkWords(words, max = 3) {
  const out = []
  let cur = []
  for (const w of words) {
    cur.push(w)
    if (cur.length >= max || /[.,!?;:]$/.test(w.word)) { out.push(cur); cur = [] }
  }
  if (cur.length) out.push(cur)
  return out
}

function drawCaptions(ctx, b, raw, W, H, story) {
  const chunks = b.chunks
  const i = chunks.findIndex((c, k) => raw >= c[0].start && (k === chunks.length - 1 || raw < chunks[k + 1][0].start))
  if (i < 0) return
  const chunk = chunks[i]
  const size = Math.round((W < H ? W : H) * (story.captionSize ?? 0.075))
  ctx.save()
  ctx.font = `900 ${size}px 'Arial Black', 'Helvetica Neue', Arial, sans-serif`
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.lineJoin = 'round'
  // In this town: optional caption case, key words (story.captionKeys + beat.keys) in ALL CAPS and their own colour,
  // no active-word colour (captionActive: false), a thinner edge (captionStroke) and a soft shadow (captionShadow).
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9']/g, '')
  const keys = new Set([...(story.captionKeys ?? []), ...(b.keys ?? [])].map(norm))
  const isKey = chunk.map((w) => keys.has(norm(w.word)))
  const cased = (t) => story.captionCase === 'upper' ? t.toUpperCase() : story.captionCase === 'lower' ? t.toLowerCase() : t
  const punct = (t) => story.captionPunct === false ? t.replace(/[.,;:"\u201c\u201d]/g, '') : t
  const text = chunk.map((w, k) => punct(isKey[k] ? w.word.toUpperCase() : cased(w.word)))
  const space = ctx.measureText(' ').width
  const widths = text.map((t) => ctx.measureText(t).width)
  const total = widths.reduce((a, b2) => a + b2, 0) + space * (text.length - 1)
  let x = (W - total) / 2
  const y = H * (story.captionY ?? (W < H ? 0.74 : 0.86))
  chunk.forEach((w, k) => {
    const next = chunk[k + 1]
    const active = raw >= w.start && raw < (next ? next.start : w.end + 0.25)
    const sh = story.captionShadow ?? 0
    if (sh) { ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.75)'; ctx.shadowBlur = size * sh; ctx.shadowOffsetY = size * sh * 0.4; ctx.fillStyle = '#000'; ctx.fillText(text[k], x, y); ctx.restore() }
    ctx.lineWidth = size * (story.captionStroke ?? 0.2)
    ctx.strokeStyle = '#000'
    if (ctx.lineWidth > 0) ctx.strokeText(text[k], x, y)
    ctx.fillStyle = isKey[k] ? (story.captionKeyColor ?? '#E8452C') : active && story.captionActive !== false ? (story.captionColor ?? '#FFE600') : '#FFFFFF'
    ctx.fillText(text[k], x, y)
    x += widths[k] + space
  })
  ctx.restore()
}

async function main() {
  // ?story=tests/regress/car-at-kerb: a story in its own folder (story.json, scenes/, voice/), for tests and side projects
  const SB = (new URLSearchParams(location.search).get('story') ?? '').replace(/\/+$/, ''), SP = SB ? SB + '/' : ''
  window.FK_BASE = SP
  const story = await json(SP + 'story.json')
  if (!story) throw new Error('story.json not found')
  const guides = new URLSearchParams(location.search).get('guides')
  const timing = await json(SP + 'voice/timing.json')
  if (timing && timing.lines.length !== story.beats.length) {
    throw new Error(`voice/timing.json has ${timing.lines.length} lines but story.json has ${story.beats.length} beats. Re-run the voice step.`)
  }
  const RES = Number(new URLSearchParams(location.search).get('res')) || 0   // ?res=720: the whole video smaller (faster); 1080 is full
  const [W, H] = (SIZES[story.format ?? 'vertical'] ?? SIZES.vertical).map((v) => (RES && RES < 1080 ? Math.round((v * RES) / 1080 / 2) * 2 : v))
  const fps = Number(new URLSearchParams(location.search).get('fps')) || (story.fps ?? 30)   // ?fps=30: a quick draft of a 60 fps story
  window.FK_STORY = story
  const out = document.getElementById('out')
  out.width = W; out.height = H
  const ctx = out.getContext('2d')

  let cursor = 0
  const beats = story.beats.map((b, i) => {
    const L = timing?.lines?.[i]
    let start, dur
    if (L) {
      start = L.start
      const next = timing.lines[i + 1]
      dur = (next ? next.start : timing.duration) - start
    } else {
      start = cursor
      dur = b.seconds ?? 2.5
    }
    cursor = start + dur
    const words = (L?.words ?? []).map((w) => ({ ...w, start: w.start - start, end: w.end - start }))
    return { ...b, index: i, start, dur, words, chunks: chunkWords(words, story.captionWords ?? 3) }
  })
  const DUR = cursor
  // The whole episode's words in global time: stage() anchors actions to them ("b7.police+0.2"), so a world that persists
  // across beats can be choreographed once for the whole film instead of beat by beat.
  const TIMELINE = { duration: DUR, fps: 0, beats: beats.map((b) => ({ index: b.index, start: b.start, dur: b.dur, line: b.line, words: b.words.map((w) => ({ word: w.word, start: w.start + b.start, end: w.end + b.start })) })) }

  for (const b of beats) {
    if (!b.style) throw new Error(`beat ${b.index + 1} has no "style"`)
    b.styleMod = (await import(`./styles/${b.style}.js`)).default
    b.sceneMod = (await import(`./${SP}scenes/${b.scene ?? 'beat' + (b.index + 1)}.js`)).default
  }

  const QS = new URLSearchParams(location.search), LITE = Math.min(1, Math.max(0.3, Number(QS.get('lite')) || 1)), SHADOW = QS.get('shadow')
  // Render settings: story.json "render" (see CREATIVE_DIRECTION.md). ?ss=2 / ?jpeg=0.9 override for tests.
  const RS = globalThis.FK_RENDER = { dof: false, bloom: false, matte: true, ss: 1, jpeg: 0.97, ...(story.render ?? {}) }
  if (QS.get('ss')) RS.ss = Number(QS.get('ss')); if (QS.get('jpeg')) RS.jpeg = Number(QS.get('jpeg'))
  const SS = LITE < 1 ? 1 : Math.min(2, Math.max(1, RS.ss || 1))   // supersampling: the 3D picture drawn SS times bigger, then scaled down   // test knobs: ?shadow=off|512|1024
  window.FK_FAST_RENDER = QS.get('fast') === '1' || LITE < 1
  let gl = null
  async function getGL() {
    if (!gl) {
      const THREE = await import('three')
      const canvas = document.createElement('canvas')
      // ?lite=0.6: the 3D picture drawn smaller and stretched to the frame (for computers with no graphics card: far fewer
      // pixels to work out; captions and overlays are still drawn at full size on top, so text stays sharp)
      const w3 = Math.round(W * LITE * SS / 2) * 2, h3 = Math.round(H * LITE * SS / 2) * 2
      canvas.width = w3; canvas.height = h3
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: LITE === 1, preserveDrawingBuffer: true })
      renderer.setPixelRatio(1)
      renderer.setSize(w3, h3, false)
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = LITE === 1 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap
      renderer.toneMapping = THREE.ACESFilmicToneMapping
      renderer.toneMappingExposure = 1.05
      gl = { THREE, renderer, canvas }
    }
    return gl
  }

  // Real models (downloaded with `node assets.mjs get <slug>` into assets/). Cached per slug, cloned per use.
  const models = new Map()
  async function loadModel(THREE, slug) {
    if (!models.has(slug)) {
      models.set(slug, (async () => {
        const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
        try { return await new GLTFLoader().loadAsync(`assets/${slug}.glb`) }
        catch { throw new Error(`Model "${slug}" isn't downloaded. Run: node assets.mjs get ${slug}`) }
      })())
    }
    const gltf = await models.get(slug)
    const { clone } = await import('three/addons/utils/SkeletonUtils.js')
    const obj = clone(gltf.scene)
    obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } })
    obj.userData.clips = gltf.animations
    return obj
  }
  /** Scale a model so it's `height` units tall and stands on y = 0. */
  function fit(THREE, obj, height) {
    const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3())
    obj.scale.multiplyScalar(height / (size.y || 1))
    const b2 = new THREE.Box3().setFromObject(obj)
    obj.position.y -= b2.min.y
    return obj
  }
  /** Play a model's built-in animation. Call .at(t) in update(): frame-exact for any t. */
  function play(THREE, obj, name, { speed = 1 } = {}) {
    const clips = obj.userData.clips ?? []
    const clip = THREE.AnimationClip.findByName(clips, name) ?? clips[0]
    const mixer = new THREE.AnimationMixer(obj)
    if (clip) mixer.clipAction(clip).play()
    return { mixer, clip, at: (t) => mixer.setTime(t * speed) }
  }

  const SHARED = {}
  TIMELINE.fps = fps
  const beatAt = (t) => { for (let i = beats.length - 1; i >= 0; i--) if (t >= beats[i].start) return beats[i]; return beats[0] }

  async function draw(t) {
    window.FK_ISSUES = [] // a scene that skips report() must not inherit the last frame's collisions
    t = util.clamp(t, 0, DUR - 1e-6)
    const b = beatAt(t)
    const st = b.styleMod
    const raw = t - b.start
    const lt = st.poseFps ? Math.floor(raw * st.poseFps) / st.poseFps : raw
    const env = {
      W, H, t: lt, raw, dur: b.dur, p: util.clamp(lt / b.dur), globalT: t,
      beat: b, index: b.index, line: b.line, words: b.words, story, timeline: TIMELINE, fps,
      util, ease: util.ease, shapes, drawCharacter, rand: util.rng(b.index * 7919 + 1),
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.filter = 'none'
    ctx.imageSmoothingEnabled = true
    ctx.clearRect(0, 0, W, H)

    if (st.kind === '3d') {
      const g = await getGL()
      // A scene that exports persistent: true is built once and shared by every beat that uses it: one world that
      // exists independently of the narration (people keep their places across cuts and beats). Older scenes are
      // rebuilt per beat, as before.
      const shareKey = b.sceneMod.persistent ? `scene:${b.scene ?? 'beat' + (b.index + 1)}` : null
      if (!b.three && shareKey && SHARED[shareKey]) b.three = SHARED[shareKey]
      if (!b.three) {
        const scene = new g.THREE.Scene()
        const camera = new g.THREE.PerspectiveCamera(40, W / H, 0.1, 1400)
        camera.position.set(0, 2, 8)
        camera.lookAt(0, 1, 0)
        const kit = st.kit(g.THREE)
        st.setup?.({ THREE: g.THREE, scene, camera, renderer: g.renderer, kit, W, H, beat: b })
        const ctx3 = {
          ...env, THREE: g.THREE, scene, camera, kit, makeCharacter: (o) => makeCharacter(g.THREE, kit, o),
          load: (slug) => loadModel(g.THREE, slug), fit: (obj, h) => fit(g.THREE, obj, h), play: (obj, name, o) => play(g.THREE, obj, name, o),
          tint: (obj, color) => { const c = new g.THREE.Color(color); obj.traverse((o) => { if (o.isMesh) { if (!o.userData.ownMat) { o.material = o.material.clone(); o.userData.ownMat = true } o.material.color.copy(c) } }); return obj },
        }
        const state = (await b.sceneMod.create?.(ctx3)) ?? {}
        b.three = { scene, camera, kit, state }
        if (shareKey) SHARED[shareKey] = b.three
        window.FK_SCENES = [...(window.FK_SCENES ?? []), b.three]
        if (LITE < 1 || SHADOW) { const cap = SHADOW === 'off' ? 0 : Number(SHADOW) || 1024; scene.traverse((o) => { if (o.isLight && o.castShadow) { if (!cap) o.castShadow = false; else if (o.shadow.mapSize.x > cap) { o.shadow.mapSize.set(cap, cap); o.shadow.map?.dispose(); o.shadow.map = null } } }) }   // a smaller shadow picture on a computer with no graphics card
      }
      const { scene, camera, kit, state } = b.three
      b.sceneMod.update?.({ ...env, THREE: g.THREE, scene, camera, kit, state })
      window.FK_LAST = { t, beat: b.index, scene, camera, state }
      if (window.FK_SAMPLE_ON && window.FK_SAMPLE) window.FK_SAMPLE(window.FK_LAST)   // the temporal validator records what this frame really holds
      if (window.FK_CHECK_ONLY) return   // the fast check pass: the scene's update and its safety checks, nothing drawn
      if (b.sceneMod.render) b.sceneMod.render({ THREE: g.THREE, renderer: g.renderer, scene, camera, state, W, H }) // a scene may run its own passes (depth of field)
      else g.renderer.render(scene, camera)
      ctx.imageSmoothingQuality = 'high'; ctx.drawImage(g.canvas, 0, 0, W, H)
      st.post?.(ctx, env)
      // Optional 2D layer on top of a 3D beat: labels, numbers, arrows.
      if (b.sceneMod.overlay) b.sceneMod.overlay({ ...env, ctx, state, camera, paint: basicPainter(ctx, st.palette ?? {}) })
    } else {
      st.render(ctx, env, (paint) => b.sceneMod.draw({ ...env, paint }))
    }

    if (story.captions !== false && story.caption !== false && b.sceneMod.captions !== false && b.chunks.length) {
      const hasLegacyCap = story.captionY != null || story.captionSize != null || story.captionColor != null || story.captionCase != null || story.captionWords != null || story.captionStroke != null || story.captionKeyColor != null || story.captionActive === false || story.captionPunct === false
      const capStory = story.caption || !hasLegacyCap
        ? { ...story, captionKeys: [...(story.captionKeys ?? []), ...(b.keys ?? [])] }
        : {
            ...story,
            captionKeys: [...(story.captionKeys ?? []), ...(b.keys ?? [])],
            caption: {
              y: story.captionY, sizeRatio: story.captionSize, strokeRatio: story.captionStroke,
              activeColor: story.captionActive === false ? null : story.captionColor,
              keyColors: story.captionKeyColor ? [story.captionKeyColor] : undefined,
              caseMode: story.captionCase, words: story.captionWords, punct: story.captionPunct,
            },
          }
      const sceneState = b.three?.state ?? null
      capStory.caption = { ...capStory.caption, ...b.caption, ...sceneState?.captionLayout }
      drawReferenceCaptions({ ...env, ctx, story: capStory, state: sceneState })
    }
    if (guides && W < H) drawPhoneGuides(ctx, W, H, guides)
  }

  window.SIZE = [W, H]
  window.DUR = DUR
  window.FPS = fps
  window.BEATS = beats.map((b) => ({ index: b.index, style: b.style, scene: b.scene ?? `beat${b.index + 1}`, start: b.start, dur: b.dur, line: b.line }))
  window.seek = draw
  window.frame = async (t) => { await draw(t); return out.toDataURL('image/jpeg', RS.jpeg).split(',')[1] }
  /** The safety checks for a stretch of frames without drawing them: [[frame, issues], ...] for the frames with a problem. */
  window.checkFrames = async (n0, n1) => { const bad = []; window.FK_CHECK_ONLY = true; try { for (let n = n0; n < n1; n++) { await draw(n / fps); if (window.FK_ISSUES?.length) bad.push([n, window.FK_ISSUES.slice()]) } } finally { window.FK_CHECK_ONLY = false } return bad }
  window.FK_DRAW = async (t) => { window.FK_CHECK_ONLY = true; try { await draw(t) } finally { window.FK_CHECK_ONLY = false } return window.FK_LAST?.t }
  await draw(0)
  window.READY = true

  if (new URLSearchParams(location.search).has('play')) {
    const audio = timing ? new Audio(SP + 'voice/voice.mp3') : null
    let t0 = null
    document.body.addEventListener('click', () => { t0 = performance.now(); audio?.play() })
    console.log('Click the page to play.')
    const loop = async () => {
      if (t0 !== null) {
        const t = (performance.now() - t0) / 1000
        if (t >= DUR) { t0 = null; audio?.pause(); if (audio) audio.currentTime = 0 } else await draw(t)
      }
      requestAnimationFrame(loop)
    }
    loop()
  }
}

main().catch((e) => { window.FAILED = String(e?.stack ?? e); console.error(e) })

/*
Roblox Shorts Engine — Custom License (version 4.1)
=====================================================

This license applies to the **Roblox Shorts Engine** described in the
README: the story-writing method, the scene API, and the code in the
`roblox-shorts/` skill and its `template/` folder (engine source, tools,
and configuration that are authored by the engine's creator). It does NOT
apply to third-party components, which carry their own licenses — see
THIRD_PARTY_NOTICES.md.

Original creator and maintainer: **Bibek Debnath**

-------------------------------------------------------
1. Original authorship and attribution
-------------------------------------------------------
The engine's original code, documentation, and know-how are the work of
Bibek Debnath, who is the original creator and maintainer. Any copy,
derivative, or redistribution of the engine MUST preserve:
  - this copyright line:
        Copyright (c) Bibek Debnath — original creator of the
        Roblox Shorts Engine.
  - this license, and
  - attribution crediting Bibek Debnath as the original creator.

You may not falsely claim original authorship of the engine, remove that
attribution, or present the engine (or a modification of it) as
someone else's original work.

-------------------------------------------------------
2. Permitted use (what you may do)
-------------------------------------------------------
Anyone may, at no charge:
  (a) download and use the engine,
  (b) modify the engine,
  (c) redistribute the engine or a modified version of it,
  (d) create videos and other content with the engine (see §4).

These rights are granted in perpetuity and without a field-of-use limit.

-------------------------------------------------------
3. Redistribution rules
-------------------------------------------------------
Redistribution of the original or modified engine is permitted ONLY on
these conditions:
  - it must remain FREE. Nobody may sell the engine, charge for a copy,
    or charge for redistribution of the engine itself or a modification
    of it. A modification may never be sold to a recipient.
  - you must include this license and the original copyright and
    attribution notices (§1),
  - you must not remove or obscure those notices.

The "free redistribution" rule means a downstream recipient can never be
required to pay to obtain a copy of the engine. (The same does not
constrain charging for *separate* services built around the engine, such
as hosting, support, or finished content — see §4.)

-------------------------------------------------------
4. Content made with the engine (your rights)
-------------------------------------------------------
Videos and other content you create using the engine are YOURS. You hold
full rights to the content you author (your story, cast, voice acting,
editing, and the final rendered files). You may use that content
commercially WITHOUT RESTRICTION, including monetized YouTube videos,
sponsorships, advertising, and paid client work.

The engine imposes NO claim, fee, watermark, or attribution on the
content you produce, and does not require you to credit the engine in
your videos. (Attribution duties on *third-party assets* you embed into
your content are governed by their own licenses in THIRD_PARTY_NOTICES.md,
which the engine's usage already keeps within those licenses.)

-------------------------------------------------------
5. Third-party components are not part of this license
-------------------------------------------------------
Third-party assets and dependencies that ship with or are fetched by the
engine — including Mr omi's MIT-licensed audio assets and audio scripts,
fonts, textures, 3D models, and Node dependencies — are owned by their
respective creators and remain governed by THEIR licenses, reproduced in
THIRD_PARTY_NOTICES.md.

This license does not transfer ownership of those third-party components
to you or to the engine's creator, and you may not overwrite, replace,
or remove a third-party copyright notice or license. Preserve every
third-party license and notice exactly as it ships.

-------------------------------------------------------
6. Limitation of liability
-------------------------------------------------------
THE ENGINE AND ALL COMPONENTS ARE PROVIDED "AS IS", WITHOUT WARRANTY OF
ANY KIND, EXPRESS OR IMPLIED. IN NO EVENT ARE THE AUTHORS, THE ORIGINAL
CREATOR, OR THIRD-PARTY COMPONENT OWNERS LIABLE FOR ANY CLAIM, DAMAGES,
OR OTHER LIABILITY ARISING FROM USE OF THE ENGINE OR CONTENT MADE WITH IT.

-------------------------------------------------------
Summary of the three tiers
-------------------------------------------------------
  - ENGINE: free to use, modify, and redistribute; redistribution must
    stay free; keep attribution to Bibek Debnath.
  - THIRD-PARTY COMPONENTS: governed by their own licenses (see
    THIRD_PARTY_NOTICES.md); never claim ownership of them.
  - YOUR CONTENT: yours, usable commercially without restriction.

*/

/*
# Third-Party Notices

This project bundles or fetches third-party assets and dependencies.
**They are owned by their respective creators and are NOT governed by the
engine license in [LICENSE](./LICENSE).** This file records who owns each
component, which license governs it, and the obligations that come with it.
Do not claim ownership of, or overwrite, any notice on this list.

The original creator of the engine is credited in [LICENSE](./LICENSE).

---

## 1. Audio — Mr omi

- **Location:** `roblox-shorts/template/audio/`
  - `bg.mp3` (background music)
  - `sfx-kit/*.wav` (break, camera, click, drop, hit, pop, snap, ting,
    whoosh-1/2/3)
  - `dsp.mjs`, `instruments.mjs`, `sfx*.mjs`, `soundtrack.mjs`, `align.mjs`
    (audio synthesis / alignment code)
- **License:** MIT
- **Copyright:** `Copyright (c) 2026 Mr omi`
- **Where the notice lives:**
  `roblox-shorts/template/audio/LICENSE-claude-animated-shorts`
- **Rights:** free use, modification, and redistribution, commercial
  included.
- **Obligation:** if you redistribute these audio files or scripts, include
  the MIT license text and copyright notice. (No obligation for a video
  merely rendered with them.)

## 2. Fonts — Montserrat (SIL)

- **Location:** `roblox-shorts/template/fonts/`
  - `Montserrat-Bold.ttf`, `Montserrat-SemiBold.ttf`
- **License:** SIL Open Font License 1.1
- **Copyright:** `Copyright 2024 The Montserrat.Git Project Authors
  (https://github.com/JulietaUla/Montserrat.git)`
- **Where the notice lives:** `roblox-shorts/template/fonts/OFL.txt`
- **Rights:** free use, embedding, and redistribution.
- **Obligations:** do not sell the font by itself; keep the OFL when
  redistributing the font files; do not use reserved font names for
  derivatives; do not promote a derivative using the authors' names.

## 3. Sky & trees — Poly Haven

- **Location:** `roblox-shorts/template/textures/`
  - `sky/day.hdr` (photo HDRI sky)
  - `trees/*.png` + `trees/trees.json` (photo tree cut-outs, 3 views each)
- **License:** CC0 (Creative Commons Zero — public domain)
- **Copyright:** None (dedicated to the public domain by Poly Haven)
- **Where the notice lives:** `roblox-shorts/template/lib/blocky/places.js`
  (code comment, lines 42–43); source https://polyhaven.com
- **Rights:** use, modify, and redistribute freely, including commercial;
  no attribution required.

## 4. Surface textures (color & normal tiles)

- **Location:** `roblox-shorts/template/textures/*.jpg`
  (asphalt, brick, cobble, concrete, fabric, grass, planks, plastic, sand,
  shingle, snow, stone, tiles, wood — each with a `_n.jpg` normal map)
- **License:** **No license file is present.** `roblox-shorts/template/textures/LICENSE.txt`
  describes the files but does not name a license or owner.
- **Ownership:** treated as the engine creator's own asset by default;
  redistribution terms are **UNVERIFIED**.
- **Rights:** fine to use to *render a video*; redistribution of the
  files is not clearly licensed.
- **Open issue:** add a license/ownership line for these textures so the
  tier is unambiguous (see "Unresolved issues", below).

## 5. 3D models — Polyfork

- **Location:** fetched on demand to `models/` (via `pf.mjs`) or `assets/`
  (via `assets.mjs`); **not** bundled with the engine.
- **License:** CC BY 4.0 (the raw `.glb` files)
- **Where the notice lives:** `roblox-shorts/template/pf.mjs` (line 10) and
  `roblox-shorts/template/assets.mjs` (lines 7–9); source
  https://polyfork.dev
- **Rights:** free to *build* with commercially; no on-video attribution
  for the build.
- **Obligation:** do **not** re-share the `.glb` files. If a model file is
  ever redistributed, CC BY 4.0 requires crediting the model author. The
  engine keeps model files project-local and never bundles them.

## 6. Node dependencies (installed at runtime, not shipped)

Declared in `roblox-shorts/template/package.json`; `node_modules/` is not
included in the project.

| Dependency | License | Notes |
|---|---|---|
| `three` | MIT | 3D engine. |
| `puppeteer` | Apache-2.0 | Drives a downloaded Chromium (Chromium is BSD-3-Clause + a patent grant). |
| `ffmpeg-static` | GPLv3 / LGPL (FFmpeg build) | A bundled FFmpeg binary. Using it as an external process to encode video is standard; do not link the GPL binary into a proprietary executable you sell. |
| `msedge-tts` | Permissive (community) | Wraps Microsoft's consumer Edge online TTS endpoint — see below. |

### 6a. Microsoft Edge TTS (the "free" voice route)

- **Accessed via:** `roblox-shorts/template/voice.mjs` (`freeTts`) and the
  `msedge-tts` dependency.
- **What it is:** a reverse-engineered consumer web service (Microsoft Edge
  browser online speech), **not** a public licensed API.
- **Ownership of output:** the neural voices are Microsoft's; no commercial
  license is granted by calling the endpoint.
- **Obligation / risk:** fine for drafts and low-volume personal use;
  automated, high-volume, or commercial production use is **not licensed**
  and may breach the underlying service's terms. Treat this route as
  non-commercial.

## 7. Text-to-speech providers (external, key-gated)

| Provider | API used | Default voice | Commercial-use basis |
|---|---|---|---|
| **Fish Audio** | `api.fish.audio/v1/tts` | `e0fbbf9e…` ("Roblox Rant"), model `s2.1-pro` | Free account ≈ 7 min/mo (personal). API auto-synthesis needs **credit**. Commercial publishing of generated audio is governed by the account's plan. |
| **ElevenLabs** | `api.elevenlabs.io/v1/text-to-speech`, `/forced-alignment` | `pNInz6obpgDQGcFmaJgB`, model `eleven_multilingual_v2` | Free plan is for testing; commercial use needs a **paid tier**. You own the generated audio when you own the text *and* the voice rights. |

**"Roblox Rant" cloned voice:** `SKILL.md` states the raw voice file is
shared out-of-band (Discord **#free-skills**) and that a voice clone
requires an ElevenLabs plan that permits Instant Voice Clone plus the
maker's consent. This is a **cloned voice** — a right-of-publicity / voice
IP matter; the consent is *claimed*, not verifiable from these files. Use
your own or a properly licensed voice for commercial work.

---

## Unresolved / verification-pending issues

1. **`textures/*.jpg` surface tiles** — no license named; ownership/
   redistribution terms unverified (§4).
2. **Per-model Polyfork licenses** — assumed uniformly CC BY 4.0 per the
   engine's own notes; spot-check any specific model before redistributing
   its file (§5).
3. **Fish / ElevenLabs output ownership** — depends on the live ToS and
   your plan tier; confirm before monetizing generated voice (§7).
4. **Engine license is new** — the engine's own source previously shipped
   with no license file. This file set adds the [LICENSE](./LICENSE) and
   the README; confirm the creator's intent that the custom terms above are
   the correct grant.

> This file is a record of obligations, not legal advice. Verify the
> current terms of each named owner before commercial redistribution.

*/
