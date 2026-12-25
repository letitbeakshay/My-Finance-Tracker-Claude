import { Search, SlidersHorizontal } from 'lucide-react'

interface SearchBarProps {
  value: string
  onChange: (value: string) => void
  onOpenFilters: () => void
  activeFilterCount: number
}

/** Analytics search (the AnSearch board): a white field, and a round button for the filters. */
export function SearchBar({ value, onChange, onOpenFilters, activeFilterCount }: SearchBarProps) {
  return (
    <div className="flex gap-2">
      <label className="flex-1 min-w-0 flex items-center gap-2.5 h-[50px] px-[18px] rounded-[25px] bg-[#fff] text-[#5B655F] focus-within:shadow-[inset_0_0_0_2px_#317352]">
        <Search size={18} strokeWidth={1.9} className="shrink-0" />
        <input
          type="search"
          autoFocus
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label="Category, amount, notes"
          placeholder="Category, amount, notes"
          className="flex-1 min-w-0 bg-transparent border-0 outline-none text-[16px] text-[#1F2D27] placeholder:text-[#6F7A73]"
        />
      </label>
      <button type="button" onClick={onOpenFilters} aria-label={activeFilterCount ? `Filters, ${activeFilterCount} on` : 'Filters'} className="relative w-[50px] h-[50px] rounded-full bg-[#fff] text-[#1F2D27] flex items-center justify-center shrink-0">
        <SlidersHorizontal size={19} strokeWidth={1.9} />
        {activeFilterCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#317352] text-[#fff] text-[11px] font-semibold flex items-center justify-center">{activeFilterCount}</span>
        )}
      </button>
    </div>
  )
}
