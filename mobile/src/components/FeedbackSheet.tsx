import { useState } from 'react'
import { Pressable, TextInput, View } from 'react-native'
import { feedbackRepo } from '@shared/db/repository'
import { FEEDBACK_KINDS, FEEDBACK_NOTE, type FeedbackKind } from '@shared/lib/feedback'
import { Sheet, notify } from '@/components/kit'
import { Button, NO_OUTLINE, Txt } from '@/components/ui'
import { FONT, useTheme } from '@/theme'

/** Suggestions, problems and other notes to us, as on the web app. */
export function FeedbackSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTheme()
  const [kind, setKind] = useState<FeedbackKind>('idea')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)

  /** What was typed stays if it is closed by accident; it clears once sent. */
  function close() {
    onClose()
    setSent(false)
  }

  async function send() {
    if (!message.trim() || busy) return
    setBusy(true)
    try {
      await feedbackRepo.send(kind, message, 'phone-1')
      setMessage('')
      setSent(true)
    } catch {
      notify('Could not send', 'Check your internet and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onClose={close} title={sent ? 'Thank you' : 'Tell us'}>
      <Txt size={15} color={t.secondary}>{FEEDBACK_NOTE}</Txt>
      {sent ? (
        <Button title="Done" onPress={close} />
      ) : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {FEEDBACK_KINDS.map((k) => {
              const on = kind === k.value
              return (
                <Pressable key={k.value} onPress={() => setKind(k.value)} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ height: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center', backgroundColor: on ? t.primary : t.card }}>
                  <Txt weight="medium" size={14} color={on ? t.onPrimary : t.text}>{k.label}</Txt>
                </Pressable>
              )
            })}
          </View>
          <TextInput
            value={message}
            onChangeText={setMessage}
            multiline
            maxLength={4000}
            accessibilityLabel="Your note"
            placeholder={FEEDBACK_KINDS.find((k) => k.value === kind)?.hint}
            placeholderTextColor={t.tertiary}
            style={[{ minHeight: 150, borderRadius: 22, backgroundColor: t.card, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 16, fontFamily: FONT.regular, fontSize: 16, color: t.text, textAlignVertical: 'top' }, NO_OUTLINE]}
          />
          <Button title="Send" onPress={send} loading={busy} disabled={!message.trim()} style={{ height: 56 }} />
        </>
      )}
    </Sheet>
  )
}
