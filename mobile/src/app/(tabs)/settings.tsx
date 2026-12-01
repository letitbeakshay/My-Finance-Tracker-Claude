import { useState } from 'react'
import { Alert, Linking, Platform, Pressable, View } from 'react-native'
import Constants from 'expo-constants'
import { LinearGradient } from 'expo-linear-gradient'
import { ChevronRight, FileText, Mail, Shield, type LucideIcon } from 'lucide-react-native'
import { deleteMyAccount, signOut } from '@shared/lib/accounts'
import { SUPPORT_EMAIL } from '@shared/lib/config'
import { getCurrency } from '@shared/lib/currency'
import { Button, Card, PageHeader, Screen, Txt } from '@/components/ui'
import { useAuth } from '@/lib/auth'
import { useMonth } from '@/lib/month'
import { GREEN_GRADIENT, useTheme } from '@/theme'

const WEB = 'https://faithfulportion.site/app/'

export default function SettingsScreen() {
  const t = useTheme()
  const { user, name } = useAuth()
  useMonth() // keeps the currency in step with the account
  const [busy, setBusy] = useState(false)

  function confirmDelete() {
    const run = async () => {
      setBusy(true)
      try {
        await deleteMyAccount()
      } catch {
        setBusy(false)
        Alert.alert('Could not delete', 'Check your internet and try again.')
      }
    }
    const message = 'This permanently deletes your account and everything you have recorded. It cannot be undone.'
    if (Platform.OS === 'web') {
      if (window.confirm(message)) run()
      return
    }
    Alert.alert('Delete your account?', message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: run },
    ])
  }

  return (
    <Screen maxWidth={720}>
      <PageHeader title="Settings" />

      {/* Profile */}
      <View style={{ alignItems: 'center', marginBottom: 26 }}>
        <View style={{ width: 84, height: 84, borderRadius: 42, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: t.scheme === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.8)' }}>
          <LinearGradient colors={GREEN_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', inset: 0 }} />
          <Txt style={{ zIndex: 1 }} weight="medium" size={32} color="#ffffff">{(name ?? user?.email ?? '?')[0].toUpperCase()}</Txt>
        </View>
        {name && <Txt weight="medium" size={20} style={{ marginTop: 12 }}>{name}</Txt>}
        <Txt size={13} color={t.tertiary} style={{ marginTop: 2 }}>{user?.email}</Txt>
      </View>

      <Txt size={13} color={t.secondary} style={{ marginBottom: 8, marginLeft: 4 }}>Preferences</Txt>
      <Card padded={false} style={{ marginBottom: 22 }}>
        <Row icon={FileText} label="Currency" value={`${getCurrency().code} ${getCurrency().symbol.trim()}`} />
      </Card>

      <Txt size={13} color={t.secondary} style={{ marginBottom: 8, marginLeft: 4 }}>About</Txt>
      <Card padded={false} style={{ marginBottom: 22 }}>
        <Row icon={Shield} label="Privacy Policy" onPress={() => Linking.openURL(`${WEB}?page=privacy`)} />
        <Row icon={FileText} label="Terms of Use" onPress={() => Linking.openURL(`${WEB}?page=terms`)} divider />
        {SUPPORT_EMAIL ? <Row icon={Mail} label="Contact us" onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)} divider /> : null}
      </Card>

      <Button variant="secondary" title="Sign out" onPress={() => signOut()} />
      <Button variant="danger" title="Delete my account" onPress={confirmDelete} loading={busy} style={{ marginTop: 6 }} />
      <Txt size={12} color={t.tertiary} style={{ textAlign: 'center', marginTop: 14 }}>Version {Constants.expoConfig?.version ?? '1.0.0'}</Txt>
    </Screen>
  )
}

function Row({ icon: Icon, label, value, onPress, divider }: { icon: LucideIcon; label: string; value?: string; onPress?: () => void; divider?: boolean }) {
  const t = useTheme()
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'link' : undefined} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, height: 56, borderTopWidth: divider ? 1 : 0, borderColor: t.border, opacity: pressed ? 0.7 : 1 })}>
      <Icon size={18} color={t.secondary} strokeWidth={1.7} />
      <Txt size={15} style={{ flex: 1 }}>{label}</Txt>
      {value ? <Txt size={14} color={t.tertiary}>{value}</Txt> : null}
      {onPress ? <ChevronRight size={17} color={t.tertiary} /> : null}
    </Pressable>
  )
}
