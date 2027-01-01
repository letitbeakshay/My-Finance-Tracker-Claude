import { useCallback, useEffect, useState } from 'react'
import { format, isToday, isYesterday, parseISO } from 'date-fns'
import { DEMO } from './accounts'
import { onSharingChange, type ShareKind } from './sharing'
import { supabase } from './supabaseClient'

/** What the bell on Home shows: what happened with invites and sharing, for both people. */
export interface Notice {
  id: number
  kind: 'sent' | 'invited' | 'accepted' | 'you_accepted' | 'declined' | 'shared_back' | 'stopped' | 'news'
  /** Empty for news that is not about a partner. */
  share_kind: ShareKind | null
  /** A note from us, such as the answer to their feedback. */
  title: string | null
  body: string | null
  created_at: string
  seen: boolean
  name: string
  /** An invite still waiting for an answer. */
  token: string | null
}

const as = (k: ShareKind | null, whose: string) => (k === 'couple' ? `${whose} spouse or partner` : `${whose} accountability partner`)

export function noticeText(n: Notice): { title: string; text: string } {
  const couple = n.share_kind === 'couple'
  switch (n.kind) {
    case 'news':
      return { title: n.title ?? '', text: n.body ?? '' }
    case 'sent':
      return { title: `You invited ${n.name}`, text: `As ${as(n.share_kind, 'your')}. Waiting for them to accept.` }
    case 'invited':
      return { title: `${n.name} invited you`, text: `To be ${as(n.share_kind, 'their')}.` }
    case 'accepted':
      return { title: `${n.name} accepted your invite`, text: couple ? 'You can now see each other’s money, read-only.' : 'They can now see your money, read-only.' }
    case 'you_accepted':
      return { title: `You accepted ${n.name}’s invite`, text: couple ? 'You can now see each other’s money, read-only.' : 'You can now see their money, read-only.' }
    case 'declined':
      return { title: `${n.name} declined your invite`, text: 'Nothing was shared.' }
    case 'shared_back':
      return { title: `${n.name} shares with you too`, text: 'You can now see their money, read-only.' }
    case 'stopped':
      return { title: `${n.name} stopped the sharing`, text: couple ? 'You no longer see each other’s money.' : 'The accountability sharing between you has ended.' }
  }
}

export function noticeTime(n: Notice) {
  const d = parseISO(n.created_at)
  return isToday(d) ? format(d, 'h:mm a') : isYesterday(d) ? 'Yesterday' : format(d, 'd MMM')
}

/** The notices, loaded again after any change to sharing and on coming back to the app (the apps call `reload`). */
export function useNotices() {
  const [notices, setNotices] = useState<Notice[]>([])
  const reload = useCallback(() => {
    if (DEMO) return
    supabase.rpc('my_notices', { p_news: true }).then(({ data, error }) => {
      if (!error && Array.isArray(data)) setNotices(data as Notice[])
    })
  }, [])
  useEffect(() => {
    reload()
    return onSharingChange(reload)
  }, [reload])

  /** The bell was closed: what was on the screen is read. */
  const markSeen = useCallback(() => {
    const newest = notices.find((n) => !n.seen) ? notices[0].id : null
    if (newest === null) return
    setNotices((all) => all.map((n) => ({ ...n, seen: true })))
    supabase.rpc('notices_seen', { p_upto: newest }).then(() => undefined)
  }, [notices])

  return { notices, unread: notices.filter((n) => !n.seen).length, reload, markSeen }
}
