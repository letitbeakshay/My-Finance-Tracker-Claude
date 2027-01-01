/** Checks the sentence reader behind "Say it" (src/lib/spokenExpense.ts). Run: npm run check:spoken */
import { planCategories } from '../src/lib/categoryPlan'
import { understand } from '../src/lib/spokenExpense'
import type { Category, Expense, PaymentAccount } from '../src/types'

let id = 0
const categories: Category[] = planCategories([], () => `c${++id}`)
  .ops.filter((o) => o.kind === 'create')
  .map((o) => ({ id: o.id, name: o.name, icon: o.icon, parentId: o.parentId ?? undefined, defaultType: o.defaultType, reimbursable: o.reimbursable, sortOrder: o.sortOrder, createdAt: 0 }))
const name = (cid?: string) => categories.find((c) => c.id === cid)?.name ?? '-'
const accounts: PaymentAccount[] = [
  { id: 'hdfc', label: 'HDFC Savings', type: 'bank_account', icon: '', createdAt: 0 },
  { id: 'icici', label: 'ICICI Credit Card', type: 'credit_card', icon: '', createdAt: 0 },
]
const expenses: Expense[] = [
  { id: 'e1', amount: 90, categoryId: categories.find((c) => c.name === 'Children')!.id, type: 'need', paymentMethod: 'cash', notes: 'Milkshake', pleasesGod: false, date: '2026-12-01', createdAt: 0, updatedAt: 0 },
]
// A Friday.
const today = new Date(2027, 0, 1, 15)

/** said → "amount | note | category | date | paid by | account" for each expense. */
const CASES: [string, string[]][] = [
  ['I spent 250 rupees on groceries', ['250 | Groceries | Groceries | 01-01 | -']],
  ['250 for tea', ['250 | Tea | Coffee & Tea | 01-01 | -']],
  ['tea 20', ['20 | Tea | Coffee & Tea | 01-01 | -']],
  ['₹1,500 electricity bill by UPI', ['1500 | Electricity bill | Electricity | 01-01 | upi']],
  ['paid two hundred and fifty rupees for lunch yesterday', ['250 | Lunch | Restaurants | 12-31 | -']],
  ['yesterday I spent 250 on groceries and 80 on auto by GPay', ['250 | Groceries | Groceries | 12-31 | upi', '80 | Auto | Cab & auto | 12-31 | upi']],
  ['auto 80, lunch 150 and coffee 40', ['80 | Auto | Cab & auto | 01-01 | -', '150 | Lunch | Restaurants | 01-01 | -', '40 | Coffee | Coffee & Tea | 01-01 | -']],
  ['250 for tea and snacks', ['250 | Tea and snacks | Snacks | 01-01 | -']],
  ['tea and snacks 50', ['50 | Tea and snacks | Snacks | 01-01 | -']],
  ['paid fifteen thousand rent from HDFC', ['15000 | Rent | Rent | 01-01 | upi | hdfc']],
  ['petrol 1.5k on my ICICI credit card', ['1500 | Petrol | Fuel | 01-01 | credit_card | icici']],
  ['bought a shirt for 1200 with credit card two days ago', ['1200 | Shirt | Clothing | 12-30 | credit_card']],
  ['gave 500 as offering at church on sunday', ['500 | Gave as offering at church | Offering | 12-27 | -']],
  ['two coffees for 150', ['150 | 2 coffees | Coffee & Tea | 01-01 | -']],
  ['5 kg rice 400 rupees cash', ['400 | 5 kg rice | Groceries | 01-01 | cash']],
  ['one lakh twenty thousand for school fees', ['120000 | School fees | Fees | 01-01 | -']],
  ['1.5 lakh car service', ['150000 | Car service | Vehicle service | 01-01 | -']],
  ['twelve fifty for medicines', ['1250 | Medicines | Medicines | 01-01 | -']],
  ['one fifty for auto', ['150 | Auto | Cab & auto | 01-01 | -']],
  ['movie tickets 640 on 28th december', ['640 | Movie tickets | Movies & events | 12-28 | -']],
  ['on the 5th I paid 300 for haircut', ['300 | Haircut | - | 12-05 | -']],
  ['gift for my parents 2000', ['2000 | Gift for my parents | Parents | 01-01 | -']],
  ['milkshake 90', ['90 | Milkshake | Children | 01-01 | cash']],
  ['milkshake 90 by upi', ['90 | Milkshake | Children | 01-01 | upi']],
  ['dinner at 8 pm cost 900', ['900 | Dinner at 8 pm | Restaurants | 01-01 | -']],
  ['paid Ravi 500 for plumbing', ['500 | Ravi for plumbing | Maintenance | 01-01 | -']],
  ['recharge 299', ['299 | Recharge | Mobile recharge | 01-01 | -']],
  ['Spent 45.50 on bread.', ['45.5 | Bread | Groceries | 01-01 | -']],
  ['$12.99 Netflix', ['12.99 | Netflix | Subscriptions | 01-01 | -']],
  ['hundred rupees for parking', ['100 | Parking | Parking & tolls | 01-01 | -']],
  ['a hundred rupees for parking', ['100 | Parking | Parking & tolls | 01-01 | -']],
  ['bus ticket twenty five rupees', ['25 | Bus ticket | Bus, metro & train | 01-01 | -']],
  ['five hundred', ['500 |  | - | 01-01 | -']],
  ['groceries', []],
  ['', []],
  ['I bought vegetables for 120 rupees and milk for 60 rupees and paid cash', ['120 | Vegetables | Groceries | 01-01 | cash', '60 | Milk | Groceries | 01-01 | cash']],
  ['2 thousand 500 for shoes', ['2500 | Shoes | Clothing | 01-01 | -']],
  ['EMI 12,500 from HDFC bank', ['12500 | EMI | EMI | 01-01 | upi | hdfc']],
  ['1,20,000 investment', ['120000 | Investment | Investment | 01-01 | -']],
  ['SBI exam fee 750', ['750 | SBI exam fee | Fees | 01-01 | -']],
  ['three hundred on petrol and two hundred on snacks last monday', ['300 | Petrol | Fuel | 12-28 | -', '200 | Snacks | Snacks | 12-28 | -']],
]
let bad = 0
for (const [said, want] of CASES) {
  const got = understand(said, { categories, expenses, accounts, today }).expenses.map((e) =>
    [e.amount, e.note, name(e.categoryId), e.date.slice(5), e.paymentMethod ?? '-', e.accountId].filter((x) => x !== undefined).join(' | '),
  )
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    bad++
    console.log(`✗ ${said}\n    want ${want.join('\n         ')}\n    got  ${got.join('\n         ')}`)
  }
}
for (const [said, want] of [['received salary 50000', true], ['I spent 200 on tea', false], ['salary credited 40000', true]] as const)
  if (understand(said, { categories, expenses, accounts, today }).income !== want) (bad++, console.log(`✗ income: ${said}`))
console.log(bad ? `${bad} of ${CASES.length + 3} wrong` : `All ${CASES.length + 3} sentences understood`)
if (bad) process.exitCode = 1
