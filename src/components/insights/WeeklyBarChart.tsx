import { Card } from '../ui/card'
import { EvilBarChart } from '@/components/evilcharts/charts/recharts-bar-chart'
import type { ChartConfig } from '@/components/evilcharts/ui/recharts-chart'
import { formatCurrencyCompact } from '../../lib/currency'

interface WeeklyBarChartProps {
  weeks: { label: string; amount: number }[]
}

const config = {
  amount: { label: 'Spent', colors: { light: ['#86a9d1', '#3f638a'], dark: ['#9dbbe0', '#5d7fa6'] } },
} satisfies ChartConfig

/** The month's spending week by week (EvilCharts bars with a soft fade and a dashed grid). */
export function WeeklyBarChart({ weeks }: WeeklyBarChartProps) {
  return (
    <Card className="mb-6">
      <h3 className="text-white text-[17px] font-semibold mb-4">Weekly spending</h3>
      <div className="h-[180px] flex flex-col">
        <EvilBarChart config={config} data={weeks} className="!aspect-auto" barRadius={6} animationType="left-to-right">
        <EvilBarChart.Grid />
        <EvilBarChart.XAxis dataKey="label" />
        <EvilBarChart.YAxis width={52} tickFormatter={(v: number) => (v ? formatCurrencyCompact(v).replace(".0k", "k") : "0")} />
        <EvilBarChart.Tooltip variant="frosted-glass" roundness="lg" />
        <EvilBarChart.Bar dataKey="amount" variant="gradient" />
      </EvilBarChart>
      </div>
    </Card>
  )
}
