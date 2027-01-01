import { useState } from 'react'
import { format } from 'date-fns'
import { CreditCard, LayoutGrid, MessageSquareHeart } from 'lucide-react'
import { PageHeader } from '../ui/PageHeader'
import { Input } from '@/components/ui/input'
import { AccountCard, DeleteAccountButton, ProfileHeader, RowCard, SectionLabel, SettingsRow } from './AccountCard'
import { CategoriesPage } from './CategoriesPage'
import { PaymentAccountManager } from './PaymentAccountManager'
import { FEEDBACK_ROW } from '../../lib/feedback'
import { LookSwitch } from './LookSwitch'
import { PrivacyCard } from './PrivacyCard'
import { SharingCard } from './SharingCard'
import { TourCard } from '../tour/TourCard'
import { InstallGuide } from '../onboarding/InstallGuide'
import { Button } from '../ui/button'
import { CurrencySelect } from '../ui/CurrencySelect'
import { getCurrency, setCurrency } from '../../lib/currency'
import { BottomSheet } from '../ui/BottomSheet'
import { dataRepo, settingsRepo } from '../../db/repository'
import { ensureSeeded, resetSeeding } from '../../db/seed'
import { downloadFile } from '../../lib/download'
import { APP_NAME } from '../../lib/config'
import { useAllCategories, useAllPaymentAccounts } from '../../hooks/useLiveData'
import { buildTree } from '../../lib/categoryTree'

interface SettingsScreenProps {
  onBack: () => void
  onSignedOut: () => void
  onFeedback: () => void
  /** Open someone's shared money, read-only. */
  onViewShared: (person: { id: string; name: string }) => void
}

/** Which page is showing: Settings itself, Categories, or Bank accounts & cards (transitions.dev page slide). */
type Page = 1 | 2 | 3

const PILL = 'h-[50px] rounded-[25px] bg-card text-[15px] font-semibold flex items-center justify-center px-4 transition-transform duration-[var(--duration-quick)] ease-smooth-out active:scale-[0.98]'

export function SettingsScreen({ onBack, onSignedOut, onFeedback, onViewShared }: SettingsScreenProps) {
  const [page, setPage] = useState<Page>(1)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [typed, setTyped] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const categories = useAllCategories()
  const accounts = useAllPaymentAccounts()
  const groups = buildTree((categories ?? []).filter((c) => !c.archived)).length
  const accountCount = (accounts ?? []).filter((a) => !a.archived).length

  async function handleExportCSV() {
    const csv = await dataRepo.exportCSV()
    downloadFile(csv, `expenses-${format(new Date(), 'yyyy-MM-dd')}.csv`, 'text/csv')
  }

  async function handleExportJSON() {
    const json = await dataRepo.exportJSON()
    downloadFile(json, `expenses-${format(new Date(), 'yyyy-MM-dd')}.json`, 'application/json')
  }

  async function handleDeleteAll() {
    setDeleteError('')
    try {
      // A backup file is saved first, so this can always be undone.
      const json = await dataRepo.exportJSON()
      downloadFile(json, `backup-before-delete-${format(new Date(), 'yyyy-MM-dd-HHmm')}.json`, 'application/json')
      await dataRepo.deleteAll()
      // Starting fresh: the starting categories come back, as for a brand-new account.
      resetSeeding()
      ensureSeeded().catch(() => undefined)
      setConfirmDelete(false)
      setTyped('')
      onBack()
    } catch {
      setDeleteError('Something went wrong, so nothing more was deleted. Your backup file was still saved.')
    }
  }

  function go(next: Page) {
    setPage(next)
    // Each page starts at its top.
    requestAnimationFrame(() => document.querySelector(`[data-settings-page="${next}"]`)?.scrollTo({ top: 0 }))
  }

  return (
    <div className="t-page-slide h-full" data-page={page}>
      <section className="t-page overflow-y-auto" data-page-id="1" data-settings-page="1" aria-hidden={page !== 1} inert={page !== 1}>
        <div className="px-5 pt-3 pb-32 md:pb-12 w-full max-w-[560px] lg:max-w-[1080px] 2xl:max-w-[1240px] mx-auto">
          <PageHeader tab title="Settings" onBack={onBack} className="mb-5" />

          <ProfileHeader />

          <div className="lg:grid lg:grid-cols-2 lg:gap-x-6 lg:items-start [&>*]:min-w-0">
          <div>
          <div className="mb-6">
            <SectionLabel>Help</SectionLabel>
            <RowCard>
              <SettingsRow icon={MessageSquareHeart} label={FEEDBACK_ROW} onClick={onFeedback} />
              <TourCard />
            </RowCard>
          </div>

          <AccountCard onSignedOut={onSignedOut} />

          <PrivacyCard />

          <SharingCard onView={onViewShared} />

          </div>
          <div>
          <div className="mb-6">
            <SectionLabel>Your lists</SectionLabel>
            <RowCard>
              <SettingsRow icon={LayoutGrid} label="Categories" value={categories ? `${groups} group${groups === 1 ? '' : 's'}` : undefined} onClick={() => go(2)} />
              <SettingsRow icon={CreditCard} label="Bank accounts & cards" value={accounts ? accountCount : undefined} onClick={() => go(3)} />
            </RowCard>
          </div>

          <div className="mb-6 flex flex-col gap-3">
            <SectionLabel>App</SectionLabel>
            <div className="fp-glass rounded-[22px] pl-[18px] pr-2 min-h-[58px] flex items-center justify-between gap-3 -mt-2.5">
              <span className="text-secondary text-[15px]">Currency</span>
              <CurrencySelect
                short
                value={getCurrency().code}
                className="h-11 w-auto border-0 bg-transparent shadow-none px-3 gap-2 text-white text-[15px] font-[550] focus-visible:ring-0"
                onChange={async (code) => {
                  await settingsRepo.setCurrency(code)
                  setCurrency(code)
                  // Every amount on every screen changes, so start the app fresh in the new currency.
                  window.location.reload()
                }}
              />
            </div>
            <LookSwitch />
          </div>

          <div className="fp-glass rounded-[22px] p-[18px] mb-7">
            <h2 className="text-white text-[19px] font-semibold tracking-[-0.015em] mb-4">Install the app</h2>
            <InstallGuide plain />
          </div>

          <div className="mb-7">
            <SectionLabel>Data</SectionLabel>
            <div className="flex flex-col gap-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <button type="button" onClick={handleExportCSV} className={`${PILL} text-white`}>Export CSV</button>
                <button type="button" onClick={handleExportJSON} className={`${PILL} text-white`}>Export JSON</button>
              </div>
              <button type="button" onClick={() => setConfirmDelete(true)} className={`${PILL} text-danger`}>Delete all data</button>
              <DeleteAccountButton onSignedOut={onSignedOut} className={`${PILL} text-danger`} />
            </div>
          </div>
          </div>
          </div>

          <p className="text-secondary text-[13px] text-center">{APP_NAME} v1.0</p>
        </div>
      </section>

      <section className="t-page overflow-y-auto" data-page-id="2" data-settings-page="2" aria-hidden={page !== 2} inert={page !== 2}>
        <CategoriesPage onBack={() => go(1)} hidden={page !== 2} />
      </section>

      <section className="t-page overflow-y-auto" data-page-id="3" data-settings-page="3" aria-hidden={page !== 3} inert={page !== 3}>
        <PaymentAccountManager onBack={() => go(1)} hidden={page !== 3} />
      </section>

      <BottomSheet
        open={confirmDelete}
        label="Delete all data"
        onClose={() => {
          setConfirmDelete(false)
          setTyped('')
          setDeleteError('')
        }}
      >
        <h2 className="text-white text-[22px] font-semibold tracking-[-0.015em] mb-2">Delete all data?</h2>
        <p className="text-secondary text-[14px] mb-4">
          This deletes every expense, income, loan, budget, category and account. A backup file is
          downloaded first. To continue, type <span className="text-white font-semibold">DELETE</span>.
        </p>
        <Input
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder="Type DELETE"
          autoCapitalize="characters"
          className="w-full h-14 bg-card border border-border rounded-2xl px-4 text-white text-[16px] placeholder:text-tertiary mb-4"
        />
        {deleteError && <p className="text-danger text-[14px] mb-3">{deleteError}</p>}
        <div className="flex gap-3">
          <Button
            variant="secondary"
            onClick={() => {
              setConfirmDelete(false)
              setTyped('')
              setDeleteError('')
            }}
          >
            Cancel
          </Button>
          <Button onClick={handleDeleteAll} disabled={typed.trim() !== 'DELETE'} className="bg-danger-fill! text-onfill!">
            Delete Everything
          </Button>
        </div>
      </BottomSheet>
    </div>
  )
}
