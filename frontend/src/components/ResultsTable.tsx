interface ResultsTableProps {
  columns: string[]
  rows: Record<string, unknown>[]
}

export default function ResultsTable({ columns, rows }: ResultsTableProps) {
  if (rows.length === 0) {
    return <p className="text-zinc-500 text-sm text-center py-6">No results returned</p>
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-zinc-700">
      <table className="w-full text-sm text-left">
        <thead>
          <tr className="bg-zinc-800">
            {columns.map((col) => (
              <th key={col} className="px-4 py-2.5 text-zinc-300 font-medium whitespace-nowrap border-b border-zinc-700">
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-zinc-800 hover:bg-zinc-800/50 transition">
              {columns.map((col) => (
                <td key={col} className="px-4 py-2.5 text-zinc-300 whitespace-nowrap">
                  {row[col] == null ? <span className="text-zinc-600 italic">null</span> : String(row[col])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
