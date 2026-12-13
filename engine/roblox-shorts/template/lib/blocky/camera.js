// Camera grammar & HDR WebGL post-processing (Phase I):
// ACES Filmic tone mapping + isolated sceneRT depth pass + HalfFloat EffectComposer
// (TexturePass -> UnrealBloomPass -> foreground-protected DofShader -> OutputPass).
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { TexturePass } from 'three/addons/postprocessing/TexturePass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { T, D } from './core.js'
import { DofShader } from './dof-shader.js'

export const LENS = { cu: 36, ms: 46, ws: 58 }

export function faceCam(camera, C, { fill = 0.55, fov = LENS.cu, height = -0.35, side = 0, turn = 0, look = [0, -0.1, 0] } = {}) {
  C.root.updateMatrixWorld(true)
  const head = C.head.getWorldPosition(new T.Vector3()), s = C.root.scale.x, yaw = C.root.rotation.y + D(turn)
  const fwd = new T.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), right = new T.Vector3(Math.cos(yaw), 0, -Math.sin(yaw))
  const dist = (C.size.HW * s / fill) * (16 / 9) / (2 * Math.tan(D(fov / 2))) + C.size.HD * s / 2
  camera.fov = fov; camera.near = 0.1; camera.far = 600; camera.updateProjectionMatrix()
  camera.position.copy(head).addScaledVector(fwd, dist).addScaledVector(right, side).add(new T.Vector3(0, height * s, 0))
  camera.lookAt(head.x + look[0], head.y + look[1] * s, head.z + look[2])
  return dist
}

const n3 = (t, a, b, c) => (Math.sin(t * a) + 0.6 * Math.sin(t * b + 1.3) + 0.35 * Math.sin(t * c + 2.1)) / 1.95
export function shake(camera, t, amt = 1) {
  camera.rotateX(D(0.7 * amt * n3(t, 31, 47, 73))); camera.rotateY(D(0.7 * amt * n3(t, 37, 53, 61))); camera.rotateZ(D(0.35 * amt * n3(t, 29, 43, 67)))
}
export function shakeImpulse(t, at, strength = 0.4, dur = 0.35) {
  const a = t - at; if (a < 0 || a >= dur) return [0, 0, 0]
  const k = strength * (1 - a / dur)
  return [Math.sin(a * 83) * k, Math.sin(a * 97 + 1) * k * 0.7, Math.sin(a * 71 + 2) * k * 0.5]
}
export const roll = (camera, deg) => camera.rotateZ(D(deg))

let CMP = null
/**
 * Render the shot using an isolated HalfFloat scene render target + EffectComposer.
 * Keeping depthTexture strictly on sceneRT prevents WebGL2 feedback loops during post passes.
 */
export function renderShot(renderer, scene, camera, { dof = null, blur = 0.012, bloom = true, screenBlur = 0, focusRange = 3.2 } = {}) {
  // Look settings (story.json "render"): Roblox has no depth of field and no bloom, so both are off unless a story asks.
  const R = globalThis.FK_RENDER ?? {}
  if (!R.dof) dof = null
  if (!R.bloom) bloom = false
  if (!scene.userData.sheen) {
    scene.userData.sheen = true
    if (R.matte !== false) mattePlastic(scene, renderer)
    const pm = new T.PMREMGenerator(renderer), sky = globalThis.FK_SKY
    let photo = false; scene.traverse((o) => { if (o.userData.photoSky) photo = true })
    scene.environment = photo && sky ? pm.fromEquirectangular(sky).texture : pm.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environmentIntensity = photo ? 0.42 : 0.25
    if (photo && sky) {
      scene.background = sky; scene.backgroundIntensity = 0.9
      scene.traverse((o) => { if (o.userData.skyDome) o.visible = false })
    }
    pm.dispose()
  }

  const LK = scene.userData.look   // a lighting preset can ask for its own tone curve (the suburb look uses AgX: softer, less crushed)
  renderer.toneMapping = LK?.tone === 'agx' ? T.AgXToneMapping : LK?.tone === 'neutral' ? T.NeutralToneMapping : T.ACESFilmicToneMapping
  renderer.toneMappingExposure = LK?.toneExposure ?? 1.05

  const size = renderer.getDrawingBufferSize(new T.Vector2())
  if (globalThis.FK_FAST_RENDER || (dof == null && !bloom && screenBlur <= 0)) {
    renderer.render(scene, camera); return
  }

  if (!CMP || CMP.renderer !== renderer) {
    const sceneRT = new T.WebGLRenderTarget(size.x, size.y, {
      type: T.HalfFloatType, samples: 4,   // MSAA: without it every edge drawn through the post passes is jagged
      depthTexture: new T.DepthTexture(size.x, size.y),
    })
    const rt = new T.WebGLRenderTarget(size.x, size.y, { type: T.HalfFloatType, depthBuffer: false })
    const c = new EffectComposer(renderer, rt)
    const tp = new TexturePass(sceneRT.texture)
    const bp = new UnrealBloomPass(new T.Vector2(size.x, size.y), 0.25, 0.4, 1.35)
    const dp = new ShaderPass(DofShader)
    const op = new OutputPass()
    c.addPass(tp); c.addPass(bp); c.addPass(dp); c.addPass(op)
    CMP = { c, sceneRT, tp, bp, dp, renderer, w: size.x, h: size.y }
  }

  if (CMP.w !== size.x || CMP.h !== size.y) {
    CMP.sceneRT.setSize(size.x, size.y)
    CMP.sceneRT.depthTexture?.dispose()
    CMP.sceneRT.depthTexture = new T.DepthTexture(size.x, size.y)
    CMP.c.setPixelRatio(1); CMP.c.setSize(size.x, size.y)
    CMP.w = size.x; CMP.h = size.y
  }

  // Render scene into isolated sceneRT in linear space (OutputPass applies ACESFilmic + sRGB)
  const prevTM = renderer.toneMapping
  renderer.toneMapping = T.NoToneMapping
  renderer.setRenderTarget(CMP.sceneRT)
  renderer.clear()
  renderer.render(scene, camera)
  renderer.setRenderTarget(null)
  renderer.toneMapping = prevTM

  CMP.tp.map = CMP.sceneRT.texture
  CMP.bp.enabled = !!bloom
  CMP.dp.enabled = dof != null || screenBlur > 0
  if (CMP.dp.enabled) {
    const u = CMP.dp.uniforms
    u.tDepth.value = CMP.sceneRT.depthTexture
    u.cameraNear.value = camera.near
    u.cameraFar.value = camera.far
    u.focusDist.value = dof ?? 10
    u.focusRange.value = focusRange
    u.maxBlur.value = blur
    u.screenBlur.value = screenBlur
    u.aspect.value = size.x / size.y
  }
  CMP.c.render()
}

/**
 * Roblox surfaces are matte plastic: no clearcoat sheen on people, clothes, props or buildings. Car paint keeps a light
 * gloss, glass and metal stay as they are. Every texture gets the card's full anisotropic filtering, so pavements and
 * walls seen at a slant stay sharp instead of smearing.
 */
export function mattePlastic(scene, renderer) {
  const aniso = renderer.capabilities.getMaxAnisotropy?.() ?? 8, seen = new Set()
  scene.traverse((o) => {
    if (!o.isMesh) return
    for (const m of [].concat(o.material)) {
      if (!m || seen.has(m)) continue; seen.add(m)
      for (const k of ['map', 'normalMap', 'roughnessMap', 'bumpMap']) if (m[k] && m[k].anisotropy < aniso) { m[k].anisotropy = aniso; m[k].needsUpdate = true }
      if (m.transparent || (m.metalness ?? 0) > 0.5 || (m.roughness ?? 1) < 0.15) continue          // glass, chrome, water
      if ((m.clearcoat ?? 0) >= 0.9) { m.clearcoat = 0.3; m.clearcoatRoughness = 0.3; m.roughness = Math.max(m.roughness, 0.42); continue }   // car paint
      if ('clearcoat' in m) m.clearcoat = 0
      if ('roughness' in m) m.roughness = Math.max(m.roughness, 0.74)
      if ('envMapIntensity' in m) m.envMapIntensity = Math.min(m.envMapIntensity ?? 1, 0.7)
    }
  })
}
