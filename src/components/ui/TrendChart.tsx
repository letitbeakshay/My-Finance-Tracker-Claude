import { EvilAreaChart } from '@/components/evilcharts/charts/recharts-area-chart'
import type { ChartConfig } from '@/components/evilcharts/ui/recharts-chart'
import type { TrendPoint } from '../../lib/trend'

const config = {
  value: { label: 'Amount', colors: { light: ['#ffffff'], dark: ['#ffffff'] } },
} satisfies ChartConfig

/**
 * Six months as a soft white area on the green panel (EvilCharts): a dashed grid, month names along the bottom,
 * and a frosted tooltip. Hovering or touching a month shows it in the big number above (`onActive`).
 */
export function TrendChart({ points, onActive, height = 170 }: { points: TrendPoint[]; active?: number; onActive: (i: number) => void; height?: number }) {
  return (
    <div
      className="mt-4 -mx-2 flex flex-col"
      style={{ height }}
      aria-label="Six-month trend"
    >
      <EvilAreaChart
        config={config}
        data={points.map((p) => ({ label: p.label, full: p.full, value: p.value }))}
        className="!aspect-auto"
        curveType="monotone"
        chartProps={{
          margin: { top: 8, right: 10, left: 10, bottom: 0 },
          onMouseMove: (s) => {
            if (s.activeTooltipIndex != null) onActive(Number(s.activeTooltipIndex))
          },
        }}
      >
        <EvilAreaChart.Grid stroke="rgba(255,255,255,0.16)" />
        <EvilAreaChart.XAxis dataKey="label" tick={{ fill: 'rgba(255,255,255,0.8)', fontSize: 11.5 }} />
        <EvilAreaChart.Tooltip variant="frosted-glass" roundness="lg" />
        <EvilAreaChart.Area dataKey="value" variant="gradient" strokeVariant="solid" strokeWidth={2} />
      </EvilAreaChart>
    </div>
  )
}
