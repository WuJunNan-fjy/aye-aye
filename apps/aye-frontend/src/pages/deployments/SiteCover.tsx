import { memo, useId } from 'react'
import { Landscape } from '@/components/layout/Landscape'

// Keep saved indices 0–5 stable. New covers are local illustrations, never requests to a site's URL.
const landscapes = ['松林', '暮色', '灯塔', '落日', '星夜', '海港']
const posters = [
  ['山岚', '#f0ebdd', '#243b31'],
  ['层叠', '#191a31', '#f5f3ff'],
  ['流线', '#dfebfb', '#162c58'],
  ['建筑', '#f2eddd', '#22231e'],
  ['星轨', '#0a2025', '#d5fff0'],
  ['花序', '#f59c64', '#302526'],
] as const
export const coverOptions = [
  ...posters.map(([label], i) => ({ label, index: landscapes.length + i })),
  ...landscapes.map((label, index) => ({ label, index })),
]

export function defaultScene(id: string) {
  const hash = Array.from(id).reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 0)
  return landscapes.length + (hash % posters.length)
}

const ranges = ['#bbc7b9', '#90aa99', '#63867a', '#385e58', '#153e39'].map((fill, k) => {
  let d = 'M0 220'
  for (let x = 0; x <= 504; x += 3) {
    const y =
      185 -
      x * 0.276 +
      25 * k +
      23 * Math.cos(x * 0.025 + 1.6 * k) +
      12 * Math.sin(0.043 * x + 2.8 * k) +
      9 * Math.sin(0.067 * x + 1.7 * k) +
      Math.cos(13 * x) * 3
    d += 'L' + x + ',' + y.toFixed(1)
  }
  return <path key={fill} d={d + 'V220Z'} fill={fill} />
})

function Illustration({ design }: { design: number }) {
  const id = useId()
  switch (design) {
    case 0:
      return (
        <>
          <circle cx="345" cy="55" r="27" fill="#ce7750" />
          {ranges}
          <path
            d="M245 58l5-1 4 3 3-4 5-1m19-15l5-1 4 3 3-4 5-1"
            stroke="#273526"
            strokeWidth="1.7"
            fill="none"
          />
        </>
      )
    case 1:
      return (
        <>
          <defs>
            <linearGradient id={id} x2=".77" y2=".9">
              <stop stopColor="#b4b5ff" />
              <stop offset=".6" stopColor="#816fee" />
              <stop offset="1" stopColor="#4f45a3" />
            </linearGradient>
          </defs>
          {Array.from({ length: 16 }, (_, j) => (
            <path
              key={j}
              transform={`translate(362 ${154 - j * 7.2}) rotate(${j * 3 - 21})`}
              d="M-104 0 0 -45 104 0 0 45Z"
              fill={`url(#${id})`}
              stroke="#c9ccff"
              strokeWidth=".8"
            />
          ))}
        </>
      )
    case 2:
      return (
        <>
          {Array.from({ length: 20 }, (_, j) => (
            <ellipse
              key={j}
              rx={48 + j * 1.8}
              ry={112 + j}
              transform={`translate(${320 + j * 5} 107) rotate(${j * 2.9 - 12})`}
              stroke="#2644d9"
              strokeWidth="1.6"
              fill="none"
            />
          ))}
        </>
      )
    case 3:
      return (
        <>
          <rect x="264" width="236" height="220" fill="#ada38c" />
          <path fill="#ded4bc" d="M265 40 421 8V220H265Z" />
          <path fill="#745f4d" d="M422 8 500 51V220H422Z" />
          <path fill="#3e4036" d="M300 220V140a46 46 0 0 1 92 0v80Z" />
          <path fill="#987a61" d="m265 70 157 92v58H265Z" opacity=".5" />
          <path fill="#312f24" d="M270 204h90v16h-90zm10-10h88v10h-88zm10-10h86v10h-86z" />
        </>
      )
    case 4:
      return (
        <>
          <defs>
            <radialGradient id={id} cx=".2" cy=".1" r=".8">
              <stop stopColor="#a6f6db" />
              <stop offset=".6" stopColor="#2d9988" />
              <stop offset="1" stopColor="#07232b" />
            </radialGradient>
          </defs>
          <circle cx="377" cy="116" r="87" fill={`url(#${id})`} />
          {Array.from({ length: 7 }, (_, i) => (
            <ellipse
              key={i}
              rx={120 + i * 11}
              ry={40 + i * 7}
              transform="translate(377 116) rotate(-28)"
              stroke="#acffed"
              strokeWidth=".9"
              opacity={0.92 - i * 0.12}
              fill="none"
            />
          ))}
        </>
      )
    default:
      return (
        <>
          {Array.from({ length: 28 }, (_, i) => (
            <ellipse
              key={i}
              fill="#873514"
              rx="8"
              ry="56"
              transform={`translate(407 106) rotate(${(i * 360) / 28}) translate(0 83)`}
            />
          ))}
        </>
      )
  }
}

export const CoverArt = memo(function CoverArt({ scene, name }: { scene: number; name?: string }) {
  const design = scene - landscapes.length
  if (!posters[design]) return <Landscape seed={scene} />
  const [, background, color] = posters[design]
  return (
    <div className="site-art" data-design={design} style={{ background, color }} aria-hidden="true">
      <svg viewBox="0 0 500 220" preserveAspectRatio="xMidYMid slice">
        <Illustration design={design} />
      </svg>
      {name && <b>{name}</b>}
    </div>
  )
})

export const SiteCover = memo(function SiteCover({
  id,
  name,
  cover,
  scene,
}: {
  id: string
  name: string
  cover?: string
  scene?: number
}) {
  return (
    <div className="site-cover">
      {cover ? (
        <img loading="lazy" src={cover} alt="" />
      ) : (
        <CoverArt scene={scene ?? defaultScene(id)} name={name} />
      )}
    </div>
  )
})
