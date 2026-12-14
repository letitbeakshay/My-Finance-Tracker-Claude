import { useMemo } from 'react'
import { EmojiIcon } from '../ui/EmojiIcon'
import { Card } from '../ui/card'
import type { Category } from '../../types'
import { CHART_GRADIENTS } from '../../lib/chartPalette'
import { EvilPieChart } from '@/components/evilcharts/charts/recharts-pie-chart'
import type { ChartConfig } from '@/components/evilcharts/ui/recharts-chart'

interface CategoryPieChartProps {
  breakdown: { categoryId: string; amount: number }[]
  categoryMap: Map<string, Category>
}

const MAX_SLICES = 4

/** Where the month went: the top four categories and the rest, as a ring (EvilCharts) with a legend. */
export function CategoryPieChart({ breakdown, categoryMap }: CategoryPieChartProps) {
  const { slices, total, config } = useMemo(() => {
    const top = breakdown.slice(0, MAX_SLICES)
    const restTotal = breakdown.slice(MAX_SLICES).reduce((acc, b) => acc + b.amount, 0)
    // Sector keys are plain ids (s0, s1, …): they end up in SVG ids, where names like "Home & Utilities" would break.
    const slices = top.map((b, i) => ({
      key: `s${i}`,
      name: categoryMap.get(b.categoryId)?.name ?? 'Others',
      icon: categoryMap.get(b.categoryId)?.icon ?? '📦',
      value: b.amount,
      light: [...CHART_GRADIENTS.light[i]] as string[],
      dark: [...CHART_GRADIENTS.dark[i]] as string[],
    }))
    if (restTotal > 0) {
      slices.push({ key: 'other', name: 'Other', icon: '📦', value: restTotal, light: [...CHART_GRADIENTS.otherLight], dark: [...CHART_GRADIENTS.otherDark] })
    }
    const config: ChartConfig = Object.fromEntries(slices.map((s) => [s.key, { label: s.name, colors: { light: s.light, dark: s.dark } }]))
    return { slices, total: slices.reduce((acc, s) => acc + s.value, 0), config }
  }, [breakdown, categoryMap])

  if (slices.length === 0) return null

  return (
    <Card className="mb-6">
      <h3 className="text-white text-[17px] font-semibold mb-4">Category breakdown</h3>
      <div className="flex items-center gap-5">
        <div className="w-[148px] h-[148px] shrink-0">
          <EvilPieChart config={config} data={slices} dataKey="value" nameKey="key" className="!aspect-square h-full w-full">
            <EvilPieChart.Pie innerRadius={46} outerRadius={72} paddingAngle={3} cornerRadius={6} />
            <EvilPieChart.Tooltip variant="frosted-glass" roundness="lg" />
          </EvilPieChart>
        </div>
        <div className="flex-1 flex flex-col gap-2.5 min-w-0">
          {slices.map((s) => (
            <div key={s.key} className="flex items-center gap-2 min-w-0">
              <span className="w-2.5 h-2.5 rounded-[3px] shrink-0 fp-legend" style={{ ['--l' as string]: s.light[0], ['--d' as string]: s.dark[0] }} />
              <span className="text-white text-[13px] truncate flex-1">
                <EmojiIcon emoji={s.icon} size={14} className="inline -mt-0.5 text-tertiary" /> {s.name}
              </span>
              <span className="text-secondary text-[12px] shrink-0 tabular-nums">{Math.round((s.value / total) * 100)}%</span>
            </div>
          ))}
        </div>
      </div>
    </Card>
  )
}
