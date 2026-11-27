(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory()
  else root.IslandArt = factory()
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict'

  const palettes = {
    D: ['#fff3ca', '#c59963'], C: ['#eaf2bf', '#8ca36c'], B: ['#d8fff0', '#68a897'],
    A: ['#dcf1ff', '#709cc3'], S: ['#f3ddff', '#a48ec0'], SS: ['#ffe5a1', '#e49c58'],
  }

  function ellipse(ctx, x, y, rx, ry, fill) {
    ctx.beginPath()
    if (typeof ctx.ellipse === 'function') ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    else {
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(rx, ry)
      ctx.arc(0, 0, 1, 0, Math.PI * 2)
      ctx.restore()
    }
    ctx.fillStyle = fill
    ctx.fill()
  }

  function shape(ctx, fill, draw, stroke) {
    ctx.beginPath()
    draw()
    ctx.closePath()
    ctx.fillStyle = fill
    ctx.fill()
    if (stroke) {
      ctx.strokeStyle = stroke
      ctx.lineWidth = 1.6
      ctx.stroke()
    }
  }

  function light(ctx, x, y, radius, color) {
    const g = ctx.createRadialGradient(x, y, 1, x, y, radius)
    g.addColorStop(0, color)
    g.addColorStop(1, 'rgba(255,220,143,0)')
    ellipse(ctx, x, y, radius, radius, g)
  }

  function star(ctx, x, y, size, fill) {
    shape(ctx, fill, () => {
      ctx.moveTo(x, y - size)
      ctx.quadraticCurveTo(x + size * .19, y - size * .17, x + size, y)
      ctx.quadraticCurveTo(x + size * .19, y + size * .17, x, y + size)
      ctx.quadraticCurveTo(x - size * .19, y + size * .17, x - size, y)
      ctx.quadraticCurveTo(x - size * .19, y - size * .17, x, y - size)
    })
  }

  function pod(ctx, palette, time) {
    const shell = ctx.createLinearGradient(-50, -90, 54, 70)
    shell.addColorStop(0, '#fffdf0')
    shell.addColorStop(.45, palette[0])
    shell.addColorStop(1, palette[1])
    shape(ctx, shell, () => {
      ctx.moveTo(0, -88)
      ctx.bezierCurveTo(31, -88, 63, -39, 63, 9)
      ctx.bezierCurveTo(65, 44, 39, 66, 2, 66)
      ctx.bezierCurveTo(-37, 66, -64, 45, -63, 11)
      ctx.bezierCurveTo(-63, -32, -30, -88, 0, -88)
    }, 'rgba(255,255,231,.8)')
    ctx.save()
    ctx.clip()
    const gloss = ctx.createLinearGradient(-55, 3, 61, 30)
    gloss.addColorStop(0, 'rgba(255,255,230,.68)')
    gloss.addColorStop(1, 'rgba(255,255,230,.03)')
    shape(ctx, gloss, () => {
      ctx.moveTo(-68, 14)
      ctx.bezierCurveTo(-22, 55, 36, -18, 69, 5)
      ctx.lineTo(70, 73)
      ctx.lineTo(-68, 74)
    })
    for (let i = 0; i < 60; i += 1) {
      const x = Math.sin(i * 48.25) * 60
      const y = Math.cos(i * 21.1) * 75
      ellipse(ctx, x, y, i % 4 ? .85 : 1.7, i % 4 ? .85 : 1.7, 'rgba(122,101,63,.26)')
    }
    light(ctx, -25, -41, 53, 'rgba(255,255,237,.65)')
    ctx.restore()

    const glow = Math.cos(time * 2) * .1 + .9
    ctx.globalAlpha *= glow
    light(ctx, 0, -7, 34, 'rgba(255,212,127,.8)')
    shape(ctx, '#fbf1bd', () => {
      ctx.moveTo(3, -25)
      ctx.bezierCurveTo(-19, -24, -24, 0, -9, 9)
      ctx.bezierCurveTo(4, 18, 17, 7, 18, -1)
      ctx.bezierCurveTo(3, 10, -8, -7, 3, -25)
    }, '#c68d50')
    star(ctx, 14, -15, 6, '#fffdf1')
  }

  function creature(ctx, subject, palette, time) {
    const tide = subject.species === 'tide'
    const cloud = subject.species === 'cloud'
    const evolved = subject.form !== null
    const dark = tide ? '#456e73' : cloud ? '#807099' : '#8b654c'
    const tone = tide ? '#a4d1bd' : cloud ? '#d0bfdc' : palette[0]
    const shades = ctx.createLinearGradient(-30, -45, 49, 72)
    shades.addColorStop(0, '#fffdf1')
    shades.addColorStop(.48, tone)
    shades.addColorStop(1, tide ? '#5b9088' : cloud ? '#8f77ae' : palette[1])
    const ear = ctx.createLinearGradient(-18, -105, 9, 14)
    ear.addColorStop(0, tide ? '#8dc7b2' : cloud ? '#dfd0ed' : '#f9d499')
    ear.addColorStop(1, tone)
    const wing = subject.form === 1 ? '#a6c9af' : '#e4c27b'

    if (evolved || tide) {
      ctx.save()
      ctx.translate(46, 23)
      ctx.rotate(Math.sin(time * 2) * .12)
      shape(ctx, shades, () => {
        ctx.moveTo(-22, 17)
        ctx.bezierCurveTo(18, 15, 24, -53, 47, -44)
        ctx.bezierCurveTo(67, -16, 41, 41, -10, 43)
      }, dark)
      star(ctx, 39, -20, 8, '#f9e0ab')
      ctx.restore()
    }

    for (const direction of [-1, 1]) {
      ctx.save()
      ctx.scale(direction, 1)
      if (!cloud) {
        shape(ctx, ear, () => {
          ctx.moveTo(19, -25)
          ctx.bezierCurveTo(11, -51, tide ? 43 : 19, evolved ? -120 : -104, tide ? 78 : 46, tide ? -60 : -99)
          ctx.bezierCurveTo(tide ? 93 : 72, -77, tide ? 58 : 62, -43, 41, -21)
        }, dark)
        shape(ctx, tide ? 'rgba(237,255,222,.43)' : '#dc9d83', () => {
          ctx.moveTo(29, -32)
          ctx.quadraticCurveTo(22, -69, tide ? 69 : 45, tide ? -60 : -87)
          ctx.quadraticCurveTo(tide ? 65 : 55, -64, 38, -32)
        })
        if (evolved) light(ctx, tide ? 68 : 49, tide ? -58 : -91, 23, 'rgba(255,228,152,.66)')
      } else {
        ellipse(ctx, 53, -40, 24, 29, shades)
        ellipse(ctx, 53, -44, 12, 15, '#ede1f2')
      }
      if (evolved) {
        shape(ctx, wing, () => {
          ctx.moveTo(40, 34)
          ctx.quadraticCurveTo(62, 8, 83, 0)
          ctx.quadraticCurveTo(78, 38, 50, 53)
        }, dark)
      }
      ctx.restore()
    }

    shape(ctx, shades, () => {
      ctx.moveTo(-56, -31)
      ctx.bezierCurveTo(-39, -61, 41, -62, 57, -30)
      ctx.bezierCurveTo(72, -5, 58, 14, 60, 30)
      ctx.bezierCurveTo(67, 63, 25, 71, 1, 70)
      ctx.bezierCurveTo(-31, 69, -65, 65, -61, 36)
      ctx.bezierCurveTo(-57, 19, -72, -7, -56, -31)
    }, dark)

    if (cloud) {
      for (const [x, y, r] of [[-43, -32, 19], [-25, -48, 22], [2, -53, 23], [33, -46, 20], [48, -30, 17]]) {
        ellipse(ctx, x, y, r, r, shades)
      }
    }
    ellipse(ctx, 0, 37, 33, 23, 'rgba(255,252,227,.77)')
    const blink = time % 4.6 > 4.46
    for (const side of [-1, 1]) {
      ellipse(ctx, side * 22, -5, 5.5, blink ? 1.2 : 7.9, '#373735')
      if (!blink) ellipse(ctx, side * 22 - 1.5, -8, 1.7, 2, '#fff9dd')
      ellipse(ctx, side * 36, 7, 9, 4.5, 'rgba(199,106,104,.36)')
      ellipse(ctx, side * 31, 61, 17, 8, shades)
    }
    ellipse(ctx, 0, 4, 3, 2.4, '#6c5550')
    ctx.beginPath()
    ctx.moveTo(-7, 9)
    ctx.quadraticCurveTo(0, 17, 7, 9)
    ctx.strokeStyle = '#715853'
    ctx.lineWidth = 1.7
    ctx.stroke()
    if (evolved) {
      light(ctx, 0, -40, 26, 'rgba(255,230,163,.78)')
      star(ctx, 0, -39, 14, '#fff0bc')
    } else {
      star(ctx, 2, -27, 7.5, cloud ? '#fff4dc' : '#e6ad66')
    }
    if (subject.grade === 'S' || subject.grade === 'SS') {
      star(ctx, -49, 28, 5, '#fff3bd')
      star(ctx, 48, 29, 5, '#fff3bd')
    }
  }

  function paint(ctx, subject, x, y, scale, time = 0, particles = true) {
    if (!subject) return
    const palette = palettes[subject.grade] || palettes.D
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(scale, scale)
    ellipse(ctx, 2, 69, 67, 11, 'rgba(12,24,22,.36)')
    if (particles) {
      light(ctx, 0, 4, 111, 'rgba(255,220,143,.26)')
      for (let i = 0; i < 12; i += 1) {
        const px = Math.sin((i + 1) * 9.7) * 122
        const py = Math.cos((i + 1) * 4.2) * 90 + Math.sin(time + i) * 7
        star(ctx, px, py, i % 3 === 0 ? 4.5 : 2.1, 'rgba(255,232,158,.75)')
      }
    }
    ctx.translate(0, Math.sin(time * 2) * 3)
    if (Object.prototype.hasOwnProperty.call(subject, 'species')) creature(ctx, subject, palette, time)
    else pod(ctx, palette, time)
    ctx.restore()
  }

  return { paint }
})
