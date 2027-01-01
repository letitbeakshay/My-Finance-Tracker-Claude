import { tones } from './tones'

/** Colours for a person's letter disc, the same on the web and phones. */
const PALETTE = [
  tones({ bg: '#F6E1E5', ink: '#B14A64' }),
  tones({ bg: '#E3E9FA', ink: '#4A63B8' }),
  tones({ bg: '#E6E1F7', ink: '#6A55B8' }),
  tones({ bg: '#F5ECD8', ink: '#8A6A1F' }),
  tones({ bg: '#E3EFE8', ink: '#317352' }),
  tones({ bg: '#F8E5D8', ink: '#A65A2A' }),
]

export function avatarColors(name: string, me?: boolean) {
  if (me) return { bg: '#317352', ink: '#FFFFFF' }
  let h = 0
  for (const ch of name.trim().toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return PALETTE[h % PALETTE.length]
}

/** "Priya and you", "4 people", "Meera paid". */
export function peopleLine(people: { name: string; me?: boolean; id: string }[], paidBy: string) {
  const payer = people.find((p) => p.id === paidBy)
  if (payer && !payer.me) return `${payer.name} paid`
  if (people.length === 2) return `${people.find((p) => !p.me)?.name ?? 'Someone'} and you`
  return `${people.length} people`
}

/** "Waiting, 1 day", "Waiting, 3 days", "Waiting". */
export function waitingLabel(since: string | null) {
  if (!since) return 'Not shared yet'
  const days = Math.floor((Date.now() - new Date(since).getTime()) / 86_400_000)
  return days < 1 ? 'Waiting' : `Waiting, ${days} day${days === 1 ? '' : 's'}`
}

export const PAID_METHOD_LABEL = { upi: 'UPI', cash: 'Cash', bank_transfer: 'Bank transfer' } as const
