import type { ExpenseType } from '../types'
import { tones } from './tones'

/**
 * V2 kind colours: each kind of money has one ink colour and one pale tint, used for the round discs in
 * lists, chips and charts. Colour means one thing each, so these are not reused for anything else.
 */
export type Kind = ExpenseType | 'income' | 'record' | 'shopping'

export const KIND_COLOR: Record<Kind, { ink: string; tint: string }> = {
  need: tones({ ink: '#4263B5', tint: '#E8EDFA' }),
  want: tones({ ink: '#9A5018', tint: '#F8EADB' }),
  savings: tones({ ink: '#317352', tint: '#E3EFE8' }),
  giving: tones({ ink: '#5E4FB0', tint: '#E9E6F7' }),
  income: tones({ ink: '#317352', tint: '#E3EFE8' }),
  shopping: tones({ ink: '#A3445A', tint: '#F6E6E9' }),
  /** Records you keep for someone else: reimbursable spending, bills. */
  record: tones({ ink: '#8A6414', tint: '#F5EEDD' }),
}

/** The quick-action and tile colours on Home: a strong disc on a white-to-tint card. */
export const ACTION_COLOR = {
  expense: tones({ ink: '#B9432F', tint: '#F9E6E0', ring: '#F3D3CA', soft: '#FAE8E3' }),
  income: tones({ ink: '#317352', tint: '#E0F0E6', ring: '#CDE6D7', soft: '#E1F0E7' }),
  give: tones({ ink: '#8A6414', tint: '#F5EBD3', ring: '#EBDCB4', soft: '#F1E5C8' }),
  plain: tones({ ink: '#1F2D27', tint: '#FFFFFF', ring: '#E2E8E4', soft: '#EDF0EE' }),
} as const

/** At-a-glance cards on Home: icon disc colour and the tint the card fades into. */
export const GLANCE_COLOR = {
  upcoming: tones({ ink: '#4263B5', tint: '#E6ECFB' }),
  budgets: tones({ ink: '#317352', tint: '#E1F0E7' }),
  cards: tones({ ink: '#5E4FB0', tint: '#E9E5F8' }),
  giving: tones({ ink: '#8A6414', tint: '#F6EED9' }),
  reimbursements: tones({ ink: '#9A5018', tint: '#FAECDD' }),
  splits: tones({ ink: '#A3445A', tint: '#F7E7EA' }),
  savings: tones({ ink: '#317352', tint: '#E1F0E7' }),
} as const

/** The time-of-day greeting: before 12:00 morning, before 17:00 afternoon, otherwise evening. */
export function greeting(now = new Date()) {
  const h = now.getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

/** The minimal shape `categoryKind` needs, so it works for full categories and for tree nodes alike. */
export interface KindSource {
  id: string
  name: string
  parentId?: string | null
  defaultType?: ExpenseType
  reimbursable?: boolean
}

/**
 * Which kind colour a category wears: from its name first (eating out, shopping, records), then its usual type.
 * Sub-categories wear their group's colour, so a group and everything in it read as one.
 */
export function categoryKind(category: KindSource | undefined, byId?: Map<string, KindSource>): Kind {
  if (!category) return 'record'
  const parent = category.parentId ? byId?.get(category.parentId) : undefined
  if (parent) return categoryKind(parent, byId)
  const n = category.name.toLowerCase()
  if (category.reimbursable || /record|reimburs|other|bill/.test(n)) return 'record'
  if (/shop|cloth|grocer|gift/.test(n)) return 'shopping'
  if (category.defaultType === 'giving' || /giv|tithe|offer|help|charit|mission|church/.test(n)) return 'giving'
  if (category.defaultType === 'savings' || /saving|invest|recharge/.test(n)) return 'savings'
  if (category.defaultType === 'want' || /eat|food|coffee|snack|fuel|meal|cafe|entertain|movie/.test(n)) return 'want'
  return 'need'
}
