import { Screen } from '@/components/ui'
import { BackHeader } from '@/components/kit'
import { SharingCards } from '@/components/sections/Sharing'

/** Sharing on its own page (also shown inside Settings, as on the web). */
export default function SharingScreen() {
  return (
    <Screen maxWidth={760}>
      <BackHeader title="Sharing" />
      <SharingCards />
    </Screen>
  )
}
