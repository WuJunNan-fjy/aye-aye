import { memo, useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { getInkVars } from './aora/core/palette'
import type { CharacterOptions } from './aora/core/options'
import type { CharacterState as AoraState } from './aora/motion/states'
import { createCharacter, type CharacterController } from './aora/render/character'
import { characterLabels, type CharacterState } from './characterState'
import './ai-character.css'

export type AoraShape = 'circle' | 'mochi'

// Aora Bot's Dot and Mochi presets, from core/cast.ts at the pinned revision.
const looks = {
  circle: { color: 'cream', face: 'capsule' },
  mochi: { color: 'blue', face: 'cute' },
} as const

const aoraStates: Record<CharacterState, AoraState> = {
  idle: 'idle',
  thinking: 'thinking',
  working: 'working',
  waiting: 'waiting',
  success: 'happy',
  error: 'sad',
  paused: 'bored',
  disconnected: 'confused',
}

interface AICharacterProps {
  state: CharacterState
  size?: number
  shape?: AoraShape
  motionEnabled?: boolean
  followPointer?: boolean
}

const motionPreference = '(prefers-reduced-motion: reduce)'
const attentionDuration = 240
const blinkInterval = 440
const resultDuration = 2800

export const AICharacter = memo(function AICharacter({
  state, size = 28, shape = 'circle', motionEnabled = true, followPointer = false,
}: AICharacterProps) {
  const host = useRef<HTMLSpanElement>(null)
  const controller = useRef<CharacterController | null>(null)
  const attention = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const lastBlink = useRef(-Infinity)
  const [reducedMotion, setReducedMotion] = useState(() => matchMedia(motionPreference).matches)
  const still = reducedMotion || !motionEnabled
  const look = looks[shape]
  const aoraState = aoraStates[state]
  const interactive = followPointer && state === 'idle' && !still
  const options = useRef<Pick<CharacterOptions, 'shape' | 'face' | 'state' | 'seed'>>({
    shape, face: look.face, state: aoraState, seed: `${shape}:${look.color}`,
  })

  const resetInteraction = useCallback(() => {
    clearTimeout(attention.current)
    attention.current = undefined
    controller.current?.update({ emphasis: false, followTarget: null })
  }, [])

  useEffect(() => {
    const preference = matchMedia(motionPreference)
    const onChange = () => setReducedMotion(preference.matches)
    onChange()
    preference.addEventListener('change', onChange)
    return () => preference.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    options.current = { shape, face: look.face, state: aoraState, seed: `${shape}:${look.color}` }
    if (!interactive) resetInteraction()
    controller.current?.update(options.current)
  }, [shape, look.color, look.face, aoraState, interactive, resetInteraction])

  useEffect(() => {
    if (!host.current) return
    const instance = createCharacter(host.current, {
      ...options.current,
      style: 'vector',
      variant: 'solid',
      autoPause: true,
      reducedMotion: still,
      entryEffects: true,
      followStrength: 0.3,
      badgeColor: 'var(--aora-fg)',
    })
    controller.current = instance
    const onBlur = () => {
      resetInteraction()
      instance.pause()
    }
    const onFocus = () => instance.resume()
    // Visibility is already managed by Aora. The native window can lose focus
    // without the document becoming hidden.
    if (window.electronAPI) {
      window.addEventListener('blur', onBlur)
      window.addEventListener('focus', onFocus)
      if (!document.hasFocus()) onBlur()
    }
    return () => {
      clearTimeout(attention.current)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('focus', onFocus)
      instance.destroy()
      controller.current = null
    }
  }, [still, resetInteraction])

  const colors = getInkVars(look.color)
  if (shape === 'circle') {
    colors['--aora-fg'] = 'var(--character-ink)'
    colors['--aora-rim'] = 'var(--character-rim)'
  }
  const mark = (
    <span ref={host} className="ai-character" data-state={state} data-aora-state={aoraState}
      data-shape={shape} data-static={still || undefined}
      style={{ ...colors, width: size, height: size } as CSSProperties}
      aria-hidden="true"
    />
  )
  if (!followPointer) return mark

  const trackPointer = (event: PointerEvent<HTMLButtonElement>) => {
    if (!interactive || event.pointerType === 'touch') return
    controller.current?.update({ followTarget: { x: event.clientX, y: event.clientY } })
  }
  return (
    <button type="button" className="ai-character-control" aria-label="和 AI 角色打招呼"
      aria-disabled={!interactive || undefined}
      onPointerEnter={event => {
        if (!interactive || event.pointerType === 'touch') return
        trackPointer(event)
        controller.current?.update({ emphasis: 1.09 })
        clearTimeout(attention.current)
        attention.current = setTimeout(() => controller.current?.update({ emphasis: false }), attentionDuration)
      }}
      onPointerMove={trackPointer}
      onPointerLeave={resetInteraction}
      onPointerCancel={resetInteraction}
      onClick={() => {
        if (!interactive || performance.now() - lastBlink.current < blinkInterval) return
        lastBlink.current = performance.now()
        controller.current?.blink()
      }}>
      {mark}
    </button>
  )
})

export function CharacterStatus({ state, label = characterLabels[state], shape, motionEnabled, resultAt }: {
  state: CharacterState
  label?: string
  shape?: AoraShape
  motionEnabled?: boolean
  resultAt?: number
}) {
  const resultKey = resultAt !== undefined && (state === 'success' || state === 'error')
    ? `${state}:${resultAt}` : null
  const [settledResult, setSettledResult] = useState<string | null>(null)
  useEffect(() => {
    if (!resultKey || resultAt === undefined) return
    const remaining = resultAt + resultDuration - Date.now()
    if (remaining <= 0) {
      setSettledResult(resultKey)
      return
    }
    const timer = setTimeout(() => setSettledResult(resultKey), remaining)
    return () => clearTimeout(timer)
  }, [resultAt, resultKey])

  return (
    <span className="character-status" data-state={state} role="status">
      <AICharacter state={resultKey && resultKey === settledResult ? 'idle' : state}
        shape={shape} size={28} motionEnabled={motionEnabled} />
      <span>{label}</span>
    </span>
  )
}
