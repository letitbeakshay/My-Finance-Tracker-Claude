import { useEffect, useState } from 'react'
import { Linking, Pressable, Switch, View } from 'react-native'
import { Check, HeartHandshake, Users } from 'lucide-react-native'
import { inviteMeaning, putOffInvite, sharing, waitingInvite, type InviteInfo } from '@shared/lib/sharing'
import { fill } from '@shared/lib/tones'
import { Button, Txt } from '@/components/ui'
import { Sheet } from '@/components/kit'
import { useTheme } from '@/theme'

const WEB = 'https://faithfulportion.site/app/'

let ask: ((token: string) => void) | null = null
/** Opens the invite pop-up (from the bell or the Partner page). */
export const askInvite = (token: string) => ask?.(token)

/** Mounted once for a signed-in person: a waiting partner's invite is the first thing they see when the app opens. */
export function InvitePrompt() {
  const [token, setToken] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    ask = setToken
    waitingInvite().then(
      (found) => live && found && setToken((now) => now ?? found),
      () => undefined,
    )
    return () => {
      live = false
      ask = null
    }
  }, [])
  return token ? <InviteSheet key={token} token={token} onDone={() => setToken(null)} /> : null
}

/** Who it is from, what sharing means, and the terms to agree to before Accept works. */
function InviteSheet({ token, onDone }: { token: string; onDone: () => void }) {
  const t = useTheme()
  const [info, setInfo] = useState<InviteInfo | null | undefined>(undefined)
  const [agree, setAgree] = useState(false)
  const [mineToo, setMineToo] = useState(false)
  const [declining, setDeclining] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    sharing.inviteInfo(token).then(setInfo, () => setInfo(null))
  }, [token])

  function later() {
    putOffInvite(token)
    onDone()
  }

  async function run(what: () => Promise<void>, failed: string) {
    setBusy(true)
    setError('')
    try {
      await what()
      onDone()
    } catch (e) {
      setError(e instanceof Error ? e.message : failed)
      setBusy(false)
    }
  }

  if (info === undefined) return null
  if (!info || !info.for_me || info.status === 'active') {
    return (
      <Sheet open onClose={later} title={info?.status === 'active' ? 'Already accepted' : 'This invite has expired'}>
        <Txt size={15} color={t.secondary}>{info?.status === 'active' ? 'You will find them under Partner.' : 'It may have been cancelled. Ask for a new invite.'}</Txt>
        <Button title="OK" onPress={later} />
      </Sheet>
    )
  }
  const Icon = info.kind === 'couple' ? Users : HeartHandshake

  if (declining) {
    return (
      <Sheet open onClose={later} title="Decline this invite?">
        <Txt size={15} color={t.secondary} style={{ lineHeight: 21 }}>{info.from.name} will be told. Nothing is shared, and they can invite you again later.</Txt>
        {error ? <Txt size={14} color={t.danger} accessibilityRole="alert">{error}</Txt> : null}
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Button variant="secondary" title="Back" onPress={() => setDeclining(false)} style={{ flex: 1 }} />
          <Button variant="danger" title="Decline" loading={busy} textColor="#FFFFFF" onPress={() => void run(() => sharing.decline(token), 'Could not decline the invite.')} style={{ flex: 1, backgroundColor: '#B9432F' }} />
        </View>
      </Sheet>
    )
  }

  return (
    <Sheet open onClose={later} title={`${info.from.name} invited you ${info.kind === 'couple' ? 'to share as a couple' : 'to be their accountability partner'}`}>
      <View style={{ width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: t.accentSoft }}>
        <Icon size={26} color={t.accentInk} strokeWidth={1.7} />
      </View>
      <Txt size={15} color={t.secondary} style={{ lineHeight: 21 }}>{inviteMeaning(info)}</Txt>
      {info.kind === 'accountability' && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, borderRadius: 18, backgroundColor: t.card, paddingHorizontal: 16, paddingVertical: 14 }}>
          <View style={{ flex: 1 }}>
            <Txt weight="semibold" size={15}>Let {info.from.name} see mine too</Txt>
            <Txt size={13} color={t.secondary} style={{ marginTop: 2, lineHeight: 18 }}>Read-only. They do not see yours unless you turn this on, and you can stop any time under Partner.</Txt>
          </View>
          <Switch value={mineToo} onValueChange={setMineToo} trackColor={{ true: t.primary, false: fill('#C9D3CD') }} thumbColor="#FFFFFF" accessibilityLabel={`Let ${info.from.name} see my money too`} />
        </View>
      )}
      <View style={{ flexDirection: 'row', gap: 14, borderRadius: 18, backgroundColor: t.card, paddingHorizontal: 16, paddingVertical: 14 }}>
        <Pressable onPress={() => setAgree((v) => !v)} accessibilityRole="checkbox" accessibilityLabel="I agree to the Terms of Use and Privacy Policy" accessibilityState={{ checked: agree }} aria-checked={agree} hitSlop={12} style={{ width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: agree ? t.primary : 'transparent', borderWidth: agree ? 0 : 1.5, borderColor: fill('#5B655F') }}>
          {agree && <Check size={17} color={t.onPrimary} strokeWidth={3} />}
        </Pressable>
        <Txt size={14} style={{ flex: 1, lineHeight: 20, paddingTop: 2 }} onPress={() => setAgree((v) => !v)}>
          I agree to the <Txt size={14} color={t.accentInk} style={{ textDecorationLine: 'underline' }} accessibilityRole="link" onPress={() => Linking.openURL(`${WEB}?page=terms`)}>Terms of Use</Txt> and <Txt size={14} color={t.accentInk} style={{ textDecorationLine: 'underline' }} accessibilityRole="link" onPress={() => Linking.openURL(`${WEB}?page=privacy`)}>Privacy Policy</Txt>, and will keep what I see private.
        </Txt>
      </View>
      {error ? <Txt size={14} color={t.danger} accessibilityRole="alert">{error}</Txt> : null}
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Button variant="secondary" title="Not now" onPress={later} style={{ flex: 1 }} />
        <Button
          title="Accept"
          disabled={!agree}
          loading={busy}
          onPress={() =>
            void run(async () => {
              await sharing.accept(token)
              if (mineToo && info.kind === 'accountability') await sharing.shareBack(info.from.id)
            }, 'Could not accept the invite.')
          }
          style={{ flex: 1 }}
        />
      </View>
      <Pressable onPress={() => setDeclining(true)} accessibilityRole="button" style={{ height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Txt weight="medium" size={14} color={t.secondary}>Decline this invite</Txt>
      </Pressable>
    </Sheet>
  )
}
