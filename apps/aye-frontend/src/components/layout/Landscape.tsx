import { memo, useId } from 'react'

// 本地绘制的缺省封面。同一站点使用固定配色，不加载远端资源。
const palettes = [
  ['#112a46', '#20736f', '#a8f3c4', '#fff5bc', '#448f83', '#225b5e', '#0f3844', '#091f31'],
  ['#352660', '#8f689e', '#ffb9ab', '#fff0cd', '#a36f98', '#684a88', '#382d64', '#201d45'],
  ['#193157', '#4387c2', '#b8e4ee', '#fff8e2', '#6c9fc0', '#376790', '#244566', '#102b4c'],
  ['#552d56', '#cb655d', '#ffcf82', '#fff3bf', '#d8795e', '#a34952', '#602e46', '#301d36'],
  ['#142251', '#464bae', '#f4aba8', '#fcdec6', '#7164b1', '#46428e', '#28285e', '#14173c'],
  ['#163954', '#3197ae', '#ffe1a8', '#ffffdf', '#55a1ac', '#2d6f85', '#1a4963', '#102d4d'],
]

function trees(count: number, x: number, y: number, delta: number, slope: number) {
  return Array.from({ length: count }, (_, i) => {
    const h = 12 + (i * 29 % 31)
    return 'M' + (x + i * delta) + ' ' + (y + i * slope) +
      'l' + h * .18 + ' -' + h + 'l' + h * .18 + ' ' + h + 'Z'
  }).join('')
}

const Pines = <path d="M0 0l-4 -12h2l-8 3 6 -11 -4 2 5 -10 -3 1 6 -17 6 17 -3 -1 5 10 -4 -2 6 11 -8 -3 -1 12Z" />

function Harbor({ ink, light }: { ink: string; light: string }) {
  return <g fill={ink}>
    <path d="M0 126L50 122 86 116 108 122 132 123 148 130H0ZM72 119L77 75H87L92 119Z M74 74V70H90V74ZM74 65L82 58 90 65ZM77 65H87V71H77Z" />
    <path fill={light} d="M78 66H86V70H78ZM79 87H82V92H79ZM84 101H86V105H84Z" />
    <path opacity=".22" fill={light} d="M86 66L230 49V75L86 69Z" />
    <path d="M265 132L288 129 341 111 400 112V160H315Z" />
    <path d={trees(13, 311, 129, 8, -1.3)} />
  </g>
}

function City({ ink, light }: { ink: string; light: string }) {
  return <g fill={ink}>
    {Array.from({ length: 24 }, (_, i) => {
      const h = 7 + (i * 71 % 37) + Math.abs(i - 12)
      return <g key={i} transform={'translate(' + i * 17 + ' ' + (125 - h) + ')'}>
        <rect width={14 + i % 7} height={h} />
        <rect x="5" y="-4" width="6" height="4" />
        <path fill={light} opacity=".8" d={'M2 4h4v2H2ZM9 ' + (h - 7) + 'h3v2H9Z'} />
      </g>
    })}
    <path d="M298 92L301 42 304 92Z M289 64H313L309 69H293Z M287 95L301 58L315 95H310L301 72L292 95Z" />
    <circle cx="301" cy="42" r="1.6" fill={light} />
  </g>
}

function Forest({ ink, light }: { ink: string; light: string }) {
  return <g fill={ink}>
    <path d="M0 86L42 93 79 112 108 116 135 126 192 136 0 146Z M302 132L338 119 400 114V148Z" />
    <path d={trees(15, -4, 93, 9, 2.7) + trees(9, 334, 128, 8, -1.2)} />
    <path d="M275 128V115L288 104H310L322 116H317V128Z" />
    <path fill={light} d="M282 116H288V122H282ZM303 117H306V121H303ZM309 117H312V121H309Z" />
    <path d="M241 130L271 124 342 123 400 140Z" />
  </g>
}

const scenes = [Forest, City, Harbor, Forest, Harbor, City]

export const Landscape = memo(function Landscape({ seed = 0, moon = true }: { seed?: number; moon?: boolean }) {
  const id = useId()
  const index = seed % palettes.length
  const [sky, mid, haze, light, far, ridge, ink, near] = palettes[index]
  const Scene = scenes[index]
  const x = [239, 132, 252, 151, 185, 108][index]
  const y = [56, 65, 57, 69, 49, 62][index]
  const mirror = seed % 2 === 1
  return <svg viewBox="0 0 400 160" className="landscape" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id={id + 'sky'} x2="0" y2="1">
        <stop stopColor={sky} /><stop offset=".48" stopColor={mid} /><stop offset=".76" stopColor={haze} />
      </linearGradient>
      <linearGradient id={id + 'lake'} x2="0" y2="1">
        <stop stopColor={haze} /><stop offset=".3" stopColor={mid} /><stop offset="1" stopColor={ink} />
      </linearGradient>
      <radialGradient id={id + 'halo'}>
        <stop stopColor={light} stopOpacity=".66" /><stop offset="1" stopColor={light} stopOpacity="0" />
      </radialGradient>
    </defs>
    <rect width="400" height="160" fill={'url(#' + id + 'sky)'} />
    <g fill={light}>
      {Array.from({ length: 39 }, (_, i) => <circle key={i} cx={(i * 113 + seed) % 400}
        cy={(i * i * 13 + 5) % 70} r={i % 5 ? .65 : 1} opacity={.3 + (i % 7) / 11} />)}
      <path opacity=".6" d="M80 18l2 4 4 1 -4 1 -2 4 -1 -4 -4 -1 4 -1Z M320 38l1 3 3 1 -3 1 -1 3 -1 -3 -3 -1 3 -1Z" />
      <circle cx={x} cy={y} r="85" fill={'url(#' + id + 'halo)'} />
      {moon && <circle cx={x} cy={y} r={index % 2 ? 29 : 21} />}
      <path opacity=".34" d="M0 62L34 60 44 56 67 55 82 60 116 62ZM140 72L205 69 278 72ZM268 51L304 49 313 46 343 48 371 52Z" />
    </g>
    <g transform={mirror ? 'translate(400 0) scale(-1 1)' : undefined}>
      <path fill={far} d="M0 100L81 68 120 80 166 51 189 68 207 75 225 89 266 74 283 79 326 45 344 59 361 63 400 88V126H0Z" />
      <path fill={haze} opacity=".68" d="M109 88L166 51 156 68 151 65 139 78 135 75ZM276 85L326 45 313 66 308 61 295 76 292 74Z" />
      <path fill={ridge} d="M0 56L31 62 69 86 121 94 171 80 192 90 227 98 266 103 301 88 331 84 370 69 400 62V127H0Z" />
      <path fill={ink} opacity=".62" d="M0 78L52 93 93 100 115 109 165 111 204 106 244 113 310 98 359 92 400 86V128H0Z" />
    </g>
    <rect y="124" width="400" height="36" fill={'url(#' + id + 'lake)'} />
    <path stroke={light} opacity=".65" strokeLinecap="round" d={Array.from({ length: 16 }, (_, i) =>
      'M' + (x - 30 + (i * 17) % 39) + ' ' + (125 + i * 2) + 'h' + (6 + i * 7 % 28)).join('')} />
    <Scene ink={ink} light={light} />
    <g fill={near}>
      <path d="M0 115L36 126 70 134 83 142 130 147 157 160H0Z M265 160L315 149 339 145 370 131 400 127V160Z" />
      {[[9, 135, 2], [28, 140, 1.42], [50, 145, 1], [78, 153, .78], [345, 151, .84], [366, 143, 1.33], [393, 140, 2.1]]
        .map(([tx, ty, scale]) => <g key={tx} transform={`translate(${tx} ${ty}) scale(${scale})`}>{Pines}</g>)}
    </g>
  </svg>
})
