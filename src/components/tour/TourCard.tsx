import { useState } from 'react'
import { Compass } from 'lucide-react'
import { SettingsRow } from '../settings/AccountCard'
import { Tour } from './Tour'

/** Settings: replay the quick tour. */
export function TourCard() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <SettingsRow icon={Compass} label="Take the one-minute tour" onClick={() => setOpen(true)} />
      {open && <Tour onClose={() => setOpen(false)} />}
    </>
  )
}
