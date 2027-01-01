import { addDays, format, isAfter, startOfDay, subDays, subMonths, subYears } from 'date-fns'
import type { Category, Expense, ExpenseType, PaymentAccount, PaymentAccountType, PaymentMethod, SavingsPlan } from '../types'
import { suggestedType } from './categoryTree'
import { normaliseNote } from './frequent'
import { suggestFor } from './statementImport'
import { suggestFromNote } from './suggest'

/** One expense understood from a sentence. What could not be worked out is left out, for the person to pick. */
export interface SpokenExpense {
  amount: number
  note: string
  date: string
  categoryId?: string
  type?: ExpenseType
  paymentMethod?: PaymentMethod
  accountId?: string
  /** Was it necessary? */
  pleasesGod?: boolean
  savingsPlanId?: string
}

export interface SpokenResult {
  expenses: SpokenExpense[]
  /** It sounded like money coming in, which belongs under Income. */
  income: boolean
}

interface Known {
  categories: Category[]
  expenses: Expense[]
  accounts: PaymentAccount[]
  plans?: SavingsPlan[]
  today?: Date
}

/* ---------------- numbers said as words ---------------- */
const UNITS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
  fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
}
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }
const SCALES: Record<string, number> = { hundred: 100, thousand: 1000, k: 1000, lakh: 100000, lakhs: 100000, lac: 100000, million: 1_000_000, crore: 10_000_000, crores: 10_000_000 }

const isNumberWord = (w: string) => w in UNITS || w in TENS || w in SCALES

/** "two hundred and fifty" → "250", "1.5 lakh" → "150000", "one fifty" → "150". Other words are left as they are. */
export function numbersToDigits(text: string): string {
  const words = text
    .replace(/(\d),(?=\d{2,3}(\D|$))/g, '$1')
    .replace(/(\d),(?=\d{2},\d{3})/g, '$1')
    .replace(/(\d)\s*k\b/gi, '$1 thousand')
    .replace(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)-(one|two|three|four|five|six|seven|eight|nine)\b/gi, '$1 $2')
    .split(/\s+/)
  const out: string[] = []
  let i = 0
  while (i < words.length) {
    const clean = (w: string) => w.toLowerCase().replace(/[.,;!?]+$/, '')
    const w = clean(words[i])
    const digits = /^(?:₹|rs\.?|\$|£|€)?\d+(?:\.\d+)?$/i.test(w)
    const next = clean(words[i + 1] ?? '')
    // A number starts with a number word ("hundred", "a hundred"), or digits followed by a scale ("2 lakh").
    const starts = (isNumberWord(w) && w !== 'k') || (digits && next in SCALES) || ((w === 'a' || w === 'an') && next in SCALES && next !== 'k')
    if (!starts) {
      out.push(words[i++])
      continue
    }
    let total = 0
    let current = w === 'a' || w === 'an' ? 1 : 0
    let last = 0
    let end = ''
    if (current) i++
    while (i < words.length) {
      const v = clean(words[i])
      const then = clean(words[i + 1] ?? '')
      if (/^(?:₹|rs\.?|\$|£|€)?\d+(?:\.\d+)?$/i.test(v)) {
        // Digits join in only as part of a larger number: "1 lakh 20 thousand", "2 thousand 500".
        const n = parseFloat(v.replace(/[^\d.]/g, ''))
        if (last && !(last >= 100 && n < last)) break
        current += n
        last = 1
      } else if (v in UNITS) {
        const n = UNITS[v]
        if (last === 1 || (last === 10 && n >= 10)) break
        current += n
        last = 1
      } else if (v in TENS) {
        if (last === 10) break
        // "one fifty", "twelve fifty": hundreds said the short way.
        if (last === 1) {
          if (current >= 100) break
          current = current * 100 + TENS[v]
        } else current += TENS[v]
        last = 10
      } else if (v in SCALES) {
        const s = SCALES[v]
        if (s === 100) {
          current = (current || 1) * 100
        } else {
          total += (current || 1) * s
          current = 0
        }
        last = s
      } else if (v === 'and' && last >= 100 && (isNumberWord(then) || (/^\d+$/.test(then) && Number(then) < 100 && last === 100))) {
        i++
        continue
      } else break
      end = /[.,;!?]+$/.exec(words[i])?.[0] ?? ''
      i++
      if (end) break
    }
    out.push(`${Math.round((total + current) * 100) / 100}${end}`)
  }
  return out.join(' ')
}

/* ---------------- dates ---------------- */
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'

/** Finds the day in a phrase and takes its words out. A day that has not come yet means the last time it was that day. */
function takeDate(text: string, today: Date): { text: string; date?: Date } {
  const t0 = startOfDay(today)
  const tries: [RegExp, (m: RegExpMatchArray) => Date | undefined][] = [
    [/\b(?:the )?day before yesterday\b/i, () => subDays(t0, 2)],
    [/\byesterday(?: (?:morning|afternoon|evening|night))?\b|\blast night\b/i, () => subDays(t0, 1)],
    [/\b(?:today|tonight|just now|this (?:morning|afternoon|evening))\b/i, () => t0],
    [/\b(\d{1,2}|a) days? (?:ago|back)\b/i, (m) => subDays(t0, m[1].toLowerCase() === 'a' ? 1 : Number(m[1]))],
    [/\b(?:a|one|1|last) week (?:ago|back)\b/i, () => subDays(t0, 7)],
    [
      /\b(?:on )?(?:last |this |past )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i,
      (m) => subDays(t0, (t0.getDay() - DAYS.indexOf(m[1].toLowerCase()) + 7) % 7 || 7),
    ],
    [new RegExp(`\\b(?:on )?(?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?: of)? ${MONTH}\\b`, 'i'), (m) => monthDay(t0, m[2], Number(m[1]))],
    [new RegExp(`\\b(?:on )?${MONTH} (?:the )?(\\d{1,2})(?:st|nd|rd|th)?\\b(?! ?(?:rupees|rs|dollars|pounds|euros))`, 'i'), (m) => monthDay(t0, m[1], Number(m[2]))],
    [
      /\b(?:on )?(?:the )?(\d{1,2})(?:st|nd|rd|th)\b/i,
      (m) => {
        const n = Number(m[1])
        if (n < 1 || n > 31) return undefined
        const d = new Date(t0.getFullYear(), t0.getMonth(), n)
        return isAfter(d, t0) ? subMonths(d, 1) : d
      },
    ],
  ]
  for (const [re, make] of tries) {
    const m = text.match(re)
    const date = m && make(m)
    if (m && date) return { text: `${text.slice(0, m.index)} ${text.slice(m.index! + m[0].length)}`, date }
  }
  return { text }
}

function monthDay(today: Date, month: string, day: number): Date | undefined {
  const at = MONTHS.findIndex((m) => m.startsWith(month.toLowerCase().slice(0, 3)))
  if (at < 0 || day < 1 || day > 31) return undefined
  const d = new Date(today.getFullYear(), at, day)
  return isAfter(d, addDays(today, 0)) ? subYears(d, 1) : d
}

/* ---------------- how it was paid ---------------- */
const BY = '(?:(?:and )?(?:i )?(?:paid|pay|paying)? ?(?:by|using|via|with|through|from|on|in|thru) )?(?:my |the )?'
const METHODS: [RegExp, PaymentMethod][] = [
  [new RegExp(`\\b${BY}(?:g ?pay|google ?pay|phone ?pe|paytm|bhim|upi)(?: upi)?\\b`, 'i'), 'upi'],
  [new RegExp(`\\b${BY}credit ?card\\b`, 'i'), 'credit_card'],
  [new RegExp(`\\b${BY}debit ?card\\b`, 'i'), 'debit_card'],
  [new RegExp(`\\b${BY}(?:bank transfer|net ?banking|neft|imps|rtgs)\\b`, 'i'), 'bank_transfer'],
  [new RegExp(`\\b${BY}(?:amazon pay|wallet)\\b`, 'i'), 'wallet'],
  [new RegExp(`\\b${BY}(?:hard )?cash\\b`, 'i'), 'cash'],
]
const PLAIN_CARD = new RegExp(`\\b(?:by|using|via|with|through|from|on) (?:my |the )?card\\b`, 'i')
const GENERIC = new Set(['bank', 'card', 'credit', 'debit', 'savings', 'saving', 'account', 'current', 'salary', 'my', 'the', 'of', 'and', 'india', 'national', 'main', 'joint', 'personal'])

/** The same bank said in full or by its letters. */
const BANKS: [RegExp, string][] = [
  [/\bstate bank(?: of india)?\b/gi, 'sbi'],
  [/\bpunjab national(?: bank)?\b/gi, 'pnb'],
  [/\bbank of baroda\b/gi, 'bob'],
  [/\bindian overseas(?: bank)?\b/gi, 'iob'],
  [/\bcity union(?: bank)?\b/gi, 'cub'],
  [/\bbank of america\b/gi, 'bofa'],
]
/** "H D F C" and "S.B.I." come back from some phones letter by letter. */
const sameBank = (text: string) =>
  BANKS.reduce((t, [re, short]) => t.replace(re, short), text.replace(/\b(?:[a-z][ .]){2,5}[a-z]\b\.?/gi, (m) => (/^(?:i|a) /i.test(m) ? m : m.replace(/[ .]/g, ''))))

const KIND = '(?: bank)?(?: (?:savings?|salary|current|credit|debit))?(?: ?(?:bank )?(?:card|account))?'

/** The account meant: most of its own words said, then the right kind of account for how it was paid. */
function findAccount(text: string, accounts: PaymentAccount[], method?: PaymentMethod) {
  const said = new Set(normaliseNote(text).split(' '))
  const wanted: PaymentAccountType[] | undefined = /\bcredit ?card\b/i.test(text)
    ? ['credit_card']
    : /\bdebit ?card\b/i.test(text)
      ? ['debit_card', 'bank_account']
      : method === 'upi' || method === 'bank_transfer' || /\baccount\b/i.test(text)
        ? ['bank_account']
        : undefined
  let best: { account: PaymentAccount; name: string; score: number } | undefined
  for (const account of accounts) {
    if (account.archived) continue
    const words = [...new Set(normaliseNote(sameBank(`${account.label} ${account.bankName ?? ''}`)).split(' '))]
    const own = words.filter((w) => w.length >= 3 && !GENERIC.has(w) && said.has(w))
    const digits = account.last4 && said.has(account.last4) ? account.last4 : undefined
    const name = own[0] ?? digits
    if (!name) continue
    const fits = !wanted ? (account.type === 'bank_account' ? 1 : 0) : wanted.includes(account.type) ? 15 - wanted.indexOf(account.type) : -15
    const score = own.length * 10 + (digits ? 20 : 0) + words.filter((w) => GENERIC.has(w) && said.has(w)).length * 2 + fits
    if (!best || score > best.score) best = { account, name, score }
  }
  return best
}

function takePayment(text: string, accounts: PaymentAccount[]): { text: string; method?: PaymentMethod; accountId?: string } {
  let out = sameBank(text)
  let method = METHODS.find(([re]) => re.test(out))?.[1]
  let account: PaymentAccount | undefined

  const hit = findAccount(out, accounts, method)
  if (hit) {
    const { name } = hit
    const end = `${KIND}(?: (?:ending|number|no)(?: (?:in|with))?)?(?: ${hit.account.last4 || 'x'})?`
    // Only when it is said as a way of paying ("from HDFC", "HDFC account", "UPI HDFC", or last of all), so
    // "Axis mall" and "SBI exam fee" stay in the note.
    const phrase = [
      `\\b(?:(?:paid|pay|paying) )?(?:(?:by|using|via|with|through|from|on) )?(?:my |the )?(?:credit |debit )?card (?:(?:of|from|ending|number)(?: (?:in|with))? )?${name}\\b(?: bank)?`,
      `\\b(?:(?:and )?(?:i )?(?:paid|pay|paying) )?(?:(?:it )?(?:was |is )?(?:by|using|via|with|through|thru|from|on|in|out of) )(?:my |the )?(?:bank )?(?:account )?(?:is )?${name}\\b${end}`,
      `\\b(?:my |the )?(?:bank|account|bank account|card) (?:is |was |used (?:is |was )?)?${name}\\b${end}`,
      `\\b${name}\\b(?: bank)?(?: (?:savings?|salary|current|credit|debit))? ?(?:card|account|upi|g ?pay|phone ?pe)\\b`,
      `(?<=\\b(?:g ?pay|google ?pay|phone ?pe|paytm|bhim|upi|card|cash)[ ,]+)${name}\\b${end}`,
      `\\b${name}\\b${end}\\s*[.,!]*\\s*$`,
    ].map((x) => new RegExp(x, 'i')).find((re) => re.test(out))
    if (phrase) {
      account = hit.account
      // Whether a card or UPI was said is still needed below, so it is looked at before the words go.
      if (/\bcredit ?card\b/i.test(out)) method = 'credit_card'
      else if (/\bdebit ?card\b/i.test(out)) method = 'debit_card'
      else if (!method && account.type !== 'bank_account') method = account.type
      out = out.replace(phrase, (m) => (/\b(?:upi|g ?pay|phone ?pe)\b/i.test(m) ? ' upi ' : ' '))
    }
  }
  for (const [re] of METHODS) out = out.replace(re, ' ')
  if (!method && PLAIN_CARD.test(out)) {
    const active = accounts.filter((a) => !a.archived)
    method = active.some((a) => a.type === 'credit_card') && !active.some((a) => a.type === 'debit_card') ? 'credit_card' : 'debit_card'
    out = out.replace(PLAIN_CARD, ' ')
  }
  // Cash does not come out of a bank account.
  if (method === 'cash') account = undefined
  if (account && !method) method = 'upi'
  return { text: out, method, accountId: account?.id }
}

/* ---------------- need, want, savings or giving, and whether it was necessary ---------------- */
const ITS = "(?:(?:and |so )?(?:it|this|that|these|they|both|all|everything)(?: of (?:them|these))?(?:'s|’s|s| is| was| are| were)? |(?:mark|put|add|keep|count)(?: (?:it|this|them))? )"
const TYPE_WORD = '(needs?|wants?|savings?|giving)'
const TYPE_SAID = new RegExp(`\\b(?:${ITS}(?:(?:as|under|in|for|a|an|my|the|type|category) )*|(?:as|under|type(?: is)?) (?:a |an |my )?)${TYPE_WORD}\\b(?! (?:account|bank|card|to)\\b)`, 'i')
/** Phones often hear "wants" as "once" or "ones". */
const HEARD_ONCE = new RegExp(`\\b(?:${ITS}(?:(?:as|under|a) )*|(?:as|under) )(?:once|ones)\\b`, 'i')
const TYPE_LAST = new RegExp(`(?:^|[\\s,])${TYPE_WORD}\\s*[.,!]*\\s*$`, 'i')
const NOT_NEEDED = new RegExp(`\\b(?:${ITS})?(?:not (?:really )?(?:necessary|needed|required)|unnecessary|(?:wasn|isn)['’]?t (?:really )?(?:necessary|needed|required))\\b`, 'i')
const WAS_NEEDED = new RegExp(`\\b(?:${ITS})?(?:really |very )?necessary\\b`, 'i')

const typeOf = (w: string): ExpenseType => (/^need/i.test(w) ? 'need' : /^want/i.test(w) ? 'want' : /^sav/i.test(w) ? 'savings' : 'giving')

function takeType(text: string): { text: string; type?: ExpenseType; necessary?: boolean; all: boolean } {
  let out = text
  let type: ExpenseType | undefined
  let necessary: boolean | undefined
  const all = /\b(?:both|all|everything)\b/i.test(text)
  if (NOT_NEEDED.test(out)) {
    necessary = false
    out = out.replace(NOT_NEEDED, ' ')
  } else if (WAS_NEEDED.test(out)) {
    necessary = true
    out = out.replace(WAS_NEEDED, ' ')
  }
  const m = out.match(TYPE_SAID) ?? out.match(TYPE_LAST)
  if (m) {
    type = typeOf(m[1])
    const rest = `${out.slice(0, m.index)} ${out.slice(m.index! + m[0].length)}`
    // "5000 for savings": the word is also all there is to call it, so it stays as the note.
    out = (type === 'savings' || type === 'giving') && !tidy(rest.replace(/[\d.₹$£€]+/g, ' ')) && /\d/.test(rest) ? out : rest
  } else if (HEARD_ONCE.test(out)) {
    type = 'want'
    out = out.replace(HEARD_ONCE, ' ')
  }
  return { text: out, type, necessary, all }
}

/* ---------------- the amount ---------------- */
const MONEY = '(?:rupees?|rs\\.?|inr|bucks|dollars?|usd|pounds?|quid|gbp|euros?|eur|dirhams?|aed|riyals?|ringgit|rands?|yen|taka|/-)'
const SIGN = '(?:₹|rs\\.?|inr|\\$|£|€|aed|usd)'

/** The money in a phrase: a number with a currency beside it, else one after "for / paid / spent…", else the largest. */
function takeAmount(text: string): { text: string; amount?: number; first?: boolean } {
  const found: { at: number; len: number; n: number; score: number }[] = []
  const re = new RegExp(`(${SIGN})?\\s*(\\d+(?:\\.\\d{1,2})?)(?![\\d.]*\\d)\\s*(${MONEY}(?![a-z]))?`, 'gi')
  for (const m of text.matchAll(re)) {
    const lead = m[0].length - m[0].trimStart().length
    const at = m.index + lead
    const before = text.slice(0, at)
    const after = text.slice(at + m[0].trim().length)
    // "5 pm", "2 kg", "3 coffees" and "flat B12" are not money.
    if (/[a-z]$/i.test(before) && !m[1]) continue
    const n = parseFloat(m[2])
    if (!n) continue
    const unit = /^\s*(?:kgs?|kilos?|grams?|g|ml|litres?|liters?|l|km|kms|am|pm|a\.m|p\.m|o'?clock|%|percent|people|persons?|months?|years?|days?|hours?|minutes?|pieces?|packets?|plates?|cups?|x)\b/i.test(after)
    const score = (m[1] || m[3] ? 8 : 0) + (/\b(?:for|paid|spent|spend|cost|costs|worth|was|is|of|gave|added?)\s*$/i.test(before) ? 2 : 0) - (unit ? 6 : 0)
    found.push({ at, len: m[0].trim().length, n, score })
  }
  const best = found.sort((a, b) => b.score - a.score || b.n - a.n)[0]
  if (!best || best.score < -3) return { text }
  const before = text.slice(0, best.at).replace(/\b(?:for|of|worth|costs?|was|is|at)\s*$/i, ' ')
  return { text: `${before} ${text.slice(best.at + best.len)}`, amount: best.n, first: !tidy(before) }
}

/* ---------------- the note ---------------- */
const LEAD = /^(?:(?:(?:need|want|wanted|have|like) to|let me|can you|put|into|hey|ok|okay|please|so|um|uh|and|then|also|plus|i|we|i've|ive|have|has|had|just|got|spent|spend|spending|paid|pay|bought|buy|purchased|ordered|took|add|added|adding|log|logged|record|save|an?|the|my|some|new|expense|expenses|of|on|for|to|at|in|from|by|with|it|was|were|is|cost|costs|me|us|total|about|around|like|amount|rupees|rs)\b[\s,.:-]*)+/i
const TRAIL = /(?:[\s,.:-]*\b(?:and|then|also|plus|i|for|on|of|to|at|in|from|by|with|via|using|the|an?|my|was|it|cost|costs|me|spent|paid|pay|rupees|rs|please|each|only|total|about|worth|is))+[\s,.!?:-]*$/i

function tidy(text: string): string {
  let s = text.replace(/\s+/g, ' ').replace(/\s+([,.!?])/g, '$1').trim()
  for (let prev = ''; prev !== s; ) {
    prev = s
    s = s.replace(LEAD, '').replace(TRAIL, '').replace(/^[\s,.:;!?-]+|[\s,.:;!?-]+$/g, '')
  }
  return s
}

const sentence = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s)

/* ---------------- the category ---------------- */
/** Everyday words people say, on top of the ones bank statements use. Looked at first. */
const SAID: [RegExp, string[]][] = [
  [/\b(?:gift|present)s?\b/, ['Gifts', 'Gift']],
  [/\b(?:cooking oil|rice|dal|atta|flour|sugar|onions?|tomato(?:es)?|potato(?:es)?|veg(?:gies|etables?)|fruits?|bread|milk|eggs?|chicken|mutton|fish|meat|kirana|groceries|grocery)\b/, ['Groceries', 'Grocery']],
  [/\b(?:chai|tea|coffee|latte|cappuccino)\b/, ['Coffee & Tea', 'Coffee', 'Snacks']],
  [/\b(?:samosas?|vada|bajji|biscuits?|ice ?cream|chocolates?|chips|cake|juice)\b/, ['Snacks', 'Eating Out']],
  [/\b(?:biryani|dosa|idli|parotta|thali|meals?|lunch|dinner|breakfast|brunch|supper)\b/, ['Restaurants', 'Outside Meal', 'Eating Out']],
  [/\b(?:auto|rickshaw|uber|ola|rapido|taxi|cab)\b/, ['Cab & auto', 'Transport', 'Travel']],
  [/\b(?:bus|metro|train|tram|flight)\b/, ['Bus, metro & train', 'Transport', 'Travel']],
  [/\b(?:petrol|diesel|fuel|gas station)\b/, ['Fuel', 'Transport']],
  [/\b(?:puncture|tyres?|bike service|car service|servicing|mechanic|car wash)\b/, ['Vehicle service', 'Transport']],
  [/\b(?:water bill|gas bill|cylinder|lpg|water can)\b/, ['Water & Gas', 'Home & Utilities']],
  [/\b(?:electricity|current bill|eb bill|power bill)\b/, ['Electricity', 'Home & Utilities']],
  [/\b(?:wi-?fi|broadband|internet)\b/, ['Broadband', 'Mobile & Internet']],
  [/\b(?:phone bill|recharge|data pack)\b/, ['Mobile recharge', 'Mobile & Internet']],
  [/\b(?:plumb(?:er|ing)|electrician|repairs?|carpenter|paint(?:er|ing))\b/, ['Maintenance', 'Home & Utilities']],
  [/\b(?:maid|cook|cleaner|driver|house ?help)\b/, ['Household help', 'Family']],
  [/\b(?:mum|mom|mother|dad|father|parents|amma|appa)\b/, ['Parents', 'Family']],
  [/\b(?:kids?|son|daughter|children|diapers?|toys?)\b/, ['Children', 'Family']],
  [/\b(?:school|college|tuition|exam|course fees?|fees)\b/, ['Fees', 'Education']],
  [/\b(?:books?|stationery|notebooks?|course)\b/, ['Books & courses', 'Education']],
  [/\b(?:dentist|doctor|hospital|clinic|scan|blood test)\b/, ['Doctor', 'Health']],
  [/\b(?:medicines?|tablets?|pharmacy|syrup)\b/, ['Medicines', 'Health']],
  [/\b(?:shirts?|t-?shirts?|jeans|jackets?|dress|shoes|saree|clothes|clothing|slippers)\b/, ['Clothing', 'Shopping']],
  [/\b(?:laptop|headphones?|earphones?|charger|mobile phone|phone cover|keyboard)\b/, ['Electronics', 'Shopping']],
  [/\b(?:movies?|cinema|concert|tickets?|games?)\b/, ['Movies & events', 'Entertainment']],
  [/\b(?:tithe)\b/, ['Tithe', 'Giving']],
  [/\b(?:offering|church)\b/, ['Offering', 'Giving']],
  [/\b(?:donat(?:ed|ion)|charity|beggar|homeless)\b/, ['Charity', 'Giving']],
  [/\b(?:rent)\b/, ['Rent', 'Home & Utilities']],
]

const singular = (w: string) => w.replace(/ies$/, 'y').replace(/(?<=..[^s])s$/, '')
const wordsOf = (s: string) => normaliseNote(s).split(' ').filter(Boolean).map(singular)

/** The category said by name, the longest name winning ("coffee and tea" over "coffee"). */
function namedCategory(note: string, categories: Category[]): Category | undefined {
  const said = wordsOf(note)
  let best: { c: Category; n: number } | undefined
  for (const c of categories) {
    if (c.archived) continue
    const name = wordsOf(c.name)
    if (!name.length || (name.length === 1 && (name[0].length < 3 || name[0] === 'other'))) continue
    const hit = said.some((_, i) => name.every((w, j) => said[i + j] === w))
    if (hit && (!best || name.length > best.n)) best = { c, n: name.length }
  }
  return best?.c
}

function place(note: string, known: Known): Pick<SpokenExpense, 'categoryId' | 'type' | 'pleasesGod' | 'paymentMethod' | 'accountId'> {
  const byId = new Map(known.categories.map((c) => [c.id, c]))
  const usable = (id?: string) => !!id && byId.has(id) && !byId.get(id)!.archived
  const of = (c: Category) => {
    const type = suggestedType(c, byId)
    return { categoryId: c.id, type, pleasesGod: type === 'giving' ? true : undefined }
  }
  if (!note) return {}
  const n = normaliseNote(note)

  // The same thing entered before says the most: it was this person's own choice.
  const same = suggestFromNote(note, known.expenses.filter((e) => normaliseNote(e.notes) === n))
  if (same && usable(same.categoryId)) return { categoryId: same.categoryId, type: same.type, pleasesGod: same.pleasesGod, paymentMethod: same.paymentMethod, accountId: same.accountId }

  const named = namedCategory(note, known.categories)
  if (named) return of(named)

  const low = ` ${n} `
  const active = known.categories.filter((c) => !c.archived)
  for (const [re, names] of SAID) {
    if (!re.test(low)) continue
    const c = names.map((x) => active.find((k) => k.name.toLowerCase() === x.toLowerCase())).find(Boolean)
    if (c) return of(c)
  }
  const like = suggestFromNote(note, known.expenses)
  if (like && usable(like.categoryId)) return { categoryId: like.categoryId, type: like.type }
  const rule = suggestFor({ name: n, note: '', raw: '' } as Parameters<typeof suggestFor>[0], known.categories, {})
  if (rule && byId.get(rule.categoryId)) return of(byId.get(rule.categoryId)!)
  return {}
}

/** A savings plan said by name ("into my emergency fund"). */
function findPlan(said: string, plans: SavingsPlan[]) {
  const words = new Set(wordsOf(said))
  return plans
    .filter((p) => !p.closed)
    .map((p) => ({ p, own: wordsOf(p.name).filter((w) => w.length >= 2 && !GENERIC.has(w) && w !== 'plan' && w !== 'fund') }))
    .filter(({ own }) => own.length > 0 && own.every((w) => words.has(w)))
    .sort((a, b) => b.own.length - a.own.length)[0]?.p
}

/* ---------------- a whole sentence ---------------- */
const INCOME = /\b(?:received|salary (?:came|credited|received)|got (?:my )?(?:salary|paid)|credited|earned|income|refund(?:ed)?)\b/i

/** "Yesterday I spent 250 on groceries and 80 on auto by GPay" → two expenses, both yesterday, both UPI. */
export function understand(said: string, known: Known): SpokenResult {
  const today = known.today ?? new Date()
  const text = numbersToDigits(said.replace(/[“”"]/g, '').trim())
  if (!text) return { expenses: [], income: false }

  // A new expense starts at a comma, "and", "then"… but only when the piece has its own amount.
  const pieces = text
    .split(/\s*(?:[,;]|\.(?=\s|$)|\band\b|\bthen\b|\bplus\b|\balso\b|&|\n)\s*/i)
    .map((p) => p.trim())
    .filter(Boolean)
  const parts: { text: string; amount?: number; first?: boolean; date?: Date; method?: PaymentMethod; accountId?: string; type?: ExpenseType; necessary?: boolean }[] = []
  // "Both are needs" is about everything said before it.
  let everyType: ExpenseType | undefined
  let everyNecessary: boolean | undefined
  let waiting = ''
  for (const piece of pieces) {
    const d = takeDate(piece, today)
    const p = takePayment(d.text, known.accounts)
    const t = takeType(p.text)
    const a = takeAmount(t.text)
    if (t.all) {
      everyType = t.type ?? everyType
      everyNecessary = t.necessary ?? everyNecessary
    }
    const prev = parts.at(-1)
    if (a.amount === undefined) {
      const rest = t.all || p.method || p.accountId ? tidy(a.text).replace(/^(?:both|all|everything)(?: of (?:them|these))?$/i, '') : tidy(a.text)
      if (prev) {
        prev.date ??= d.date
        prev.method ??= p.method
        prev.accountId ??= p.accountId
        prev.type ??= t.type
        prev.necessary ??= t.necessary
      }
      if (rest) {
        // "250 for tea and snacks" belongs to what came before; "auto 80, tea and snacks 50" to what comes next.
        if (prev?.first && !waiting) prev.text += ` and ${rest}`
        else waiting = waiting ? `${waiting} and ${rest}` : rest
      }
      if (!prev && (d.date || p.method)) parts.push({ text: '', date: d.date, method: p.method, accountId: p.accountId })
      if (!prev && t.type) everyType ??= t.type
      continue
    }
    parts.push({ text: waiting ? `${waiting} and ${tidy(a.text)}` : a.text, amount: a.amount, first: a.first, date: d.date, method: p.method, accountId: p.accountId, type: t.type, necessary: t.necessary })
    waiting = ''
  }
  const withAmount = parts.filter((p) => p.amount !== undefined)
  if (waiting && withAmount.length) withAmount.at(-1)!.text += ` ${tidy(withAmount.at(-1)!.text) ? 'and ' : ''}${waiting}`

  // A day or way of paying said once is meant for all of them.
  const only = <T,>(values: (T | undefined)[]) => {
    const set = values.filter((v) => v !== undefined)
    return set.length === 1 ? set[0] : undefined
  }
  const date = only(parts.map((p) => p.date))
  const method = only(parts.map((p) => p.method))
  const accountId = only(parts.map((p) => p.accountId))

  const expenses = withAmount.map((p): SpokenExpense => {
    const note = sentence(tidy(p.text))
    const guess = place(note, known)
    const paid = p.method ?? method
    const type = p.type ?? everyType ?? guess.type
    const plan = type === 'savings' ? findPlan(said, known.plans ?? []) : undefined
    return {
      ...guess,
      amount: p.amount!,
      note,
      date: format(p.date ?? date ?? today, 'yyyy-MM-dd'),
      // What was said wins over what was usual before.
      type,
      pleasesGod: p.necessary ?? everyNecessary ?? (type === 'giving' ? true : guess.type === type ? guess.pleasesGod : undefined),
      savingsPlanId: plan?.id,
      paymentMethod: paid ?? guess.paymentMethod,
      accountId: paid ? (p.accountId ?? accountId) : guess.accountId,
    }
  })
  return { expenses, income: INCOME.test(said) && !/\b(?:spent|paid|bought)\b/i.test(said) }
}
