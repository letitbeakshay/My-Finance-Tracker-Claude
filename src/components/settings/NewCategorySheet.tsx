import { useEffect, useRef, useState } from 'react'
import { Input } from '@/components/ui/input'
import { BottomSheet } from '../ui/BottomSheet'
import { Button } from '../ui/button'
import { categoryRepo } from '../../db/repository'
import type { Category } from '../../types'
import { PICKABLE_ICONS } from '../../lib/emojiIcons'

interface NewCategorySheetProps {
  open: boolean
  onClose: () => void
  onCreated: (category: Category) => void
  initial?: Category
  /** Top-level categories this one can be placed under. Omit to keep it simple (top level only). */
  parents?: Category[]
  /** A starting name for a new category (e.g. what you just searched for). */
  defaultName?: string
  /** Adds a sub-category inside this group, instead of asking where it goes. */
  under?: Category
}

export function NewCategorySheet({ open, onClose, onCreated, initial, parents, defaultName, under }: NewCategorySheetProps) {
  const [name, setName] = useState(initial?.name ?? '')
  const [icon, setIcon] = useState(initial?.icon ?? 'i:box')
  const [parentId, setParentId] = useState<string | null>(initial?.parentId ?? null)

  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  // Set at once, before the button has time to look disabled, so quick repeated taps save only one.
  const busy = useRef(false)

  // A new category starts fresh each time: with the name you just searched for, and inside the group you opened it from.
  const underId = under?.id ?? null
  const underIcon = under?.icon?.startsWith('i:') ? under.icon : 'i:box'
  useEffect(() => {
    if (!open || initial) return
    setName(defaultName ?? '')
    setParentId(underId)
    setIcon(underIcon)
    setError('')
  }, [open, initial, defaultName, underId, underIcon])

  async function handleSave() {
    const clean = name.trim()
    if (!clean || busy.current) return
    busy.current = true
    setSaving(true)
    setError('')
    try {
      const moved = !!initial && !!parents && (initial.parentId ?? null) !== parentId
      const renamed = !initial || clean.toLowerCase() !== initial.name.trim().toLowerCase()
      if ((renamed || moved) && (await categoryRepo.isNameTaken(clean, parentId, initial?.id))) {
        setError(`You already have “${clean}” here. Choose another name.`)
        return
      }
      if (initial) {
        await categoryRepo.rename(initial.id, clean, icon)
        if (moved) await categoryRepo.setParent(initial.id, parentId)
        onCreated({ ...initial, name: clean, icon, parentId: parentId ?? undefined })
      } else {
        onCreated(await categoryRepo.add({ name: clean, icon, ...(parentId ? { parentId } : {}) }))
      }
    } catch {
      setError('Could not save. Check your internet and try again.')
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  const title = initial ? 'Edit category' : under ? 'New sub-category' : 'New category'

  const pill = (on: boolean) =>
    `h-10 px-4 rounded-full text-[14px] font-medium transition-colors duration-[var(--duration-quick)] ${on ? 'bg-primary text-onfill' : 'bg-card text-white'}`

  return (
    <BottomSheet open={open} onClose={onClose} label={title}>
      <h2 className="text-white text-[22px] font-semibold leading-tight tracking-[-0.015em]">{title}</h2>
      {under && !initial && <p className="text-secondary text-[14px] mt-1">Inside {under.name}</p>}

      <Input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        aria-label={under ? 'Sub-category name' : 'Category name'}
        placeholder={under ? 'Sub-category name' : 'Category name'}
        className="mt-[18px] w-full h-[58px] bg-card border-0 rounded-[18px] px-[18px] text-white text-[17px] font-[550] shadow-[inset_0_0_0_2px_#317352] mb-[18px]"
      />

      {!under && parents && parents.length > 0 && (
        <div className="mb-[18px]">
          <p className="text-secondary text-[14px] font-medium mb-2.5">Place it under</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" aria-pressed={parentId === null} onClick={() => setParentId(null)} className={pill(parentId === null)}>
              Its own group
            </button>
            {parents
              .filter((p) => p.id !== initial?.id)
              .map((p) => (
                <button key={p.id} type="button" aria-pressed={parentId === p.id} onClick={() => setParentId(p.id)} className={pill(parentId === p.id)}>
                  {p.name}
                </button>
              ))}
          </div>
        </div>
      )}

      <p className="text-secondary text-[14px] font-medium mb-2.5">Pick an icon</p>
      <div className="grid grid-cols-6 gap-2 mb-[22px] max-h-[30dvh] overflow-y-auto">
        {Object.entries(PICKABLE_ICONS).map(([key, Icon]) => {
          const value = `i:${key}`
          const on = icon === value
          return (
            <button
              key={key}
              type="button"
              aria-label={key}
              aria-pressed={on}
              onClick={() => setIcon(value)}
              className={`h-[50px] rounded-2xl flex items-center justify-center transition-colors duration-[var(--duration-quick)] ${on ? 'bg-primary text-onfill' : 'bg-card text-white'}`}
            >
              <Icon size={22} strokeWidth={1.8} />
            </button>
          )
        })}
      </div>

      {error && <p role="alert" className="text-danger text-[14px] mb-3">{error}</p>}
      <Button onClick={handleSave} disabled={!name.trim() || saving} className="disabled:opacity-100 disabled:bg-[var(--f-d6e2da,#d6e2da)] disabled:text-secondary">
        {saving ? 'Saving…' : initial ? 'Save changes' : under ? 'Add sub-category' : 'Create category'}
      </Button>
    </BottomSheet>
  )
}
