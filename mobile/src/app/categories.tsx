import { Screen } from '@/components/ui'
import { BackHeader } from '@/components/kit'
import { CategoryManager } from '@/components/sections/Categories'

/** Categories on their own page (also shown inside Settings, as on the web). */
export default function CategoriesScreen() {
  return (
    <Screen maxWidth={760}>
      <BackHeader title="Categories" />
      <CategoryManager />
    </Screen>
  )
}
