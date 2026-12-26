import { addDays, format, subDays } from 'date-fns'
import { CATEGORY_PLAN } from './demoPlan'
import { GLOBAL_TABLES } from './demoGlobal'

/**
 * Dev-only sample data for previewing the app (`?demo` on the dev server).
 * Raw table rows, keyed by table name, so the same mappers as live data apply.
 */
const d = (daysAgo: number) => format(subDays(new Date(), daysAgo), 'yyyy-MM-dd')
const now = new Date().toISOString()
const slug = (n: string) => n.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '')

type E = [id: string, amount: number, category: string, type: string, method: string, account: string | null, notes: string | null, daysAgo: number, pleasesGod: boolean]

const EXPENSES: E[] = [
  ['e1', 8500, 'tithe', 'giving', 'bank_transfer', 'acc2', 'Tithe to church', 3, true],
  ['e2', 22000, 'family-expenses', 'need', 'bank_transfer', 'acc2', 'Home allowance', 2, true],
  ['e3', 4200, 'grocery', 'need', 'credit_card', 'acc1', 'Groceries for Amma', 3, true],
  ['e4', 1800, 'outside-meal', 'want', 'upi', null, 'Dinner out', 1, false],
  ['e5', 640, 'coffee', 'want', 'upi', null, 'Cafe', 0, true],
  ['e6', 380, 'snacks', 'want', 'upi', null, 'Evening snacks', 0, false],
  ['e7', 1200, 'fuel', 'need', 'credit_card', 'acc1', null, 3, true],
  ['e8', 4999, 'shopping', 'want', 'credit_card', 'acc3', 'Headphones', 3, false],
  ['e9', 3200, 'record-reimbursable', 'need', 'credit_card', 'acc1', 'Team lunch for Record', 2, true],
  ['e10', 1450, 'record-reimbursable', 'need', 'upi', null, 'Cab to client', 1, true],
  ['e11', 10000, 'investment', 'savings', 'bank_transfer', 'acc2', 'SIP', 2, true],
  ['e12', 1000, 'helping-others', 'giving', 'upi', null, 'Food for the hungry', 1, true],
  ['e13', 299, 'recharge', 'need', 'upi', null, null, 0, true],
  ['e14', 10000, 'amma', 'need', 'bank_transfer', 'acc2', 'Amma allowance', 2, true],
]


// Split with friends (src/lib/splits.ts).
const ME = { id: 'me', name: 'You', me: true }
const at = (daysAgo: number, hour = 20) => { const x = subDays(new Date(), daysAgo); x.setHours(hour, 0, 0, 0); return x.toISOString() }
const DEMO_SPLITS = [
  { id: 'sp1', token: 'demoDinner1', key: 'demo', title: 'Dinner', place: 'Barbeque Nation', date: d(2), total: 4800, paidBy: 'me', method: 'equal',
    people: [ME, { id: 'rahul', name: 'Rahul', phone: '919800000210' }, { id: 'priya', name: 'Priya' }, { id: 'sanjay', name: 'Sanjay', phone: '919900000004' }],
    expenseId: undefined, categoryId: 'outside-meal', createdAt: at(2, 22), sharedAt: { rahul: at(2, 22), priya: at(2, 22), sanjay: at(2, 22) } },
  { id: 'sp2', token: 'demoCab00002', key: 'demo', title: 'Cab to the retreat', date: d(6), total: 1200, paidBy: 'me', method: 'equal',
    people: [ME, { id: 'priya2', name: 'Priya' }], categoryId: 'travel', createdAt: at(6), sharedAt: { priya2: at(6) } },
  { id: 'sp3', token: 'demoMovie003', key: 'demo', title: 'Movie night', date: d(11), total: 900, paidBy: 'meera', method: 'equal',
    people: [ME, { id: 'meera', name: 'Meera' }], categoryId: 'entertainment', createdAt: at(11) },
  { id: 'sp4', token: 'demoCoffee04', key: 'demo', title: 'Coffee after church', date: d(18), total: 540, paidBy: 'me', method: 'equal',
    people: [ME, { id: 'sanjay4', name: 'Sanjay' }, { id: 'priya4', name: 'Priya' }], categoryId: 'coffee', createdAt: at(18, 12), sharedAt: { sanjay4: at(18, 12), priya4: at(18, 12) } },
]
const DEMO_SPLIT_EVENTS = [
  { id: 1, split_id: 'sp1', person: 'rahul', kind: 'opened', by_user: null, enc: null, created_at: at(2, 22) },
  { id: 2, split_id: 'sp1', person: 'sanjay', kind: 'paid', by_user: 'x', enc: null, created_at: at(1, 9) },
  { id: 3, split_id: 'sp1', person: 'sanjay', kind: 'received', by_user: 'me', enc: null, created_at: at(1, 10) },
  { id: 4, split_id: 'sp1', person: 'rahul', kind: 'paid', by_user: 'y', enc: null, created_at: at(1, 9) },
  { id: 5, split_id: 'sp4', person: 'sanjay4', kind: 'received', by_user: 'me', enc: null, created_at: at(17) },
  { id: 6, split_id: 'sp4', person: 'priya4', kind: 'received', by_user: 'me', enc: null, created_at: at(16) },
]

const PERSONAL_TABLES: Record<string, unknown[]> = {
  categories: CATEGORY_PLAN.flatMap((parent, i) => [
    {
      id: slug(parent.name), name: parent.name, icon: parent.icon, color: null, archived: false, sort_order: i, wallet_id: null,
      created_at: now, parent_id: null, reimbursable: !!parent.reimbursable, default_type: parent.defaultType,
    },
    ...(parent.children ?? []).map((c, j) => ({
      id: slug(c.name), name: c.name, icon: c.icon, color: null, archived: false, sort_order: j, wallet_id: null,
      created_at: now, parent_id: slug(parent.name), reimbursable: false, default_type: null,
    })),
  ]),
  payment_accounts: [
    { id: 'acc1', label: 'HDFC Regalia', type: 'credit_card', bank_name: 'HDFC', last4: '4821', icon: '💳', archived: false, sort_order: 0, created_at: now },
    { id: 'acc2', label: 'SBI Savings', type: 'bank_account', bank_name: 'SBI', last4: '6554', icon: '🏦', archived: false, sort_order: 1, created_at: now },
    { id: 'acc3', label: 'ICICI Amazon Pay', type: 'credit_card', bank_name: 'ICICI', last4: '1093', icon: '💳', archived: false, sort_order: 2, created_at: now },
  ],
  expenses: EXPENSES.map(([id, amount, category_id, type, payment_method, account_id, notes, ago, pleases_god]) => ({
    id, amount, category_id, type, payment_method, account_id, notes, date: d(ago),
    created_at: now, updated_at: now, recurring_id: null, wallet_id: null, source: 'manual', attachment_id: null,
    pleases_god, reimbursed: id === 'e10', savings_plan_id: id === 'e11' ? 'sp1' : null,
  })),
  incomes: [
    { id: 'i1', amount: 85000, source: 'Salary', account_id: 'acc2', notes: 'Monthly salary', date: d(3), created_at: now },
    { id: 'i2', amount: 12000, source: 'Freelance', account_id: null, notes: 'Logo project', date: d(1), created_at: now },
    { id: 'i3', amount: 1450, source: 'Interest', account_id: 'acc2', notes: null, date: d(0), created_at: now },
  ],
  loans: [
    { id: 'l1', name: 'Car loan — HDFC', kind: 'borrowed', principal: 640000, paid: 215000, emi: 14200, interest_rate: 9.5, tenure_months: 60, emis_paid: 18, next_due_date: format(addDays(new Date(), 6), 'yyyy-MM-dd'), notes: null, closed: false, created_at: now },
    { id: 'l2', name: 'Laptop EMI', kind: 'borrowed', principal: 96000, paid: 72000, emi: 8000, next_due_date: format(addDays(new Date(), 12), 'yyyy-MM-dd'), notes: null, closed: false, created_at: now },
    { id: 'l3', name: 'Lent to Ravi', kind: 'lent', principal: 25000, paid: 5000, emi: null, next_due_date: null, notes: null, closed: false, created_at: now },
  ],
  budgets: [
    { id: 'overall', category_id: null, monthly_limit: 60000, created_at: now },
    { id: 'eating-out', category_id: 'eating-out', monthly_limit: 3000, created_at: now },
    { id: 'shopping', category_id: 'shopping', monthly_limit: 5500, created_at: now },
    { id: 'fuel', category_id: 'fuel', monthly_limit: 3000, created_at: now },
    { id: 'family-support', category_id: 'family-support', monthly_limit: 30000, created_at: now },
  ],
  savings_plans: [
    { id: 'sp1', name: 'Emergency fund', kind: 'emergency', institution: null, account_id: 'acc2', target: 300000, monthly: 10000, opening: 60000, interest_rate: 3, start_date: null, maturity_date: null, notes: null, closed: false, sort_order: 0, created_at: now },
    { id: 'sp2', name: 'Home RD', kind: 'rd', institution: 'Post Office', account_id: null, target: 120000, monthly: 5000, opening: 20000, interest_rate: 6.7, start_date: d(200), maturity_date: d(-160), notes: null, closed: false, sort_order: 1, created_at: now },
  ],
  budget_items: [
    { id: 'bi1', name: 'PNB EMI', amount: 12000, category_id: null, recurring: true, start_month: null, end_month: null, sort_order: 0, created_at: now },
    { id: 'bi2', name: 'Phone EMI', amount: 3900, category_id: null, recurring: true, start_month: null, end_month: null, sort_order: 1, created_at: now },
    { id: 'bi3', name: 'Amma', amount: 10000, category_id: 'amma', recurring: true, start_month: null, end_month: null, sort_order: 2, created_at: now },
    { id: 'bi4', name: 'Fuel', amount: 3000, category_id: 'fuel', recurring: true, start_month: null, end_month: null, sort_order: 3, created_at: now },
    { id: 'bi5', name: 'Other My Expense', amount: 3000, category_id: 'other-expenses', recurring: true, start_month: null, end_month: null, sort_order: 4, created_at: now },
    { id: 'bi6', name: 'Insurance EMI', amount: 6800, category_id: null, recurring: true, start_month: null, end_month: null, sort_order: 5, created_at: now },
    { id: 'bi7', name: 'Aswathy Fees EMI', amount: 12000, category_id: null, recurring: true, start_month: null, end_month: null, sort_order: 6, created_at: now },
  ],
  splits: DEMO_SPLITS.map((data) => ({ id: data.id, token: data.token, data, public_enc: null, created_at: data.createdAt })),
  split_events: DEMO_SPLIT_EVENTS,
  reflections: [],
  app_settings: [
    { id: 'app', currency: '₹', onboarded_at: null, giving_percent: 10, saving_percent: 10, pause_threshold: 2000, giving_seeded: true },
  ],
}

/** `?demo=global` shows neutral sample data (US dollars, default categories) for screenshots. */
export const DEMO_TABLES: Record<string, unknown[]> =
  new URLSearchParams(location.search).get('demo') === 'global' ? GLOBAL_TABLES : PERSONAL_TABLES
