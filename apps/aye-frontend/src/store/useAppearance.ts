/// <reference types="vite/client" />
import { create } from 'zustand'

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
const motionEnabled = localStorage.getItem('aye.motion') !== 'off'
const scene = (localStorage.getItem('aye.scene') ?? localStorage.getItem('aye.wave')) !== 'off'
const scenePaused = localStorage.getItem('aye.scenePaused') === 'on'
const storageKeys = { scene: 'aye.scene', scenePaused: 'aye.scenePaused', motionEnabled: 'aye.motion' }

interface Appearance {
  scene: boolean
  scenePaused: boolean
  motionEnabled: boolean
  reduced: boolean
  toggle: (key: keyof typeof storageKeys) => void
}

export const useAppearance = create<Appearance>((set, get) => ({
  scene,
  scenePaused,
  motionEnabled,
  reduced: reduced.matches,
  toggle: (key) => {
    const next = !get()[key]
    localStorage.setItem(storageKeys[key], next ? 'on' : 'off')
    set({ [key]: next })
  },
}))

export const hasMotion = (state: Appearance) => state.motionEnabled && !state.reduced
export const hasSceneMotion = (state: Appearance) => hasMotion(state) && !state.scenePaused

const syncMotion = (state: Appearance) => {
  document.documentElement.toggleAttribute('data-quiet', !hasMotion(state))
}
syncMotion(useAppearance.getState())
useAppearance.subscribe(syncMotion)
const onChange = () => useAppearance.setState({ reduced: reduced.matches })
reduced.addEventListener('change', onChange)
if (import.meta.hot) import.meta.hot.dispose(() => reduced.removeEventListener('change', onChange))
