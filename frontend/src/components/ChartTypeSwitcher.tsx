import type { ChartHint } from '../lib/types'

const CHART_TYPES: { value: ChartHint; label: string; icon: string }[] = [
  { value: 'bar', label: 'Bar', icon: '▊' },
  { value: 'line', label: 'Line', icon: '↗' },
  { value: 'pie', label: 'Pie', icon: '◕' },
  { value: 'grouped_bar', label: 'Grouped', icon: '▊▊' },
  { value: 'scatter', label: 'Scatter', icon: '⁘' },
  { value: 'table', label: 'Table', icon: '⊞' },
]

interface ChartTypeSwitcherProps {
  current: ChartHint
  onChange: (type: ChartHint) => void
}

export default function ChartTypeSwitcher({ current, onChange }: ChartTypeSwitcherProps) {
  return (
    <div className="flex items-center gap-1 flex-wrap">
      {CHART_TYPES.map(({ value, label, icon }) => (
        <button
          key={value}
          onClick={() => onChange(value)}
          className={`px-2.5 py-1 rounded-md text-xs font-medium transition ${
            current === value
              ? 'bg-violet-600 text-white'
              : 'bg-gray-800 text-gray-400 hover:bg-gray-700 hover:text-white'
          }`}
        >
          <span className="mr-1">{icon}</span>
          {label}
        </button>
      ))}
    </div>
  )
}
