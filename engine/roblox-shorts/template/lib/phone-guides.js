// Conservative editing guides. App UI placements vary with device and post metadata.
// All coordinates are fractions of the uncropped portrait frame.
const platforms = {
  tiktok: { name: 'TikTok', color: '#67f2d3', top: .125, left: .11, right: .11, controls: .278, controlsTop: .4375, bottom: .344 },
  shorts: { name: 'YouTube Shorts', color: '#ffcb75', top: .15, left: .045, right: .178, controls: .19, controlsTop: .39, bottom: .35 },
}
export function drawPhoneGuides(ctx, w, h, platform) {
  const view = platforms[platform]
  if (!view) return
  const { name, color, top, left, right, controls, controlsTop, bottom } = view
  const path = [[left,top],[1-right,top],[1-right,controlsTop],[1-controls,controlsTop],
    [1-controls,1-bottom],[left,1-bottom]]
  ctx.save()
  ctx.beginPath()
  ctx.rect(0,0,w,h)
  path.forEach(([x,y],i)=>i ? ctx.lineTo(x*w,y*h) : ctx.moveTo(x*w,y*h))
  ctx.closePath()
  ctx.fillStyle='rgba(15,21,30,.56)'
  ctx.fill('evenodd')
  ctx.beginPath()
  path.forEach(([x,y],i)=>i ? ctx.lineTo(x*w,y*h) : ctx.moveTo(x*w,y*h))
  ctx.closePath()
  ctx.strokeStyle=color
  ctx.lineWidth=w*.004
  ctx.stroke()
  ctx.fillStyle=color
  ctx.font='600 '+Math.round(w*.025)+'px Arial, sans-serif'
  ctx.fillText(name+'  ·  Search / header',w*.038,h*.08)
  ctx.fillText('Description / audio / navigation',w*.038,h*.88)
  ctx.translate(w*.968,h*.48)
  ctx.rotate(Math.PI/2)
  ctx.fillText('Interaction buttons',0,0)
  ctx.restore()
}
