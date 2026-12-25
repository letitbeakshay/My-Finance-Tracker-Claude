import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Animated, Easing, Pressable, TextInput, View, type GestureResponderHandlers } from 'react-native'
import { ChevronDown, GripVertical, Pencil, Plus, Trash2 } from 'lucide-react-native'
import { categoryRepo } from '@shared/db/repository'
import { buildTree, type CategoryNode } from '@shared/lib/categoryTree'
import { PICKABLE_ICONS } from '@shared/lib/emojiIcons'
import type { Category } from '@shared/types'
import { Button, NO_OUTLINE, Txt } from '@/components/ui'
import { Sheet, errorText } from '@/components/kit'
import { CategoryBadgeIcon } from '@/components/home'
import { DragList } from '@/components/DragList'
import { useMonth } from '@/lib/month'
import { FONT, useTheme } from '@/theme'

const ICONS = Object.keys(PICKABLE_ICONS)
/** transitions.dev accordion: 250ms on the smooth-out curve, both ways. */
const ACC = { duration: 250, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: false }
const GRIP = '#7A847E'

/** Savings and the catch-all "Other" group hold the app together, so they can be renamed but not deleted. */
export function isProtectedGroup(c: Category) {
  return !c.parentId && (c.defaultType === 'savings' || /^other/i.test(c.name.trim()))
}

/** The round green + in the Categories header. */
export function AddCategoryButton({ onPress }: { onPress: () => void }) {
  const t = useTheme()
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Add category" hitSlop={6} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, backgroundColor: t.primary, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.95 : 1 }] })}>
      <Plus size={20} color={t.onPrimary} strokeWidth={2} />
    </Pressable>
  )
}

/** The V2 Categories page: one white card per group, drag to reorder, edit, delete, and open to see what is inside. */
export function CategoryManager({ adding, onAddClose }: { adding: boolean; onAddClose: () => void }) {
  const m = useMonth()
  const tree = useMemo(() => buildTree(m.categories.filter((c) => !c.archived)), [m.categories])
  const [open, setOpen] = useState<Set<string>>(new Set())
  const [editing, setEditing] = useState<Category | null>(null)
  const [removing, setRemoving] = useState<{ category: Category; children: Category[] } | null>(null)
  const tops = tree.map((n) => n.category)

  const toggle = (id: string) =>
    setOpen((s) => {
      const next = new Set(s)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <View>
      <DragList<CategoryNode>
        items={tree}
        keyOf={(n) => n.category.id}
        gap={10}
        onReorder={(next) => categoryRepo.reorder(next.map((n) => n.category.id)).catch(() => undefined)}
        renderItem={(node, handle) => (
          <GroupCard
            node={node}
            handle={handle}
            open={open.has(node.category.id)}
            onToggle={() => toggle(node.category.id)}
            onEdit={setEditing}
            onDelete={(c, children) => setRemoving({ category: c, children })}
          />
        )}
      />
      {adding && <CategoryForm key="new" tops={tops} onClose={onAddClose} />}
      {editing && (
        <CategoryForm
          key={editing.id}
          initial={editing}
          tops={editing.parentId || !tree.find((n) => n.category.id === editing.id)?.children.length ? tops : undefined}
          onClose={() => setEditing(null)}
        />
      )}
      {removing && <RemoveSheet {...removing} onClose={() => setRemoving(null)} />}
    </View>
  )
}

function IconBtn({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.95 : 1 }] })}>
      {children}
    </Pressable>
  )
}

function Grip({ handle, name, gapRight = 0 }: { handle: GestureResponderHandlers; name: string; gapRight?: number }) {
  return (
    <View {...handle} accessibilityLabel={`Drag ${name} to reorder`} style={{ width: 32, height: 44, marginRight: gapRight, alignItems: 'center', justifyContent: 'center', cursor: 'grab' } as object}>
      <GripVertical size={18} color={GRIP} strokeWidth={1.8} />
    </View>
  )
}

function GroupCard({ node, handle, open, onToggle, onEdit, onDelete }: { node: CategoryNode; handle: GestureResponderHandlers; open: boolean; onToggle: () => void; onEdit: (c: Category) => void; onDelete: (c: Category, children: Category[]) => void }) {
  const t = useTheme()
  const { category, children } = node
  const [progress] = useState(() => new Animated.Value(open ? 1 : 0))
  const [contentH, setContentH] = useState(0)

  useEffect(() => {
    Animated.timing(progress, { toValue: open ? 1 : 0, ...ACC }).start()
  }, [open, progress])

  return (
    <View style={{ backgroundColor: t.card, borderRadius: 22, paddingTop: 4, paddingBottom: 4, paddingLeft: 6, paddingRight: 8, boxShadow: t.shadow }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 48 }}>
        <Grip handle={handle} name={category.name} />
        <View style={{ marginRight: 6 }}><CategoryBadgeIcon category={category} color={t.text} size={20} /></View>
        <Pressable onPress={onToggle} style={{ flex: 1, minWidth: 0, paddingVertical: 6 }} accessibilityRole="button" accessibilityLabel={`${category.name}, ${open ? 'hide' : 'show'} sub-categories`}>
          <Txt weight="semibold" size={16} style={{ lineHeight: 22 }}>{category.name}</Txt>
        </Pressable>
        <IconBtn label={`Edit ${category.name}`} onPress={() => onEdit(category)}>
          <Pencil size={19} color={t.secondary} strokeWidth={1.8} />
        </IconBtn>
        {!isProtectedGroup(category) && (
          <IconBtn label={`Delete ${category.name}`} onPress={() => onDelete(category, children)}>
            <Trash2 size={19} color={t.danger} strokeWidth={1.8} />
          </IconBtn>
        )}
        <IconBtn label={open ? 'Hide sub-categories' : 'Show sub-categories'} onPress={onToggle}>
          <Animated.View style={{ transform: [{ scaleY: progress.interpolate({ inputRange: [0, 1], outputRange: [1, -1] }) }] }}>
            <ChevronDown size={18} color={t.text} strokeWidth={1.7} />
          </Animated.View>
        </IconBtn>
      </View>

      {/* The panel grows to its content's height and fades in, as transitions.dev's accordion does. */}
      <Animated.View style={{ height: progress.interpolate({ inputRange: [0, 1], outputRange: [0, contentH] }), opacity: progress, overflow: 'hidden' }} aria-hidden={!open}>
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0 }} onLayout={(e) => setContentH(e.nativeEvent.layout.height)} pointerEvents={open ? 'auto' : 'none'}>
          {children.length === 0 ? (
            <Txt size={14} color={t.secondary} style={{ paddingLeft: 40, paddingRight: 12, paddingTop: 4, paddingBottom: 12 }}>No sub-categories. Tap + to add one under {category.name}.</Txt>
          ) : (
            <DragList<Category>
              items={children}
              keyOf={(c) => c.id}
              onReorder={(next) => categoryRepo.reorder(next.map((c) => c.id)).catch(() => undefined)}
              renderItem={(c, h) => (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, backgroundColor: t.card, borderRadius: 16 }}>
                  <Grip handle={h} name={c.name} gapRight={2} />
                  <CategoryBadgeIcon category={c} color={t.text} size={19} />
                  <Txt weight="medium" size={15} style={{ flex: 1, minWidth: 0, lineHeight: 21 }}>{c.name}</Txt>
                  <IconBtn label={`Edit ${c.name}`} onPress={() => onEdit(c)}>
                    <Pencil size={18} color={t.secondary} strokeWidth={1.8} />
                  </IconBtn>
                  <IconBtn label={`Delete ${c.name}`} onPress={() => onDelete(c, [])}>
                    <Trash2 size={18} color={t.danger} strokeWidth={1.8} />
                  </IconBtn>
                </View>
              )}
            />
          )}
        </View>
      </Animated.View>
    </View>
  )
}

function RemoveSheet({ category, children, onClose }: { category: Category; children: Category[]; onClose: () => void }) {
  const t = useTheme()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run() {
    setBusy(true)
    try {
      // Anything already used by an expense is hidden rather than erased, so past records keep their category.
      for (const c of children) await categoryRepo.remove(c.id)
      await categoryRepo.remove(category.id)
      onClose()
    } catch (e) {
      setError(errorText(e, 'Could not delete. Check your internet and try again.'))
      setBusy(false)
    }
  }
  return (
    <Sheet open onClose={onClose} title={`Delete ${category.name}?`}>
      <Txt size={15} color={t.secondary} style={{ lineHeight: 22 }}>
        {children.length > 0 ? `Its ${children.length} sub-categor${children.length === 1 ? 'y goes' : 'ies go'} with it. ` : ''}
        Expenses you already saved keep their category; it just stops showing in the list.
      </Txt>
      {error ? <Txt size={14} color={t.danger}>{error}</Txt> : null}
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Button variant="secondary" title="Cancel" onPress={onClose} style={{ flex: 1 }} />
        <Button title="Delete" onPress={run} loading={busy} style={{ flex: 1, backgroundColor: t.danger }} textColor="#ffffff" variant="danger" />
      </View>
    </Sheet>
  )
}

/** The V2 New category sheet: a name, where it sits, and an icon. */
function CategoryForm({ initial, tops, onClose }: { initial?: Category; tops?: Category[]; onClose: () => void }) {
  const t = useTheme()
  const [name, setName] = useState(initial?.name ?? '')
  const [icon, setIcon] = useState(initial?.icon?.startsWith('i:') ? initial.icon : 'i:tag')
  const [parentId, setParentId] = useState<string | undefined>(initial?.parentId)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [gridW, setGridW] = useState(0)

  async function save() {
    if (!name.trim()) return setError('Give it a name.')
    setBusy(true)
    try {
      if (initial) {
        await categoryRepo.rename(initial.id, name.trim(), icon)
        if (tops && (initial.parentId ?? undefined) !== parentId) await categoryRepo.setParent(initial.id, parentId ?? null)
      } else {
        await categoryRepo.add({ name: name.trim(), icon, ...(parentId ? { parentId } : {}) })
      }
      onClose()
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }

  const pill = (on: boolean) => ({ height: 40, paddingHorizontal: 16, borderRadius: 20, justifyContent: 'center' as const, backgroundColor: on ? t.primary : t.card })
  const otherTops = (tops ?? []).filter((c) => c.id !== initial?.id)
  return (
    <Sheet open onClose={onClose} title={initial ? 'Edit category' : 'New category'}>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="Category name"
        placeholderTextColor={t.tertiary}
        accessibilityLabel="Category name"
        autoFocus={!initial}
        style={[{ height: 58, paddingHorizontal: 18, borderRadius: 18, backgroundColor: t.card, borderWidth: 2, borderColor: t.primary, fontFamily: FONT.medium, fontSize: 17, color: t.text }, NO_OUTLINE]}
      />
      {tops && otherTops.length > 0 && (
        <View>
          <Txt weight="medium" size={14} color={t.secondary} style={{ marginBottom: 10 }}>Place it under</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Pressable onPress={() => setParentId(undefined)} accessibilityRole="button" accessibilityState={{ selected: !parentId }} style={pill(!parentId)}>
              <Txt weight="medium" size={14} color={!parentId ? t.onPrimary : t.text}>Its own group</Txt>
            </Pressable>
            {otherTops.map((c) => (
              <Pressable key={c.id} onPress={() => setParentId(c.id)} accessibilityRole="button" accessibilityState={{ selected: parentId === c.id }} style={pill(parentId === c.id)}>
                <Txt weight="medium" size={14} color={parentId === c.id ? t.onPrimary : t.text}>{c.name}</Txt>
              </Pressable>
            ))}
          </View>
        </View>
      )}
      <View>
        <Txt weight="medium" size={14} color={t.secondary} style={{ marginBottom: 10 }}>Pick an icon</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }} onLayout={(e) => setGridW(e.nativeEvent.layout.width)}>
          {ICONS.map((k) => {
            const on = icon === `i:${k}`
            return (
              <Pressable key={k} onPress={() => setIcon(`i:${k}`)} accessibilityRole="button" accessibilityLabel={k} accessibilityState={{ selected: on }} style={{ width: gridW ? Math.floor((gridW - 40) / 6) : '14%', height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.primary : t.card }}>
                <CategoryBadgeIcon category={{ id: k, name: k, icon: `i:${k}`, createdAt: 0 }} color={on ? t.onPrimary : t.text} size={22} />
              </Pressable>
            )
          })}
        </View>
      </View>
      {error ? <Txt size={14} color={t.danger}>{error}</Txt> : null}
      <Button title={initial ? 'Save changes' : 'Create category'} onPress={save} loading={busy} disabled={!name.trim()} style={{ height: 56 }} />
    </Sheet>
  )
}
