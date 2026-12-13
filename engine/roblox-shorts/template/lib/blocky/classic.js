// Classic & Woman Roblox avatars: beveled R6/Woman rigs, high-res vector faces, custom graphic outfits,
// layered UGC hair, articulated elbow/knee bends, bone stretch deformation, and unified PBR plastic shading.
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { T, D } from './core.js'
import { CLASSIC_FACES, LIPSYNC_FACES, buildFaceTexture } from './face-compositor.js'
import { buildTopTextures, buildPantsTextures } from './outfits.js'
import { buildUgcHair } from './hair.js'

function rng(seed) { let s = seed * 9301 + 49297; return () => ((s = (s * 16807) % 2147483647) / 2147483647) }

const HEAD_R = 0.62, HEAD_H = 1.2
const LEG = { length: 2.02, joint: -1, band: 0.42, slices: 22, sole: 0.52 }
const LEG_TIPS = Array.from({ length: 241 }, (_, i) => {
  const bend = D(i / 2), dy = LEG.length / LEG.slices
  const end = Math.round((-LEG.joint + LEG.band) / dy)
  const angle = (j) => bend * Math.max(0, Math.min(1, (LEG.joint + LEG.band + j * dy) / (2 * LEG.band)))
  let y = 0, z = 0
  for (let j = 1; j <= end; j++) {
    const a = (angle(j - 1) + angle(j)) / 2
    y -= Math.cos(a) * dy
    z -= Math.sin(a) * dy
  }
  const lower = LEG.length / 4 - LEG.band + LEG.sole
  y -= Math.cos(bend) * lower
  z -= Math.sin(bend) * lower
  return { length: Math.hypot(y, z), pitch: Math.atan2(-z, -y) }
})

function legContact(hip, knee, target) {
  const length = target.length()
  let lo = 0, hi = LEG_TIPS.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (LEG_TIPS[mid].length > length) lo = mid
    else hi = mid
  }
  const a = LEG_TIPS[lo], b = LEG_TIPS[hi]
  const weight = Math.max(0, Math.min(1, (a.length - length) / (a.length - b.length)))
  knee.rotation.x = D((lo + weight) / 2)
  const down = new T.Vector3(0, -1, 0)
  hip.quaternion.setFromUnitVectors(down, target.normalize()).multiply(
    new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -(a.pitch + (b.pitch - a.pitch) * weight)),
  )
  // Keep the knee on its own side as the hips turn over the planted foot.
  const side = Math.sign(hip.position.x)
  const inward = -side * down.applyQuaternion(hip.quaternion).x
  const swivel = Math.min(1.13, Math.max(0, inward - 0.015) * 4.5)
  hip.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(target, -side * swivel))
}
function headGeometry() {
  const r = HEAD_R, h = HEAD_H, c = 0.2, pts = [new T.Vector2(0, -h / 2)]
  for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + (i / 8) * (Math.PI / 2); pts.push(new T.Vector2(r - c + Math.cos(a) * c, -h / 2 + c + Math.sin(a) * c)) }
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * (Math.PI / 2); pts.push(new T.Vector2(r - c + Math.cos(a) * c, h / 2 - c + Math.sin(a) * c)) }
  pts.push(new T.Vector2(0, h / 2))
  const g = new T.LatheGeometry(pts, 56), pos = g.attributes.position, uv = g.attributes.uv
  for (let i = 0; i < pos.count; i++) uv.setY(i, (pos.getY(i) + h / 2) / h)
  g.computeVertexNormals()
  return g
}

/** Build a continuous multi-slice beveled limb mesh that bends smoothly in a curve at elbow/knee (zero two-piece gap). */
function createBendableLimb(w, L, d, yTop, jointY, bandHalf, radius, mats, segY = 22) {
  const hw = w * 0.5, hd = d * 0.5, r = Math.min(radius, hw * 0.36, hd * 0.36)
  // Rounded-box cross-section ring divided into 4 texture-mapped face strips (+X, -X, +Z, -Z) with corner bevel arcs
  const cornerPts = (ax, az, a0, a1, steps = 3) => {
    const out = []
    for (let i = 0; i <= steps; i++) {
      const a = a0 + (a1 - a0) * (i / steps)
      out.push([ax + Math.cos(a) * r, az + Math.sin(a) * r])
    }
    return out
  }
  const cPP = cornerPts(hw - r, hd - r, 0, Math.PI / 2, 2)       // +X, +Z
  const cNP = cornerPts(-hw + r, hd - r, Math.PI / 2, Math.PI, 2) // -X, +Z
  const cNN = cornerPts(-hw + r, -hd + r, Math.PI, 1.5 * Math.PI, 2) // -X, -Z
  const cPN = cornerPts(hw - r, -hd + r, -Math.PI / 2, 0, 2)      // +X, -Z

  // Material groups matching Three.js BoxGeometry: 0:+X, 1:-X, 2:+Y, 3:-Y, 4:+Z, 5:-Z
  const faces = [
    { mat: 4, pts: [...cNP.slice(1).reverse(), ...cPP.slice(0, 2).reverse()].map(([x, z]) => [x, z, (x + hw) / w]) }, // +Z front
    { mat: 0, pts: [...cPN.slice(1), ...cPP.slice(0, 2)].map(([x, z]) => [x, z, (hd - z) / d]) },                     // +X left
    { mat: 5, pts: [...cPN.slice(0, 2).reverse(), ...cNN.slice(1).reverse()].map(([x, z]) => [x, z, (hw - x) / w]) }, // -Z back
    { mat: 1, pts: [...cNP.slice(0, 2), ...cNN.slice(1)].map(([x, z]) => [x, z, (z + hd) / d]) },                     // -X right
  ]

  // Wait: guarantee continuous seamless closed perimeter + crisp per-face UV panels:
  // Re-build clean 4-face strips from exact corner transitions so corners never leave cracks
  faces[0] = { mat: 4, pts: [...cNP.slice(0, 2).reverse(), ...cPP.slice(1).reverse()].map(([x, z]) => [x, z, (x + hw) / w]) }
  faces[1] = { mat: 0, pts: [...cPP.slice(0, 2), ...cPN.slice(1).reverse()].map(([x, z]) => [x, z, (hd - z) / d]) }
  faces[2] = { mat: 5, pts: [...cPN.slice(0, 2).reverse(), ...cNN.slice(1).reverse()].map(([x, z]) => [x, z, (hw - x) / w]) }
  faces[3] = { mat: 1, pts: [...cNN.slice(0, 2), ...cNP.slice(1).reverse()].map(([x, z]) => [x, z, (z + hd) / d]) }

  // Actually, construct exact ordered perimeter points per side so each adjacent bevel meets on the exact diagonal:
  // Diagonal split points: (+X,+Z) mid idx 1, (-X,+Z) mid idx 1, (-X,-Z) mid idx 1, (+X,-Z) mid idx 1
  faces[0] = { mat: 4, pts: [cNP[1], cNP[0], cPP[2], cPP[1]].map(([x, z]) => [x, z, Math.min(1, Math.max(0, (x + hw) / w))]) }
  faces[1] = { mat: 0, pts: [cPP[1], cPP[0], cPN[2], cPN[1]].map(([x, z]) => [x, z, Math.min(1, Math.max(0, (hd - z) / d))]) }
  faces[2] = { mat: 5, pts: [cPN[1], cPN[0], cNN[2], cNN[1]].map(([x, z]) => [x, z, Math.min(1, Math.max(0, (hw - x) / w))]) }
  faces[3] = { mat: 1, pts: [cNN[1], cNN[0], cNP[2], cNP[1]].map(([x, z]) => [x, z, Math.min(1, Math.max(0, (z + hd) / d))]) }

  const pos = [], uvs = [], idx = [], groups = []
  const baseXZ = [], baseY = [], sliceIdx = []
  const yBot = yTop - L

  for (const f of faces) {
    const startIdx = idx.length
    const baseV = pos.length / 3
    const nCol = f.pts.length
    for (let j = 0; j <= segY; j++) {
      const fy = 1 - j / segY // 1 at top -> 0 at bottom
      const y = yBot + fy * L
      for (let i = 0; i < nCol; i++) {
        const [x, z, u] = f.pts[i]
        pos.push(x, y, z)
        baseXZ.push(x, z)
        baseY.push(y)
        sliceIdx.push(j)
        uvs.push(u, fy)
      }
    }
    for (let j = 0; j < segY; j++) {
      for (let i = 0; i < nCol - 1; i++) {
        const a = baseV + j * nCol + i, b = a + 1
        const c = a + nCol, d2 = c + 1
        idx.push(a, c, b, b, c, d2)
      }
    }
    groups.push([startIdx, idx.length - startIdx, f.mat])
  }

  // Closed top & bottom caps (octagon matching diagonal perimeter)
  const capRing = [cPP[1], cPP[2], cNP[0], cNP[1], cNP[2], cNN[0], cNN[1], cNN[2], cPN[0], cPN[1], cPN[2], cPP[0]]
  for (const [isTop, matIdx, yy, sl] of [[true, 2, yTop, 0], [false, 3, yBot, segY]]) {
    const startIdx = idx.length
    const centerV = pos.length / 3
    pos.push(0, yy, 0); baseXZ.push(0, 0); baseY.push(yy); sliceIdx.push(sl); uvs.push(0.5, 0.5)
    for (const [x, z] of capRing) {
      pos.push(x, yy, z); baseXZ.push(x, z); baseY.push(yy); sliceIdx.push(sl); uvs.push((x + hw) / w, (z + hd) / d)
    }
    for (let i = 0; i < capRing.length; i++) {
      const a = centerV + 1 + i, b = centerV + 1 + ((i + 1) % capRing.length)
      if (isTop) idx.push(centerV, b, a)
      else idx.push(centerV, a, b)
    }
    groups.push([startIdx, idx.length - startIdx, matIdx])
  }

  const geom = new T.BufferGeometry()
  geom.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geom.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  geom.setIndex(idx)
  for (const [st, cnt, m] of groups) geom.addGroup(st, cnt, m)
  geom.computeVertexNormals()

  const mesh = new T.Mesh(geom, mats)
  mesh.castShadow = mesh.receiveShadow = true

  const cy = new Float32Array(segY + 1)
  const cz = new Float32Array(segY + 1)
  const ang = new Float32Array(segY + 1)
  const tw = new Float32Array(segY + 1)
  let lastBend, lastTwist, lastFootUp

  const midRefY = jointY - 0.5 * (L * 0.5) // forearm/calf center baseline when straight
  const anchorPos = new T.Vector3(0, midRefY, 0)
  const anchorQuat = new T.Quaternion()
  const _eul = new T.Euler(), ankle = new T.Quaternion(), vertex = new T.Vector3(), aligned = new T.Vector3()

  const updateBend = (bendRad = 0, twistRad = 0, footUp) => {
    if (bendRad === lastBend && twistRad === lastTwist && (footUp === lastFootUp || footUp?.equals(lastFootUp ?? {}))) return { pos: anchorPos, quat: anchorQuat }
    lastBend = bendRad
    lastTwist = twistRad
    lastFootUp = footUp

    const dyStep = L / segY
    for (let j = 0; j <= segY; j++) {
      const y0 = yTop - j * dyStep
      const s = Math.max(0, Math.min(1, (jointY + bandHalf - y0) / (2 * bandHalf)))
      ang[j] = bendRad * s
      tw[j] = twistRad * (s * s * (3 - 2 * s))
      if (j === 0) { cy[0] = yTop; cz[0] = 0 }
      else {
        const aMid = 0.5 * (ang[j - 1] + ang[j])
        cy[j] = cy[j - 1] - Math.cos(aMid) * dyStep
        cz[j] = cz[j - 1] - Math.sin(aMid) * dyStep
      }
    }

    if (footUp) ankle.setFromUnitVectors(vertex.set(0, Math.cos(bendRad), Math.sin(bendRad)), footUp)
    const tipY = cy[segY], tipZ = cz[segY]
    const attr = geom.attributes.position
    const arr = attr.array
    for (let v = 0; v < sliceIdx.length; v++) {
      const j = sliceIdx[v]
      const bx0 = baseXZ[v * 2], bz0 = baseXZ[v * 2 + 1]
      const ct = Math.cos(tw[j]), st = Math.sin(tw[j])
      const tx = bx0 * ct - bz0 * st
      const tz = bx0 * st + bz0 * ct
      const ca = Math.cos(ang[j]), sa = Math.sin(ang[j])
      vertex.set(tx, cy[j] - tz * sa, cz[j] + tz * ca)
      if (footUp && baseY[v] - yBot < 0.62) {
        aligned.set(vertex.x, vertex.y - tipY, vertex.z - tipZ).applyQuaternion(ankle)
        aligned.y += tipY
        aligned.z += tipZ
        const k = 1 - (baseY[v] - yBot) / 0.62
        vertex.lerp(aligned, k * k * (3 - 2 * k))
      }
      vertex.toArray(arr, v * 3)
    }
    attr.needsUpdate = true
    geom.computeVertexNormals()
    geom.computeBoundingBox()

    // Anchor placed cleanly on the lower straight segment (exact pivot at jointY + arc continuation)
    const jEnd = Math.min(segY, Math.round((yTop - (jointY - bandHalf)) / dyStep))
    const lowerDist = 0.5 * (L * 0.5) - bandHalf
    anchorPos.set(
      0,
      cy[jEnd] - Math.cos(bendRad) * Math.max(0, lowerDist),
      cz[jEnd] - Math.sin(bendRad) * Math.max(0, lowerDist)
    )
    _eul.set(bendRad, twistRad, 0, 'YXZ')
    anchorQuat.setFromEuler(_eul)
    return { pos: anchorPos, quat: anchorQuat }
  }
  updateBend(0, 0)
  return { mesh, updateBend }
}

const ON_BODY = ['necklace', 'scarf', 'bowtie', 'bag', 'backpack', 'cape', 'wings', 'badge', 'pet', 'cloak', 'pendant', 'hoodieStrings']
const IN_HAND = ['hammer', 'sword', 'wand', 'phone', 'book', 'balloon', 'lollipop', 'cardboardSign', 'mallet']
export const WEAR = {
  hats: ['hardhat', 'cap', 'tophat', 'fedora', 'cowboy', 'beanie', 'slouchy', 'bucket', 'crown', 'halo', 'hood', 'propellerHat', 'fireHelmet'],
  head: ['ears', 'bunny', 'horns', 'antlers', 'mask', 'headphones', 'headband', 'bow', 'clips', 'flower'],
  face: ['glasses', 'mirrorGlasses', 'nerd', 'shades', 'goggles', 'moustache', 'beard'],
  body: ON_BODY.concat('bracelet'),
  hand: IN_HAND,
}
export const WEARABLES = Object.values(WEAR).flat()
export { CLASSIC_FACES }

/**
 * Classic({ name, rig: 'r6'|'woman', skin, faceStyle: 'cartoon'|'anime'|'comic', irisColor, top, pants, hair, scale, seed })
 */
export function Classic(o = {}) {
  const skin = o.skin ?? '#ecc3a6', woman = o.rig === 'woman', root = new T.Group()
  root.scale.setScalar(o.scale ?? 1)

  const skinMat = new T.MeshPhysicalMaterial({ color: skin, roughness: 0.48, metalness: 0, clearcoat: 0.14, clearcoatRoughness: 0.32 })
  const clothMat = (map) => new T.MeshPhysicalMaterial({ map, roughness: 0.62, metalness: 0, clearcoat: 0.05 })
  const box = (w, h, d, mats, bev = 0.06) => {
    const m = new T.Mesh(new RoundedBoxGeometry(w, h, d, 3, bev), mats)
    m.castShadow = m.receiveShadow = true
    return m
  }

  const tt = buildTopTextures({ seed: o.seed, ...(o.top ?? { kind: 'tee', color: '#c41e2c' }) }, skin)
  const pt = buildPantsTextures({ seed: (o.seed ?? 1) + 1, ...(o.pants ?? { kind: 'jeans' }) }, skin)
  const sliceTex = (tex, upper) => {
    const t = tex.clone()
    t.repeat.set(1, 0.5)
    t.offset.set(0, upper ? 0.5 : 0)
    t.needsUpdate = true
    return t
  }
  const parts = {}

  // Continuous curvy Legs (single beveled mesh per leg + lower collider/sole tracking anchor)
  const hip = {}, knee = {}, legLimbs = {}, legFrames = {}, footUp = {}
  const legW = woman ? 0.9 : 0.99
  for (const [s, x] of [['L', 0.5], ['R', -0.5]]) {
    const g = new T.Group(); g.position.set(x, 2, 0); root.add(g); hip[s] = g
    const lMats = [clothMat(pt.side), clothMat(pt.side), clothMat(pt.cap), clothMat(pt.cap), clothMat(pt.front), clothMat(pt.side)]
    const limb = createBendableLimb(legW, LEG.length, legW, 0, LEG.joint, LEG.band, 0.06, lMats, LEG.slices)
    g.add(limb.mesh)
    legLimbs[s] = limb

    const upCol = new T.Mesh(new T.BoxGeometry(legW * 0.95, 0.95, legW * 0.95), new T.MeshBasicMaterial({ visible: false }))
    upCol.position.y = -0.5; g.add(upCol)

    const kf = new T.Group(); g.add(kf); legFrames[s] = kf
    const kn = new T.Group(); kn.position.y = -1.0; g.add(kn); knee[s] = kn // compatibility handle for act.js
    const loCol = new T.Mesh(new T.BoxGeometry(legW * 0.94, 0.95, legW * 0.94), new T.MeshBasicMaterial({ visible: false }))
    loCol.position.y = -0.02; kf.add(loCol)
    const sole = new T.Mesh(new T.BoxGeometry(0.88, 0.06, 0.88), new T.MeshBasicMaterial({ visible: false }))
    sole.position.y = -LEG.sole + 0.03; kf.add(sole); parts['sole' + s] = sole

    parts['leg' + s] = upCol
    parts['calf' + s] = loCol
    parts['legMesh' + s] = limb.mesh
  }

  // Cartoon spinning wheel disc (Ref 3 mid-air run gag)
  const wheelDisc = new T.Mesh(
    new T.CylinderGeometry(1.15, 1.15, 0.35, 24),
    new T.MeshBasicMaterial({ color: '#1b1d24', transparent: true, opacity: 0.45 })
  )
  wheelDisc.rotation.z = Math.PI / 2; wheelDisc.position.set(0, 1.0, 0); wheelDisc.visible = false; root.add(wheelDisc)

  // Torso
  const body = new T.Group(); body.position.y = 2; root.add(body)
  const tw = woman ? 1.82 : 2.0
  const torso = box(tw, 2, 1, [clothMat(tt.plain), clothMat(tt.plain), clothMat(tt.cap), clothMat(tt.cap), clothMat(tt.front), clothMat(tt.back)])
  torso.position.y = 1; body.add(torso); parts.torso = torso

  const sockets = {}
  // Continuous curvy Arms (single beveled mesh per arm, NO fingers!)
  const sh = {}, elbow = {}, armMats = {}, armLimbs = {}, armFrames = {}
  const aw = woman ? 0.76 : 0.99, shX = tw / 2 + aw / 2 + 0.01
  for (const [s, x] of [['L', shX], ['R', -shX]]) {
    const g = new T.Group(); g.position.set(x, 1.5, 0); body.add(g); sh[s] = g
    const armTex = s === 'L' ? (tt.armL ?? tt.arm) : (tt.armR ?? tt.arm)
    const mLimb = [clothMat(armTex), clothMat(armTex), clothMat(tt.cap), skinMat, clothMat(armTex), clothMat(armTex)]
    armMats[s] = { all: mLimb }
    const limb = createBendableLimb(aw, 2.0, aw, 0.5, -0.5, 0.40, woman ? 0.12 : 0.07, mLimb, 22)
    g.add(limb.mesh)
    armLimbs[s] = limb

    const upCol = new T.Mesh(new T.BoxGeometry(aw * 0.94, 0.95, aw * 0.94), new T.MeshBasicMaterial({ visible: false }))
    upCol.position.y = 0; g.add(upCol)

    const af = new T.Group(); g.add(af); armFrames[s] = af
    const el = new T.Group(); el.position.y = -0.5; g.add(el); elbow[s] = el // compatibility handle for act.js
    const loCol = new T.Mesh(new T.BoxGeometry(aw * 0.92, 0.94, aw * 0.92), new T.MeshBasicMaterial({ visible: false }))
    loCol.position.y = -0.02; af.add(loCol)

    parts['arm' + s] = upCol
    parts['forearm' + s] = loCol
    parts['armMesh' + s] = limb.mesh
    // The grip: the palm at the end of the bent forearm. Held props are parented here (attach.js), so they follow
    // every joint of the arm, including the elbow bend, with no per-frame copying. +z is the palm's forward.
    const grip = new T.Group(); grip.name = 'grip' + s; grip.position.set(0, -0.5, 0); af.add(grip); sockets['hand' + s] = grip
  }

  // Neck (supports cartoon vertical/forward stretch) & Head
  const neck = new T.Group(); neck.position.y = 2; body.add(neck)
  const neckCol = new T.Mesh(new T.CylinderGeometry(0.28, 0.3, 1, 14), skinMat)
  neckCol.position.y = 0.5; neckCol.visible = false; neck.add(neckCol)
  const headPivot = new T.Group(); headPivot.position.y = 0.56; neck.add(headPivot)
  { const hs = new T.Group(); hs.name = 'headTop'; hs.position.y = 0.62; headPivot.add(hs); sockets.head = hs
    const fr = new T.Group(); fr.name = 'chest'; fr.position.set(0, 1.2, 0.52); body.add(fr); sockets.torso = fr
    const bk = new T.Group(); bk.name = 'back'; bk.position.set(0, 1.2, -0.52); bk.rotation.y = Math.PI; body.add(bk); sockets.back = bk }

  const faces = {}
  const headMat = new T.MeshPhysicalMaterial({ roughness: 0.48, metalness: 0, clearcoat: 0.14, clearcoatRoughness: 0.32 })
  let talkKey = ''
  const faceOpts = {
    faceStyle: o.faceStyle ?? globalThis.FK_RENDER?.faceStyle ?? 'cartoon',   // story.render.faceStyle sets the default for the whole cast
    irisColor: o.irisColor ?? '#5b3c24',
    eyeGlow: o.eyeGlow ?? 0,
    lash: o.lash,
    tear: false,
    blush: false,
    sweat: false,
    soot: false,
    slot: false,
  }
  const showFace = () => {
    const talk = talkKey && LIPSYNC_FACES.has(C.face) ? { level: Number(talkKey[0]), shape: talkKey.slice(1) } : null
    const k = [C.face, talkKey, faceOpts.faceStyle, faceOpts.irisColor, faceOpts.eyeGlow, faceOpts.tear, faceOpts.blush, faceOpts.sweat, faceOpts.soot, faceOpts.slot].join('|')
    // capped cache (local change): keep the 8 most recent face textures per character and free the rest,
    // otherwise every face/lip combination stays in memory and long videos run out of it on machines without a graphics card
    if (faces[k]) { const v = faces[k]; delete faces[k]; faces[k] = v }
    else {
      faces[k] = buildFaceTexture(skin, C.face, { ...faceOpts, talk })
      const keys = Object.keys(faces)
      while (keys.length > 8) { const old = keys.shift(); if (faces[old] !== headMat.map) { faces[old].image.width = 0; faces[old].dispose() } delete faces[old] }
    }
    headMat.map = faces[k]
    if (faceOpts.eyeGlow > 0) {
      headMat.emissive = new T.Color(faceOpts.irisColor)
      headMat.emissiveMap = faces[k]
      headMat.emissiveIntensity = 0.35 * faceOpts.eyeGlow
    } else {
      headMat.emissiveIntensity = 0
    }
    headMat.needsUpdate = true
  }

  const head = new T.Mesh(headGeometry(), headMat)
  head.rotation.y = Math.PI; head.castShadow = true; headPivot.add(head)
  parts.head = head

  const hairG = buildUgcHair(o.hair); headPivot.add(hairG)

  // Wearables factory
  const gm = (color, rough = 0.45) => new T.MeshPhysicalMaterial({ color, roughness: rough, clearcoat: 0.12 })
  const cyl = (rt, rb, h, color, seg = 24) => { const m = new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg), gm(color)); m.castShadow = true; return m }
  const blk = (w, h, d, color) => { const m = new T.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(0.05, h / 3)), gm(color)); m.castShadow = true; return m }

  const GEAR = {
    hardhat: (c = '#f2c230') => { const g = new T.Group(), dome = new T.Mesh(new T.SphereGeometry(0.7, 24, 14, 0, 6.283, 0, 1.571), gm(c)); dome.scale.y = 0.78; dome.position.y = 0.42; const brim = cyl(0.8, 0.8, 0.08, c); brim.position.set(0, 0.42, 0.12); const rib = blk(0.16, 0.5, 1.3, c); rib.position.y = 0.7; g.add(dome, brim, rib); return g },
    fireHelmet: (c = '#d8322c') => { const g = new T.Group(), dome = new T.Mesh(new T.SphereGeometry(0.72, 24, 14, 0, 6.283, 0, 1.571), gm(c)); dome.scale.y = 0.8; dome.position.y = 0.44; const brim = cyl(0.95, 1.0, 0.08, c); brim.position.set(0, 0.42, -0.1); const badge = blk(0.36, 0.36, 0.06, '#f2c230'); badge.position.set(0, 0.66, 0.66); g.add(dome, brim, badge); return g },
    propellerHat: () => { const g = new T.Group(); const cols = ['#d8322c', '#2f7de8', '#f2c230', '#2e9c6a']; for (let i = 0; i < 4; i++) { const s = new T.Mesh(new T.SphereGeometry(0.69, 14, 10, (i * Math.PI) / 2, Math.PI / 2, 0, Math.PI / 2), gm(cols[i])); s.position.y = 0.42; g.add(s) } const pin = cyl(0.05, 0.05, 0.2, '#222'); pin.position.y = 1.15; const prop = blk(1.1, 0.04, 0.16, '#2e9c6a'); prop.position.y = 1.24; g.add(pin, prop); return g },
    army: (c = '#4b5320') => { const g = new T.Group(), dome = new T.Mesh(new T.SphereGeometry(0.74, 24, 14, 0, 6.283, 0, 1.571), gm(c)); dome.scale.y = 0.72; dome.position.y = 0.36; const brim = cyl(0.84, 0.84, 0.06, c); brim.position.y = 0.36; g.add(dome, brim); return g },
    cap: (c = '#d8322c') => { const g = new T.Group(), dome = new T.Mesh(new T.SphereGeometry(0.68, 24, 14, 0, 6.283, 0, 1.571), gm(c)); dome.scale.y = 0.7; dome.position.y = 0.4; const bill = blk(0.9, 0.07, 0.7, c); bill.position.set(0, 0.44, 0.86); g.add(dome, bill); return g },
    tophat: (c = '#1c1c22', band = '#d8322c') => { const g = new T.Group(), brim = cyl(1.0, 1.0, 0.08, c), top = cyl(0.62, 0.62, 1.0, c), b = cyl(0.64, 0.64, 0.18, band); brim.position.y = 0.6; top.position.y = 1.12; b.position.y = 0.74; g.add(brim, top, b); return g },
    fedora: (c = '#22242c', band = '#d8322c') => { const g = new T.Group(), brim = cyl(1.05, 1.05, 0.08, c), top = cyl(0.6, 0.7, 0.55, c), b = cyl(0.71, 0.71, 0.14, band); brim.position.y = 0.6; top.position.y = 0.9; b.position.y = 0.72; g.add(brim, top, b); return g },
    cowboy: (c = '#a9794a', band = '#5d381a') => { const g = new T.Group(), brim = cyl(1.3, 1.3, 0.08, c), top = cyl(0.52, 0.68, 0.7, c), b = cyl(0.69, 0.69, 0.12, band); brim.position.y = 0.6; brim.scale.z = 0.8; top.position.y = 0.96; b.position.y = 0.7; g.add(brim, top, b); return g },
    beanie: (c = '#2f7de8') => { const g = new T.Group(), dome = new T.Mesh(new T.SphereGeometry(0.69, 24, 14, 0, 6.283, 0, 1.571), gm(c, 0.85)); dome.position.y = 0.3; const cuff = cyl(0.7, 0.7, 0.22, c); cuff.position.y = 0.36; const pom = new T.Mesh(new T.SphereGeometry(0.2, 14, 10), gm('#ffffff', 0.9)); pom.position.y = 1.02; g.add(dome, cuff, pom); return g },
    crown: (c = '#f2c230') => { const g = new T.Group(), ring = cyl(0.6, 0.6, 0.3, c); ring.position.y = 0.72; g.add(ring); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283, p = new T.Mesh(new T.ConeGeometry(0.14, 0.34, 4), gm(c)); p.position.set(Math.sin(a) * 0.5, 1.02, Math.cos(a) * 0.5); g.add(p) } return g },
    glasses: (c = '#1c1c22', lens = '#d8ecff') => { const g = new T.Group(); for (const sx of [-1, 1]) { const rim = new T.Mesh(new T.TorusGeometry(0.21, 0.036, 8, 24), gm(c, 0.25)), l = new T.Mesh(new T.CircleGeometry(0.19, 24), new T.MeshPhysicalMaterial({ color: lens, roughness: 0.1, transparent: true, opacity: 0.45 })); rim.position.set(sx * 0.25, 0.12, 0.64); l.position.set(sx * 0.25, 0.12, 0.635); g.add(rim, l) } const br = blk(0.14, 0.04, 0.04, c); br.position.set(0, 0.14, 0.64); g.add(br); return g },
    mirrorGlasses: (c = '#14151c', lens = '#e6f2ff') => {
      // Iconic reflective round mirror glasses (Ref 2 Lord Vantor)
      const g = new T.Group()
      for (const sx of [-1, 1]) {
        const rim = new T.Mesh(new T.TorusGeometry(0.26, 0.048, 10, 28), gm(c, 0.2))
        const l = new T.Mesh(new T.CircleGeometry(0.245, 28), new T.MeshPhysicalMaterial({ color: lens, metalness: 0.85, roughness: 0.08, clearcoat: 1 }))
        rim.position.set(sx * 0.28, 0.12, 0.66); l.position.set(sx * 0.28, 0.12, 0.65); g.add(rim, l)
      }
      const br = blk(0.14, 0.05, 0.05, c); br.position.set(0, 0.14, 0.66); g.add(br)
      return g
    },
    shades: (c = '#16161c') => { const g = new T.Group(), bar = blk(1.0, 0.24, 0.06, c); bar.position.set(0, 0.14, 0.63); g.add(bar); return g },
    nerd: (c = '#16161c') => { const g = new T.Group(); for (const sx of [-1, 1]) { const top = blk(0.4, 0.05, 0.05, c), bot = blk(0.4, 0.05, 0.05, c), l = blk(0.05, 0.28, 0.05, c), r2 = blk(0.05, 0.28, 0.05, c); top.position.set(sx * 0.26, 0.28, 0.64); bot.position.set(sx * 0.26, 0.02, 0.64); l.position.set(sx * 0.07, 0.15, 0.64); r2.position.set(sx * 0.45, 0.15, 0.64); g.add(top, bot, l, r2) } const br = blk(0.14, 0.05, 0.05, c); br.position.set(0, 0.2, 0.64); g.add(br); return g },
    goggles: (c = '#5a5d63', lens = '#9ad4ff') => { const g = new T.Group(), strap = cyl(0.66, 0.66, 0.16, '#22242c'); strap.position.y = 0.42; g.add(strap); for (const sx of [-1, 1]) { const rim = cyl(0.2, 0.2, 0.12, c, 18), l = cyl(0.15, 0.15, 0.13, lens, 18); rim.rotation.x = l.rotation.x = Math.PI / 2; rim.position.set(sx * 0.24, 0.42, 0.62); l.position.set(sx * 0.24, 0.42, 0.63); g.add(rim, l) } return g },
    headphones: (c = '#22242c', pad = '#d8322c') => { const g = new T.Group(), band = new T.Mesh(new T.TorusGeometry(0.68, 0.06, 8, 28, Math.PI), gm(c)); band.position.y = 0.1; g.add(band); for (const sx of [-1, 1]) { const cup = cyl(0.24, 0.24, 0.16, pad, 18); cup.rotation.z = Math.PI / 2; cup.position.set(sx * 0.7, 0.08, 0); g.add(cup) } return g },
    ears: (c = '#3a3a40', inner = '#f6b7d6') => { const g = new T.Group(); for (const sx of [-1, 1]) { const e = new T.Mesh(new T.ConeGeometry(0.2, 0.46, 4), gm(c)); e.position.set(sx * 0.36, 0.78, 0); e.rotation.set(0, Math.PI / 4, -sx * 0.25); const i = new T.Mesh(new T.ConeGeometry(0.11, 0.3, 4), gm(inner)); i.position.set(sx * 0.36, 0.76, 0.07); i.rotation.copy(e.rotation); g.add(e, i) } return g },
    bunny: (c = '#f4f4f4', inner = '#f6b7d6') => { const g = new T.Group(); for (const sx of [-1, 1]) { const e = blk(0.2, 0.9, 0.12, c); e.position.set(sx * 0.26, 1.04, 0); e.rotation.z = -sx * 0.16; const i = blk(0.1, 0.66, 0.02, inner); i.position.set(sx * 0.26, 1.04, 0.07); i.rotation.z = -sx * 0.16; g.add(e, i) } return g },
    horns: (c = '#e8e2d2') => { const g = new T.Group(); for (const sx of [-1, 1]) { const e = new T.Mesh(new T.ConeGeometry(0.17, 0.72, 10), gm(c)); e.position.set(sx * 0.44, 0.9, 0.1); e.rotation.z = -sx * 0.5; g.add(e) } return g },
    antlers: (c = '#8a5a2c') => { const g = new T.Group(); for (const sx of [-1, 1]) { const a = blk(0.1, 0.8, 0.1, c); a.position.set(sx * 0.36, 0.98, 0); a.rotation.z = -sx * 0.4; const b = blk(0.08, 0.4, 0.08, c); b.position.set(sx * 0.62, 1.12, 0); b.rotation.z = -sx * 1.1; g.add(a, b) } return g },
    mask: (c = '#6b6f7a', muzzle = '#e8e2d2') => { const g = new T.Group(), hood = cyl(0.68, 0.68, 1.26, c); hood.position.y = 0.02; g.add(hood); const mz = blk(0.52, 0.36, 0.3, muzzle); mz.position.set(0, -0.2, 0.74); g.add(mz); return g },
    clips: (c = '#ff8fc8') => { const g = new T.Group(); for (const sx of [-1, 1]) for (const k of [-1, 1]) { const h = new T.Mesh(new T.SphereGeometry(0.1, 10, 8), gm(c)); h.position.set(sx * 0.5 + k * 0.07, 0.42, 0.42); g.add(h) } return g },
    headband: (c = '#b5651d') => { const g = new T.Group(), b = new T.Mesh(new T.TorusGeometry(0.64, 0.09, 8, 28, Math.PI), gm(c, 0.8)); b.position.y = 0.12; g.add(b); return g },
    flower: (c = '#ff5fb0', mid = '#ffd21f') => { const g = new T.Group(); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283, pt = new T.Mesh(new T.SphereGeometry(0.11, 10, 8), gm(c)); pt.position.set(0.5 + Math.cos(a) * 0.13, 0.5 + Math.sin(a) * 0.13, 0.4); g.add(pt) } const m = new T.Mesh(new T.SphereGeometry(0.09, 10, 8), gm(mid)); m.position.set(0.5, 0.5, 0.46); g.add(m); return g },
    halo: (c = '#ffe14a') => { const g = new T.Group(), h = new T.Mesh(new T.TorusGeometry(0.42, 0.05, 8, 28), new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.8 })); h.rotation.x = Math.PI / 2; h.position.y = 1.05; g.add(h); return g },
    hood: (c = '#16161c') => { const g = new T.Group(), top = new T.Mesh(new T.CylinderGeometry(0.66, 0.66, 0.66, 24), gm(c, 0.8)); top.position.y = 0.3; g.add(top); return g },
    slouchy: (c = '#a8322c') => { const g = new T.Group(), dome = new T.Mesh(new T.SphereGeometry(0.72, 24, 14, 0, 6.283, 0, 1.75), gm(c, 0.9)); dome.position.set(0, 0.34, -0.12); g.add(dome); return g },
    bucket: (c = '#22242c') => { const g = new T.Group(), top = cyl(0.6, 0.7, 0.5, c), brim = cyl(0.72, 1.02, 0.26, c); top.position.y = 0.82; brim.position.y = 0.5; g.add(top, brim); return g },
    moustache: (c = '#231d1c') => { const g = new T.Group(); for (const sx of [-1, 1]) { const m = blk(0.26, 0.1, 0.06, c); m.position.set(sx * 0.14, -0.16, 0.64); m.rotation.z = -sx * 0.25; g.add(m) } return g },
    beard: (c = '#231d1c') => { const g = new T.Group(), b = new T.Mesh(new T.CylinderGeometry(0.65, 0.56, 0.3, 24, 1, false, -1.75, 3.5), gm(c, 0.9)); b.position.y = -0.56; g.add(b); return g },
    bow: (c = '#ff5fb0') => { const g = new T.Group(); for (const sx of [-1, 1]) { const w = new T.Mesh(new T.ConeGeometry(0.22, 0.4, 4), gm(c)); w.rotation.z = sx * Math.PI / 2; w.position.set(sx * 0.22, 0.72, 0.1); g.add(w) } return g },
    pendant: (c = '#cfd6e2') => {
      // 3D hoodie drawstring + tiny silver scythe charm (Ref 1 D)
      const g = new T.Group()
      for (const sx of [-1, 1]) { const str = blk(0.05, 0.62, 0.05, '#e8eaee'); str.position.set(sx * 0.18, 1.76, 0.54); str.rotation.z = sx * 0.35; g.add(str) }
      const staff = blk(0.035, 0.48, 0.035, c); staff.position.set(0, 1.48, 0.56); staff.rotation.z = 0.22
      const blade = new T.Mesh(new T.ConeGeometry(0.11, 0.24, 4), gm(c, 0.2)); blade.rotation.z = Math.PI / 2 + 0.3; blade.position.set(0.08, 1.68, 0.56); g.add(staff, blade)
      return g
    },
    cloak: (c = '#14141a') => {
      const g = new T.Group()
      const back = blk(2.08, 3.4, 0.14, c); back.position.set(0, 0.3, -0.62); back.rotation.x = 0.08
      const collar = cyl(0.95, 1.05, 0.38, c); collar.position.set(0, 1.98, -0.05)
      const clasp = cyl(0.14, 0.14, 0.06, '#cfd6e2'); clasp.rotation.x = Math.PI / 2; clasp.position.set(0, 1.84, 0.56)
      g.add(back, collar, clasp); return g
    },
    hoodieStrings: (c = '#f0f2f6') => {
      const g = new T.Group()
      for (const sx of [-1, 1]) { const s = blk(0.05, 0.65, 0.05, c); s.position.set(sx * 0.2, 1.65, 0.54); g.add(s) }
      return g
    },
    necklace: (c = '#cfd4dc', gem = '#6fc7e8') => { const g = new T.Group(); for (let i = 0; i < 11; i++) { const a = (i / 10 - 0.5) * 1.5, b = new T.Mesh(new T.SphereGeometry(0.07, 8, 6), gm(c, 0.25)); b.position.set(Math.sin(a) * 0.55, 1.9 - Math.cos(a) * 0.42 + 0.14, 0.53); g.add(b) } const p = new T.Mesh(new T.OctahedronGeometry(0.13), gm(gem, 0.2)); p.position.set(0, 1.5, 0.56); g.add(p); return g },
    scarf: (c = '#d8322c') => { const g = new T.Group(), w = cyl(0.72, 0.78, 0.32, c); w.position.y = 2.02; const t = blk(0.34, 0.9, 0.12, c); t.position.set(0.34, 1.5, 0.56); g.add(w, t); return g },
    bowtie: (c = '#d8322c') => { const g = new T.Group(); for (const sx of [-1, 1]) { const w = new T.Mesh(new T.ConeGeometry(0.16, 0.3, 4), gm(c)); w.rotation.z = sx * Math.PI / 2; w.position.set(sx * 0.16, 1.82, 0.56); g.add(w) } return g },
    bag: (c = '#8a5a2c', strap = '#5d381a') => { const g = new T.Group(), b = blk(0.7, 0.56, 0.3, c); b.position.set(0.86, 0.5, 0.56); const st = blk(0.09, 2.5, 0.05, strap); st.position.set(0, 1.3, 0.53); st.rotation.z = 0.72; g.add(b, st); return g },
    backpack: (c = '#2f7de8', trim = '#22242c') => { const g = new T.Group(), b = blk(1.3, 1.5, 0.5, c); b.position.set(0, 1.05, -0.76); g.add(b); return g },
    cape: (c = '#c40808') => { const g = new T.Group(), k = blk(1.9, 2.9, 0.08, c); k.position.set(0, 0.55, -0.62); k.rotation.x = 0.1; const col = blk(2.04, 0.2, 1.1, c); col.position.y = 1.96; g.add(k, col); return g },
    wings: (c = '#f4f4f4') => { const g = new T.Group(); for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) { const len = 2.3 - i * 0.26, ang = 1.05 - i * 0.3, f = blk(len, 0.42, 0.07, i % 2 ? c : '#dcdce2'); f.position.set(sx * (0.35 + Math.cos(ang) * len * 0.5), 1.5 + Math.sin(ang) * len * 0.5, -0.62 - i * 0.015); f.rotation.z = sx * ang; g.add(f) } return g },
    badge: (c = '#f2c230') => { const g = new T.Group(), b = cyl(0.2, 0.2, 0.05, c, 6); b.rotation.x = Math.PI / 2; b.position.set(0.52, 1.5, 0.53); g.add(b); return g },
    pet: (c = '#e8792c') => { const g = new T.Group(), b = blk(0.46, 0.4, 0.6, c); b.position.set(1.22, 2.28, 0); const h = blk(0.42, 0.38, 0.4, c); h.position.set(1.22, 2.62, 0.3); g.add(b, h); return g },
    bracelet: (c = '#d9b46a') => { const g = new T.Group(), b = new T.Mesh(new T.TorusGeometry(0.56, 0.07, 8, 4), gm(c, 0.3)); b.rotation.set(Math.PI / 2, 0, Math.PI / 4); b.position.y = -0.62; g.add(b); return g },
    hammer: (c = '#8a5a2c', hdC = '#8d93a3') => { const g = new T.Group(), h = blk(0.14, 1.3, 0.14, c); h.position.y = 0.3; const hd = blk(0.7, 0.34, 0.34, hdC); hd.position.y = 1.0; g.add(h, hd); return g },
    mallet: (c = '#8a5a2c') => { const g = new T.Group(), h = blk(0.16, 2.0, 0.16, c); h.position.y = 0.6; const hd = cyl(0.55, 0.55, 1.2, '#b57b45', 16); hd.rotation.z = Math.PI / 2; hd.position.y = 1.7; g.add(h, hd); return g },
    sword: (c = '#cfd4dc', grip = '#8a5a2c') => { const g = new T.Group(), b = blk(0.16, 1.9, 0.05, c); b.position.y = 1.1; const gd = blk(0.6, 0.1, 0.14, '#f2c230'); gd.position.y = 0.14; const gp = blk(0.12, 0.4, 0.12, grip); gp.position.y = -0.1; g.add(b, gd, gp); return g },
    wand: (c = '#22242c', tip = '#ffe14a') => { const g = new T.Group(), b = blk(0.08, 1.2, 0.08, c); b.position.y = 0.4; const s2 = new T.Mesh(new T.OctahedronGeometry(0.16), new T.MeshStandardMaterial({ color: tip, emissive: tip, emissiveIntensity: 1.5 })); s2.position.y = 1.1; g.add(b, s2); return g },
    phone: (c = '#22242c', screen = '#9ad4ff') => { const g = new T.Group(), b = blk(0.4, 0.74, 0.06, c); b.position.y = 0.22; const sc = new T.Mesh(new T.PlaneGeometry(0.32, 0.6), new T.MeshBasicMaterial({ color: screen })); sc.position.set(0, 0.22, 0.04); g.add(b, sc); return g },
    book: (c = '#2e9c6a') => { const g = new T.Group(), b = blk(0.62, 0.8, 0.16, c); b.position.y = 0.2; g.add(b); return g },
    balloon: (c = '#e8392c') => { const g = new T.Group(), s2 = new T.Mesh(new T.SphereGeometry(0.6, 20, 14), gm(c, 0.25)); s2.scale.y = 1.15; s2.position.y = 3.0; const st = blk(0.03, 2.4, 0.03, '#f4f4f4'); st.position.y = 1.2; g.add(s2, st); return g },
    lollipop: (c = '#ff5fb0') => { const g = new T.Group(), st = blk(0.06, 0.9, 0.06, '#f4f4f4'); st.position.y = 0.3; const s2 = cyl(0.3, 0.3, 0.1, c, 20); s2.rotation.x = Math.PI / 2; s2.position.y = 0.9; g.add(st, s2); return g },
    cardboardSign: (text = 'ANY\nBRENDAS?', bg = '#b59a72', fg = '#1b1815') => {
      const g = new T.Group(), cv = document.createElement('canvas'); cv.width = 512; cv.height = 384; const cx = cv.getContext('2d')
      cx.fillStyle = bg; cx.fillRect(0, 0, 512, 384); cx.fillStyle = fg; cx.font = '900 68px "Comic Sans MS", Montserrat, Arial'; cx.textAlign = 'center'; cx.textBaseline = 'middle'
      const lines = String(text).split('\n'); lines.forEach((l, i) => cx.fillText(l, 256, 192 + (i - (lines.length - 1) / 2) * 86))
      const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace
      const board = new T.Mesh(new T.BoxGeometry(2.4, 1.8, 0.1), [gm(bg), gm(bg), gm(bg), gm(bg), new T.MeshStandardMaterial({ map: t, roughness: 0.9 }), gm(bg)])
      board.position.set(0, 0.4, 0.1); g.add(board); return g
    },
  }

  const C = {
    joints: { sh, elbow, hip, knee, neck, headPivot, body },
    sockets,   // handL, handR, head, torso, back: where props attach (attach.js)
    seed: o.seed ?? [...(o.name ?? 'x')].reduce((h, ch) => h * 31 + ch.charCodeAt(0), 7) % 997,
    posed: {},
    root, parts, name: o.name ?? 'someone', standing: true, airborne: false, allow: [], face: null,
    wear(kind, ...colors) {
      const mk = GEAR[kind]; if (!mk) throw new Error(`wear: unknown "${kind}".`)
      const g = mk(...colors)
      if (ON_BODY.includes(kind)) body.add(g)
      else if (kind === 'bracelet') parts.forearmL.add(g)
      else if (IN_HAND.includes(kind)) { g.scale.setScalar(kind === 'cardboardSign' ? 1 : 1.35); g.position.set(0, -0.5, 0.42); g.rotation.x = kind === 'cardboardSign' ? 0 : Math.PI / 2; elbow.R.add(g) }
      else headPivot.add(g)
      return g
    },
    setFace(name) { if (name !== C.face) { C.face = name; showFace() } },
    setIris(color, glow = 0) { faceOpts.irisColor = color; faceOpts.eyeGlow = glow; showFace() },
    setFaceOpts(extra = {}) { Object.assign(faceOpts, extra); showFace() },
    setWrist(side, text, glow = null) {
      const tex = tt.makeArmTex(text, glow)
      const arr = armMats[side === 'L' ? 'L' : 'R'].all
      for (const i of [0, 1, 4, 5]) { arr[i].map = tex; arr[i].needsUpdate = true }
    },
    speak(m) {
      const level = !m || m.open < 0.12 ? 0 : m.open < 0.4 ? 1 : m.open < 0.7 ? 2 : 3
      const key = level ? `${level}${m.wide > 0.5 ? 'wide' : m.round > 0.2 ? 'round' : 'mid'}` : ''
      if (key !== talkKey) { talkKey = key; showFace() }
    },
    deform({ neck: n = 1, neckBend = 0, torso: ts = [1, 1, 1], squash = 1, wheel = false } = {}) {
      neckCol.visible = n > 1.15
      neckCol.scale.set(1, Math.max(0.01, n - 1), 1); neckCol.position.y = 0.5 * (n - 1)
      headPivot.position.y = 0.56 + (n - 1); headPivot.rotation.x = D(neckBend)
      body.scale.set(ts[0], ts[1], ts[2])
      root.scale.y = root.scale.x * squash
      wheelDisc.visible = !!wheel
      hip.L.visible = hip.R.visible = !wheel
      if (wheel) wheelDisc.rotation.x += 0.4
    },
    pose(p = {}) {
      for (const k in p) if (p[k]) C.posed[k] = 1
      // [pitch forward, roll outward, yaw]: yaw (optional) swings a raised arm across the body (order YXZ; the same as before when yaw is 0)
      const set = (g, a) => { if (a) { g.rotation.order = 'YXZ'; g.rotation.set(-D(a[0] ?? 0), D(a[2] ?? 0), D(a[1] ?? 0)) } }
      set(sh.L, p.armL); set(sh.R, p.armR && [p.armR[0], -(p.armR[1] ?? 0), -(p.armR[2] ?? 0)])
      set(hip.L, p.legL); set(hip.R, p.legR && [p.legR[0], -(p.legR[1] ?? 0)])
      if (p.elbowL !== undefined) elbow.L.rotation.set(-D(p.elbowL[0] ?? p.elbowL), D(p.elbowL[1] ?? 0), 0)
      if (p.elbowR !== undefined) elbow.R.rotation.set(-D(p.elbowR[0] ?? p.elbowR), -D(p.elbowR[1] ?? 0), 0)
      if (p.kneeL !== undefined) knee.L.rotation.x = D(p.kneeL)
      if (p.kneeR !== undefined) knee.R.rotation.x = D(p.kneeR)
      for (const s of ['L', 'R']) {
        if (p['leg' + s] || p['knee' + s] !== undefined) {
          footUp[s] = undefined
          hip[s].position.x = s === 'L' ? 0.5 : -0.5
        }
        const ae = armLimbs[s].updateBend(elbow[s].rotation.x, elbow[s].rotation.y)
        armFrames[s].position.copy(ae.pos); armFrames[s].quaternion.copy(ae.quat)
        const le = legLimbs[s].updateBend(knee[s].rotation.x, 0, footUp[s])
        legFrames[s].position.copy(le.pos); legFrames[s].quaternion.copy(le.quat)
        const sole = parts['sole' + s]
        if (footUp[s]) {
          const up = footUp[s].clone().applyQuaternion(le.quat.clone().invert())
          sole.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), up)
          sole.position.set(0, -LEG.sole, 0).addScaledVector(up, 0.03)
        } else {
          sole.quaternion.identity()
          sole.position.y = -LEG.sole + 0.03
          sole.position.x = sole.position.z = 0
        }
      }
      for (const [g, sx] of [[sh.L, 1], [sh.R, -1]]) g.position.x = sx * (shX + 0.42 * Math.abs(Math.sin(g.rotation.z)))
      if (p.head) neck.rotation.set(D(p.head[0] ?? 0), D(p.head[1] ?? 0), D(p.head[2] ?? 0))
      if (p.torso) body.rotation.set(D(p.torso[0] ?? 0), D(p.torso[1] ?? 0), D(p.torso[2] ?? 0))
    },
    walk(phase, amp = 34, run = 0) {
      C.walking = true
      const a = Math.sin(phase) * amp, ar = Math.abs(D(a))
      const kL = Math.max(0, -Math.sin(phase)) * (14 + 28 * run), kR = Math.max(0, Math.sin(phase)) * (14 + 28 * run)
      C.pose({
        armL: [-a * (1 + 0.15 * run), 2 + 4 * run], armR: [a * (1 + 0.15 * run), 2 + 4 * run],
        elbowL: 10 + 25 * run, elbowR: 10 + 25 * run,
        legL: [a], legR: [-a], kneeL: kL, kneeR: kR,
        torso: [8 * run, Math.sin(phase) * (5 + 3 * run), 0],
        head: [-6 * run, -Math.sin(phase) * 3, 0],
      })
      root.position.y -= Math.max(0, 2 - 2 * Math.cos(ar) - 0.45 * Math.sin(ar)) * root.scale.x
    },
    plantFeet(points, compression) {
      const sc = root.scale.x, maxLength = LEG_TIPS[0].length
      root.updateWorldMatrix(true, false)
      const targets = points.map((p) => root.worldToLocal(new T.Vector3(p[0], p[1] + (2 - maxLength) * sc, p[2])))
      const narrow = Math.max(0, 1 - (targets[0].x - targets[1].x))
      const spread = Math.min(0.17, narrow * 0.55)
      hip.L.position.x = 0.5 + spread
      hip.R.position.x = -0.5 - spread
      targets[0].sub(hip.L.position)
      targets[1].sub(hip.R.position)
      const reachWithFlex = maxLength - Math.min(0.042, compression * 0.9)
      const needed = Math.max(compression, ...targets.map((p) => {
        const reach = Math.sqrt(Math.max(0, reachWithFlex ** 2 - p.x ** 2 - p.z ** 2))
        return -p.y - reach
      }))
      root.position.y -= needed * sc
      for (const [i, side] of ['L', 'R'].entries()) {
        const target = targets[i]
        target.y += needed
        legContact(hip[side], knee[side], target)
        footUp[side] = new T.Vector3(0, 1, 0).applyQuaternion(hip[side].quaternion.clone().invert())
      }
      C.pose({})
    },
    idle(t) {
      const b = Math.sin(t * 1.7 + (o.seed ?? 0)) * 1.4
      C.pose({ armL: [b, 2], armR: [-b, 2], elbowL: 4, elbowR: 4, kneeL: 0, kneeR: 0, head: [0, Math.sin(t * 0.9 + (o.seed ?? 0)) * 4, 0] })
    },
  }
  C.setFace('neutral')
  root.name = C.name; Object.defineProperty(root.userData, 'rig', { value: C, enumerable: false })   // (not enumerable: clone() copies userData as JSON) the validator finds people (and their hands) from the scene graph
  return C
}

const NATURAL_SKINS = ['#f4d1b6', '#ecc3a6', '#e0b08a', '#cfa078', '#b98b68', '#8e6246', '#6b4a36']
const TOY_SKINS = [...NATURAL_SKINS, '#f4f4f4', '#f5cd30', '#b9bcc2', '#7fbf6a', '#6fc7e8']
const CLOTH = ['#c40808', '#0d69ac', '#2e9c6a', '#f2b233', '#7d5bd6', '#f07a1a', '#e2574c', '#19b6a6', '#ff5fb0', '#3d6fd6', '#5a5d63', '#1c1c22', '#f4f4f4', '#8a5a2c', '#2f5fa8', '#a8404c']
const LEGS = ['#1c2a4a', '#22242c', '#3a3340', '#4b974b', '#5a5f6a', '#6b4a34', '#a8404c', '#2b2f3c', '#3b3526']
const HAIRC = ['#231d1c', '#3a2620', '#5b4636', '#b5651d', '#e2491f', '#e9d18a', '#8d8f96', '#c9562a', '#1f1c20']

export function someone(seed, overrides = {}) {
  const r = rng(seed * 31 + 7), pick = (a) => a[Math.floor(r() * a.length)]
  const kind = pick(['tee', 'tee', 'hoodie', 'hoodie', 'jacket', 'zip', 'denim', 'plaid', 'varsity', 'uniform', 'stripes'])
  const color = pick(CLOTH), inner = pick(['#f4f4f4', '#f4f4f4', '#1c1c22', pick(CLOTH)])
  const top = { kind, color, inner, print: 'none', stripes: r() < 0.5, text: 'ABCDEFGHJKLMNPRSTUVWXYZ'[Math.floor(r() * 23)], ink: pick(CLOTH), tie: pick(CLOTH) }
  const pants = { kind: pick(['jeans', 'jeans', 'plain', 'plain', 'stripe', 'shorts', 'skirt']), color: pick(LEGS), shoes: pick(['#f2f2f2', '#22242c', '#d8322c', '#6b4a34', undefined]), sole: pick(['#22242c', '#f2f2f2', undefined]) }
  const hatOnly = r() < 0.25, hair = hatOnly ? { style: 'none' } : { style: pick(['anime_spiky', 'pompadour', 'long_bangs', 'bob', 'parted_bangs', 'bun']), color: pick(HAIRC), seed: Math.floor(r() * 99) }
  const skins = overrides.toySkins ? TOY_SKINS : NATURAL_SKINS
  const look = { name: 'someone' + seed, rig: r() < 0.35 ? 'woman' : 'r6', faceStyle: globalThis.FK_RENDER?.faceStyle ?? (r() < 0.3 ? 'anime' : 'cartoon'), irisColor: pick(['#5b3c24', '#2e86de', '#3caa6e', '#4b5563']), skin: pick(skins), top, pants, hair, scale: 0.88 + r() * 0.22, seed, ...overrides }
  const c = Classic(look), worn = []
  if (hatOnly || r() < 0.16) { const h = pick(['cap', 'beanie', 'hardhat', 'fedora', 'cowboy', 'tophat']); if (look.hair.style === 'none' || h === 'cap' || h === 'beanie') { c.wear(h, pick(CLOTH)); worn.push(h) } }
  if (r() < 0.2) { const g = pick(['glasses', 'nerd', 'headphones', 'bow', 'clips', 'flower']); c.wear(g); worn.push(g) }
  if (r() < 0.25) { const g = pick(['necklace', 'scarf', 'bag', 'backpack', 'badge', 'bowtie']); c.wear(g, pick(CLOTH)); worn.push(g) }
  c.look = { ...look, worn }
  return c
}
