import { format } from 'date-fns'
import { SharingCard } from '../settings/SharingCard'

interface Props {
  onView: (person: { id: string; name: string }) => void
}

/**
 * The Partner tab: the people you walk with (a spouse, or someone you are accountability partner for),
 * and invites. Opening a person shows their money, read-only.
 */
export function PartnerScreen({ onView }: Props) {
  return (
    <div className="px-5 pt-3">
      <div className="h-12 flex flex-col justify-center mb-6">
        <h1 className="text-white text-[20px] lg:text-[24px] font-semibold leading-tight">Partner</h1>
        <p className="text-secondary text-[13px]">{format(new Date(), 'MMMM yyyy')}</p>
      </div>
      <SharingCard wide onView={onView} />
    </div>
  )
}
