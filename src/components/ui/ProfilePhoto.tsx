import { useSettings } from '../../hooks/useLiveData'

/** Your photo in a circle, or your initial when there is none. */
export function ProfilePhoto({ name, size, textSize }: { name?: string; size: number; textSize: number }) {
  const photo = useSettings()?.photo
  return (
    <span className="rounded-full bg-primary text-onfill font-semibold flex items-center justify-center shrink-0 overflow-hidden" style={{ width: size, height: size, fontSize: textSize }}>
      {photo ? <img src={photo} alt="" className="w-full h-full object-cover" /> : (name?.trim()[0] ?? 'Y').toUpperCase()}
    </span>
  )
}
