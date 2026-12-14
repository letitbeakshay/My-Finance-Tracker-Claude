import { Redirect } from 'expo-router'

/** Kept so old links work: this is now a section of the Dashboard, as on the web. */
export default function Moved() {
  return <Redirect href={{ pathname: '/dashboard', params: { section: 'transactions' } }} />
}
