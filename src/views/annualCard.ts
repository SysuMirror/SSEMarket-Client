import type { AnnualReportData } from '@/api/info/getAnnualReport'

type PublicStats = Pick<AnnualReportData, 'days' | 'reads' | 'posts' | 'comments' | 'likes' | 'received' | 'asOf'>

// All measurements use a 540 × 720 artboard. Draw at double resolution for sharing.
export function makeAnnualCard(data: PublicStats, title: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1440
  const c = canvas.getContext('2d')!
  c.scale(2, 2)
  const gold = '#ffcf88'
  const ink = '#17162e'
  const paper = '#ffedc9'
  function label(text: string, x: number, y: number, size: number, color: string, weight = 600, width = 480) {
    c.font = weight + ' ' + size + 'px "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif'
    c.textAlign = 'center'
    c.fillStyle = color
    c.fillText(text, x, y, width)
  }
  function shape(d: string, color: string) {
    c.fillStyle = color
    c.fill(new Path2D(d))
  }
  function circle(x: number, y: number, radius: number, color: string) {
    c.beginPath()
    c.arc(x, y, radius, 0, Math.PI * 2)
    c.fillStyle = color
    c.fill()
  }
  function star(x: number, y: number, r: number) {
    c.save()
    c.translate(x, y)
    c.scale(r, r)
    shape('M0 -1.3 Q.1 -.1 1 0 Q.1 .1 0 1.3 Q-.1 .1 -1 0 Q-.1 -.1 0 -1.3', gold)
    c.restore()
  }
  const sky = c.createLinearGradient(0, 0, 0, 540)
  sky.addColorStop(0, '#11152f')
  sky.addColorStop(.52, '#343061')
  sky.addColorStop(.8, '#ac5e61')
  sky.addColorStop(1, ink)
  c.fillStyle = sky
  c.fillRect(0, 0, 540, 720)
  for (let i = 1; i <= 88; i++) {
    const x = (i * 137.51) % 540
    const y = (i * i * 27.15) % 370
    if (x < 62 || x > 478 || y > 210)
      circle(x, y, .5 + i % 3 * .38, '#ffe9b994')
  }
  star(71, 99, 6)
  star(463, 151, 9)
  star(133, 256, 9)
  star(380, 217, 5)
  star(432, 263, 3)
  star(96, 202, 3)
  label('S S E   M A R K E T     /     2 0 2 6', 270, 48, 13, gold)
  label(title, 270, 132, 61, paper, 900)
  const lines: Record<string, string> = {
    故事摊主: '我在集市摆了一个讲故事的摊。',
    接话高手: '路过一句有趣的话，就想接上下一句。',
    掌灯人: '每一个赞，都是我点亮的小灯。',
    自在漫游者: '不赶时间，慢慢逛完这一年。',
    初来旅人: '刚到集市，故事从这一页开始。',
  }
  label(lines[title] || '集市夜游手记', 270, 176, 18, '#f5dbd3', 400)
  // Rooftops, moon and a cat perched on the ticket.
  circle(270, 311, 112, '#ffce8513')
  circle(270, 311, 95, '#ffce8526')
  circle(270, 311, 83, '#ffe4a1')
  shape('M0 300L90 263 204 341 302 347 455 262 540 302V438H0Z', '#483560')
  for (let i = 0; i < 14; i++) {
    const x = i * 40 - 8
    const y = 335 + Math.sin(i * 3.7) * 26 - Math.abs(i - 6) * 6
    c.fillStyle = '#262046'
    c.fillRect(x, y, 42, 112)
    for (let j = 0; j < 6; j++) {
      c.fillStyle = (i * 5 + j) % 3 ? '#ffbd75' : '#493858'
      c.fillRect(x + 7 + (j % 3) * 11, y + 9 + Math.floor(j / 3) * 16, 5, 9)
    }
  }
  shape('M0 342 Q123 309 270 348 Q418 313 540 334 V720H0Z', ink)
  c.lineCap = 'round'
  c.strokeStyle = '#101129'
  c.lineWidth = 13
  c.stroke(new Path2D('M298 356 Q362 370 350 321'))
  shape('M217 373 Q212 335 230 311 Q216 290 226 251 L253 267 Q270 263 287 267 L314 251 Q324 291 310 311 Q328 340 323 373Z', '#101129')
  c.lineWidth = 8
  c.strokeStyle = '#ff8362'
  c.stroke(new Path2D('M229 313 Q270 323 311 313'))
  circle(270, 320, 6, gold)
  for (const x of [251,289]) {
    c.beginPath()
    c.ellipse(x, 291, 4.7, 8, 0, 0, 2 * Math.PI)
    c.fillStyle = '#ffe6a5'
    c.fill()
  }
  shape('M249 254 L242 230 259 241 270 222 281 241 298 230 291 254Z', '#ffba55')
  circle(270, 245, 3, '#b04a38')
  // Ticket with a tear line and a decorative barcode unrelated to the account.
  c.beginPath()
  c.roundRect(30, 366, 480, 306, 16)
  c.fillStyle = paper
  c.fill()
  for (const x of [30,510]) circle(x, 596, 11, ink)
  for (const x of [240,300]) {
    c.beginPath()
    c.roundRect(x - 12, 352, 24, 25, 11)
    c.fillStyle = '#101129'
    c.fill()
  }
  label('集 市 夜 游 手 记', 270, 408, 16, '#894533')
  c.fillStyle = '#ca9f73'
  c.fillRect(65, 401, 107, 1)
  c.fillRect(368, 401, 107, 1)
  for (const x of [195,345]) c.fillRect(x, 435, 1, 132)
  const stats = [
    ['看帖天数', data.days], ['看过的帖子', data.reads], ['发帖', data.posts],
    ['评论与回复', data.comments], ['送出点赞', data.likes], ['帖子获赞', data.received],
  ] as const
  stats.forEach(([name, value], i) => {
    const x = 120 + (i % 3) * 150
    const y = i < 3 ? 462 : 543
    label(value.toLocaleString('en-US'), x, y, 35, ink, 800, 123)
    label(name, x, y + 24, 14, '#79503e', 500)
  })
  c.fillStyle = '#c19a72'
  for (let x = 52; x < 487; x += 11) c.fillRect(x, 596, 6, 1)
  c.fillStyle = ink
  for (let i = 0; i < 42; i++) c.fillRect(62 + i * 4, 619, 1 + (i * i % 5) / 2, 29)
  label('截至 ' + data.asOf.replaceAll('-', '.'), 394, 640, 16, '#71402e')
  return canvas.toDataURL('image/png')
}
