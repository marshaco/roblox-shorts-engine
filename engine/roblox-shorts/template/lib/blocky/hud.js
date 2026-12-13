// HUD pieces drawn on the 2D overlay (episode 003 v2, reusable): leaderboards, stopwatches, counters, badges, bars,
// stamps, chips, arrows, rings. Our own design: dark rounded panels, Montserrat, country-colour chips. Keep them in the
// top band (y 0.05-0.42 H: captions sit near 0.62 H) and off the right ~12 % (TikTok's buttons).
const FONT = (w, px) => `${w} ${Math.round(px)}px Montserrat, Arial, sans-serif`
const BG = 'rgba(28,31,40,0.92)'
const clamp = (x) => Math.max(0, Math.min(1, x))
/** appear progress 0..1 for an item that starts at t0 (0.25 s pop) */
export const pop = (t, t0, d = 0.25) => clamp((t - t0) / d)
export const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`
export const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

function panel(ctx, x, y, w, h, k = 1) {
  ctx.save(); ctx.globalAlpha *= k; ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 24; ctx.fillStyle = BG
  ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.min(w, h) * 0.14); ctx.fill(); ctx.restore()
}
function scaled(ctx, cx, cy, k, fn) { const s = 0.9 + 0.1 * k; ctx.save(); ctx.globalAlpha *= k; ctx.translate(cx, cy); ctx.scale(s, s); ctx.translate(-cx, -cy); fn(); ctx.restore() }

/** rows: [{ name, color, value }] already sorted; highlight: names that pulse */
export function leaderboard(ctx, W, H, rows, { title = 'LARGEST COUNTRIES', highlight = [], k = 1, t = 0 } = {}) {
  rows = rows.slice(0, 5)
  const w = W * 0.7, rh = H * 0.038, h = rh * (rows.length + 1.4), x = W * 0.12, y = H * 0.07
  scaled(ctx, x + w / 2, y + h / 2, k, () => {
    panel(ctx, x, y, w, h)
    ctx.textBaseline = 'middle'; ctx.fillStyle = '#c9cdd8'; ctx.font = FONT(800, rh * 0.42); ctx.fillText(title, x + rh * 0.5, y + rh * 0.65)
    rows.forEach((r, i) => {
      const ry = y + rh * (1.4 + i), on = highlight.includes(r.name), s = on ? 1 + 0.04 * Math.sin(t * 8) : 1
      ctx.save(); ctx.translate(x + w / 2, ry + rh / 2); ctx.scale(s, s); ctx.translate(-(x + w / 2), -(ry + rh / 2))
      if (on) { ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.beginPath(); ctx.roundRect(x + rh * 0.25, ry + rh * 0.06, w - rh * 0.5, rh * 0.88, rh * 0.2); ctx.fill() }
      ctx.fillStyle = '#ffffff'; ctx.font = FONT(800, rh * 0.5); ctx.fillText(String(i + 1), x + rh * 0.55, ry + rh / 2)
      ctx.fillStyle = r.color; ctx.beginPath(); ctx.roundRect(x + rh * 1.2, ry + rh * 0.22, rh * 0.56, rh * 0.56, rh * 0.12); ctx.fill()
      ctx.fillStyle = '#ffffff'; ctx.font = FONT(800, rh * 0.5); ctx.fillText(r.name, x + rh * 2.05, ry + rh / 2)
      ctx.textAlign = 'right'; ctx.font = FONT(700, rh * 0.48); ctx.fillText(String(r.value), x + w - rh * 0.5, ry + rh / 2); ctx.textAlign = 'left'
      ctx.restore()
    })
  })
}

/** a stopwatch showing secs as m:ss */
export function stopwatch(ctx, W, H, secs, { k = 1 } = {}) {
  const r = W * 0.1, cx = W * 0.47, cy = H * 0.16
  scaled(ctx, cx, cy, k, () => {
    panel(ctx, cx - r * 2.3, cy - r * 1.25, r * 4.6, r * 2.5)
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = r * 0.12; ctx.beginPath(); ctx.arc(cx - r * 1.1, cy, r * 0.8, 0, Math.PI * 2); ctx.stroke()
    ctx.fillStyle = '#ffffff'; ctx.fillRect(cx - r * 1.2, cy - r * 1.2, r * 0.2, r * 0.25)
    const a = (secs / 60) * Math.PI * 2 - Math.PI / 2; ctx.strokeStyle = '#e8322a'; ctx.lineWidth = r * 0.1; ctx.lineCap = 'round'
    ctx.beginPath(); ctx.moveTo(cx - r * 1.1, cy); ctx.lineTo(cx - r * 1.1 + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62); ctx.stroke()
    ctx.fillStyle = '#ffffff'; ctx.textBaseline = 'middle'; ctx.font = FONT(900, r * 0.95); ctx.fillText(mmss(secs), cx - r * 0.05, cy)
  })
}

export function counter(ctx, W, H, label, n, { color = '#2f6fe8', k = 1 } = {}) {
  const h = H * 0.06, cx = W * 0.47, y = H * 0.08
  ctx.save(); ctx.font = FONT(900, h * 0.55); const tw = ctx.measureText(`${label} ${n}`).width; ctx.restore()
  const w = tw + h * 1.6, x = cx - w / 2
  scaled(ctx, cx, y + h / 2, k, () => {
    panel(ctx, x, y, w, h); ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(x + h * 0.3, y + h * 0.3, h * 0.4, h * 0.4, h * 0.08); ctx.fill()
    ctx.textBaseline = 'middle'; ctx.font = FONT(900, h * 0.55); ctx.fillStyle = '#c9cdd8'; ctx.fillText(label, x + h * 0.95, y + h / 2)
    const lw = ctx.measureText(label + ' ').width; ctx.fillStyle = '#ffffff'; ctx.fillText(String(n), x + h * 0.95 + lw, y + h / 2)
  })
}

/** a numbered circle at a screen point */
export function badge(ctx, x, y, text, color, { k = 1, W = 1080 } = {}) {
  if (k <= 0) return
  const r = W * 0.045 * (k < 1 ? 0.6 + 0.6 * k - 0.2 * k * k : 1)
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 14; ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
  ctx.shadowBlur = 0; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = r * 0.16; ctx.stroke()
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = FONT(900, r * (String(text).length > 2 ? 0.75 : 1.05)); ctx.fillText(String(text), x, y + r * 0.04); ctx.restore()
}

/** a horizontal bar filled to frac, with a tick at mark */
export function bar(ctx, W, H, frac, color, { label = '', mark = 0.5, k = 1 } = {}) {
  const w = W * 0.7, h = H * 0.11, x = W * 0.12, y = H * 0.08
  scaled(ctx, x + w / 2, y + h / 2, k, () => {
    panel(ctx, x, y, w, h)
    ctx.fillStyle = '#ffffff'; ctx.textBaseline = 'middle'; ctx.font = FONT(900, h * 0.26); ctx.fillText(label, x + h * 0.25, y + h * 0.28)
    const bx = x + h * 0.25, bw = w - h * 0.5, by = y + h * 0.55, bh = h * 0.28
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, bh * 0.3); ctx.fill()
    ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(bx, by, Math.max(bh * 0.6, bw * clamp(frac)), bh, bh * 0.3); ctx.fill()
    if (mark != null) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.moveTo(bx + bw * mark, by - bh * 0.35); ctx.lineTo(bx + bw * mark, by + bh * 1.35); ctx.stroke(); ctx.setLineDash([])
      ctx.fillStyle = '#c9cdd8'; ctx.font = FONT(700, h * 0.16); ctx.textAlign = 'center'; ctx.fillText(`${Math.round(mark * 100)}%`, bx + bw * mark, by - bh * 0.75); ctx.textAlign = 'left' }
  })
}

/** a calendar card: '1 WEEK LATER' */
export function stamp(ctx, W, H, text, { k = 1 } = {}) {
  const w = W * 0.5, h = H * 0.12, x = W * 0.22, y = H * 0.09
  scaled(ctx, x + w / 2, y + h / 2, k, () => {
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 20; ctx.fillStyle = '#fbf8f0'; ctx.beginPath(); ctx.roundRect(x, y, w, h, h * 0.12); ctx.fill(); ctx.restore()
    ctx.fillStyle = '#e8322a'; ctx.beginPath(); ctx.roundRect(x, y, w, h * 0.3, [h * 0.12, h * 0.12, 0, 0]); ctx.fill()
    for (const s of [0.3, 0.7]) { ctx.fillStyle = '#3a3f47'; ctx.fillRect(x + w * s - 5, y - h * 0.08, 10, h * 0.2) }
    ctx.fillStyle = '#20232b'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; let fs = h * 0.36; ctx.font = FONT(900, fs)
    while (ctx.measureText(text).width > w * 0.9) { fs -= 2; ctx.font = FONT(900, fs) }
    ctx.fillText(text, x + w / 2, y + h * 0.66); ctx.textAlign = 'left'
  })
}

/** a name-tag chip centred at a screen point */
export function chip(ctx, x, y, text, color, { k = 1, W = 1080 } = {}) {
  if (k <= 0) return
  const h = W * 0.085; ctx.save(); ctx.font = FONT(900, h * 0.52); const w = ctx.measureText(text).width + h * 0.9
  scaled(ctx, x, y, k, () => {
    ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 12; ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, h * 0.3); ctx.fill()
    ctx.shadowBlur = 0; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.stroke()
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y + h * 0.03)
  })
  ctx.restore()
}

/** a screen-space arrow from a to b, drawn k of the way */
export function arrow(ctx, a, b, color, k = 1, width = 18) {
  if (k <= 0) return
  const ex = a[0] + (b[0] - a[0]) * k, ey = a[1] + (b[1] - a[1]) * k, ang = Math.atan2(ey - a[1], ex - a[0]), s = width * 2.4
  ctx.save(); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 10
  ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(ex - Math.cos(ang) * s * 0.6, ey - Math.sin(ang) * s * 0.6); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex - Math.cos(ang - 0.5) * s, ey - Math.sin(ang - 0.5) * s); ctx.lineTo(ex - Math.cos(ang + 0.5) * s, ey - Math.sin(ang + 0.5) * s); ctx.closePath(); ctx.fill(); ctx.restore()
}

/** a dashed white pulsing ring */
export function ring(ctx, c, r, t, { W = 1080 } = {}) {
  const p = 1 + 0.05 * Math.sin(t * 6)
  ctx.save(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = W * 0.008; ctx.setLineDash([W * 0.02, W * 0.014]); ctx.beginPath(); ctx.arc(c[0], c[1], r * p, 0, Math.PI * 2); ctx.stroke(); ctx.restore()
}

/** a dashed line between screen points (highlights, the railway, a split) */
export function dashed(ctx, pts, color = '#ffffff', width = 10, k = 1) {
  if (k <= 0 || pts.length < 2) return
  let tot = 0; const seg = []; for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(l); tot += l }
  let left = tot * clamp(k); ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.setLineDash([width * 2.5, width * 1.6]); ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length && left > 0; i++) { const f = Math.min(1, left / seg[i - 1]); ctx.lineTo(pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f); left -= seg[i - 1] }
  ctx.stroke(); ctx.restore()
}

/** cards: 'expand' = a little map, red block in the middle, white arrows outward */
export function card(ctx, W, H, kind, k = 1, o = {}) {
  if (kind !== 'expand' || k <= 0) return
  const w = W * (o.w ?? 0.62), h = w * 0.82, x = W * (o.x ?? 0.16), y = H * (o.y ?? 0.07)
  scaled(ctx, x + w / 2, y + h / 2, k, () => {
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 24; ctx.fillStyle = '#f2ecdc'; ctx.beginPath(); ctx.roundRect(x, y, w, h, w * 0.04); ctx.fill(); ctx.restore()
    ctx.fillStyle = '#20232b'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = FONT(900, h * 0.11); ctx.fillText('EXPAND!', x + w / 2, y + h * 0.1); ctx.textAlign = 'left'
    const cols = 5, rows = 4, gx = x + w * 0.08, gy = y + h * 0.2, cw = (w * 0.84) / cols, chh = (h * 0.74) / rows
    const others = ['#1fc2b0', '#9a3fe0', '#f05aa8', '#2f6fe8', '#f2b822', '#38c23e']
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const mid = c >= 1 && c <= 3 && r >= 1 && r <= 2; ctx.fillStyle = mid ? '#e8322a' : others[(c * 3 + r * 5) % others.length]; ctx.globalAlpha = mid ? 1 : 0.55; ctx.fillRect(gx + c * cw + 3, gy + r * chh + 3, cw - 6, chh - 6) }
    ctx.globalAlpha = 1; const cx = gx + cw * 2.5, cy = gy + chh * 2
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) arrow(ctx, [cx + dx * cw * 0.5, cy + dy * chh * 0.3], [cx + dx * cw * 2.3, cy + dy * chh * 1.8], '#ffffff', 1, W * 0.014)
  })
}
