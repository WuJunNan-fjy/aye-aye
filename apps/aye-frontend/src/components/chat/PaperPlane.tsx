import { useEffect, useRef } from 'react'
import { hasSceneMotion, useAppearance } from '@/store/useAppearance'

export function PaperPlane() {
  const moving = useAppearance(hasSceneMotion)
  const plane = useRef<SVGGElement>(null)
  useEffect(() => {
    if (!moving) plane.current?.getAnimations().forEach((animation) => animation.cancel())
  }, [moving])
  function fly() {
    if (!moving || !plane.current || plane.current.getAnimations().length) return
    plane.current.animate(
      [
        { transform: 'translate(0,0) rotate(0)', opacity: 1 },
        { transform: 'translate(-9px,5px) rotate(3deg)', opacity: 1, offset: 0.13 },
        { transform: 'translate(120px,-42px) rotate(-4deg)', opacity: 1, offset: 0.4 },
        { transform: 'translate(227px,-100px) rotate(-8deg)', opacity: 0, offset: 0.54 },
        { transform: 'translate(-149px,4px) rotate(12deg)', opacity: 0, offset: 0.55 },
        { transform: 'translate(-79px,20px) rotate(-3deg)', opacity: 0.85, offset: 0.76 },
        { transform: 'translate(0,0) rotate(0)', opacity: 1 },
      ],
      { duration: 1610, easing: 'ease-in-out' },
    )
  }
  return (
    <div className="home-symbol" data-paused={!moving || undefined}>
      <button
        type="button"
        className="plane-toss"
        aria-label="放飞纸飞机"
        disabled={!moving}
        title={moving ? '放飞纸飞机' : undefined}
        onClick={fly}
      >
        <svg className="plane-glider" viewBox="0 0 280 90" aria-hidden="true">
          <defs>
            <linearGradient id="planeTop" gradientUnits="userSpaceOnUse" x1="106" y1="63" x2="180" y2="15">
              <stop stopColor="var(--wing)" />
              <stop offset=".53" stopColor="color-mix(in srgb,var(--wing) 70%,white)" />
              <stop offset="1" stopColor="color-mix(in srgb,var(--wing) 28%,white)" />
            </linearGradient>
            <linearGradient id="planeBottom" gradientUnits="userSpaceOnUse" x1="148" y1="70" x2="167" y2="23">
              <stop stopColor="color-mix(in srgb,var(--wing) 80%,#174552)" />
              <stop offset="1" stopColor="var(--wing)" />
            </linearGradient>
          </defs>
          <path className="plane-track" d="M6 52c23 17 61 8 66-5 6-18-11-19-13-7-3 17 18 43 65 16" />
          <g className="plane-flight" ref={plane}>
            <g className="plane-paper">
              <g className="plane-folds" strokeLinejoin="round">
                <path
                  d="M104 36Q103 35 107 34L179 11Q181 10 180 13L150 70Q149 72 147 70L132 56 119 68 122 46Z"
                  fill="url(#planeTop)"
                />
                <path d="M122 46 180 11 119 68Z" fill="color-mix(in srgb,var(--wing) 63%,#06354c)" />
                <path d="M129 52 119 68 138 56Z" fill="color-mix(in srgb,var(--wing) 46%,#062a49)" />
                <path d="M129 52 180 11 150 70Q149 72 147 70Z" fill="url(#planeBottom)" />
                <path
                  d="M105 36 178 12 122 46M129 52 178 13"
                  stroke="#fff"
                  strokeOpacity=".74"
                  strokeWidth="1.2"
                  fill="none"
                />
              </g>
            </g>
          </g>
          <path
            className="plane-star"
            fill="#efb164"
            d="m88 21 1.8 6.1L96 29l-6.2 1.7L88 37l-1.8-6.3L80 29l6.2-1.9z"
          />
          <path
            className="plane-star"
            fill="var(--wing)"
            style={{ animationDelay: '-2s' }}
            d="M194 36q.8 8 7 9-6.3 1-7 9-1-8-7-9 6-1 7-9"
          />
          <circle cx="208" cy="33" r="1.8" fill="#e9a149" />
          <circle cx="166" cy="68" r="1.6" fill="currentColor" />
        </svg>
      </button>
    </div>
  )
}
