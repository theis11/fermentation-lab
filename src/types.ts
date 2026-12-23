import type { SoundSettings } from './sound.ts'

export type Culture = 'kombucha' | 'kefir' | 'waterKefir' | 'yogurt'
export type Stage = 'f1' | 'f2' | 'fridge' | 'done'

export interface Profile {
  minHours: number
  maxHours: number
  /** pH au-dessus duquel le produit est signalé comme pas assez acide, une fois la durée minimale passée. */
  phMaxReady: number | null
  /** pH en dessous duquel le produit est signalé comme très acide. */
  phTooAcid: number | null
  /** Température à laquelle les durées s'appliquent (°C) ; absente sur les lots de la phase 1. */
  refTempC?: number
}

/** Paramètres saisis au démarrage. Tous facultatifs. */
export interface LotParams {
  volumeL?: number
  /** Kombucha : poids du SCOBY (g). */
  scobyG?: number
  /** Kombucha : note de pellicule au démarrage (aspect, épaisseur…). */
  pellicleNote?: string
  /** Kombucha : thé (g) et sucre (g). */
  teaG?: number
  sugarG?: number
  /** Kéfir : grains (g) et lait (mL). */
  grainsG?: number
  milkMl?: number
}

export interface Lot {
  id: string
  culture: Culture
  name: string
  startedAt: number
  stage: Stage
  stageStartedAt: number
  /** Température prévue (°C). */
  tempC: number
  params: LotParams
  /** Profil copié au démarrage : modifier les profils par défaut ne change pas les lots existants. */
  profile: Profile
  archived: boolean
  failed?: boolean
  endedAt?: number
  /** Kéfir : fermentation continue, sans durée limite. */
  continuous?: boolean
  /** Fin de la première étape (enregistrée au passage à l'étape suivante). */
  f1EndedAt?: number
  /** Culture de l'hôtel utilisée pour ce lot. */
  cultureId?: string
  /** Lot raté : raison (liste FAIL_REASONS) et note libre. */
  failReason?: string
  failNote?: string
  /** Lot démarré depuis une recette : recette et version exacte utilisée. */
  recipeId?: string
  recipeVersionId?: string
}

export type EventType = 'demarrage' | 'mesure' | 'note' | 'photo' | 'etape' | 'nourrissage' | 'recolte' | 'echec'

export interface LotEvent {
  id: string
  lotId: string
  at: number
  type: EventType
  ph?: number
  tempC?: number
  /** Kombucha : poids du SCOBY (g) au moment de la mesure. */
  scobyG?: number
  /** Kombucha : note de pellicule. */
  pellicle?: string
  /** Événement « photo » : identifiant de la photo (magasins photos et thumbs). */
  photoId?: string
  /** Kombucha continu : volume prélevé (`recolte`) ou ajouté (`nourrissage`), en litres. */
  volumeL?: number
  /** Kombucha continu, réapprovisionnement : sucre et thé ajoutés (g). */
  sugarG?: number
  teaG?: number
  text?: string
}

export type ThemeChoice = 'system' | 'light' | 'dark'

export interface Settings {
  theme: ThemeChoice
  /** Avance du rappel « bientôt prêt », en heures. 0 désactive ce rappel. */
  reminderAdvanceH: number
  /** Facteur Q10 de l'estimation de fin. */
  q10: number
  /** Sons de l'interface et bulles de fond. */
  sound: SoundSettings
}

/** Hôtel de cultures : SCOBY, grains de kéfir, ferment à yaourt. */
export type StockType = 'scoby' | 'grains-kefir' | 'grains-kefir-eau' | 'starter-yaourt'

export interface CultureStock {
  id: string
  type: StockType
  name: string
  origin?: string
  createdAt: number
  notes?: string
  /** Rappel de nourrissage tous les N jours ; absent : pas de rappel. */
  feedEveryDays?: number
  /** Culture retirée de l'hôtel (donnée, perdue…) : conservée pour l'historique. */
  retired?: boolean
}

export type CultureEventType = 'creation' | 'nourrissage' | 'pesee' | 'note' | 'retrait'

export interface CultureEvent {
  id: string
  cultureId: string
  at: number
  type: CultureEventType
  weightG?: number
  text?: string
}

/** Photo d'un lot. L'image (réduite) et sa miniature sont dans deux magasins distincts. */
export interface PhotoMeta { id: string; lotId: string; at: number; width: number; height: number }
export interface Photo extends PhotoMeta { blob: Blob }

/** Recette : nom et culture. Son contenu est dans ses versions, jamais modifiées après création. */
export interface Recipe {
  id: string
  culture: Culture
  name: string
  createdAt: number
  /** Recette retirée : masquée du démarrage, conservée avec ses versions et ses lots. */
  archived?: boolean
}

/** Version d'une recette : instantané figé des paramètres. Une modification crée la version suivante. */
export interface RecipeVersion {
  id: string
  recipeId: string
  /** Numéro de version, à partir de 1. */
  n: number
  createdAt: number
  tempC: number
  /** Quantités (sans la note de pellicule, propre à un lot). */
  params: Omit<LotParams, 'pellicleNote'>
  /** Durée cible de la première étape (heures). */
  minHours: number
  maxHours: number
  /** Kéfir : fermentation continue. */
  continuous?: boolean
  /** Déroulé libre (étapes, astuces). */
  steps?: string
  /** Ce qui change par rapport à la version précédente. */
  change?: string
  /** Lot dont cette version a été tirée, le cas échéant. */
  fromLotId?: string
}

/** Unités du stock d'ingrédients. */
export type StockUnit = 'g' | 'mL' | 'pièce'

/** Quantité de recette que cet ingrédient fournit : déduite au démarrage d'un lot. */
export type IngredientUse = 'teaG' | 'sugarG' | 'milkMl'

/** Ingrédient en stock. La quantité n'est pas stockée : c'est la somme de ses mouvements. */
export interface Ingredient {
  id: string
  name: string
  unit: StockUnit
  /** Lien avec une quantité de recette ; au plus un ingrédient actif par usage. */
  use?: IngredientUse
  /** Seuil d'alerte : en dessous, l'ingrédient passe dans la liste de courses. */
  minQty?: number
  /** Contenance d'un paquet (même unité), pour arrondir les achats proposés. */
  packSize?: number
  createdAt: number
  /** Retiré du stock : conservé pour l'historique. */
  archived?: boolean
}

export type StockMoveReason = 'achat' | 'lot' | 'inventaire' | 'perte'

/** Mouvement de stock, en ajout seul : entrée (achat) ou sortie (lot, perte), ou écart d'inventaire. */
export interface StockMove {
  id: string
  ingredientId: string
  at: number
  /** Variation de quantité (positive ou négative), dans l'unité de l'ingrédient. */
  delta: number
  reason: StockMoveReason
  lotId?: string
  note?: string
}

/** Ligne libre de la liste de courses (bouteilles, étiquettes…). */
export interface ShoppingItem {
  id: string
  text: string
  createdAt: number
  done?: boolean
}
