// Each cross-section runs from -1 to 1 across the width of the ribbon.
(() => {
  const { sin, cos, abs } = Math
  const turn = 2 * Math.PI
  const segments = 32
  const lap = 6000
  const halfWidth = 0.45
  const offset = 0.34 // Leave room for the outer toes beside the trail.
  const up = sin(0.55), forward = cos(0.55)
  const viewWidth = 3.4
  const pixel = 1 / 30
  const spinAt = time => turn * (3/8 - time/4)

  // The shell and claws are pixel art. Each leg reaches its own point on the band.
  const pixels = [
    '..rr...................',
    '.r+...r............rr..',
    'r+r...r.kk...kk.r...+r.',
    'r+rr.rr.kk...kk.r...r+r',
    'rrrrrrs.ww...ww.rr.rr+r',
    '.rrrrs..rr...rr.srrrrrr',
    '..ssr..rrrrrrrrr.srrrr.',
    '....rrrr++rrr++rrrrss..',
    '.....rrrrrrrrrrrrr.....',
    '.....rrrrkrrrkrrrr.....',
    '.....srrrrkkkrrrrs.....',
    '......srrrrrrrrrs......',
    '.......sssssssss.......'
  ]
  const palette = {r:'#ff321b', s:'#ac1010', '+':'#ff9963', k:'#210f12', w:'#fff'}
  function makeShell(rim) {
    const crab = document.createElement('canvas')
    crab.width = pixels[0].length + 2
    crab.height = pixels.length + 2
    const sprite = crab.getContext('2d')
    pixels.forEach((row,y) => {
      for (let x=0; x<row.length; x++) {
        if (row[x] === '.') continue
        sprite.fillStyle = rim ? '#fff' : palette[row[x]]
        if (rim) sprite.fillRect(x,y,3,3)
        else sprite.fillRect(x+1,y+1,1,1)
      }
    })
    return crab
  }
  const outline = makeShell(true), shell = makeShell(false)

  // Project (r cos u, r sin u, w sin(u/2)), where w = 0.45v and r = 1 + w cos(u/2).
  // Going around once reverses the width vector. Twice restores it.
  function section(u, spin) {
    const x = cos(u + spin), y = sin(u + spin)
    const c = cos(u / 2), s = sin(u / 2)
    return {
      x, y: y * up, z: y * forward,
      dx: halfWidth * x * c, dy: halfWidth * (y * up * c - s * forward),
      tx: -y, ty: x * up,
      nx: -x * s, ny: -y * s * up - c * forward,
      facing: c * up - y * s * forward
    }
  }

  function point(p, v) {
    return [p.x + p.dx * v, p.y + p.dy * v]
  }

  // The projected normal at the center of this cross-section sets the crab's
  // upright direction. Resolve its sideways stance along and across the ribbon.
  function stance(time) {
    const u = time * turn
    const p = section(u, spinAt(time))
    const angle = Math.atan2(p.nx, -p.ny)
    const x = cos(angle), y = sin(angle)
    const radius = 1 + halfWidth * offset * cos(u/2)
    return {
      u, angle, center: point(p, offset),
      along: (x * p.tx + y * p.ty) / radius,
      across: (x * p.dx + y * p.dy) / (halfWidth * halfWidth)
    }
  }

  function walk(ctx, time, spin, pose) {
    const [cx, cy] = pose.center
    const x = cos(pose.angle), y = sin(pose.angle)
    const steps = 20
    const joint = (dx, dy) => [cx + pixel * (dx*x - dy*y), cy + pixel * (dx*y + dy*x)]
    ctx.beginPath()
    for (const side of [-1, 1]) {
      // Hold a fixed (u,v) for half a stride, then ease into the next one.
      // Only the viewing angle changes while these toes are planted.
      const shift = side === 1 ? 0.5 : 0
      const cycle = time * steps + shift
      const stride = Math.floor(cycle)
      const fraction = cycle - stride
      const slide = fraction < 0.5 ? 0 : (1 + cos(turn * fraction)) / 2
      const foot = stance((stride + 0.25 + slide - shift) / steps)
      const bend = sin(Math.PI * slide)
      for (let i=0; i<3; i++) {
        const reach = side * (0.105 + i * 0.085)
        const u = foot.u + reach * foot.along
        const v = offset + reach * foot.across
        ctx.moveTo(...joint(side * 3, -5))
        ctx.lineTo(...joint(side * (4.6 + 2.4*i), -(2.8 + 1.35*i + bend)))
        ctx.lineTo(...point(section(u, spin), v))
      }
    }

    // Paint one outline behind both the shell and the articulated legs.
    ctx.translate(cx, cy)
    ctx.rotate(pose.angle)
    ctx.scale(Math.floor(time * steps * 2) % 2 ? -pixel : pixel, pixel)
    ctx.imageSmoothingEnabled = false
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 2.6
    ctx.stroke()
    ctx.drawImage(outline, -outline.width / 2, -16.5)
    ctx.strokeStyle = '#da2715'
    ctx.lineWidth = 1.4
    ctx.stroke()
    ctx.drawImage(shell, -shell.width / 2, -16.5)
  }

  function draw(ctx, ms) {
    const time = ms / lap
    const spin = spinAt(time)
    const phase = time % 2
    const pose = stance(time)
    const rows = Array.from({length: segments * 4 + 1}, (_, i) => section(turn * i / (4 * segments), spin))
    const order = Array.from({length: segments}, (_, i) => i)
    order.sort((i,j) => rows[i*4+2].z - rows[j*4+2].z)

    const {width, height} = ctx.canvas
    ctx.clearRect(0, 0, width, height)
    ctx.save()
    ctx.translate(width / 2, height / 2)
    ctx.scale(width / viewWidth, width / viewWidth)
    ctx.lineCap = ctx.lineJoin = 'round'

    function curve(i, v, color, weight, length = 4) {
      ctx.beginPath()
      ctx.moveTo(...point(rows[i], v))
      for (let j=1; j<=length; j++) ctx.lineTo(...point(rows[i+j], v))
      if (length < 4) ctx.lineTo(...pose.center)
      ctx.lineWidth = weight
      ctx.strokeStyle = color
      ctx.stroke()
    }
    for (const cell of order) {
      const i = 4 * cell
      const light = abs(rows[i+2].facing)
      ctx.fillStyle = ctx.strokeStyle = `rgb(${117+107*light},${157+82*light},255)`
      ctx.beginPath()
      ctx.moveTo(...point(rows[i],-1))
      for (let j=1; j<=4; j++) ctx.lineTo(...point(rows[i+j],-1))
      for (let j=4; j>=0; j--) ctx.lineTo(...point(rows[i+j],1))
      ctx.closePath()
      ctx.lineWidth = 0.012
      ctx.fill()
      ctx.stroke()

      ctx.beginPath()
      ctx.moveTo(...point(rows[i+2], -1))
      ctx.lineTo(...point(rows[i+2], 1))
      ctx.strokeStyle = '#3653ca'
      ctx.lineWidth = 0.016
      ctx.stroke()
      curve(i, 0, '#3653ca', 0.017)
      curve(i,-1, '#071593', 0.038)
      curve(i, 1, '#071593', 0.038)

      // Trace one continuous path on the half-twisted band. The second lap
      // lands on the other half of each cross-section without crossing an edge.
      for (let pass=0; pass<2; pass++) {
        const age = (phase - cell / segments - pass + 2) % 2
        if (age > 1.21) continue
        const v = pass ? -offset : offset
        ctx.globalAlpha = Math.min(1, (1.21 - age) * 1.25)
        curve(i, v, '#ff311b', 0.066, Math.min(4, age * segments * 4))
        ctx.globalAlpha = 1
      }
    }

    walk(ctx, time, spin, pose)
    ctx.restore()
  }

  // The standalone site swaps pages in place. Mount a fresh animation
  // whenever its About button is attached, and release it on navigation.
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  function mount() {
    const button = document.querySelector('.mobius')
    if (!button) return
    const ctx = button.querySelector('canvas').getContext('2d')
    let playing = !motion.matches
    let elapsed = 0, last = null, frame

    function tick(now) {
      if (last === null || now - last >= 1000 / 32) {
        if (last !== null) elapsed += Math.min(now - last, 100)
        last = now
        draw(ctx, elapsed)
      }
      frame = requestAnimationFrame(tick)
    }
    function update() {
      cancelAnimationFrame(frame)
      last = null
      const action = (playing ? 'Pause' : 'Play') + ' Möbius strip animation'
      button.setAttribute('aria-label', action)
      button.title = button.getAttribute('aria-description') + ' Click to ' + (playing ? 'pause.' : 'play.')
      if (playing && !document.hidden) frame = requestAnimationFrame(tick)
    }
    function preference() {
      playing = !motion.matches
      update()
    }
    button.onclick = () => { playing = !playing; update() }
    motion.addEventListener('change', preference)
    document.addEventListener('visibilitychange', update)
    window.addEventListener('leave-article', () => {
      cancelAnimationFrame(frame)
      motion.removeEventListener('change', preference)
      document.removeEventListener('visibilitychange', update)
    }, {once:true})
    draw(ctx, 0)
    update()
  }
  mount()
  window.addEventListener('show-article', mount)
})()
