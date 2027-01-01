import { Pressable, View } from 'react-native'
import { router } from 'expo-router'
import { Check, HeartHandshake, Mail, MessageSquare, Send, Users, X } from 'lucide-react-native'
import { noticeText, noticeTime, type Notice } from '@shared/lib/notices'
import { Txt } from '@/components/ui'
import { Sheet } from '@/components/kit'
import { askInvite } from '@/components/InvitePrompt'
import { useTheme } from '@/theme'

const ICON = { sent: Send, invited: Mail, accepted: Check, you_accepted: Check, declined: X, shared_back: HeartHandshake, stopped: Users, news: MessageSquare } as const

/** The bell on Home: invites, sharing news and answers to feedback. A waiting invite can be answered from here. */
export function NoticesSheet({ open, notices, onClose }: { open: boolean; notices: Notice[]; onClose: () => void }) {
  const t = useTheme()
  return (
    <Sheet open={open} onClose={onClose} title="Notifications">
      {notices.length === 0 ? (
        <Txt size={15} color={t.secondary}>You are all caught up. News about your partner, and answers to your feedback, will show here.</Txt>
      ) : (
        <View style={{ borderRadius: 22, backgroundColor: t.card, paddingHorizontal: 18, paddingVertical: 4 }}>
          {notices.map((n) => {
            const Icon = ICON[n.kind]
            const { title, text } = noticeText(n)
            const quiet = n.kind === 'declined' || n.kind === 'stopped'
            return (
              <Pressable
                key={n.id}
                accessibilityRole="button"
                onPress={() => {
                  onClose()
                  const token = n.token
                  // One pop-up has to be gone before the next can open on a phone.
                  if (token) setTimeout(() => askInvite(token), 400)
                  else if (n.share_kind) router.navigate('/partner')
                }}
                style={({ pressed }) => ({ flexDirection: 'row', gap: 14, paddingVertical: 14, opacity: pressed ? 0.6 : 1 })}
              >
                <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: quiet ? t.surface : t.accentSoft }}>
                  <Icon size={18} color={quiet ? t.secondary : t.accentInk} strokeWidth={1.8} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt weight="semibold" size={15}>{title}</Txt>
                  <Txt size={14} color={t.secondary} style={{ marginTop: 2, lineHeight: 19 }}>{text}</Txt>
                  {n.token ? (
                    <View style={{ alignSelf: 'flex-start', height: 36, paddingHorizontal: 16, borderRadius: 18, marginTop: 10, justifyContent: 'center', backgroundColor: t.primary }}>
                      <Txt weight="semibold" size={14} color={t.onPrimary}>See the invite</Txt>
                    </View>
                  ) : null}
                </View>
                <View style={{ alignItems: 'flex-end', gap: 8 }}>
                  <Txt size={13} color={t.tertiary}>{noticeTime(n)}</Txt>
                  {!n.seen && <View accessibilityLabel="New" style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.danger }} />}
                </View>
              </Pressable>
            )
          })}
        </View>
      )}
    </Sheet>
  )
}
