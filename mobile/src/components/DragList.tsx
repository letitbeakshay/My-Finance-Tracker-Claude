import { useEffect, useState, type ReactNode } from 'react'
import { Animated, PanResponder, View, type GestureResponderHandlers } from 'react-native'

/** What every row shares while one of them is being dragged. One mutable object, so handlers see the latest. */
class Store {
  keys: string[] = []
  heights = new Map<string, number>()
  offsets = new Map<string, Animated.Value>()
  drag: { from: number; target: number } | null = null
  gap = 0
  dy = new Animated.Value(0)
  begin: (key: string) => void = () => undefined
  end: () => void = () => undefined
  sync(next: Pick<Store, 'keys' | 'gap' | 'begin' | 'end'>) {
    Object.assign(this, next)
  }
}

function offsetOf(store: Store, k: string) {
  let v = store.offsets.get(k)
  if (!v) {
    v = new Animated.Value(0)
    store.offsets.set(k, v)
  }
  return v
}

function targetFor(store: Store, from: number, moved: number) {
  const { keys, heights, gap } = store
  let target = from
  let acc = 0
  if (moved > 0) {
    for (let i = from + 1; i < keys.length; i++) {
      const h = heights.get(keys[i]) ?? 0
      if (moved > acc + h / 2) target = i
      acc += h + gap
    }
  } else {
    for (let i = from - 1; i >= 0; i--) {
      const h = heights.get(keys[i]) ?? 0
      if (-moved > acc + h / 2) target = i
      acc += h + gap
    }
  }
  return target
}

function shiftOthers(store: Store, from: number, target: number) {
  const size = (store.heights.get(store.keys[from]) ?? 0) + store.gap
  store.keys.forEach((k, i) => {
    if (i === from) return
    const to = from < i && i <= target ? -size : target <= i && i < from ? size : 0
    Animated.timing(offsetOf(store, k), { toValue: to, duration: 150, useNativeDriver: false }).start()
  })
}

/**
 * A list you can reorder by dragging each row's handle. While one row moves, the others slide out of its way;
 * on release the new order is handed to `onReorder`. Built on React Native's own PanResponder so it works the
 * same on phones and on the web.
 */
export function DragList<T>({
  items,
  keyOf,
  gap = 0,
  onReorder,
  renderItem,
}: {
  items: T[]
  keyOf: (item: T) => string
  gap?: number
  onReorder: (next: T[]) => void
  /** `handle` goes on the grip: spread it onto the View that starts the drag. */
  renderItem: (item: T, handle: GestureResponderHandlers, active: boolean) => ReactNode
}) {
  // The order you dragged into, by key, until the saved list catches up.
  const [local, setLocal] = useState<string[] | null>(null)
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const [store] = useState(() => new Store())
  const byKey = new Map(items.map((it) => [keyOf(it), it]))
  const order = local
    ? [...local.filter((k) => byKey.has(k)).map((k) => byKey.get(k) as T), ...items.filter((it) => !local.includes(keyOf(it)))]
    : items

  useEffect(() => {
    store.sync({
      keys: order.map(keyOf),
      gap,
      begin: (k) => setActiveKey(k),
      end: () => {
        const d = store.drag
        store.drag = null
        store.offsets.forEach((v) => v.setValue(0))
        store.dy.setValue(0)
        setActiveKey(null)
        if (!d || d.from === d.target || d.from < 0) return
        const next = [...order]
        const [moved] = next.splice(d.from, 1)
        next.splice(d.target, 0, moved)
        setLocal(next.map(keyOf))
        onReorder(next)
      },
    })
  })

  return (
    <View style={{ gap }}>
      {order.map((it) => {
        const k = keyOf(it)
        return <DragRow key={k} id={k} store={store} active={activeKey === k} render={(handle, active) => renderItem(it, handle, active)} />
      })}
    </View>
  )
}

function DragRow({ id, store, active, render }: { id: string; store: Store; active: boolean; render: (handle: GestureResponderHandlers, active: boolean) => ReactNode }) {
  const [offset] = useState(() => offsetOf(store, id))
  const [responder] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: () => {
        const from = store.keys.indexOf(id)
        store.drag = { from, target: from }
        store.dy.setValue(0)
        store.begin(id)
      },
      onPanResponderMove: (_e, g) => {
        const d = store.drag
        if (!d) return
        store.dy.setValue(g.dy)
        const target = targetFor(store, d.from, g.dy)
        if (target !== d.target) {
          d.target = target
          shiftOthers(store, d.from, target)
        }
      },
      onPanResponderRelease: () => store.end(),
      onPanResponderTerminate: () => store.end(),
    }),
  )
  return (
    <Animated.View
      onLayout={(e) => store.heights.set(id, e.nativeEvent.layout.height)}
      style={{
        zIndex: active ? 10 : 0,
        transform: [{ translateY: active ? store.dy : offset }, { scale: active ? 1.02 : 1 }],
        boxShadow: active ? '0px 12px 28px rgba(31,45,39,0.14)' : undefined,
        borderRadius: 22,
      }}
    >
      {render(responder.panHandlers, active)}
    </Animated.View>
  )
}
