import { PillSwitch } from './WizardChrome'

export type EntryMode = 'expense' | 'income'

/** Switch the entry screen between adding an expense and adding income: a white pill, the chosen side in ink. */
export function EntryModeToggle({ value, onChange }: { value: EntryMode; onChange: (mode: EntryMode) => void }) {
  return (
    <PillSwitch
      label="What are you adding?"
      value={value}
      onChange={onChange}
      options={[
        { value: 'expense', label: 'Expense' },
        { value: 'income', label: 'Income' },
      ]}
    />
  )
}
