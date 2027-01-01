import { useCallback, useEffect, useState } from 'react'
import { View } from 'react-native'
import { router } from 'expo-router'
import { Check, Eye, HeartHandshake, Mail, Users } from 'lucide-react-native'
import { EMAIL_RE } from '@shared/lib/accounts'
import { KIND_LABEL, sharedBothWays, sharing, type Share, type ShareKind } from '@shared/lib/sharing'
import { Button, Card, Txt } from '@/components/ui'
import { Empty, Input, Label, ListRow, RowIcon, Sheet, confirm, notify, shareText } from '@/components/kit'
import { useTheme } from '@/theme'

const ABOUT: Record<ShareKind, { title: string; text: string; icon: typeof Users; ink: string; tint: string }> = {
  couple: {
    ink: '#4263B5',
    tint: '#E8EDFA',
    title: 'Your spouse or partner',
    text: 'You both see each other’s money, read-only: expenses, plan, loans and savings. Neither of you can change the other’s data.',
    icon: Users,
  },
  accountability: {
    ink: '#5E4FB0',
    tint: '#E9E6F7',
    title: 'Accountability partner',
    text: 'A trusted friend sees all your money, read-only, so they can encourage you. They cannot change anything. You see theirs only if they choose to share it with you too.',
    icon: HeartHandshake,
  },
}

/** Sharing: invite a spouse or an accountability partner, accept invites, and open what others share with you. */
export function SharingCards() {
  const t = useTheme()
  const [shares, setShares] = useState<Share[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [inviting, setInviting] = useState<ShareKind | null>(null)

  const load = useCallback(
    () =>
      sharing.list().then(
        (list) => {
          setShares(list)
          setLoadError('')
        },
        () => setLoadError('Could not load your sharing. Please check your connection.'),
      ),
    [],
  )
  useEffect(() => {
    sharing.list().then(setShares, () => setLoadError('Could not load your sharing. Please check your connection.'))
  }, [])

  const list = shares ?? []
  const invites = list.filter((s) => s.role === 'invited')
  const withMe = list.filter((s) => s.role === 'viewer' && s.status === 'active')
  const mine = list.filter((s) => s.role === 'owner')
  const nameOf = (s: Share) => s.other?.name || s.other?.email || s.invite_email

  async function accept(s: Share) {
    if (!s.token) return
    try {
      await sharing.accept(s.token)
      await load()
    } catch (e) {
      return notify('Could not accept', e instanceof Error ? e.message : undefined)
    }
    if (s.kind === 'accountability') await shareBack(s)
  }

  async function shareBack(s: Share) {
    if (!s.other) return
    if (!(await confirm(`Let ${nameOf(s)} see yours too?`, 'They will see your expenses, plan, loans and savings, read-only. You can stop any time here.', 'Share mine'))) return
    try {
      await sharing.shareBack(s.other.id)
      await load()
    } catch (e) {
      notify('Could not share it', e instanceof Error ? e.message : undefined)
    }
  }

  async function remove(s: Share, verb: string) {
    if (!(await confirm(`${verb}?`, s.role === 'owner' ? `${nameOf(s)} will no longer see your money.` : 'You will no longer see their money.', verb))) return
    try {
      await sharing.remove(s.id)
      await load()
    } catch (e) {
      notify('Could not change it', e instanceof Error ? e.message : undefined)
    }
  }

  return (
    <>
      {loadError ? <Txt color={t.danger} style={{ marginBottom: 12 }}>{loadError}</Txt> : null}

      {invites.map((s) => (
        <Card key={s.id} style={{ marginBottom: 14, borderColor: t.accent }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <RowIcon icon={Mail} color={t.accentInk} bg={t.accentSoft} />
            <Txt size={15} style={{ flex: 1, lineHeight: 21 }}>
              <Txt weight="semibold" size={15}>{s.other?.name ?? 'Someone'}</Txt> invited you as {s.kind === 'couple' ? 'their spouse or partner' : 'their accountability partner'}.
            </Txt>
          </View>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
            <Button variant="secondary" title="Decline" onPress={() => remove(s, 'Decline')} style={{ flex: 1, height: 46 }} />
            <Button title="Accept" onPress={() => accept(s)} style={{ flex: 1, height: 46 }} />
          </View>
        </Card>
      ))}

      {withMe.length > 0 && (
        <>
          <Label>Shared with you</Label>
          <Card padded={false} style={{ marginBottom: 20 }}>
            {withMe.map((s, i) => (
              <View key={s.id}>
              <ListRow
                divider={i > 0}
                icon={<RowIcon icon={Eye} />}
                title={nameOf(s)}
                subtitle={s.kind === 'couple' ? 'Couple · read-only, both ways' : 'Accountability · everything, read-only'}
                onPress={() => s.other && router.push({ pathname: '/shared/[id]', params: { id: s.other.id, name: nameOf(s) } })}
              />
              {s.kind === 'accountability' && s.other && !sharedBothWays(list, s) ? (
                <Button variant="secondary" title="Let them see mine too" onPress={() => shareBack(s)} style={{ height: 44, marginHorizontal: 16, marginBottom: 14 }} />
              ) : null}
              </View>
            ))}
          </Card>
        </>
      )}

      {(['couple', 'accountability'] as const).map((kind) => {
        const about = ABOUT[kind]
        const people = mine.filter((s) => s.kind === kind)
        return (
          <Card key={kind} padded={false} style={{ marginBottom: 12, padding: 18 }}>
            <View style={{ flexDirection: 'row', gap: 14 }}>
              <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: about.tint }}>
                <about.icon size={20} color={about.ink} strokeWidth={1.7} />
              </View>
              <View style={{ flex: 1 }}>
                <Txt weight="semibold" size={16}>{about.title}</Txt>
                <Txt size={14} color={t.secondary} style={{ marginTop: 2, lineHeight: 20 }}>{about.text}</Txt>
              </View>
            </View>
            {people.map((s) => (
              <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderColor: t.border }}>
                <View style={{ flex: 1 }}>
                  <Txt weight="medium" size={15} numberOfLines={1}>{nameOf(s)}</Txt>
                  <Txt size={12.5} color={t.tertiary}>{s.status !== 'active' ? 'Waiting for them to accept' : kind === 'couple' || sharedBothWays(list, s) ? 'You see each other’s' : 'They see yours. You do not see theirs yet.'}</Txt>
                </View>
                {s.status !== 'active' && s.link ? <Button variant="secondary" title="Send link" onPress={() => shareText(s.link!, 'Faithful Portion invite')} style={{ height: 36, paddingHorizontal: 12 }} /> : null}
                <Button variant="danger" title={s.status === 'active' ? 'Stop' : 'Cancel'} onPress={() => remove(s, s.status === 'active' ? 'Stop sharing' : 'Cancel invite')} style={{ height: 36, paddingHorizontal: 10 }} />
              </View>
            ))}
            <Button variant="secondary" title={kind === 'couple' ? 'Invite your spouse or partner' : 'Invite an accountability partner'} onPress={() => setInviting(kind)} style={{ marginTop: 14, height: 48, borderRadius: 24, backgroundColor: '#EDF3EF' }} />
          </Card>
        )
      })}
      {!shares && !loadError && <Empty>Loading…</Empty>}

      {inviting && (
        <InviteSheet
          kind={inviting}
          onClose={() => {
            setInviting(null)
            load()
          }}
        />
      )}
    </>
  )
}

function InviteSheet({ kind, onClose }: { kind: ShareKind; onClose: () => void }) {
  const t = useTheme()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ status: 'sent' | 'saved'; link: string } | null>(null)

  async function send() {
    const clean = email.trim().toLowerCase()
    if (!EMAIL_RE.test(clean)) return setError('Enter their email address.')
    setBusy(true)
    setError('')
    try {
      const r = await sharing.invite(clean, kind)
      setResult({ status: r.status, link: r.link })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send the invite.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open onClose={onClose} title={result ? (result.status === 'sent' ? 'Invite sent' : 'Now send them the link') : `Invite ${kind === 'couple' ? 'your spouse or partner' : 'an accountability partner'}`}>
      {result ? (
        <>
          <View style={{ alignItems: 'center' }}>
            <RowIcon icon={Check} color={t.accentInk} bg={t.accentSoft} />
          </View>
          <Txt size={15} color={t.secondary} style={{ lineHeight: 21 }}>
            {result.status === 'sent' ? `We emailed ${email.trim()}. They accept by signing in with that email.` : `We have not emailed them, so please send this link yourself. It only works for ${email.trim()}: they sign in or create an account with that email.`}
          </Txt>
          <Txt size={13} color={t.tertiary} numberOfLines={2}>{result.link}</Txt>
          <Button variant="secondary" title="Share the link" onPress={() => shareText(result.link, 'Faithful Portion invite')} />
          <Button title="Done" onPress={onClose} />
        </>
      ) : (
        <>
          <Txt size={14} color={t.secondary} style={{ lineHeight: 20 }}>{ABOUT[kind].text}</Txt>
          <Input label="Their email" value={email} onChangeText={setEmail} placeholder="name@example.com" autoFocus />
          <Txt size={12} color={t.tertiary}>As {KIND_LABEL[kind].toLowerCase()}, they can only look; nothing can be changed.</Txt>
          {error ? <Txt size={14} color={t.danger}>{error}</Txt> : null}
          <Button title="Make the invite" onPress={send} loading={busy} />
        </>
      )}
    </Sheet>
  )
}
