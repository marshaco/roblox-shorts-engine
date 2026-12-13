// The finish (the kit's rt_finish.grade) and the big top-third text. Call grade() first in a scene's overlay().
import { cl } from './core.js'

let VIG = null, SMC = null, BLC = null
/** sat < 1 calms colour: our three.js renders come out more saturated than the kit's Blender renders. */
export const LOOKS = ['none', 'night', 'danger', 'memory', 'grey', 'warm', 'cold']
/**
 * look: a colour mood for the whole frame, like the viral shorts use per scene. 'night' = blue-purple dark,
 * 'danger' = everything red on black (a monster, an alarm), 'memory' = black and white (a flashback, "as it turns out"),
 * 'grey' = washed out, 'warm' = golden hour, 'cold' = blue winter. amount 0..1 blends it in (fade it over a shot).
 */
// The same grade on the graphics card: one shader pass instead of a JavaScript loop over every pixel (about 80 ms a frame
// on a fast laptop, much more on a weak one). Identical maths; falls back to the loop if WebGL is not available.
let GG = null
function gpuGrade(ctx, W, H, bloomCanvas, o, lk) {
  if (GG === false) return false
  if (!GG) { try {
    const cv = Object.assign(document.createElement('canvas'), { width: W, height: H }), gl = cv.getContext('webgl', { preserveDrawingBuffer: true, premultipliedAlpha: false, antialias: false })
    if (!gl) { GG = false; return false }
    const sh = (type, src) => { const x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x }
    const pr = gl.createProgram()
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 p; varying vec2 uv; void main(){ uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }'))
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, `precision highp float; varying vec2 uv; uniform sampler2D src, blm; uniform float sat, lift, bloom, contrast, amount; uniform int lk; uniform vec2 size;
      void main(){ vec2 t = vec2(uv.x, 1.0 - uv.y); vec3 c = pow(texture2D(src, t).rgb, vec3(lift)) * 255.0 + texture2D(blm, t).rgb * 255.0 * bloom;
        float m = (c.r + c.g + c.b) / 3.0; c = ((vec3(m) + (c - vec3(m)) * sat) - 124.0) * contrast + 124.0;
        if (lk > 0) { float l = 0.3 * c.r + 0.59 * c.g + 0.11 * c.b; vec3 k = c;
          if (lk == 1) k = vec3(c.r * 0.5 + l * 0.08, c.g * 0.5 + l * 0.06, c.b * 0.78 + l * 0.2 + 14.0);
          else if (lk == 2) k = vec3(l * 1.25 + 26.0, l * 0.07, l * 0.07);
          else if (lk == 3) k = vec3((l - 118.0) * 1.12 + 126.0);
          else if (lk == 4) k = vec3(l) + (c - vec3(l)) * 0.22;
          else if (lk == 5) k = vec3(c.r * 1.1 + 6.0, c.g, c.b * 0.84);
          else k = vec3(c.r * 0.9, c.g * 0.98, c.b * 1.1 + 6.0);
          c += (k - c) * amount; }
        vec2 q = (t * size - size / 2.0) / (size / 2.0); float r = length(q) / 1.414; float v = 1.0 - 0.11 * pow(clamp((r - 0.45) / 0.55, 0.0, 1.0), 1.5);
        gl_FragColor = vec4(clamp(c * v / 255.0, 0.0, 1.0), 1.0); }`))
    gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr)); gl.useProgram(pr)
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const tex = (unit, name) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.uniform1i(gl.getUniformLocation(pr, name), unit); return t }
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    GG = { cv, gl, pr, t0: tex(0, 'src'), t1: tex(1, 'blm'), u: (n) => gl.getUniformLocation(pr, n) }
    gl.viewport(0, 0, W, H); gl.uniform2f(GG.u('size'), W, H)
  } catch (e) { console.log('colour grade on the graphics card failed, using the slower way: ' + e.message); GG = false; return false } }
  const { gl, cv } = GG
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, GG.t0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ctx.canvas)
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, GG.t1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bloomCanvas)
  for (const k of ['sat', 'lift', 'bloom', 'contrast', 'amount']) gl.uniform1f(GG.u(k), o[k]); gl.uniform1i(GG.u('lk'), lk)
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  ctx.save(); ctx.globalCompositeOperation = 'copy'; ctx.drawImage(cv, 0, 0, W, H); ctx.restore(); return true
}

export function grade(ctx, W, H, { sat = 1.06, look = 'none', amount = 1, lift = 0.96, bloom = 0, contrast = 1.05 } = {}) {
  if (look === 'none' && sat === 1.06 && lift === 0.96 && contrast === 1.05 && bloom === 0 && globalThis.FK_FAST_GRADE) return
  BLC ??= Object.assign(document.createElement('canvas'), { width: W / 4, height: H / 4 })
  if (bloom > 0) {
    SMC ??= Object.assign(document.createElement('canvas'), { width: W / 4, height: H / 4 })
    const sx = SMC.getContext('2d', { willReadFrequently: true }); sx.drawImage(ctx.canvas, 0, 0, W / 4, H / 4)
    const si = sx.getImageData(0, 0, W / 4, H / 4); for (let i = 0; i < si.data.length; i += 4) { const k = cl((Math.max(si.data[i], si.data[i + 1], si.data[i + 2]) - 210) / 45); si.data[i] *= k; si.data[i + 1] *= k; si.data[i + 2] *= k } sx.putImageData(si, 0, 0)
    const bx = BLC.getContext('2d', { willReadFrequently: true }); bx.clearRect(0, 0, W / 4, H / 4); bx.filter = 'blur(12px)'; bx.drawImage(SMC, 0, 0); bx.filter = 'none'
  } else {
    BLC.getContext('2d').clearRect(0, 0, W / 4, H / 4)
  }
  if (globalThis.FK_CPU_GRADE !== true && gpuGrade(ctx, W, H, BLC, { sat, lift, bloom, contrast, amount }, Math.max(0, LOOKS.indexOf(look)))) return
  const bd = bx.getImageData(0, 0, W / 4, H / 4).data, id = ctx.getImageData(0, 0, W, H), d = id.data, src = new Uint8ClampedArray(d), s = Math.max(1, Math.round(W * 0.0016)), bw = W / 4
  if (!VIG) { VIG = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const r = Math.hypot((x - W / 2) / (W / 2), (y - H / 2) / (H / 2)) / 1.414; VIG[y * W + x] = 1 - 0.11 * Math.pow(cl((r - 0.45) / 0.55), 1.5) } }
  const lk = Math.max(0, LOOKS.indexOf(look))
  const LUT = new Float32Array(256); for (let v = 0; v < 256; v++) LUT[v] = 255 * Math.pow(v / 255, lift)
  for (let y = 0; y < H; y++) { const by = Math.min(H / 4 - 1, y >> 2) * bw
    for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, bi = (by + Math.min(bw - 1, x >> 2)) * 4
      let r = LUT[src[i]] + bd[bi] * bloom, g = LUT[src[i + 1]] + bd[bi + 1] * bloom, b = LUT[src[i + 2]] + bd[bi + 2] * bloom
      const m = (r + g + b) / 3; r = ((m + (r - m) * sat) - 124) * contrast + 124; g = ((m + (g - m) * sat) - 124) * contrast + 124; b = ((m + (b - m) * sat) - 124) * contrast + 124
      if (lk) { const l = 0.3 * r + 0.59 * g + 0.11 * b; let R = r, G = g, B = b
        if (lk === 1) { R = r * 0.5 + l * 0.08; G = g * 0.5 + l * 0.06; B = b * 0.78 + l * 0.2 + 14 }
        else if (lk === 2) { R = l * 1.25 + 26; G = l * 0.07; B = l * 0.07 }
        else if (lk === 3) { R = G = B = (l - 118) * 1.12 + 126 }
        else if (lk === 4) { R = l + (r - l) * 0.22; G = l + (g - l) * 0.22; B = l + (b - l) * 0.22 }
        else if (lk === 5) { R = r * 1.1 + 6; G = g * 1.0; B = b * 0.84 }
        else { R = r * 0.9; G = g * 0.98; B = b * 1.1 + 6 }
        r += (R - r) * amount; g += (G - g) * amount; b += (B - b) * amount }
      const v = VIG[y * W + x]; d[i] = r * v; d[i + 1] = g * v; d[i + 2] = b * v } }
  ctx.putImageData(id, 0, 0) }

/** A white (or black) flash frame on a power moment, an impact or a reveal: full at the cut, gone after dur seconds. */
export function flash(ctx, W, H, lt, { dur = 0.15, color = '#fff' } = {}) {
  const a = 1 - lt / dur; if (a <= 0) return
  ctx.save(); ctx.globalAlpha = Math.min(1, a * 1.2); ctx.fillStyle = color; ctx.fillRect(0, 0, W, H); ctx.restore()
}

/** Big words in the top third (the rule on shot 1, a number on a count). accentLine = the line drawn yellow. lt = seconds into the shot (pops in). */
export function bigText(ctx, W, H, lines, lt, accentLine = lines.length > 1 ? lines.length - 1 : -1) {
  const p = Math.min(1, lt / 0.12), short = lines.every((l) => l.length <= 3), s = (short ? W * 0.26 : W * 0.085) * (0.85 + 0.15 * p)
  ctx.save(); ctx.font = `900 ${s}px "Arial Black", Arial`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'
  lines.forEach((ln, i) => { const y = H * (lines.length > 1 ? 0.13 : 0.2) + i * s * 1.08; ctx.lineWidth = s * 0.16; ctx.strokeStyle = '#000'; ctx.strokeText(ln, W / 2, y); ctx.fillStyle = i === accentLine ? '#ffe81e' : '#fff'; ctx.fillText(ln, W / 2, y) })
  ctx.restore()
}
