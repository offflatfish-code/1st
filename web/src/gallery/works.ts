import type { Course } from './exhibition'

export type ProcessPage = {
  label: string
  image: string
  alt: string
  note: string
}

export type Work = {
  id: string
  title: string
  alt: string
  width: number
  height: number
  preview: string
  original: string
  course: Course
  major: string
  description: string
  process?: ProcessPage[]
}

// Self-contained sample prints. The actual catalogue can use image URLs.
function print(body: string, width: number, w = 600, h = 800) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${width*h/w}" viewBox="0 0 ${w} ${h}">${body}</svg>`
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
}

const repeat = (n: number, draw: (i: number) => string) => Array.from({ length: n }, (_, i) => draw(i)).join('')

// The original four stand-in studies, with the same sun, blocks and palette.
// 04 can supply regular preview and original URLs in place of these local vectors.
const studies = [
  ['dawn', '初阳', '#bd5339', '#ffe3a9', '#ec9c4b', '#fae5c5', '#204e45'],
  ['courtyard', '青庭', '#78947f', '#ffda7a', '#ffecd0', '#284f47', '#eaa23d'],
  ['afternoon', '午后', '#d98d34', '#ffe4af', '#255854', '#f6b84f', '#fff0d3'],
  ['tide', '晚潮', '#477c80', '#ffc866', '#d96940', '#fff0d4', '#193f46'],
]

function study(i: number) {
  const [, , paper, sun, ...ink] = studies[i]
  const cx = i % 2 ? 393 : 207
  const levels = [264, 380, 188]
  const blocks = ink.map((fill, j) => {
    const h = levels[(i + j) % 3]
    const x = 36 + j * 180
    const y = 773 - h
    const stripes = Array.from({ length: 15 }, (_, k) =>
      `<path d="M${x + 12 + k * 10} ${y + 12}v${h - 24}"/>`).join('')
    return `<rect x="${x}" y="${y}" width="168" height="${h}" rx="9" fill="${fill}"/>
      ${j === i % 3 ? '<g stroke="' + paper + '" stroke-width="2" opacity=".58">' + stripes + '</g>' : ''}`
  }).join('')
  const rings = Array.from({ length: 8 }, (_, k) =>
    `<circle cx="${cx}" cy="246" r="${155 + k * 9}"/>`).join('')
  return `<rect width="600" height="800" fill="${paper}"/>
    <g stroke="${sun}" fill="none" stroke-width="1.5" opacity=".48">${rings}</g>
    <circle cx="${cx}" cy="246" r="141" fill="${sun}"/>
    ${blocks}
  `
}

// A modular staircase drawn on the two axes of an isometric grid.
function steps() {
  const cells = repeat(4, row => repeat(4, col => {
    const h = [1, 2, 3, 4, 2, 1, 2, 5, 3, 2, 1, 6, 4, 5, 6, 7][row*4+col] * 45
    return `<g transform="translate(${300+(row-col)*58} ${506+(row+col)*30-h})">
      <path fill="#e47c4d" d="M-58 0l58 30v${h}l-58-30Z"/>
      <path fill="#a74339" d="M58 0L0 30v${h}l58-30Z"/>
      <path fill="#ffdeaa" d="M-58 0L0-30 58 0 0 30Z"/></g>`
  }))
  return `<rect width="600" height="800" fill="#174852"/>
    <circle cx="204" cy="230" r="122" fill="#ffc75d"/>
    <g fill="none" stroke="#fcdfb7" stroke-width="1.2" opacity=".43">
      ${repeat(6, i => `<path d="M0 ${464+i*60}l600 310M600 ${464+i*60}L0 ${774+i*60}"/>`)}
    </g>${cells}`
}

function passage(outline = false) {
  const arches = ['#1e5255', '#54847b', '#f6db9f', '#ee9961', '#dd5d40']
  return `<rect width="600" height="800" fill="#f4e6cd"/>
    <circle cx="413" cy="218" r="113" fill="#eeb451"/>
    <path fill="#dac6a9" d="M0 616L600 454v346H0Z"/>
    ${arches.map((c,i) => `<g transform="translate(${372-i*38} ${214+i*27})">
      <path fill="#372a29" opacity=".16" d="M-140 328h275l120 40h-270Z"/>
      <path fill="${outline ? 'none' : c}" stroke="${outline ? '#604b38' : c}" stroke-width="2"
        d="M-140 328V96a140 140 0 0 1 280 0v232H85V96a85 85 0 0 0-170 0v232Z"/>
      <path fill="#47271c" opacity=".23" d="M85 96l18-10v229l-18 13Z"/>
      <path fill="#fff" opacity=".5" d="M-140 328V96A140 140 0 0 1 0-44A131 145 0 0 0-127 98v221Z"/>
    </g>`).join('')}`
}

function weave(pitch: number) {
  const colours = ['#efae34', '#bc4e31', '#e1ce9e', '#478c81', '#254d54', '#eece8a']
  return `<defs><pattern id="warp" width="6" height="4" patternUnits="userSpaceOnUse">
    <path d="M0 0v4" stroke="#281d15" opacity=".32" stroke-width="2"/>
    <path d="M2 0v4" stroke="white" opacity=".45" stroke-width="2"/></pattern></defs>
    <rect width="600" height="800" fill="#ede3cd"/>
    <g transform="translate(300 400) rotate(-32) translate(-600 -600)">
    ${repeat(Math.ceil(1200/pitch), i => repeat(Math.ceil(1200/pitch), j => {
      const across = (i+j)%2 === 1
      return `<g transform="translate(${(i+.5)*pitch} ${(j+.5)*pitch}) rotate(${across?90:0})">
        <rect x="${2-pitch/2}" y="${-pitch/2}" width="${pitch-4}" height="${pitch}" fill="${colours[(across?j+2:i)%6]}"/>
        <path fill="url(#warp)" d="M${2-pitch/2} ${-pitch/2}h${pitch-4}v${pitch}H${2-pitch/2}Z"/>
        <path fill="#483326" opacity=".24" d="M${2-pitch/2} ${-pitch/2}h${pitch-4}v10Z"/></g>`
    }))}
    </g>`
}

function paper() {
  return `<rect width="600" height="800" fill="#193758"/>
    <circle cx="374" cy="244" r="144" fill="#fcddaa"/>
    ${repeat(12, i => `<g transform="translate(0 ${214+i*37})">
      <path fill="#0e2537" opacity=".18" d="M0 0Q160 250 350 125T670 130v340H0Z"/>
      <path fill="hsl(${178+3*i}, ${29+2*i}%, ${83-i*5}%)" stroke="#d7f0e2" stroke-width="2"
        d="M-1 10Q${150+i*8} ${260-i*13} 350 135T670 140v600H-1Z"/></g>`)}
    ${repeat(5, i => `<circle cx="${105+i*24}" cy="${164-i*21}" r="4" fill="#fcddaa"/>`)}`
}

function sheet(body: string) {
  return print(`<defs><pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
    <path fill="none" d="M24 0H0V24" stroke="#d3c9b4" stroke-width="1.1"/></pattern></defs>
    <rect width="900" height="600" fill="#fffcf4"/><rect width="900" height="600" fill="url(#grid)"/>
    ${body}`, 1800, 900, 600)
}

const courtyardPages: ProcessPage[] = [
  {
    label: '构图草图',
    alt: '三张铅笔草图，圆形逐渐从画面正中移到右侧',
    note: '圆放在正中太稳了。我把它往右上挪，让左边最高的楼接住它。',
    image: sheet(repeat(3, i => `<g transform="translate(${60+i*270} 154) rotate(${[-3,2,-1][i]} 120 154)"
      stroke="#494a44" stroke-width="2.5" fill="none" stroke-linejoin="round">
      <path d="M-6 1L240-1 239 321 0 319 1-7M-6 123H246M120-7V327" stroke-width="1.6"/>
      <path d="M2 4L241 0V318H-2Z" stroke-width="1" opacity=".6"/>
      <circle cx="${120+i*19}" cy="${123-i*12}" r="57"/>
      <ellipse cx="${119+i*19}" cy="${124-i*12}" rx="58" ry="56" stroke-width="1.1"/>
      ${repeat(3, j => {
        const h = [[98,98,98],[113,72,145],[152,74,106]][i][j]
        return `<path d="M${14+j*72} 309v-${h}l67 1v${h-1}Z"/>`
      })}
      ${repeat(10, j => `<path stroke-width="1.3" d="M${87+j*6} 305l8-61"/>`)}
      <path stroke="#b25137" d="M90 363h60M${96+i*24} 351v22" stroke-width="4"/>
    </g>`)),
  },
  {
    label: '试色',
    alt: '暖赭、蓝绿和灰绿三组试色，每组附有五块色样',
    note: '对比了三组底色。灰绿和浅黄挨在一起，最像傍晚还留在院子里的光。',
    image: sheet([0,3,1].map((index,i) => `<g transform="translate(${58+i*272} 94)">
      <g transform="scale(.4)">${study(index)}</g>
      ${studies[index].slice(2).map((color,j) => `<rect x="${49*j}" y="350" width="44" height="54" fill="${color}"/>`).join('')}
    </g>`).join('') + '<path d="M682 532l14 14 40-43" fill="none" stroke="#934932" stroke-width="5"/>'),
  },
  {
    label: '调整稿',
    alt: '同心线的间距调整稿与局部放大图',
    note: '把同心线拉开，留几圈伸到画面外。太阳的边缘轻了，院子也显得更开阔。',
    image: sheet(`<g transform="translate(84 58) scale(.6)">${study(1)}</g>
      <path d="M388 133L698 99M388 254L696 451" fill="none" stroke="#814b36" stroke-width="2" stroke-dasharray="9 7"/>
      <circle cx="347" cy="198" r="76" stroke="#fffaf1" stroke-width="4" fill="none"/>
      <clipPath id="detail"><circle cx="660" cy="275" r="178"/></clipPath>
      <g clip-path="url(#detail)"><rect x="475" y="90" width="370" height="370" fill="#78947f"/>
      <circle cx="430" cy="378" r="184" fill="#ffda7a"/>
      ${repeat(8, i => `<circle cx="430" cy="378" r="${210+i*23}" stroke="#ffdfa0" stroke-width="3" fill="none"/>`)}
      </g>`),
  },
]

type Entry = Pick<Work, 'id' | 'title' | 'alt' | 'major' | 'course' | 'description' | 'process'>
function poster(entry: Entry, drawing: string): Work {
  return { ...entry, width: 1800, height: 2400, preview: print(drawing, 360), original: print(drawing, 1800) }
}

const captions = [
  ['视觉传达设计', '用三种高度接住清晨的第一束光。'],
  ['环境设计', '把落日留在高低错落的院墙之间。'],
  ['产品设计', '橙色铺满画面，留一小块绿荫纳凉。'],
  ['视觉传达设计', '在蓝绿的暮色里藏一面暖红的墙。'],
]

export const works: Work[] = [
  ...studies.map(([id, title], i) => poster({
    id, title, alt: title + '，由圆形、同心线与三组色块构成的几何习作',
    major: captions[i][0], description: captions[i][1],
    course: i < 2 ? 'composition' : 'colour',
    process: id === 'courtyard' ? courtyardPages : undefined,
  }, study(i))),
  poster({
    id: 'terraces', title: '叠阶', course: 'form', major: '环境设计',
    alt: '深青色背景上向内跌落的红色立方体阶梯', description: '十六个方柱，围出一处向内的台阶。',
  }, steps()),
  poster({
    id: 'passage', title: '风廊', course: 'form', major: '产品设计',
    alt: '暖色到冷色的五座拱门逐层退远', description: '沿斜线错开五道拱，让空隙也有节奏。',
    process: [{
      label: '轮廓推演', image: sheet(`<g transform="translate(225 0) scale(.75)">${passage(true)}</g>`),
      alt: '拱门前后交叠的轮廓线稿', note: '把所有拱门对齐时，后面四道几乎都消失了。试着每次向右挪一点，才看到了纵深。',
    }],
  }, passage()),
  poster({
    id: 'weave', title: '经纬', course: 'material', major: '艺术与科技',
    alt: '斜向穿插的橙黄、深青与米色织带', description: '把一根根纸条交错穿过，试出混色的距离。',
  }, weave(120)),
  poster({
    id: 'paper', title: '纸汐', course: 'material', major: '视觉传达设计',
    alt: '浅蓝到靛蓝的纸张层叠成月下的海浪', description: '让纸层间的阴影画出潮汐的深浅。',
  }, paper()),
]
