import { useCallback, useEffect, useMemo, useState } from 'react'
import { sharedMonth, sharing, type SharedRaw } from './sharing'

/**
 * Someone's shared money: loaded once, then every month is worked out from it. It never waits for ever: a request
 * that stalls ends in an error with `retry`, and coming back to the app tries again by itself.
 */
export function useShared(owner: string, month: string) {
  const [data, setData] = useState<SharedRaw | null>(null)
  const [error, setError] = useState('')
  const [round, setRound] = useState(0)

  useEffect(() => {
    let live = true
    sharing.open(owner).then(
      (d) => {
        if (!live) return
        setData(d)
        setError('')
      },
      (e) => live && setError(e instanceof Error ? e.message : 'Could not load this. Please try again.'),
    )
    return () => {
      live = false
    }
  }, [owner, round])

  const retry = useCallback(() => {
    setError('')
    setRound((r) => r + 1)
  }, [])

  const waiting = !data
  useEffect(() => {
    if (!waiting || typeof document === 'undefined') return
    const again = () => document.visibilityState === 'visible' && retry()
    document.addEventListener('visibilitychange', again)
    return () => document.removeEventListener('visibilitychange', again)
  }, [waiting, retry])

  const summary = useMemo(() => (data ? sharedMonth(data, month) : null), [data, month])
  return { full: data, summary, error: data ? '' : error, retry }
}
