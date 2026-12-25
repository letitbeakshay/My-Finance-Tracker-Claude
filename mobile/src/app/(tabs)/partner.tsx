import { View } from 'react-native'
import { format } from 'date-fns'
import { Screen, Txt } from '@/components/ui'
import { SharingCards } from '@/components/sections/Sharing'
import { useTheme } from '@/theme'

/** The Partner tab: the people you walk with and your invites. Opening a person shows their money, read-only. */
export default function PartnerScreen() {
  const t = useTheme()
  return (
    <Screen maxWidth={760}>
      <View style={{ height: 48, justifyContent: 'center', marginBottom: 24 }}>
        <Txt weight="semibold" size={20}>Partner</Txt>
        <Txt size={13} color={t.secondary}>{format(new Date(), 'MMMM yyyy')}</Txt>
      </View>
      <SharingCards />
    </Screen>
  )
}
