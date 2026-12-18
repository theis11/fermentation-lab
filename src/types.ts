export type Culture = 'kombucha' | 'kefir' | 'yogurt'
export type Stage = 'f1' | 'f2' | 'fridge' | 'done'

export interface Profile {
  minHours: number
  maxHours: number
  /** pH au-dessus duquel le produit est signalé comme pas assez acide, une fois la durée minimale passée. */
  phMaxReady: number | null
  /** pH en dessous duquel le produit est signalé comme très acide. */
  phTooAcid: number | null
}

export interface Lot {
  id: string
  culture: Culture
  name: string
  startedAt: number
  stage: Stage
  stageStartedAt: number
  tempC: number
  volumeL?: number
  profile: Profile
  failed?: boolean
  endedAt?: number
}

export type EventType = 'mesure' | 'note' | 'etape' | 'echec'

export interface LotEvent {
  id: string
  lotId: string
  at: number
  type: EventType
  ph?: number
  tempC?: number
  text?: string
}
