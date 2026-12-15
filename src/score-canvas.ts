import { tr } from './i18n'
import type { CardData } from './card-data'
import logo from '../brand/mark.svg?inline'

const mark = new Image()
mark.src = logo
export const ready = () => mark.decode()
const white = '#f1f5fc',
  dim = '#97a6bd',
  gold = '#f2c675',
  green = '#abd384'
const mono = '"Cascadia Code",Consolas,monospace',
  ui = '"Segoe UI","Microsoft YaHei UI",sans-serif'

export function paintScore(canvas: HTMLCanvasElement, card: CardData) {
  const c = canvas.getContext('2d')!
  function box(
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    fill: string | CanvasGradient,
    border?: string,
  ) {
    c.beginPath()
    c.roundRect(x, y, w, h, r)
    c.fillStyle = fill
    c.fill()
    if (border) {
      c.lineWidth = 1.5
      c.strokeStyle = border
      c.stroke()
    }
  }
  function stroke(x: number, y: number, x2: number, y2: number, color: string, width = 1) {
    c.beginPath()
    c.strokeStyle = color
    c.lineWidth = width
    c.moveTo(x, y)
    c.lineTo(x2, y2)
    c.stroke()
  }
  function label(
    text: string,
    x: number,
    y: number,
    size: number,
    color: string | CanvasGradient = white,
    weight = 500,
    max = 500,
    family = ui,
    align: CanvasTextAlign = 'left',
  ) {
    c.font = weight + ' ' + size + 'px ' + family
    c.textAlign = align
    c.fillStyle = color
    c.fillText(text, x, y, max)
  }
  const fill = c.createLinearGradient(0, 0, 1200, 630)
  fill.addColorStop(0, '#14171e')
  fill.addColorStop(0.58, '#1a1e27')
  fill.addColorStop(1, '#12151b')
  box(0, 0, 1200, 630, 0, fill)
  for (let x = 0; x < 1200; x += 40) stroke(x, 0, x, 630, '#b5cbfe06')
  for (let y = 0; y < 630; y += 40) stroke(0, y, 1200, y, '#b5cbfe06')
  box(20, 20, 1160, 590, 18, 'transparent', '#303846')
  const edge = c.createLinearGradient(40, 0, 1160, 0)
  for (const [p, col] of [
    [0, '#e5c07b00'],
    [0.25, gold],
    [0.6, '#ffe7a8'],
    [0.85, '#e86e45'],
    [1, '#d45b3000'],
  ] as const)
    edge.addColorStop(p, col)
  box(38, 20, 1124, 3, 1, edge)
  c.drawImage(mark, 53, 51, 39, 39)
  label('Flintstroke', 100, 79, 25, white, 700)
  let right = 1144
  function pill(text: string, length: number, highlight = false) {
    right -= length
    box(right, 54, length, 34, 17, highlight ? '#342a1b' : '#222936', highlight ? '#d1a652' : '#384457')
    label(text, right + length / 2, 76, 14, highlight ? gold : white, 650, length - 20, ui, 'center')
    right -= 10
  }
  if (card.best) pill('★   ' + tr('studio.personal'), 166, true)
  pill(card.mode, 229)
  pill(card.language, Math.max(76, card.language.length * 8 + 30))
  if (card.title) {
    stroke(252, 56, 252, 85, '#434f65')
    const end = right - (card.sample ? 90 : 5)
    label(card.title, 270, 77, 16, '#c7d6eb', 600, end - 270)
    if (card.sample) {
      box(end + 6, 59, 82, 24, 12, '#232b38', '#354053')
      label(tr('studio.sample'), end + 47, 76, 12, dim, 500, 70, ui, 'center')
    }
  }
  label(tr('studio.duration'), 57, 162, 15, dim, 700, 540)
  const ink = c.createLinearGradient(0, 190, 0, 280)
  ink.addColorStop(0, '#ffe6a2')
  ink.addColorStop(1, '#e2ae54')
  c.save()
  c.shadowBlur = 32
  c.shadowColor = '#e9ab4938'
  label(card.time, 52, 273, 118, ink, 700, 553, mono)
  c.restore()
  box(59, 301, 10, 10, 5, green)
  label(card.complete, 78, 312, 15, green, 600, 490)
  const cells = [
    [tr('practice.accuracy'), card.acc, tr('practice.accuracyHint')],
    [tr('practice.output'), card.cpm, tr('practice.outputHint')],
    [tr('common.physical'), card.kps, tr('practice.repeatHint')],
  ]
  cells.forEach(([title, value, detail], i) => {
    const x = 56 + i * 186
    box(x, 352, 172, 154, 15, '#1c212b', '#303b4b')
    label(title.toLocaleUpperCase(), x + 18, 385, 13, dim, 700, 137)
    label(value, x + 18, 444, 40, white, 700, 139, mono)
    label(detail, x + 18, 483, 12, dim, 400, 140)
  })
  box(632, 136, 512, 370, 16, '#1a1f28', '#303b4b')
  label(tr('studio.rhythm'), 658, 170, 15, dim, 700, 192)
  const rates = card.rates
  if (rates.length) {
    const peak = Math.max(...rates, 1),
      limit = Math.ceil((peak * 1.1) / 50) * 50
    const l = 688,
      top = 210,
      bottom = 420,
      w = 428
    const y = (v: number) => bottom - ((bottom - top) * v) / limit
    label(tr('studio.avg') + ' ' + card.cpm, 958, 170, 13, dim, 500, 94, mono, 'right')
    label(tr('studio.peak') + ' ' + peak + ' CPM', 1118, 170, 13, gold, 600, 148, mono, 'right')
    for (let i = 0; i <= 4; i++) {
      const line = bottom - ((bottom - top) * i) / 4
      stroke(l, line, l + w, line, '#303848')
      label(String(Math.round((limit * i) / 4)), l - 9, line + 4, 11, dim, 400, 36, mono, 'right')
      label(
        ((card.seconds * i) / 4).toFixed(1) + 's',
        l + (w * i) / 4,
        447,
        11,
        dim,
        400,
        74,
        mono,
        i === 0 ? 'left' : i === 4 ? 'right' : 'center',
      )
    }
    const avg = Math.max(top, Math.min(bottom, y(Number(card.cpm) || 0)))
    c.setLineDash([6, 6])
    stroke(l, avg, l + w, avg, '#aa804a')
    c.setLineDash([])
    const path = new Path2D()
    const x = (i: number) => l + (i * w) / (rates.length - 1)
    path.moveTo(l, y(rates[0]))
    for (let i = 1; i < rates.length; i++) {
      const mid = (x(i - 1) + x(i)) / 2
      path.bezierCurveTo(mid, y(rates[i - 1]), mid, y(rates[i]), x(i), y(rates[i]))
    }
    const shade = c.createLinearGradient(0, top, 0, bottom)
    shade.addColorStop(0, '#f2b55e52')
    shade.addColorStop(1, '#d48c2820')
    c.lineWidth = 3
    c.strokeStyle = gold
    c.stroke(path)
    path.lineTo(l + w, bottom)
    path.lineTo(l, bottom)
    path.closePath()
    c.fillStyle = shade
    c.fill(path)
    const px = x(rates.indexOf(peak)),
      py = y(peak),
      tx = Math.max(l + 30, Math.min(l + w - 30, px))
    box(l + w - 4, y(rates.at(-1)!) - 4, 8, 8, 4, green)
    if (px >= l) {
      box(px - 5, py - 5, 10, 10, 5, gold)
      box(tx - 30, py - 30, 60, 20, 4, '#33281b', '#9c793a')
      label(String(peak), tx, py - 15, 12, gold, 700, 49, mono, 'center')
    }
  } else label(tr('studio.low'), 888, 326, 16, dim, 500, 434, ui, 'center')
  stroke(658, 466, 1116, 466, '#303848')
  label(tr('studio.rate'), 658, 489, 12, dim, 400, 446)
  stroke(56, 538, 1144, 538, '#364254')
  label(card.details, 56, 575, 14, '#a7bad5', 500, 740, mono)
  label('Flintstroke · ' + tr('studio.brand'), 1144, 575, 14, dim, 500, 328, mono, 'right')
}
