import type { CSSProperties } from 'react'
import './AyeIcon.css'

// Shared 24-unit grid. Each moving part has a local class, so the outline stays still.
const glyphs = {
  chat: (
    <>
      <path
        className="wash"
        d="M10.5 4H7.4C4 4 2.5 5.8 2.5 9.1v4.8C2.5 16.8 3.6 18 6 18.8v3l4.3-3h4.4c3.5 0 5.1-1.7 5.1-5.1v-1"
      />
      <path d="M10.5 4H7.4C4 4 2.5 5.8 2.5 9.1v4.8C2.5 16.8 3.6 18 6 18.8v3l4.3-3h4.4c3.5 0 5.1-1.7 5.1-5.1v-1" />
      <path d="M7.3 13.9h4.9" />
      <path
        className="twinkle lit"
        d="M16 1.9Q16.6 7 21.9 7.8Q16.6 8.6 16 13.7Q15.1 8.5 10.1 7.8Q15.1 7 16 1.9Z"
      />
    </>
  ),
  server: (
    <>
      <rect className="wash" x="2.5" y="3.2" width="19" height="7.1" rx="2.3" />
      <rect x="2.5" y="3.2" width="19" height="7.1" rx="2.3" />
      <rect x="2.5" y="13.7" width="19" height="7.1" rx="2.3" />
      <path d="M6.5 6.8H10m-3.5 10.4H10" />
      <g className="lights">
        <circle className="lit" cx="17.6" cy="6.8" r="1.1" />
        <circle className="lit" cx="17.6" cy="17.2" r="1.1" />
      </g>
    </>
  ),
  deploy: (
    <>
      <g className="lid">
        <path className="wash" d="M2.4 7.2 12 2.3l9.6 4.9L12 12z" />
        <path d="M2.4 7.2 12 2.3l9.6 4.9L12 12z" />
      </g>
      <path d="m2.4 12 9.6 4.8 9.6-4.8m-19.2 4.9 9.6 4.8 9.6-4.8" />
    </>
  ),
  inspect: (
    <>
      <rect className="wash" x="2.1" y="3.5" width="19.8" height="15.7" rx="4" />
      <rect x="2.1" y="3.5" width="19.8" height="15.7" rx="4" />
      <path d="M9.3 21.5h5.4" />
      <path className="pulse" d="M5.2 11.8h3.1l2.2-4.6 3.1 8 2.1-4.7h3.1" />
    </>
  ),
  logs: (
    <>
      <path d="M11 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8l5 5v2M14 3v5h5M8 8h2.1M8 12h3M8 16h1" />
      <g className="lens">
        <circle className="wash" cx="16.2" cy="15.9" r="4.1" />
        <circle cx="16.2" cy="15.9" r="4.1" />
        <path d="m19.3 19 2.6 2.6" />
      </g>
    </>
  ),
  disk: (
    <>
      <path d="M10 2.6a9.6 9.6 0 1 0 11.4 11.3H10z" />
      <g className="slice">
        <path className="wash" d="M13.6 2.4v7.9h7.9a9.4 9.4 0 0 0-7.9-7.9Z" />
        <path d="M13.6 2.4v7.9h7.9a9.4 9.4 0 0 0-7.9-7.9Z" />
      </g>
    </>
  ),
  rocket: (
    <>
      <g className="ship">
        <path
          className="wash"
          d="M7.6 13.8c1-3 3.8-7.5 7.8-9.5 2.2-1.1 4.2-1.3 5.8-1.4-.1 2.8-1 5.7-2.3 7.4-2 2.8-5.6 5.1-8.7 6.1z"
        />
        <path d="M7.6 13.8c1-3 3.8-7.5 7.8-9.5 2.2-1.1 4.2-1.3 5.8-1.4-.1 2.8-1 5.7-2.3 7.4-2 2.8-5.6 5.1-8.7 6.1z" />
        <circle cx="15.4" cy="8.7" r="1.7" />
        <path d="M9.6 9.6 6 9.2 2.8 13l5 .8m6.6.6.5 3.6-3.9 3.3-.8-5" />
      </g>
      <path className="fire" d="m5.7 16.6-3.1 3.1m5.1-.9-1.8 2" />
    </>
  ),
  terminal: (
    <>
      <rect x="2" y="3.8" width="20" height="16.4" rx="3.5" />
      <path d="m6.3 8.7 3.4 3.3-3.4 3.3" />
      <path className="lights" d="M12.6 15.4h4.6" />
    </>
  ),
  folder: (
    <>
      <path className="wash" d="M2.5 17.5V6.2Q2.5 4 5 4h5l2.5 2.5H20v12H2.5Z" />
      <path
        className="lid"
        d="M3 19.2 4.7 10Q5 8 7 8h12.7q2.7 0 2.1 2.8l-1.4 7c-.3 1.4-1 2.2-2.6 2.2H5q-2.5 0-2.5-2.5v-11q0-2.6 2.6-2.6H10l2.5 2.5h6.1"
      />
    </>
  ),
  shield: (
    <>
      <path d="M12 2.5q3.8 2.9 8.4 3.5v4.8q-.2 6.7-8.4 10.9-8.2-4.2-8.4-10.9V6Q8 5.4 12 2.5Z" />
      <path className="pulse" d="m8.6 11.7 2.3 2.3 4.5-4.7" />
    </>
  ),
  history: (
    <>
      <path d="M3 4v5h5M3.4 8.8a9.1 9.1 0 1 1 .2 7.1" />
      <path className="hands" d="M12 7v5l3.6 2" />
    </>
  ),
  compose: (
    <>
      <path d="M12 3.4H6.7Q3 3.4 3 7.2v10Q3 21 6.7 21h10.4q3.7 0 3.7-3.8V12" />
      <path className="pen" d="m9 15.2.9-4L18 3.1q1.4-1.5 2.9 0t0 2.9l-8.1 8.2z" />
    </>
  ),
  text: (
    <>
      <path d="M9 3h6a6.9 6.9 0 0 1 7 7v2.5a7 7 0 0 1-7 7h-4.4L5 22v-3.9Q2 16 2 12.5V10a7 7 0 0 1 7-7Z" />
      <path d="M7.5 9h9m-9 4h5.5" />
    </>
  ),
  search: (
    <>
      <circle cx="10.3" cy="10.3" r="7.4" />
      <path d="m16 16 5 5" />
    </>
  ),
  panel: (
    <>
      <rect x="2.2" y="3.5" width="19.6" height="17" rx="3.3" />
      <path className="railbar" d="M9 4v16" />
      <path className="wash" d="M9 4H5Q2 4 2 7v10q0 3 3 3h4Z" />
    </>
  ),
  plus: (
    <>
      <path d="M5 12h14M12 5v14" />
    </>
  ),
  more: (
    <>
      <circle className="lit" cx="5" cy="12" r="1.6" />
      <circle className="lit" cx="12" cy="12" r="1.6" />
      <circle className="lit" cx="19" cy="12" r="1.6" />
    </>
  ),
  swap: (
    <>
      <path d="m7 9 5-5 5 5M7 15l5 5 5-5" />
    </>
  ),
  next: (
    <>
      <path d="m9 5 7 7-7 7" />
    </>
  ),
  check: (
    <>
      <path className="pulse" d="m4.3 12.2 5 5L20 6.8" />
    </>
  ),
  copy: (
    <>
      <rect x="8.5" y="8.5" width="12.6" height="12.6" rx="2.6" />
      <path d="M15 5V4q0-1.3-1.5-1.3h-8Q2.7 2.7 2.7 5.5v8Q2.7 15 4 15h1" />
    </>
  ),
  gear: (
    <>
      <path d="M9.4 3.8 10 2h4l.7 2.1 2.3 1.3 2.2-.4 2.1 3.6-1.6 1.9v3l1.6 1.9-2.1 3.6-2.2-.4-2.3 1.3L14 22h-4l-.7-2.1L7 18.6l-2.2.4-2.1-3.6 1.6-1.9v-3L2.7 8.6 4.8 5l2.2.4 2.3-1.3z" />
      <circle cx="12" cy="12" r="3.45" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4.35" />
      <path d="M12 1.5V4m0 16v2.5m7.5-18-1.8 1.8M6.3 17.7l-1.8 1.8M1.5 12H4m16 0h2.5m-18-7.5 1.8 1.8m11.4 11.4 1.8 1.8" />
    </>
  ),
  moon: (
    <>
      <path d="M20.9 14.6A9.3 9.3 0 0 1 9.5 3.2 9.2 9.2 0 1 0 20.9 14.6Z" />
      <path
        className="lit twinkle"
        d="M16 1.9Q16.6 7 21.9 7.8Q16.6 8.6 16 13.7Q15.1 8.5 10.1 7.8Q15.1 7 16 1.9Z"
      />
    </>
  ),
  grid: (
    <>
      <rect x="3" y="3" width="7.2" height="7.2" rx="1.6" />
      <rect x="13.8" y="3" width="7.2" height="7.2" rx="1.6" />
      <rect x="3" y="13.8" width="7.2" height="7.2" rx="1.6" />
      <rect x="13.8" y="13.8" width="7.2" height="7.2" rx="1.6" />
    </>
  ),
  list: (
    <>
      <path d="M9 5h12M9 12h12M9 19h12M3 5h1m-1 7h1m-1 7h1" />
    </>
  ),
  keys: (
    <>
      <rect x="1.6" y="4.8" width="20.8" height="14.4" rx="2.7" />
      <path d="M5.2 9h.2m4.2 0h.2m4.2 0h.2m4.2 0h.2M5.2 12.1h.2m4.2 0h.2m4.2 0h.2m4.2 0h.2M8.5 15.4h7" />
    </>
  ),
  model: (
    <>
      <ellipse cx="12" cy="12" rx="4.6" ry="10.2" transform="rotate(0 12 12)" />
      <ellipse cx="12" cy="12" rx="4.6" ry="10.2" transform="rotate(60 12 12)" />
      <ellipse cx="12" cy="12" rx="4.6" ry="10.2" transform="rotate(120 12 12)" />
    </>
  ),
  db: (
    <>
      <ellipse cx="12" cy="5.5" rx="8.4" ry="3.3" />
      <path d="M3.6 5.5v13c0 4.4 16.8 4.4 16.8 0v-13M3.6 12c0 4.4 16.8 4.4 16.8 0" />
    </>
  ),
  file: (
    <>
      <path d="M14 2.8H6.7a2.5 2.5 0 0 0-2.5 2.5v13.4a2.5 2.5 0 0 0 2.5 2.5h10.6c1.4 0 2.5-1.1 2.5-2.5V8.6z" />
      <path d="M14 3v5.5h5.6M8.5 12h6.8M8.5 16.3H13" />
    </>
  ),
  link: (
    <>
      <path d="m9.5 7 2.8-2.8a5.25 5.25 0 1 1 7.5 7.5L17 14.5m-2.5 2.4-2.8 2.8a5.25 5.25 0 1 1-7.5-7.5L7 9.4m1.8 5.8 6.4-6.4" />
    </>
  ),
  alert: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 6.7v6.8M12 17v.15" />
    </>
  ),
  up: (
    <>
      <path d="M12 20V4m-7 7 7-7 7 7" />
    </>
  ),
}

export type Glyph = keyof typeof glyphs

export function AyeIcon({
  name,
  size = 18,
  className = '',
}: {
  name: Glyph
  size?: number
  className?: string
}) {
  return (
    <svg
      className={`aye-icon aye-icon-${name} ${className}`}
      viewBox="0 0 24 24"
      style={{ '--glyph-size': size + 'px' } as CSSProperties}
      aria-hidden="true"
    >
      {glyphs[name]}
    </svg>
  )
}
