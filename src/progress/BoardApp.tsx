import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import clsx from 'clsx'
import { ChevronDown, Circle, CircleCheck, CircleDashed, CircleDot, Lightbulb, LogOut, MessageSquare, Plus, Settings2, type LucideIcon } from 'lucide-react'
import { format, parseISO } from 'date-fns'
import { Gate, leave } from '../admin/Gate'
import { api, type Feedback, type Me, type Task, type TaskDraft, type TaskStatus } from '../admin/api'
import { Card, Empty, FIELD, Field, KIND_TAG, Loaded, Problem, Search, Tag, ago, day, useLoad } from '../admin/parts'
import { BottomSheet } from '../components/ui/BottomSheet'
import { Button } from '../components/ui/button'

const STAGES: { id: TaskStatus; label: string; icon: LucideIcon; ink: string; empty: string }[] = [
  { id: 'requested', label: 'Requested', icon: CircleDashed, ink: 'text-secondary', empty: 'No requests waiting.' },
  { id: 'planned', label: 'Planned', icon: Circle, ink: 'text-need', empty: 'Nothing planned yet. Move a request here when it is agreed.' },
  { id: 'doing', label: 'In progress', icon: CircleDot, ink: 'text-record', empty: 'Nothing being built right now.' },
  { id: 'released', label: 'Released', icon: CircleCheck, ink: 'text-savings', empty: 'Nothing released yet.' },
]
const stage = (id: TaskStatus) => STAGES.find((s) => s.id === id)!

const AREAS = ['Home', 'Expenses', 'Budgets', 'Savings', 'Loans', 'Splits', 'Analytics', 'Partners', 'Stewardship', 'Accounts', 'Settings', 'Design', 'Phone app', 'Website', 'Privacy', 'Admin']

/** How many released tasks the board itself shows; the Released page has them all. */
const RECENT = 12

type View = 'board' | 'released' | 'suggestions'
const viewFromUrl = (): View => {
  const id = location.hash.slice(1)
  return id === 'released' || id === 'suggestions' ? id : 'board'
}

const newDraft = (from: Partial<TaskDraft> = {}): TaskDraft => ({ id: null, title: '', details: '', area: '', status: 'requested', feedback_id: null, ...from })
const draftOf = (t: Task): TaskDraft => ({ id: t.id, title: t.title, details: t.details ?? '', area: t.area ?? '', status: t.status, feedback_id: t.feedback_id })
const newestRelease = (a: Task, b: Task) => (b.released_on ?? '').localeCompare(a.released_on ?? '') || b.updated_at.localeCompare(a.updated_at) || b.id - a.id
/** A short title from someone's note: its first line, cut at a word. */
function titleFrom(message: string) {
  const line = message.trim().split('\n')[0]
  return line.length <= 80 ? line : `${line.slice(0, 80).replace(/\s+\S*$/, '')}…`
}

export const BoardApp = () => <Gate title="Product board">{(me) => <Board me={me} />}</Gate>

function Board({ me }: { me: Me }) {
  const [view, setView] = useState(viewFromUrl)
  const tasks = useLoad(api.board)
  const notes = useLoad(api.feedback)
  const [draft, setDraft] = useState<TaskDraft | null>(null)
  const [query, setQuery] = useState('')
  const [moved, setMoved] = useState<Record<number, TaskStatus>>({})
  const [error, setError] = useState('')
  const [removed, setRemoved] = useState<Task | null>(null)

  useEffect(() => {
    const onHash = () => {
      setView(viewFromUrl())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  // Coming back to the page shows what the other admins changed meanwhile.
  const { reload: reloadTasks } = tasks
  const { reload: reloadNotes } = notes
  useEffect(() => {
    const onShow = () => {
      if (document.visibilityState !== 'visible') return
      reloadTasks()
      reloadNotes()
    }
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [reloadTasks, reloadNotes])

  // Fresh data has the moves in it.
  useEffect(() => setMoved({}), [tasks.data])

  async function move(t: Task, status: TaskStatus) {
    if ((moved[t.id] ?? t.status) === status) return
    setMoved((m) => ({ ...m, [t.id]: status }))
    setError('')
    try {
      await api.moveTask(t.id, status)
    } catch (e) {
      setMoved(({ [t.id]: _, ...rest }) => rest)
      setError((e as Error).message)
    }
    reloadTasks()
  }

  async function putBack(t: Task) {
    setRemoved(null)
    try {
      await api.removeTask(t.id, false)
    } catch (e) {
      setError((e as Error).message)
    }
    reloadTasks()
  }

  const all = useMemo(() => {
    const today = format(new Date(), 'yyyy-MM-dd')
    return (tasks.data ?? []).map((t) => {
      const to = moved[t.id]
      return to ? { ...t, status: to, released_on: to === 'released' ? (t.released_on ?? today) : null } : t
    })
  }, [tasks.data, moved])
  const q = query.trim().toLowerCase()
  const shown = q ? all.filter((t) => `fp-${t.id} ${t.title} ${t.details ?? ''} ${t.area ?? ''} ${t.by ?? ''}`.toLowerCase().includes(q)) : all
  const fresh = notes.data?.filter((n) => !n.done).length ?? 0

  const views: { id: View; label: string; count?: number }[] = [
    { id: 'board', label: 'Board' },
    { id: 'released', label: 'Released', count: tasks.data ? all.filter((t) => t.status === 'released').length : undefined },
    { id: 'suggestions', label: 'From users', count: notes.data?.length },
  ]

  return (
    <div className="min-h-dvh fp-page">
      <header className="sticky top-0 z-20 bg-bg border-b border-border pt-[env(safe-area-inset-top)]">
        <div className="max-w-[1480px] mx-auto px-5 md:px-8 py-3 flex flex-wrap items-center gap-x-3 md:gap-x-6 gap-y-3">
          <p className="flex-1 md:flex-none min-w-0 truncate text-white text-[17px] font-semibold leading-tight">Faithful Portion<span className="block text-secondary text-[13px] font-medium">Product board</span></p>
          <nav aria-label="Views" className="order-last md:order-none w-full md:w-auto flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
            {views.map((v) => (
              <a
                key={v.id}
                href={`#${v.id}`}
                aria-current={view === v.id ? 'page' : undefined}
                className={clsx('h-10 px-4 rounded-full inline-flex items-center gap-2 text-[14px] font-semibold whitespace-nowrap transition-colors duration-[var(--duration-quick)]', view === v.id ? 'bg-primary text-onfill' : 'bg-card text-white')}
              >
                {v.label}{v.count !== undefined && <span className={view === v.id ? 'opacity-80' : 'text-secondary'}>{v.count}</span>}
              </a>
            ))}
          </nav>
          <div className="md:ml-auto flex items-center gap-1.5 md:gap-2">
            <Button size="md" className="max-md:px-3.5 max-md:text-[14px] max-md:gap-1" onClick={() => setDraft(newDraft())}><Plus size={18} /> Request</Button>
            <a href="/admin/" aria-label="Admin panel" title="Admin panel" className="w-11 h-11 rounded-full bg-card flex items-center justify-center text-white"><Settings2 size={18} /></a>
            <button type="button" onClick={() => leave()} aria-label="Sign out" title={`Sign out ${me.email}`} className="w-11 h-11 rounded-full bg-card flex items-center justify-center text-white"><LogOut size={18} /></button>
          </div>
        </div>
      </header>

      <main className="max-w-[1480px] mx-auto px-5 md:px-8 pt-5 pb-16">
        {error && <div className="mb-4"><Problem>{error}</Problem></div>}
        {removed && (
          <div role="status" className="mb-4 flex items-center gap-3 rounded-[18px] bg-card px-4 py-2 text-white text-[14px]">
            <span className="flex-1 min-w-0 truncate">Removed “{removed.title}”</span>
            <button type="button" onClick={() => putBack(removed)} className="h-10 px-2 font-semibold underline shrink-0">Put it back</button>
          </div>
        )}
        {view === 'suggestions' ? (
          <Suggestions
            from={notes}
            fresh={fresh}
            tasks={all}
            onOpen={(t) => setDraft(draftOf(t))}
            onAdd={(n) => setDraft(newDraft({ title: titleFrom(n.message), details: n.message, feedback_id: n.id }))}
          />
        ) : (
          <>
            <div className="md:max-w-[420px]"><Search value={query} onChange={setQuery} label="Search tasks" /></div>
            <Loaded from={tasks}>
              {() => (view === 'board' ? <Columns tasks={shown} searching={!!q} onOpen={(t) => setDraft(draftOf(t))} onMove={move} /> : <Released tasks={shown} searching={!!q} onOpen={(t) => setDraft(draftOf(t))} />)}
            </Loaded>
          </>
        )}
      </main>

      <BottomSheet open={!!draft} onClose={() => setDraft(null)} label={draft?.id ? 'Task' : 'New request'}>
        {draft && (
          <TaskForm
            key={draft.id ?? `new-${draft.feedback_id}`}
            start={draft}
            task={all.find((t) => t.id === draft.id)}
            note={notes.data?.find((n) => n.id === draft.feedback_id)}
            onSaved={() => {
              setDraft(null)
              setRemoved(null)
              reloadTasks()
            }}
            onRemoved={(t) => {
              setDraft(null)
              setRemoved(t)
              reloadTasks()
            }}
          />
        )}
      </BottomSheet>
    </div>
  )
}

/* ------------------------------------------------------------------ Board */

function Columns({ tasks, searching, onOpen, onMove }: { tasks: Task[]; searching: boolean; onOpen: (t: Task) => void; onMove: (t: Task, to: TaskStatus) => void }) {
  // On a phone one stage shows at a time.
  const [tab, setTab] = useState<TaskStatus>('requested')
  const [drag, setDrag] = useState<Task | null>(null)
  const [over, setOver] = useState<TaskStatus | null>(null)
  const of = (s: TaskStatus) => {
    const list = tasks.filter((t) => t.status === s)
    return s === 'released' ? list.sort(newestRelease) : list
  }

  return (
    <>
      <div role="group" aria-label="Stage" className="lg:hidden grid grid-cols-4 gap-1 p-1 mb-4 rounded-[18px] bg-card">
        {STAGES.map((s) => (
          <button key={s.id} type="button" aria-pressed={tab === s.id} onClick={() => setTab(s.id)} className={clsx('min-h-12 px-1 rounded-[14px] text-[12px] font-semibold leading-tight transition-colors duration-[var(--duration-quick)]', tab === s.id ? 'bg-primary text-onfill' : 'text-white')}>
            {s.label}<span className="block text-[13px]">{of(s.id).length}</span>
          </button>
        ))}
      </div>
      <div className="grid lg:grid-cols-4 gap-4 items-start">
        {STAGES.map((s) => {
          const list = of(s.id)
          const cut = s.id === 'released' && !searching ? list.slice(0, RECENT) : list
          return (
            <section
              key={s.id}
              aria-label={s.label}
              onDragOver={(e) => {
                if (!drag) return
                e.preventDefault()
                setOver(s.id)
              }}
              onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setOver(null)}
              onDrop={(e) => {
                e.preventDefault()
                if (drag) onMove(drag, s.id)
                setDrag(null)
                setOver(null)
              }}
              className={clsx('min-w-0 lg:block lg:min-h-[320px] lg:rounded-[22px] lg:p-3 lg:bg-surface/60 transition-shadow duration-[var(--duration-quick)]', tab !== s.id && 'hidden', over === s.id && drag?.status !== s.id && 'lg:shadow-[inset_0_0_0_2px_#317352]')}
            >
              <h2 className="hidden lg:flex items-center gap-2 px-1.5 pt-1 pb-3 text-white text-[14px] font-semibold"><s.icon size={17} className={s.ink} /> {s.label} <span className="text-secondary font-medium">{list.length}</span></h2>
              <ul className="flex flex-col gap-2">
                {cut.map((t) => (
                  <li
                    key={t.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move'
                      e.dataTransfer.setData('text/plain', `FP-${t.id}`)
                      setDrag(t)
                    }}
                    onDragEnd={() => {
                      setDrag(null)
                      setOver(null)
                    }}
                    className={clsx(drag?.id === t.id && 'opacity-50')}
                  >
                    <TaskCard task={t} onOpen={onOpen} />
                  </li>
                ))}
              </ul>
              {!list.length && <p className="text-secondary text-[14px] px-1.5 py-6 max-lg:text-center">{searching ? 'Nothing found here.' : s.empty}</p>}
              {cut.length < list.length && <a href="#released" className="mt-2 h-11 rounded-full flex items-center justify-center text-white text-[14px] font-semibold hover:bg-card">See all {list.length} released</a>}
            </section>
          )
        })}
      </div>
    </>
  )
}

/** A div, not a button: Firefox does not drag buttons. */
function TaskCard({ task: t, onOpen }: { task: Task; onOpen: (t: Task) => void }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen(t)}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return
        e.preventDefault()
        onOpen(t)
      }}
      className="bg-card rounded-[18px] p-3.5 cursor-pointer shadow-[0_1px_3px_rgba(31,45,39,0.05)] outline-none focus-visible:ring-2 focus-visible:ring-ring/40 lg:hover:shadow-[0_2px_10px_rgba(31,45,39,0.1)] transition-shadow duration-[var(--duration-quick)]"
    >
      <p className="text-secondary text-[12px] font-medium">FP-{t.id}</p>
      <p className="text-white text-[15px] font-semibold leading-snug mt-0.5 [overflow-wrap:anywhere]">{t.title}</p>
      {t.details && <p className="text-secondary text-[13px] leading-snug mt-1 line-clamp-2 [overflow-wrap:anywhere]">{t.details}</p>}
      <Meta task={t} />
    </div>
  )
}

function Meta({ task: t }: { task: Task }) {
  const about = t.status === 'released' && t.released_on ? day(t.released_on) : t.by ? `${t.by}, ${ago(t.created_at)}` : null
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 mt-2.5 empty:hidden">
      {t.area && <Tag tone="grey">{t.area}</Tag>}
      {t.feedback_id && <Tag tone="green">From a user</Tag>}
      {about && <span className="text-secondary text-[12px]">{about}</span>}
    </div>
  )
}

/* ------------------------------------------------------------------ Released */

function Released({ tasks, searching, onOpen }: { tasks: Task[]; searching: boolean; onOpen: (t: Task) => void }) {
  const months = new Map<string, Task[]>()
  for (const t of tasks) {
    if (t.status !== 'released' || !t.released_on) continue
    const m = t.released_on.slice(0, 7)
    months.set(m, [...(months.get(m) ?? []), t])
  }
  if (!months.size) return <Empty>{searching ? 'Nothing found.' : 'Nothing released yet.'}</Empty>
  return (
    <div className="flex flex-col gap-8 max-w-[860px]">
      {[...months].sort(([a], [b]) => b.localeCompare(a)).map(([m, list]) => (
        <section key={m} aria-label={format(parseISO(`${m}-01`), 'MMMM yyyy')}>
          <h2 className="text-white text-[18px] font-semibold mb-3">{format(parseISO(`${m}-01`), 'MMMM yyyy')} <span className="text-secondary font-medium">{list.length}</span></h2>
          <Card className="overflow-hidden">
            <ul className="divide-y divide-border">
              {list.sort(newestRelease).map((t) => (
                <li key={t.id}>
                  <button type="button" onClick={() => onOpen(t)} className="w-full text-left px-4 md:px-5 py-3.5 flex items-start gap-3 hover:bg-surface/50 outline-none focus-visible:bg-surface">
                    <CircleCheck size={18} className="text-savings shrink-0 mt-0.5" />
                    <span className="flex-1 min-w-0">
                      <span className="block text-white text-[15px] font-semibold leading-snug [overflow-wrap:anywhere]">{t.title}</span>
                      {t.details && <span className="block text-secondary text-[14px] leading-snug mt-0.5 line-clamp-3 [overflow-wrap:anywhere]">{t.details}</span>}
                    </span>
                    <span className="shrink-0 flex flex-col-reverse md:flex-row items-end md:items-center gap-1.5 md:gap-3">
                      {t.area && <Tag tone="grey">{t.area}</Tag>}
                      <span className="text-secondary text-[13px] md:w-12 text-right">{format(parseISO(t.released_on!), 'd MMM')}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ From users */

function Suggestions({ from, fresh, tasks, onAdd, onOpen }: { from: ReturnType<typeof useLoad<Feedback[]>>; fresh: number; tasks: Task[]; onAdd: (n: Feedback) => void; onOpen: (t: Task) => void }) {
  const [kind, setKind] = useState<Feedback['kind'] | 'all'>('all')
  return (
    <div className="max-w-[860px]">
      <p className="text-secondary text-[14px] mb-4">Everything people sent from the app{fresh ? `, ${fresh} not dealt with yet` : ''}. Add one to the board to plan it.</p>
      <div role="group" aria-label="Kind" className="flex flex-wrap gap-1.5 mb-4">
        {(['all', 'idea', 'problem', 'other'] as const).map((k) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={clsx('h-10 px-4 rounded-full text-[14px] font-semibold', kind === k ? 'bg-primary text-onfill' : 'bg-card text-white')}>
            {k === 'all' ? 'All' : `${KIND_TAG[k].label}${k === 'other' ? '' : 's'}`}
          </button>
        ))}
      </div>
      <Loaded from={from}>
        {(all) => {
          const list = all.filter((n) => kind === 'all' || n.kind === kind)
          if (!list.length) return <Empty>{all.length ? 'None of this kind yet.' : 'Nothing yet. Notes people send from the app will show here.'}</Empty>
          return (
            <ul className="flex flex-col gap-2.5">
              {list.map((n) => {
                const tag = KIND_TAG[n.kind] ?? KIND_TAG.other
                const on = tasks.find((t) => t.feedback_id === n.id)
                const at = on && stage(on.status)
                return (
                  <li key={n.id}>
                    <Card className="p-4 md:p-5">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                        <Tag tone={tag.tone}>{tag.label}</Tag>
                        {n.done && <Tag tone="grey">Done</Tag>}
                        <span className="text-secondary text-[13px]">{day(n.created_at)}, {ago(n.created_at)}</span>
                      </div>
                      <p className="text-white text-[16px] leading-relaxed mt-3 whitespace-pre-wrap [overflow-wrap:anywhere]">{n.message}</p>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-3">
                        <p className="flex-1 min-w-[180px] text-secondary text-[13px] [overflow-wrap:anywhere]">{[n.name, n.email ?? 'Someone'].filter(Boolean).join(', ')}</p>
                        {on && at ? (
                          <Button size="sm" variant="secondary" className="h-10" onClick={() => onOpen(on)}><at.icon size={16} className={at.ink} /> On the board: {at.label}</Button>
                        ) : (
                          <Button size="sm" className="h-10" onClick={() => onAdd(n)}><Plus size={16} /> Add to board</Button>
                        )}
                      </div>
                    </Card>
                  </li>
                )
              })}
            </ul>
          )
        }}
      </Loaded>
    </div>
  )
}

/* ------------------------------------------------------------------ Add or change one */

function TaskForm({ start, task, note, onSaved, onRemoved }: { start: TaskDraft; task?: Task; note?: Feedback; onSaved: () => void; onRemoved: (t: Task) => void }) {
  const [d, setD] = useState(start)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (patch: Partial<TaskDraft>) => setD((x) => ({ ...x, ...patch }))

  async function run(work: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await work()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!d.title.trim()) return setError('Give it a title.')
    void run(async () => {
      await api.saveTask(d)
      onSaved()
    })
  }
  const facts: ReactNode[] = task
    ? [`FP-${task.id}`, `added ${day(task.created_at)}${task.by ? ` by ${task.by}` : ''}`, task.released_on && `released ${day(task.released_on)}`].filter(Boolean)
    : []

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div>
        <h2 className="text-white text-[22px] font-semibold tracking-[-0.02em]">{task ? 'Task' : note ? 'Add to the board' : 'Request a feature'}</h2>
        {facts.length > 0 && <p className="text-secondary text-[13px] mt-1">{facts.join(', ')}</p>}
      </div>
      <Field label="Title">
        <input value={d.title} maxLength={140} onChange={(e) => set({ title: e.target.value })} placeholder="What should the app do?" className={FIELD} />
      </Field>
      <Field label="Details">
        <textarea value={d.details} maxLength={4000} rows={4} onChange={(e) => set({ details: e.target.value })} placeholder="Who needs it, and why?" className={clsx(FIELD, 'h-auto min-h-[112px] py-3 leading-relaxed resize-y')} />
      </Field>
      <Field label="Part of the product">
        <span className="relative block">
          <select value={d.area} onChange={(e) => set({ area: e.target.value })} className={clsx(FIELD, 'appearance-none pr-11 cursor-pointer')}>
            <option value="">Not sure</option>
            {AREAS.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
          <ChevronDown size={18} className="absolute right-4 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
        </span>
      </Field>
      <div role="group" aria-label="Stage" className="flex flex-col gap-1.5">
        <span className="text-white text-[14px] font-semibold">Stage</span>
        <div className="grid grid-cols-2 gap-1.5">
          {STAGES.map((s) => {
            const on = d.status === s.id
            return (
              <button key={s.id} type="button" aria-pressed={on} onClick={() => set({ status: s.id })} className={clsx('h-11 px-3.5 rounded-full inline-flex items-center gap-2 text-[14px] font-semibold transition-colors duration-[var(--duration-quick)]', on ? 'bg-primary text-onfill' : 'bg-surface text-white')}>
                <s.icon size={17} className={on ? '' : s.ink} /> {s.label}
              </button>
            )
          })}
        </div>
      </div>
      {note && (
        <div className="rounded-[18px] bg-surface p-4">
          <p className="text-secondary text-[13px] flex items-center gap-2">{note.kind === 'idea' ? <Lightbulb size={15} /> : <MessageSquare size={15} />} {note.name ?? note.email ?? 'Someone'} wrote</p>
          <p className="text-white text-[14px] leading-relaxed mt-1.5 whitespace-pre-wrap [overflow-wrap:anywhere]">{note.message}</p>
        </div>
      )}
      {error && <Problem>{error}</Problem>}
      <Button type="submit" disabled={busy}>{busy ? 'Saving…' : task ? 'Save' : 'Add to the board'}</Button>
      {task && (
        <button type="button" disabled={busy} onClick={() => run(async () => { await api.removeTask(task.id); onRemoved(task) })} className="h-11 text-danger text-[14px] font-semibold">Remove from the board</button>
      )}
    </form>
  )
}
