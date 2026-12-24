<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { getAnnualReport, type AnnualReportData } from '@/api/info/getAnnualReport'
import { useUserStore } from '@/store/userStore'

const { userInfo } = useUserStore()
const data = ref<AnnualReportData>()
const failed = ref(false)
const page = ref(0)
const song = ref<HTMLAudioElement>()
const playing = ref(false)
const notice = ref('')

const title = computed(() => {
  const d = data.value!
  if (d.posts && d.posts >= d.comments) return '故事摊主'
  if (d.comments) return '接话高手'
  if (d.likes) return '掌灯人'
  return d.days ? '自在漫游者' : '初来旅人'
})
const month = ref(0)
const hour = ref(0)
const reveal = ref(false)
const sparks = ref(0)
const colors = ['#343561','#794936','#205560','#81364b','#344b84','#583979','#245475','#863852','#8a4848','#734629','#365278','#79502d']
const cats = [[7,64,0],[77,73,3],[65,54,-10],[6,78,6],[70,18,-14],[75,69,8],[12,58,0],[15,65,-8],[64,59,4],[15,13,-9],[72,67,0],[73,67,5]]
const dateLabel = (date: string) => Number(date.slice(-5,-3)) + ' 月 ' + Number(date.slice(-2)) + ' 日'
const chapters = computed(() => {
  const d = data.value!
  const busiest = d.hours.indexOf(Math.max(...d.hours))
  const pages: { pic: number, heading: string, fact: string, text: string }[] = []
  function add(pic: number, heading: string, fact: string, text: string) {
    pages.push({ pic, heading, fact, text })
  }
  add(0, '集市夜游手记', (userInfo.name || '旅人') + '，晚上好', '小黑猫找到了你今年的票根。一起去逛逛吧。')
  if (d.days) {
    add(1, '今年的第一张入场券', d.first.slice(5).replace('-', ' / '), '从这一天第一次看帖算起，你在 ' + d.days + ' 天里，翻过 ' + d.reads + ' 篇不同的帖子。')
    add(2, '最长的一串脚印', '连续 ' + d.streak + ' 天', '这一年你一共浏览了 ' + d.visits + ' 次，其中 ' + dateLabel(d.bestDate) + ' 一天就看了 ' + d.bestHits + ' 次。')
    add(3, '树上挂了十二盏灯', (month.value + 1) + ' 月 · ' + d.months[month.value] + ' 天', '有 ' + d.months.filter(Boolean).length + ' 个月亮过灯。选一个月份，看看你来了几天。')
    add(4, '最常遇见你的时刻', busiest + ' 点到 ' + (busiest + 1) + ' 点', '“这会儿最容易遇见你。” 这一小时占了全年浏览的 ' + Math.round(d.hours[busiest]*100/d.visits) + '%。')
  }
  if (d.topics.length)
    add(5, '集市里的老地方', reveal.value ? d.topics[0].label : '你最常逛哪一摊？', '只数公开帖子，同一篇看上十遍也只算一次。')
  if (d.posts || d.comments)
    add(6, '借一支羽毛笔', d.posts ? '写下 ' + d.posts + ' 篇帖子' : '你喜欢接着写', '小黑猫把你的 ' + d.comments + ' 条评论和回复装订在一起，书名就叫《再说一句》。')
  if (d.likes || d.received)
    add(7, '纸船载着红气球', d.likes + ' 个赞送出', '其中有 ' + d.authors + ' 位公开署名的帖主收到了你的赞。你自己的帖子也收到了 ' + d.supporters + ' 个人送来的 ' + d.received + ' 个赞。')
  const f = d.favorite
  if (f?.hits)
    add(8, '这一束花送给谁？', f.label || '那位帖主', '今年你有 ' + f.days + ' 天给这位帖主点赞，共 ' + f.hits + ' 次。在你点赞的公开署名帖主中，' + (f.ties > 1 ? '有 ' + f.ties + ' 人并列第一。' : '你给这位的赞最多。'))
  const b = d.bestPost
  if (d.posts && b?.hits)
    add(9, '信箱里最厚的一叠', b.label?.trim() ? '《' + b.label + '》' : dateLabel(b.stamp) + ' 的无题帖', dateLabel(b.stamp) + ' 发出的这篇帖子，今年收到了 ' + b.hits + ' 个赞，在今年的新帖里' + (b.ties > 1 ? '和另外 ' + (b.ties - 1) + ' 篇并列第一。' : '排第一。'))
  if (d.responses)
    add(10, '帖子下的回信', d.visitors + ' 位留言人', '今年有 ' + d.responses + ' 条评论直接写在你的帖子下。这里没算你自己的留言，也没把楼中楼算进去。')
  add(11, '你的集市身份牌', title.value, d.days ? '天亮前，小黑猫把这枚徽章别在了你的衣领上。' : '小黑猫在长桌旁给你留了一个座位。')
  return pages
})
const current = computed(() => chapters.value[page.value])
const last = computed(() => data.value ? chapters.value.length - 1 : 0)
async function load() {
  failed.value = false
  try {
    const d = await getAnnualReport()
    month.value = d.months.indexOf(Math.max(...d.months))
    hour.value = d.hours.indexOf(Math.max(...d.hours))
    data.value = d
  }
  catch { failed.value = true }
}
async function music() {
  notice.value = ''
  try {
    if (song.value?.paused) await song.value.play()
    else song.value?.pause()
  } catch { notice.value = '音乐暂时无法播放' }
}
function step(n: number) {
  if (data.value) page.value = Math.max(0, Math.min(last.value, page.value + n))
}
let y = 0
function swipe(e: TouchEvent) {
  const dy = y - e.changedTouches[0].clientY
  if (Math.abs(dy) > 60 && document.documentElement.scrollHeight <= window.innerHeight + 2)
    step(Math.sign(dy))
}
function keyboard(e: KeyboardEvent) {
  if (['ArrowRight', 'ArrowDown'].includes(e.key)) step(1)
  if (['ArrowLeft', 'ArrowUp'].includes(e.key)) step(-1)
}
async function save() {
  const d = data.value!
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1440
  const ctx = canvas.getContext('2d')!
  const art = new Image()
  art.src = '/market-night.svg'
  try {
    await art.decode()
    ctx.fillStyle = '#181937'
    ctx.fillRect(0, 0, 1080, 1440)
    ctx.drawImage(art, 0, 900, 1080, 540)
    ctx.textAlign = 'center'
    const lines = ['SSE MARKET   /   2026', title.value, '逛集市 ' + d.days + ' 天 · 看过 ' + d.reads + ' 篇帖子', '发帖 ' + d.posts + ' 篇   /   评论与回复 ' + d.comments + ' 条', '送出 ' + d.likes + ' 个赞   /   帖子收获 ' + d.received + ' 个赞', '集市夜游手记   ·   截至 ' + d.asOf]
    lines.forEach((line, i) => {
      ctx.fillStyle = i < 2 ? '#ffce89' : '#fff2db'
      ctx.font = 'bold ' + [36, 106, 49, 44, 44, 32][i] + 'px sans-serif'
      ctx.fillText(line, 540, [140, 330, 490, 595, 700, 795][i], 980)
    })
    const a = document.createElement('a')
    a.download = 'SSEMarket-2026.png'
    a.href = canvas.toDataURL()
    a.click()
  } catch { notice.value = '图片生成失败，请尝试截图' }
}
onMounted(() => {
  load()
  window.addEventListener('keydown', keyboard)
})
onUnmounted(() => {
  window.removeEventListener('keydown', keyboard)
  song.value?.pause()
})
</script>

<template>
  <main class="book" :style="{ '--tone': colors[data ? current.pic : 0] }" @touchstart="y=$event.touches[0].clientY" @touchend="swipe">
    <audio ref="song" loop preload="none" src="/night-market.mp3" @play="playing=true" @pause="playing=false" />
    <div class="stars" aria-hidden="true"><i v-for="n in 33" :key="n" :style="{left:(n*37+n*n*2)%99+'%',top:(n*n*13+n*7)%97+'%',animationDelay:-n*.37+'s'}">✦</i></div>
    <header>
      <RouterLink to="/" aria-label="返回集市" title="返回集市">
        <svg viewBox="0 0 24 24"><path d="M20 12H4m7-7-7 7 7 7"/></svg>
      </RouterLink>
      <div class="track"><i v-for="n in last+1" :key="n" :class="{lit:n<=page+1}" /></div>
      <button :aria-label="playing?'暂停音乐':'开启音乐'" :aria-pressed="playing" @click="music">
        <svg viewBox="0 0 24 24"><path d="M9 17V5l11-2v12M9 8l11-2"/><ellipse cx="6" cy="17" rx="3" ry="2.5"/><ellipse cx="17" cy="15" rx="3" ry="2.5"/><path v-if="!playing" d="M2 2l20 20"/></svg>
      </button>
    </header>
    <article v-if="data" :key="page" :class="'leaf-'+current.pic" aria-live="polite">
      <small>SSE MARKET　/　2026　·　{{ String(page+1).padStart(2,'0') }}</small>
      <h1>{{current.heading}}</h1>
      <h2>{{current.fact}}</h2>
      <p>{{current.text}}</p>
      <div class="stage">
        <img v-if="current.pic===0" class="town" src="/market-night.svg" alt="">
        <div v-if="current.pic===1" class="pass">
          <small>SSE　✦　NIGHT PASS</small><strong>{{data.first}}</strong>
          <div class="barcode"/><b>已入场</b>
        </div>
        <div v-if="current.pic===2" class="trail">
          <svg v-for="n in 6" :key="n" viewBox="0 0 40 40" :style="{'--n':n}">
            <ellipse cx="20" cy="25" rx="11" ry="8"/><circle v-for="j in 4" :key="j" :cx="j*8" :cy="j===1||j===4?17:9" r="3.5"/>
          </svg>
        </div>
        <div v-if="current.pic===11" class="seal"><small>✦　2026　✦</small>{{ title }}<span>★</span></div>
        <div v-if="current.pic===3" class="lanterns">
          <button v-for="(days,i) in data.months" :key="i" :aria-pressed="i===month" :title="days+' 天'" @click="month=i"><b :style="{animationDelay:-i*.3+'s',opacity:.45+.55*days/Math.max(...data.months)}">{{days}}</b>{{i+1}}月</button>
        </div>
        <label v-if="current.pic===4">
          <div class="dial"><i v-for="(hits,i) in data.hours" :key="i" :style="{transform:'rotate('+i*15+'deg)',height:4+hits*22/Math.max(...data.hours)+'px'}"/><b :style="{transform:'rotate('+hour*15+'deg)'}"/></div>{{hour}}:00 — {{hour}}:59　·　{{data.hours[hour]}} 次
          <input v-model.number="hour" type="range" min="0" max="23" aria-label="选择看帖小时" @keydown.stop>
        </label>
        <template v-if="current.pic===5">
          <button v-if="!reveal" class="mystery" @click="reveal=true"><strong>？</strong>轻触揭晓</button>
          <ol v-else>
            <li v-for="t in data.topics" :key="t.label">{{ t.label }} <b>{{ t.hits }} 篇</b></li>
          </ol>
        </template>
        <button v-if="current.pic===7" class="heartbox" @click="sparks++">
          <span :key="sparks">♥</span> 给自己也点个赞
        </button>
        <div v-if="current.pic===6" class="bubbles"><b>发帖　{{ data.posts }}</b><b>评论和回复　{{data.comments}}</b></div>
        <svg v-if="current.pic===8" class="flowers" viewBox="0 0 210 210" aria-hidden="true">
          <g v-for="(x,i) in [45,150,95]" :key="i" :transform="'translate('+x+' '+[83,75,42][i]+')'">
            <path :d="'M0 0 L'+(102-x)+' '+[83,91,124][i]" stroke="#98bea2" stroke-width="5"/>
            <g class="bloom" :style="{animationDelay:i*.15+'s'}">
              <circle v-for="n in 6" :key="n" cy="-18" r="13" :fill="['#ffc882','#ffe9c1','#fa8171'][i]" :transform="'rotate('+n*60+')'"/>
              <circle r="11" fill="#ed9c42"/>
            </g>
          </g>
          <path fill="#ffe6b4" d="M36 105L127 195 150 95Z"/><path fill="#ffbf83" d="M150 95L76 193 62 120Z"/>
          <path fill="#b54340" d="M73 137L135 164 133 135 76 166Z"/>
        </svg>
        <svg v-if="current.pic===10" class="plane" viewBox="0 0 340 190" aria-hidden="true">
          <path d="M5 177 Q160 152 115 103 C64 66 53 178 181 106" fill="none" stroke="#ffdd97" stroke-width="2" stroke-dasharray="6 8"/>
          <g class="fly"><path fill="#fff0ce" d="M118 46L305 12 212 136 183 82Z"/><path fill="#ef9b75" d="M183 82L305 12 170 72 162 116Z"/><path fill="#cb6a57" d="M162 116L183 82 195 105Z"/></g>
        </svg>
        <div v-if="current.pic===9" class="mail">
          <div>{{'★　'+data.bestPost?.hits+' 个赞'}}</div>
        </div>
        <svg v-if="current.pic!==0 && current.pic!==2" class="cat" viewBox="0 0 120 104" aria-hidden="true" :style="{left:cats[current.pic][0]+'%',top:cats[current.pic][1]+'%',rotate:cats[current.pic][2]+'deg'}">
          <g :transform="current.pic===6||current.pic===9?'translate(120 0) scale(-1 1)':''">
            <path class="tail" d="M77 88Q112 99 104 63" fill="none" stroke="#10102b" stroke-width="12" stroke-linecap="round"/>
            <path d="M14 91Q14 68 23 62Q10 53 17 12L40 26Q52 23 65 26L88 12Q95 53 82 62Q91 76 91 91Z" fill="#10102b"/>
            <g class="eyes" fill="#ffe498"><ellipse cx="36" cy="47" rx="4" ry="7"/><ellipse cx="68" cy="47" rx="4" ry="7"/></g>
            <path d="M22 64Q53 72 83 64" stroke="#ff8868" fill="none" stroke-width="7"/><circle cx="52" cy="70" r="5" fill="#ffe299"/>
            <path v-if="current.pic===11" d="M35 22L30 6 44 14 52 1 60 14 74 6 69 22Z" fill="#ffcf78"/>
            <path v-if="current.pic===8" d="M54 84C19 60 48 54 54 67C62 54 88 60 54 84" fill="#ff7665"/>
          </g>
        </svg>
      </div>
      <div v-if="current.pic===11" class="summary">
          看帖 {{data.days}} 天　·　发帖 {{data.posts}} 篇　·　评论与回复 {{data.comments}} 条<br>
          送出 {{data.likes}} 个赞　·　帖子获赞 {{data.received}} 次
        </div>
        <small v-if="[8,9].includes(current.pic)">这一页仅自己可见，不印在分享卡上</small>
        <small v-if="current.pic===11">分享卡不含昵称和帖名</small>

    </article>
    <div v-else class="waiting">{{failed?'手记暂时打不开':'正在装订你的故事…'}} <button v-if="failed" @click="load">重新加载</button></div>
    <footer v-if="data">
      <button v-if="page" class="prev" @click="step(-1)">‹　上一页</button>
      <span v-else>截至 {{data.asOf}}</span>
      <button v-if="page<last" class="go" @click="step(1)">{{page?'翻一页':'翻开手记'}} <svg viewBox="0 0 24 24"><path d="M3 12h17m-6-6 6 6-6 6"/></svg></button>
      <button v-else class="go" @click="save"><svg viewBox="0 0 24 24"><path d="M12 2v13m-5-5 5 5 5-5M4 15v5h16v-5"/></svg>保存分享卡</button>
    </footer>
    <p v-if="notice" role="status">{{notice}}</p>
  </main>
</template>
<style scoped>
.book{position:relative;isolation:isolate;overflow:hidden;max-width:560px;margin:auto;min-height:100dvh;display:flex;flex-direction:column;justify-content:space-between;background:radial-gradient(ellipse at 50% 65%,var(--tone),#14132f 82%);color:#fff0d7;text-align:center;font:16px/1.65 system-ui,sans-serif;box-shadow:0 0 0 150vw #101027}
.book *{box-sizing:border-box}
.stars{position:absolute;inset:0;pointer-events:none;z-index:-1}
.stars i{position:absolute;color:#ffda91;font:12px serif;animation:twinkle 3s infinite alternate}
.stars i:nth-child(3n){font-size:8px}
header,footer,.track{display:flex;align-items:center;justify-content:space-between;gap:15px}
header,footer{padding:18px 6%;font-size:14px;color:#f9dec2}
header{padding-top:max(18px,env(safe-area-inset-top))}
footer{padding-bottom:max(24px,env(safe-area-inset-bottom))}
.track{flex:1;gap:5px}
.track i{height:3px;background:#ffffff25;border-radius:3px;flex:1}
.track .lit{background:#ffcf87}
button,a{border:none;background:none;color:inherit;font:inherit;cursor:pointer;transition:background .25s;padding:0}
header button,header a,.go{display:inline-flex;align-items:center;justify-content:center;border:1px solid #ffdfac55;border-radius:50%;width:40px;height:40px;background:#ffffff07}
header svg,.go svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
header [aria-pressed=true],header button:hover,header a:hover{background:#ffcf8726;color:#ffd88e}
.go{width:auto;height:46px;border-radius:15px;padding:0 22px;gap:11px;font-weight:650;font-size:16px;color:#392436;background:linear-gradient(130deg,#ffe2ab,#ffbc76);box-shadow:inset 0 1px #fff4cf,0 5px 18px #190e282b}
.prev{padding:10px}
article{padding:12px 0;animation:rise .5s}
small{letter-spacing:3px;color:#ffce8d;font-size:13px}
h1,h2,p{margin:12px auto;padding:0 16px;line-height:1.35}
h1{font-size:clamp(24px,4dvh,36px);font-weight:800;letter-spacing:2px}
h2{color:#ffc680;font-size:clamp(34px,6.6dvh,60px);font-weight:850;overflow-wrap:anywhere;animation:stamp .6s}
.leaf-0 h2,.leaf-4 h2,.leaf-5 h2,.leaf-8 h2,.leaf-9 h2{font-size:clamp(24px,4dvh,36px)}
.leaf-9 h2{max-height:145px;overflow:auto}
p{max-width:360px;font-size:15px;line-height:1.85;color:#e4daed;text-wrap:pretty}
.stage{height:clamp(215px,34dvh,300px);width:min(100%,480px);margin:18px auto;position:relative;display:grid;place-items:center}
.cat{position:absolute;width:19%;pointer-events:none;animation:bob 2.5s infinite alternate}
.tail{transform-origin:78px 88px;animation:wag 1.6s infinite alternate}
.eyes{transform-origin:52px 47px;animation:blink 4s infinite}

.leaf-4 .cat{animation:sleep 4s infinite}
.leaf-4 .eyes{animation:none;transform:scaleY(.12)}
.leaf-9 .cat{z-index:-1;animation:peek 3s infinite alternate}
.town{width:100%;mask-image:linear-gradient(transparent,black 18%,black 88%,transparent)}
.pass{background:#ffeac2;color:#502e3e;padding:21px 32px;border-radius:12px;animation:float 4s infinite alternate;box-shadow:0 14px 28px #170b2d66;border:4px double #9c5a42;position:relative}
.pass small{color:inherit}
.pass strong{display:block;font:26px Georgia;margin:12px 0}
.barcode{height:32px;background:repeating-linear-gradient(90deg,#412034 0 3px,transparent 3px 6px,#412034 6px 7px,transparent 7px 11px)}
.pass b{position:absolute;right:-21px;top:48px;color:#bf372b;border:3px double;border-radius:50%;padding:16px 5px;transform:rotate(21deg);animation:stamp .55s .55s backwards;background:#ffd798dd}
.trail{display:flex;gap:10px;transform:rotate(-13deg)}
.trail svg{width:34px;fill:#ffdd9c;animation:footstep 3.8s calc(var(--n)*.32s) infinite backwards}
.trail svg:nth-child(odd){translate:0 20px}
.lanterns{display:grid;grid-template-columns:repeat(6,1fr);width:94%;gap:12px 0;margin-bottom:25px}
.lanterns button{font-size:12px}
.lanterns b{display:grid;place-items:center;background:repeating-linear-gradient(90deg,#ffac68 0 6px,#ff9163 6px 8px);color:#542034;width:36px;height:42px;border-radius:44%;margin:0 auto 8px;border-block:4px solid #ffdb8b;animation:sway 2s infinite alternate;transform-origin:top}
.lanterns [aria-pressed=true] b{background:#fff39f;box-shadow:0 0 24px #ffbe57;opacity:1!important}
label{display:grid;justify-items:center;gap:10px}
.dial{position:relative;border-radius:50%;width:150px;height:150px;background:#15153977;box-shadow:0 0 36px #8cc7ff55;animation:spin 1s}
.dial i,.dial b{position:absolute;top:2px;width:4px;border-radius:6px;background:#ffd28c;transform-origin:50% 73px}
.dial b{height:73px;background:white;width:2px;transition:transform .25s}
input{width:230px;accent-color:#ffca83}
.mystery{border:1px solid #ffd18b;border-radius:14px;padding:14px 26px;background:#422e62}
.mystery strong{display:block;font-size:65px;animation:bob 2s infinite alternate}
ol{width:70%;text-align:left;padding:0}
li{padding:12px;border-bottom:1px solid #ffdd9966;animation:rise .55s}
li b{float:right;color:#ffca83}
.bubbles b{display:block;background:#fff1d6;color:#35304a;border-radius:20px 20px 20px 0;padding:12px 18px;margin:12px;animation:rise .7s}
.bubbles b:last-child{background:#a8ebda;translate:32px 0;animation-delay:.2s}
.heartbox span{display:block;font:110px/1.2 sans-serif;color:#ff887c;animation:stamp .5s,pulse 1.3s .5s infinite}
.mail{width:200px;height:124px;background:#ffe0ab;clip-path:polygon(0 24%,50% 0,100% 24%,100% 100%,0 100%);position:relative;animation:float 3s infinite alternate}
.mail:before{content:'';position:absolute;inset:24% 0 0;background:#ffa66d;clip-path:polygon(0 0,50% 60%,100% 0,100% 100%,0 100%)}
.mail div{position:relative;top:36%;background:#fff0cf;color:#7c352c;display:inline-block;padding:6px 14px;border-radius:6px;font-weight:bold}
.leaf-9 .mail{background:#ffa288;rotate:-7deg}
.plane{width:82%;max-height:90%}
.fly{animation:bob 2s infinite alternate;transform-origin:center}
.flowers{height:85%;max-width:60%;animation:sway 3s infinite alternate;transform-origin:bottom}
.bloom{animation:stamp .7s backwards}
.seal{border-radius:50%;width:158px;height:158px;background:linear-gradient(120deg,#ffad65,#fff2ad,#ffa464);color:#582b40;border:7px double;display:grid;place-content:center;gap:7px;font:bold 20px/1.5 system-ui;box-shadow:0 0 42px #ffb34f88;animation:spin 1s}
.seal small{color:inherit}
.summary{font-size:14px;color:#ffcf8d;line-height:2}
article>small:last-child{font-size:12px;letter-spacing:1px;color:#d3c4cc}
@keyframes twinkle{from{opacity:.16;transform:translateY(6px) scale(.6)}to{opacity:1;transform:translateY(-6px)}}
@keyframes rise{from{opacity:0;transform:translateY(15px)}}
@keyframes bob{to{transform:translateY(-7px) rotate(4deg)}}
@keyframes wag{to{transform:rotate(17deg)}}
@keyframes footstep{0%,100%{opacity:.18;transform:scale(.86)}10%{opacity:1;transform:scale(1.12)}18%,60%{opacity:1;transform:scale(1)}}
@keyframes peek{to{transform:translate(20px,28px)}}
@keyframes sleep{50%{transform:scaleY(.94) rotate(6deg)}}
@keyframes blink{0%,92%,97%,100%{transform:scaleY(1)}95%{transform:scaleY(.06)}}
@keyframes stamp{from{opacity:0;scale:1.5}75%{scale:.94}}
@keyframes float{from{transform:rotate(-5deg) translateY(5px)}to{transform:rotate(5deg) translateY(-7px)}}
@keyframes sway{from{transform:rotate(-8deg)}to{transform:rotate(8deg)}}
@keyframes spin{from{transform:rotate(-110deg) scale(.4);opacity:0}}
@keyframes pulse{50%{transform:scale(1.13)}}
@media(max-height:760px){.stage{height:206px;margin:8px auto}article{padding:0}header,footer{padding-block:10px}h1,h2,p{margin:7px auto}.cat{max-width:72px}.lanterns{margin-bottom:20px}.leaf-3 .cat{left:0!important;top:81%!important;width:12%}}
@media(prefers-reduced-motion:reduce){.book *{animation:none!important;transition:none!important}}
</style>
