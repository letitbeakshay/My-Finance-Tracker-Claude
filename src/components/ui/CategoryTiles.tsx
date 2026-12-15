import { ArrowRight } from 'lucide-react'
import { CategoryIcon } from './CategoryIcon'
import { Money } from './Money'
import type { Category } from '../../types'

export interface TileData {
  category: Category
  amount: number
}

/** Spending by category as soft two-column tiles, like the reference: name and icon on top, amount below. */
export function CategoryTiles({ tiles, onViewAll, title = 'Categories', limit = 6 }: { tiles: TileData[]; onViewAll?: () => void; title?: string; limit?: number }) {
  if (tiles.length === 0) return null
  return (
    <section>
      <div className="flex items-center justify-between mb-3 px-1">
        <h2 className="text-white text-[17px] font-semibold">{title}</h2>
        {onViewAll && (
          <button type="button" onClick={onViewAll} className="text-secondary text-[14px] h-9 px-1 flex items-center gap-1">
            See all <ArrowRight size={15} />
          </button>
        )}
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {tiles.slice(0, limit).map(({ category, amount }) => (
          <div key={category.id} className="min-w-0 fp-glass rounded-card p-4 min-h-[112px] flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <span className="min-w-0 text-secondary text-[14px] leading-tight line-clamp-2 break-words">{category.name}</span>
              <span className="text-tertiary shrink-0">
                <CategoryIcon category={category} size={20} />
              </span>
            </div>
            <Money value={amount} decimals className="fp-amount text-white text-[clamp(17px,4.9vw,22px)]" />
          </div>
        ))}
      </div>
    </section>
  )
}
