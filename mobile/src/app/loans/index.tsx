import { Redirect, useLocalSearchParams } from 'expo-router'

/** Kept so old links work: Loans is now a section of the Dashboard, as on the web. "?add=1" opens the new-loan form. */
export default function Moved() {
  const { add } = useLocalSearchParams<{ add?: string }>()
  return <Redirect href={{ pathname: '/dashboard', params: add === '1' ? { section: 'loans', add: '1' } : { section: 'loans' } }} />
}
