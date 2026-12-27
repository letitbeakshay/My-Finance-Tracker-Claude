import { Image, View } from 'react-native'
import { useSettings } from '@shared/hooks/useLiveData'
import { Txt } from '@/components/ui'
import { useTheme } from '@/theme'

/** Your photo in a circle, or your initial when there is none. */
export function ProfilePhoto({ name, size, textSize }: { name?: string | null; size: number; textSize: number }) {
  const t = useTheme()
  const photo = useSettings()?.photo
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: t.primary }}>
      {photo ? <Image source={{ uri: photo }} style={{ width: size, height: size }} accessibilityIgnoresInvertColors /> : <Txt weight="semibold" size={textSize} color={t.onPrimary}>{(name?.trim()[0] ?? 'Y').toUpperCase()}</Txt>}
    </View>
  )
}
