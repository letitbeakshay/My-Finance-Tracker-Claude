import { useState } from 'react'
import { Screen } from '@/components/ui'
import { BackHeader } from '@/components/kit'
import { AddCategoryButton, CategoryManager } from '@/components/sections/Categories'

/** Settings › Categories: the V2 grouped list. */
export default function CategoriesScreen() {
  const [adding, setAdding] = useState(false)
  return (
    <Screen maxWidth={560}>
      <BackHeader title="Categories" right={<AddCategoryButton onPress={() => setAdding(true)} />} compact />
      <CategoryManager adding={adding} onAddClose={() => setAdding(false)} />
    </Screen>
  )
}
