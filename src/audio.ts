import { DEFAULT_SOUND, MAX_GAIN, bubbleTones, masterGain, soundForTarget, soundTones, type SoundName, type SoundSettings, type Tone } from './sound.ts'

/** Ce dont on a besoin de Web Audio (réduit pour pouvoir le simuler dans les tests). */
export interface AudioParamLike { value: number; setValueAtTime(v: number, t: number): unknown; exponentialRampToValueAtTime(v: number, t: number): unknown; linearRampToValueAtTime?(v: number, t: number): unknown }
export interface NodeLike { connect(n: unknown): unknown }
export interface OscLike extends NodeLike { type: string; frequency: AudioParamLike; start(t: number): void; stop(t: number): void }
export interface GainLike extends NodeLike { gain: AudioParamLike }
export interface CtxLike { currentTime: number; state: string; destination: unknown; resume(): Promise<void> | void; createOscillator(): OscLike; createGain(): GainLike }

export interface Player {
  play(name: SoundName): void
  /** Réglages de son à appliquer (volume, sons actifs, bulles de fond). */
  setSettings(s: SoundSettings): void
  startAmbience(): void
  stopAmbience(): void
  /** À appeler au premier geste : Android refuse de jouer un son avant. */
  unlock(): void
}

/** Programme des notes sur un contexte audio, à partir de l'instant `at` (s). */
export function scheduleTones(ctx: CtxLike, tones: readonly Tone[], gain: number, at = ctx.currentTime): void {
  for (const n of tones) {
    const osc = ctx.createOscillator()
    const env = ctx.createGain()
    const start = at + n.t
    const peak = Math.max(0.0002, Math.min(MAX_GAIN, n.g * MAX_GAIN) * gain)
    osc.type = n.type
    osc.frequency.setValueAtTime(n.f, start)
    if (n.f2 !== n.f) osc.frequency.exponentialRampToValueAtTime(n.f2, start + n.d)
    env.gain.setValueAtTime(0.0001, start)
    env.gain.exponentialRampToValueAtTime(peak, start + Math.min(0.004, n.d / 3))
    env.gain.exponentialRampToValueAtTime(0.0001, start + n.d)
    osc.connect(env)
    env.connect(ctx.destination)
    osc.start(start)
    osc.stop(start + n.d + 0.02)
  }
}

/** Lecteur de sons. `makeCtx` est injectable (tests) ; `rng` aussi. Rien n'est créé avant le premier son. */
export function createPlayer(makeCtx: () => CtxLike | null, rng: () => number = Math.random, timers: { set: (fn: () => void, ms: number) => unknown; clear: (h: unknown) => void } = { set: (fn, ms) => setTimeout(fn, ms), clear: h => clearTimeout(h as ReturnType<typeof setTimeout>) }): Player {
  let settings: SoundSettings = DEFAULT_SOUND
  let ctx: CtxLike | null = null
  let timer: unknown = null
  let ambient = false
  const get = (): CtxLike | null => {
    if (!ctx) { try { ctx = makeCtx() } catch { ctx = null } }
    if (ctx && ctx.state === 'suspended') { try { void ctx.resume() } catch { /* refusé tant qu'il n'y a pas eu de geste */ } }
    return ctx
  }
  function tick() {
    timer = null
    if (!ambient || !settings.ambience || settings.volume === 0) return
    const c = get()
    if (c && c.state !== 'suspended') scheduleTones(c, bubbleTones(rng, 2 + Math.floor(rng() * 5), 2.4, 0.45), masterGain(settings.volume))
    timer = timers.set(tick, 2500)
  }
  return {
    play(name) {
      if (!settings.enabled || settings.volume === 0) return
      const c = get()
      if (c) scheduleTones(c, soundTones(name, rng), masterGain(settings.volume))
    },
    setSettings(s) { settings = s; if (!s.ambience && timer !== null) { timers.clear(timer); timer = null } else if (s.ambience && ambient && timer === null) tick() },
    startAmbience() { ambient = true; if (timer === null && settings.ambience) tick() },
    stopAmbience() { ambient = false; if (timer !== null) { timers.clear(timer); timer = null } },
    unlock() { get() },
  }
}

declare global { interface Window { webkitAudioContext?: typeof AudioContext } }

/** Lecteur de l'application (un seul AudioContext, créé au premier besoin). */
export const sounds: Player = createPlayer(() => {
  const AC = typeof window === 'undefined' ? undefined : window.AudioContext ?? window.webkitAudioContext
  return AC ? (new AC() as unknown as CtxLike) : null
})

/** Branche les sons sur tous les appuis de l'interface et les bulles de fond ; renvoie la fonction qui débranche. */
export function installInterfaceSounds(player: Player = sounds, doc: Document = document): () => void {
  const onClick = (e: Event) => {
    const el = (e.target as Element | null)?.closest?.('button, a[href], summary, input[type=checkbox], input[type=radio], select, [role=button], [role=radio], [role=checkbox], [role=tab]')
    if (!el) return
    const name = soundForTarget({
      tag: el.tagName.toLowerCase(), classes: [...el.classList], role: el.getAttribute('role'),
      inputType: el instanceof HTMLInputElement ? el.type : null, disabled: (el as HTMLButtonElement).disabled === true || el.getAttribute('aria-disabled') === 'true',
    })
    if (name) player.play(name)
  }
  const unlock = () => player.unlock()
  const onVis = () => { if (doc.visibilityState === 'visible') player.startAmbience(); else player.stopAmbience() }
  doc.addEventListener('click', onClick, true)
  doc.addEventListener('pointerdown', unlock, { once: true, capture: true })
  doc.addEventListener('visibilitychange', onVis)
  onVis()
  return () => { doc.removeEventListener('click', onClick, true); doc.removeEventListener('pointerdown', unlock, true); doc.removeEventListener('visibilitychange', onVis); player.stopAmbience() }
}
