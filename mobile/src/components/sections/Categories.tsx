import { useMemo, useState } from 'react'
import { Pressable, View } from 'react-native'
import { categoryRepo } from '@shared/db/repository'
import { buildTree } from '@shared/lib/categoryTree'
import { PICKABLE_ICONS } from '@shared/lib/emojiIcons'
import type { Category } from '@shared/types'
import { Button, Txt } from '@/components/ui'
import { Choice, ChoiceRow, Input, Sheet, confirm, errorText } from '@/components/kit'
import { CategoryBadge } from '@/components/rows'
import { CategoryBadgeIcon } from '@/components/home'
import { useMonth } from '@/lib/month'
import { useTheme } from '@/theme'

const ICONS = Object.keys(PICKABLE_ICONS)

/** The web's category list: every category and sub-category with Edit and Delete, and "+ Add" above. */
export function CategoryManager() {
  const t = useTheme()
  const m = useMonth()
  const [editing, setEditing] = useState<{ category?: Category } | null>(null)
  const tree = useMemo(() => buildTree(m.categories.filter((c) => !c.archived)), [m.categories])
  const rows = tree.flatMap(({ category, children }) => [
    { c: category, depth: 0, hasChildren: children.length > 0 },
    ...children.map((child) => ({ c: child, depth: 1, hasChildren: false })),
  ])

  async function remove(c: Category) {
    if (!(await confirm(`Delete ${c.name}?`, 'If expenses use it, it is hidden instead, so your past totals stay the same.'))) return
    try {
      await categoryRepo.remove(c.id)
    } catch (e) {
      void e
    }
  }

  return (
    <View style={{ marginBottom: 32 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <Txt weight="medium" size={13} color={t.secondary} style={{ paddingHorizontal: 4 }}>Categories</Txt>
        <Pressable onPress={() => setEditing({})} accessibilityRole="button" hitSlop={8}>
          <Txt weight="semibold" size={14} color={t.accentInk}>+ Add</Txt>
        </Pressable>
      </View>
      <View style={{ gap: 8 }}>
        {rows.map(({ c, depth, hasChildren }) => (
          <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, height: 56, paddingHorizontal: 16, marginLeft: depth ? 24 : 0, borderRadius: 16, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border }}>
            <CategoryBadgeIcon category={c} color={t.secondary} size={20} />
            <Txt size={15} numberOfLines={1} style={{ flex: 1 }}>{c.name}</Txt>
            <Pressable onPress={() => setEditing({ category: c })} accessibilityRole="button" accessibilityLabel={`Edit ${c.name}`} hitSlop={6} style={{ paddingHorizontal: 8 }}>
              <Txt weight="medium" size={13} color={t.secondary}>Edit</Txt>
            </Pressable>
            {hasChildren ? (
              <Txt size={12} color={t.tertiary} style={{ paddingHorizontal: 8 }}>has sub-categories</Txt>
            ) : (
              <Pressable onPress={() => remove(c)} accessibilityRole="button" accessibilityLabel={`Delete ${c.name}`} hitSlop={6} style={{ paddingHorizontal: 8 }}>
                <Txt weight="medium" size={13} color={t.danger}>Delete</Txt>
              </Pressable>
            )}
          </View>
        ))}
      </View>
      {editing && <CategoryForm key={editing.category?.id ?? 'new'} initial={editing.category} tops={tree.map((n) => n.category)} onClose={() => setEditing(null)} />}
    </View>
  )
}

function CategoryForm({ initial, parentId: presetParent, tops, onClose }: { initial?: Category; parentId?: string; tops: Category[]; onClose: () => void }) {
  const t = useTheme()
  const [name, setName] = useState(initial?.name ?? '')
  const [icon, setIcon] = useState(initial?.icon?.startsWith('i:') ? initial.icon : 'i:tag')
  const [parentId, setParentId] = useState<string | undefined>(initial?.parentId ?? presetParent)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save() {
    if (!name.trim()) return setError('Give it a name.')
    setBusy(true)
    try {
      if (initial) {
        await categoryRepo.rename(initial.id, name.trim(), icon)
        if ((initial.parentId ?? undefined) !== parentId) await categoryRepo.setParent(initial.id, parentId ?? null)
      } else {
        await categoryRepo.add({ name: name.trim(), icon, ...(parentId ? { parentId } : {}) })
      }
      onClose()
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }

  async function remove() {
    if (!initial) return
    if (!(await confirm(`Remove ${initial.name}?`, 'If expenses use it, it is hidden instead, so your past totals stay the same.', 'Remove'))) return
    setBusy(true)
    try {
      await categoryRepo.remove(initial.id)
      onClose()
    } catch (e) {
      setError(errorText(e, 'Could not remove. Check your internet and try again.'))
      setBusy(false)
    }
  }

  const otherTops = tops.filter((c) => c.id !== initial?.id)
  return (
    <Sheet open onClose={onClose} title={initial ? `Change ${initial.name}` : parentId ? 'New sub-category' : 'New category'}>
      <Input label="Name" value={name} onChangeText={setName} placeholder="e.g. Fuel" autoFocus={!initial} />
      <View>
        <Txt size={13} color={t.secondary} style={{ marginBottom: 10 }}>Icon</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {ICONS.map((k) => {
            const on = icon === `i:${k}`
            return (
              <Pressable key={k} onPress={() => setIcon(`i:${k}`)} accessibilityRole="button" accessibilityLabel={k} accessibilityState={{ selected: on }} style={{ borderRadius: 22, borderWidth: 2, borderColor: on ? t.accent : 'transparent' }}>
                <CategoryBadge category={{ id: k, name: k, icon: `i:${k}`, createdAt: 0 }} size={40} />
              </Pressable>
            )
          })}
        </View>
      </View>
      <View>
        <Txt size={13} color={t.secondary} style={{ marginBottom: 10 }}>Sits under</Txt>
        <ChoiceRow>
          <Choice label="Nothing (top level)" active={!parentId} onPress={() => setParentId(undefined)} />
          {otherTops.map((c) => (
            <Choice key={c.id} label={c.name} active={parentId === c.id} onPress={() => setParentId(c.id)} />
          ))}
        </ChoiceRow>
      </View>
      {error ? <Txt size={14} color={t.danger}>{error}</Txt> : null}
      <Button variant="gradient" title={initial ? 'Save changes' : 'Add'} onPress={save} loading={busy} />
      {initial && <Button variant="danger" title="Remove" onPress={remove} />}
    </Sheet>
  )
}
