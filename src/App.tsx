import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { panelReveal, tabSwap } from './lib/motion'
import { AppNav, type MenuSection, type Tab } from './components/layout/AppNav'
import { HomeScreen } from './components/home/HomeScreen'
import { InsightsScreen } from './components/insights/InsightsScreen'
import { AddExpenseScreen } from './components/add/AddExpenseScreen'
import { FeedbackSheet } from './components/settings/FeedbackSheet'
import { SettingsScreen } from './components/settings/SettingsScreen'
import { AuthScreen, EmailLinkScreen, RecoveryScreen } from './components/auth/AuthScreen'
import { LegalPage, legalPageFromUrl } from './components/auth/LegalPage'
import { Onboarding } from './components/onboarding/Onboarding'
import { Tour } from './components/tour/Tour'
import { StewardshipScreen } from './components/stewardship/StewardshipScreen'
import { BudgetsScreen } from './components/budget/BudgetsScreen'
import { SharedViewScreen } from './components/sharing/SharedViewScreen'
import { InviteAccept } from './components/sharing/InviteAccept'
import { takeInviteToken, waitingInvite } from './lib/sharing'
import type { AddExpensePreset } from './components/add/AddExpenseScreen'
import { AllDataScreen } from './components/data/AllDataScreen'
import { SplitsScreen } from './components/splits/SplitsScreen'
import { SplitPublicPage } from './components/splits/SplitPublic'
import { splitLinkFromUrl } from './lib/splits'
import { onOpenSplits, type SplitTarget } from './lib/splitNav'
import { PartnerScreen } from './components/sharing/PartnerScreen'
import type { Section } from './components/data/SectionNav'
import type { AnalyticsSection } from './components/insights/InsightsScreen'

type View = 'enter' | 'data'
import { ensureSeededFor, resetSeeding, seededBefore } from './db/seed'
import { VaultGate } from './components/auth/VaultGate'
import { closeVault } from './lib/vault'
import { categoryRepo } from './db/repository'
import { DEMO, emailLinkFromUrl, useAuth } from './lib/accounts'
import { useAccountLook } from './lib/look'
import { useSettings } from './hooks/useLiveData'
import { keepSessionFresh, writeSession } from './lib/session'
import { showingHome } from './lib/appUpdate'
import { useBack } from './lib/backStack'

type Route = Tab | 'add' | 'stewardship' | 'budgets' | 'shared' | 'splits'

/** Coming back after this long, from Home or Analytics, starts again on Home. The other pages are left alone. */
const AWAY_MS = 20_000

/** Signed-in app: the screens below. Everything here can assume a person is signed in. */
function SignedInApp({ name, welcomed, invite, setInvite }: { name?: string; /** The welcome steps and tour are out of the way. */ welcomed: boolean; /** A partner's invite to answer. */ invite: string | null; setInvite: (token: string | null) => void }) {
  const startOnAdd = new URLSearchParams(location.search).has('action')
  const [route, setRoute] = useState<Route>(startOnAdd ? 'add' : new URLSearchParams(location.search).get('view') === 'data' ? 'insights' : 'home')
  const [entryMode, setEntryMode] = useState<'expense' | 'income'>(() => (new URLSearchParams(location.search).get('action') === 'income' ? 'income' : 'expense'))
  const [launchKey, setLaunchKey] = useState(0)
  // The old Dashboard is now Analytics' sections; this stays 'enter'.
  const [view, setView] = useState<View>('enter')
  const [dataKey] = useState(0)
  const [telling, setTelling] = useState(false)
  const [addPreset, setAddPreset] = useState<AddExpensePreset | null>(null)
  // Someone else's money, read-only (a couple partner or someone you are accountability partner for).
  const [shared, setShared] = useState<{ id: string; name: string } | null>(null)
  const [sharedFrom, setSharedFrom] = useState<Tab>('partner')
  // Splits with friends: opened from Home, or from an expense ("Split it").
  const [splitTarget, setSplitTarget] = useState<SplitTarget>({})
  const [splitFrom, setSplitFrom] = useState<Route>('home')
  const routeNow = useRef(route)
  useEffect(() => {
    routeNow.current = route
  })
  useEffect(
    () =>
      onOpenSplits((target) => {
        if (routeNow.current !== 'splits') setSplitFrom(routeNow.current)
        setSplitTarget(target)
        setView('enter')
        setRoute('splits')
      }),
    [],
  )

  useEffect(() => {
    // The home-screen shortcuts open the app with ?action=...; tidy the address once it has been read.
    if (new URLSearchParams(location.search).has('action')) {
      const url = new URL(location.href)
      url.searchParams.delete('action')
      history.replaceState(null, '', url.pathname + url.search)
    }
  }, [])

  useEffect(() => {
    // Drives the wider desktop layout for the Dashboard (see index.css).
    document.documentElement.dataset.view = view
    writeSession({ view })
  }, [view])

  useEffect(() => {
    let hiddenAt = 0
    function onVisibility() {
      if (document.hidden) {
        hiddenAt = Date.now()
        keepSessionFresh()
        return
      }
      if (!hiddenAt || Date.now() - hiddenAt < AWAY_MS) return
      hiddenAt = 0
      if (view !== 'enter' || route !== 'insights') return
      setRoute('home')
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [view, route])

  /** Jump to the Add screen set up for giving, pre-filled with what is left to give. */
  async function handleGive(amount: number) {
    const categoryId = await categoryRepo.findIdByName('Tithe').catch(() => undefined)
    setAddPreset({
      type: 'giving',
      categoryId,
      amount: amount > 0 ? String(Math.round(amount)) : undefined,
    })
    setView('enter')
    setRoute('add')
  }

  function openAdd(mode: 'expense' | 'income' = 'expense') {
    setAddPreset(null)
    setEntryMode(mode)
    setLaunchKey((k) => k + 1)
    setView('enter')
    setRoute('add')
  }

  function openTab(tab: Tab) {
    setView('enter')
    // Tapping the tab you are on goes to its top; another tab opens at its top.
    window.scrollTo({ top: 0, behavior: tab === route ? 'smooth' : 'auto' })
    // Analytics in the menu opens its charts; Budgets, Savings and Loans have their own places.
    if (tab === 'insights') setAnalytics('charts')
    setRoute(tab)
  }

  /** Opens one part of Analytics (budgets, transactions, loans, accounts…) under its header and tabs. */
  const [analytics, setAnalytics] = useState<AnalyticsSection>('charts')
  function openSection(section: Section) {
    window.scrollTo({ top: 0 })
    setAnalytics(section === 'overview' ? 'charts' : section)
    setView('enter')
    setRoute('insights')
  }

  // A page opened over a tab (a split, someone's shared money): the sidebar still shows where it came from.
  const openedFrom = route === 'shared' ? sharedFrom : route === 'splits' ? splitFrom : null
  const isTab = route === 'home' || route === 'partner' || route === 'insights' || route === 'settings'
  const navActive: Tab | null = view === 'data' ? 'home' : isTab ? route : openedFrom === 'partner' || openedFrom === 'insights' || openedFrom === 'settings' ? openedFrom : route === 'add' ? null : 'home'
  const menuSection: MenuSection | null = navActive === 'insights' && (analytics === 'budgets' || analytics === 'savings' || analytics === 'loans') ? analytics : null
  const showNav = view === 'data' || isTab
  // Full-screen pages start at the very top (their colour runs up under the status bar); the content keeps clear of it.
  // Back on the phone: from any page to where it was opened from, and from the other tabs to Home.
  // Home is the only place where a waiting update may reload the app, once it is put away.
  const resting = route === 'home' && view === 'enter' && welcomed && !invite
  useEffect(() => {
    showingHome(resting)
    return () => showingHome(false)
  }, [resting])

  useBack(route !== 'home', () => {
    setAddPreset(null)
    setRoute(route === 'shared' ? sharedFrom : route === 'splits' ? splitFrom : 'home')
  })

  const overlay = 'fp-fit flex-1 overflow-y-auto overscroll-contain fixed inset-x-0 md:left-[232px] bottom-0 top-0 pt-[var(--topbar-h)] fp-page z-50'
  const tabPage = 'flex-1 overflow-y-auto pb-32 md:pb-12'
  // Phones: one column. Computers (from 64em): wide enough for the two columns the pages lay out themselves in.
  const column = 'w-full max-w-[560px] lg:max-w-[1080px] 2xl:max-w-[1240px] mx-auto'

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="shrink-0" style={{ height: 'var(--topbar-h)' }} />

      {view === 'data' && (
        <AllDataScreen key={dataKey} name={name} onAddExpense={() => openAdd('expense')} />
      )}

      {view === 'enter' && (
      <AnimatePresence mode="wait">
        {route === 'home' && (
          <motion.div key="home" variants={tabSwap} initial="initial" animate="animate" exit="exit" className={tabPage}>
            <HomeScreen
              name={name}
              onOpenBudgets={() => openSection('budgets')}
              onOpenStewardship={() => openSection('stewardship')}
              onOpenSection={openSection}
              onOpenSettings={() => setRoute('settings')}
              onFeedback={() => setTelling(true)}
              onAnswerInvite={setInvite}
              onOpenPartner={() => openTab('partner')}
              onAddExpense={() => openAdd('expense')}
              onAddIncome={() => openAdd('income')}
            />
          </motion.div>
        )}
        {route === 'partner' && (
          <motion.div key="partner" variants={tabSwap} initial="initial" animate="animate" exit="exit" className={tabPage}>
            <div className={column}>
              <PartnerScreen
                onView={(person) => {
                  setShared(person)
                  setSharedFrom('partner')
                  setRoute('shared')
                }}
              />
            </div>
          </motion.div>
        )}
        {route === 'insights' && (
          <motion.div key="insights" variants={tabSwap} initial="initial" animate="animate" exit="exit" className={tabPage}>
            <div className={column}>
              <InsightsScreen
                name={name}
                section={analytics}
                onSection={setAnalytics}
              />
            </div>
          </motion.div>
        )}
        {route === 'settings' && (
          <motion.div key="settings" variants={tabSwap} initial="initial" animate="animate" exit="exit" className="fp-fit-flow relative min-h-0" style={{ height: 'calc(var(--app-h) - var(--topbar-h))' }}>
            {/* Settings scrolls inside each of its pages, so it can slide between Settings, Categories and accounts. */}
            <div className="h-full">
              <SettingsScreen
                onBack={() => setRoute('home')}
                onSignedOut={() => setRoute('home')}
                onFeedback={() => setTelling(true)}
                onViewShared={(person) => {
                  setShared(person)
                  setSharedFrom('settings')
                  setRoute('shared')
                }}
              />
            </div>
          </motion.div>
        )}
        {route === 'add' && (
          <motion.div key="add" variants={panelReveal} initial="initial" animate="animate" exit="exit" className={overlay}>
            <AddExpenseScreen
              key={launchKey}
              preset={addPreset ?? undefined}
              initialMode={entryMode}
              onGive={handleGive}
              onDone={() => {
                setAddPreset(null)
                setRoute('home')
              }}
              onCancel={() => {
                setAddPreset(null)
                setRoute('home')
              }}
            />
          </motion.div>
        )}
        {route === 'stewardship' && (
          <motion.div key="stewardship" variants={panelReveal} initial="initial" animate="animate" exit="exit" className={overlay}>
            <StewardshipScreen onBack={() => setRoute('home')} onGive={handleGive} />
          </motion.div>
        )}
        {route === 'shared' && shared && (
          <motion.div key="shared" variants={panelReveal} initial="initial" animate="animate" exit="exit" className={overlay}>
            <SharedViewScreen person={shared} onBack={() => setRoute(sharedFrom)} />
          </motion.div>
        )}
        {route === 'splits' && (
          <motion.div key="splits" variants={panelReveal} initial="initial" animate="animate" exit="exit" className={overlay}>
            <SplitsScreen key={splitTarget.expenseId ?? splitTarget.splitId ?? 'home'} name={name} startExpenseId={splitTarget.expenseId} startSplitId={splitTarget.splitId} onBack={() => { setSplitTarget({}); setRoute(splitFrom) }} />
          </motion.div>
        )}
        {route === 'budgets' && (
          <motion.div key="budgets" variants={panelReveal} initial="initial" animate="animate" exit="exit" className={overlay}>
            <BudgetsScreen onBack={() => setRoute('home')} />
          </motion.div>
        )}
      </AnimatePresence>
      )}

      {/* Comes before everything else, also before a new person's welcome steps (they wait for it). */}
      {invite && (
        <InviteAccept
          key={invite}
          token={invite}
          isNew={!welcomed}
          onDone={(opened) => {
            setInvite(null)
            if (opened && welcomed) {
              setView('enter')
              setShared(opened)
              setSharedFrom('partner')
              setRoute('shared')
            }
          }}
        />
      )}

      <FeedbackSheet open={telling} onClose={() => setTelling(false)} />
      <AppNav active={navActive} section={menuSection} onSection={openSection} bar={showNav} adding={view === 'enter' && route === 'add'} onChange={openTab} onAdd={() => openAdd('expense')} onFeedback={() => setTelling(true)} />
    </div>
  )
}

/**
 * After sign-in: make sure the account is set up (starting categories on a brand-new one), then show the app,
 * with the welcome steps on top until a new person has finished them.
 */
function Authed({ userId, name }: { userId: string; name?: string }) {
  // An account already set up on this device opens at once; the check still runs in the background.
  const [ready, setReady] = useState(() => DEMO || seededBefore(userId))
  const [failed, setFailed] = useState(false)
  const [welcomed, setWelcomed] = useState(DEMO)
  // An invite from a link (opened now, or before signing in), or else one that is waiting for this person's email.
  const [invite, setInvite] = useState<string | null>(() => (DEMO ? null : takeInviteToken()))
  const [looked, setLooked] = useState(() => DEMO || !!invite || new URLSearchParams(location.search).has('action'))
  useEffect(() => {
    if (looked) return
    let live = true
    const done = (token?: string | null) => {
      if (!live) return
      live = false
      if (token) setInvite(token)
      setLooked(true)
    }
    waitingInvite().then(done, () => done())
    // A slow connection must not hold up the welcome steps; the invite is still under the bell and Partner.
    const timer = setTimeout(done, 5000)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [looked])

  useEffect(() => {
    if (DEMO) return
    let live = true
    ensureSeededFor(userId)
      .catch((err) => {
        console.error('Could not set up the account', err)
        if (live) setFailed(true)
      })
      .finally(() => live && setReady(true))
    return () => {
      live = false
    }
  }, [userId])

  if (!ready) {
    return (
      <div className="fixed inset-0 fp-page flex flex-col items-center justify-center gap-3 text-secondary text-[15px]" aria-busy="true">
        <Loader2 size={26} className="animate-spin" />
        Setting up your account…
      </div>
    )
  }
  return (
    <>
      <SignedInApp key={userId} name={name} welcomed={welcomed} invite={invite} setInvite={setInvite} />
      <Welcome name={name} onClear={setWelcomed} hold={!looked || !!invite} />
      {failed && (
        <p role="alert" className="fixed bottom-24 inset-x-4 z-[95] max-w-[520px] mx-auto rounded-2xl bg-card border border-border px-4 py-3 text-danger text-[14px] text-center">
          We could not finish setting up your account. Please check your connection and reload.
        </p>
      )}
    </>
  )
}

/** The welcome steps, shown once to a new person (settings have no onboarded date yet). */
function Welcome({ name, onClear, hold }: { name?: string; onClear: (clear: boolean) => void; /** A partner's invite is answered first. */ hold: boolean }) {
  const settings = useSettings()
  const [done, setDone] = useState(false)
  const [tour, setTour] = useState(false)
  // Once the steps have been on screen, only finishing them counts: the saved date can arrive just before the tour opens.
  const [shown, setShown] = useState(false)
  if (!DEMO && settings && !settings.onboardedAt && !shown) setShown(true)
  const clear = DEMO || (!!settings && !tour && (done || (!shown && !!settings.onboardedAt)))
  useEffect(() => onClear(clear), [clear, onClear])
  if (tour) return <Tour onClose={() => setTour(false)} />
  if (DEMO || !settings || settings.onboardedAt || done) return null
  // An empty page behind the invite, instead of a Home they have not been shown yet.
  if (hold) return <div className="fixed inset-0 fp-page z-[45]" aria-hidden />
  // A brand-new person gets the short tour right after the welcome steps.
  return <Onboarding name={name} onDone={() => { setDone(true); setTour(true) }} />
}

/** Decides what to show: the policy pages, sign-in, a new password, or the app itself. */
function App() {
  const legal = legalPageFromUrl()
  const [splitLink] = useState(splitLinkFromUrl)
  const [joinCode] = useState(() => (DEMO ? '' : (new URLSearchParams(location.search).get('join') ?? '').slice(0, 40)))
  const [inviteToken] = useState(() => (DEMO ? null : takeInviteToken()))
  const { loading, user, recovering, clearRecovery } = useAuth()
  useAccountLook(user)
  const [emailLink, setEmailLink] = useState(() => (DEMO ? null : emailLinkFromUrl()))
  const userId = user?.id

  // Someone new on a shared device must be set up from scratch, not see the last person's cached setup.
  useEffect(() => {
    if (userId) return
    resetSeeding()
    closeVault()
  }, [userId])

  if (legal) return <LegalPage kind={legal} />
  // A friend opening a split link: no sign-in needed to see it.
  if (splitLink) return <SplitPublicPage token={splitLink.token} person={splitLink.person} splitKey={splitLink.key} />
  if (loading) return <div className="fixed inset-0 fp-page" aria-busy="true" />
  if (emailLink) return <EmailLinkScreen link={emailLink} onDone={() => setEmailLink(null)} />
  if (!user) return <AuthScreen inviteToken={inviteToken} joinCode={joinCode} />
  if (recovering) return <RecoveryScreen onDone={clearRecovery} />

  const name = typeof user.user_metadata?.name === 'string' ? user.user_metadata.name : undefined
  return (
    <VaultGate key={user.id} userId={user.id}>
      <Authed userId={user.id} name={name} />
    </VaultGate>
  )
}

export default App
