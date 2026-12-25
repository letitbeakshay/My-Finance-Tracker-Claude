import { Screen } from '@/components/ui'
import { BackHeader } from '@/components/kit'
import { PaymentAccountList } from '@/components/sections/PaymentAccounts'

/** Settings › Bank accounts & cards. */
export default function PaymentAccountsScreen() {
  return (
    <Screen maxWidth={560}>
      <BackHeader title="Bank accounts & cards" />
      <PaymentAccountList />
    </Screen>
  )
}
