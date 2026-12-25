import { useEffect, useState } from 'react'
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
}

export function NewCategorySheet({ open, onClose, onCreated, initial, parents, defaultName }: NewCategorySheetProps) {
  const [name, setName] = useState(initial?.name ?? '')
  const [icon, setIcon] = useState(initial?.icon ?? 'i:box')
  const [parentId, setParentId] = useState<string | null>(initial?.parentId ?? null)

  // Opening to add a category you just searched for starts with that name filled in.
  useEffect(() => {
    if (open && !initial && defaultName) setName(defaultName)
  }, [open, initial, defaultName])

  async function handleSave() {
    if (!name.trim()) return
    if (initial) {
      await categoryRepo.rename(initial.id, name.trim(), icon)
      if (parents && (initial.parentId ?? null) !== parentId) await categoryRepo.setParent(initial.id, parentId)
      onCreated({ ...initial, name: name.trim(), icon, parentId: parentId ?? undefined })
    } else {
      const category = await categoryRepo.add({ name: name.trim(), icon, ...(parentId ? { parentId } : {}) })
      onCreated(category)
    }
    setName('')
    setIcon('i:box')
    setParentId(null)
  }

  const pill = (on: boolean) =>
    `h-10 px-4 rounded-full text-[14px] font-medium transition-colors duration-[var(--duration-quick)] ${on ? 'bg-primary text-onfill' : 'bg-card text-white'}`

  return (
    <BottomSheet open={open} onClose={onClose} label={initial ? 'Edit category' : 'New category'}>
      <h2 className="text-white text-[22px] font-semibold leading-tight tracking-[-0.015em] mb-[18px]">
        {initial ? 'Edit category' : 'New category'}
      </h2>

      <Input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        aria-label="Category name"
        placeholder="Category name"
        className="w-full h-[58px] bg-card border-0 rounded-[18px] px-[18px] text-white text-[17px] font-[550] shadow-[inset_0_0_0_2px_#317352] mb-[18px]"
      />

      {parents && parents.length > 0 && (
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

      <Button onClick={handleSave} disabled={!name.trim()} className="disabled:opacity-100 disabled:bg-[#d6e2da] disabled:text-secondary">
        {initial ? 'Save changes' : 'Create category'}
      </Button>
    </BottomSheet>
  )
}
