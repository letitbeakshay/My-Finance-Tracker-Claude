import clsx from 'clsx'
import { Moon, Sun } from 'lucide-react'
import { useAuth } from '../../lib/accounts'
import { setLook, useLook, type Look } from '../../lib/look'

const OPTIONS: { value: Look; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
]

/** Settings › App: Light or Dark, remembered on the account. */
export function LookSwitch() {
  const { user } = useAuth()
  const look = useLook()
  return (
    <div className="fp-glass rounded-[22px] pl-[18px] pr-2 min-h-[58px] flex items-center justify-between gap-3">
      <span className="text-secondary text-[15px]">Appearance</span>
      <div role="radiogroup" aria-label="Appearance" className="flex gap-0.5 p-1 rounded-full bg-[var(--f-edf3ef,#edf3ef)]">
        {OPTIONS.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={look === value}
            onClick={() => setLook(value, user?.id)}
            className={clsx('h-10 px-3.5 rounded-full flex items-center gap-1.5 text-[14px] transition-colors duration-[var(--duration-quick)]', look === value ? 'fp-action font-semibold' : 'text-secondary font-medium')}
          >
            <Icon size={16} /> {label}
          </button>
        ))}
      </div>
    </div>
  )
}
