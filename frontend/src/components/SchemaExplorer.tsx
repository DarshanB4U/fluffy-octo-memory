import { useState } from 'react'
import type { Schema, TableInfo } from '../lib/types'

interface SchemaExplorerProps {
  schema: Schema
}

function TableRow({ table }: { table: TableInfo }) {
  const [open, setOpen] = useState(false)

  return (
    <div className="border border-gray-800 rounded-lg overflow-hidden">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between px-3 py-2.5 bg-gray-800/50 hover:bg-gray-800 transition text-left"
      >
        <div className="flex items-center gap-2 min-w-0">
          <svg className="w-3.5 h-3.5 text-violet-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M3 6h18M3 14h18M3 18h18" />
          </svg>
          <span className="text-sm font-medium text-gray-200 truncate">{table.name}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0 ml-2">
          <span className="text-xs text-gray-500">{table.rowCount.toLocaleString()} rows</span>
          <svg
            className={`w-4 h-4 text-gray-500 transition-transform ${open ? 'rotate-180' : ''}`}
            fill="none" viewBox="0 0 24 24" stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </button>

      {open && (
        <div className="bg-gray-900/50 border-t border-gray-800">
          {table.columns.map((col) => (
            <div key={col.name} className="flex items-center justify-between px-4 py-1.5 border-b border-gray-800/50 last:border-0">
              <span className="text-xs text-gray-300 font-mono">{col.name}</span>
              <span className="text-xs text-gray-500">{col.type}{col.nullable ? '' : ' !'}</span>
            </div>
          ))}
          {table.foreignKeys.length > 0 && (
            <div className="px-4 py-2 border-t border-gray-800">
              <p className="text-xs text-gray-500 font-medium mb-1">Foreign keys</p>
              {table.foreignKeys.map((fk) => (
                <p key={fk.column} className="text-xs text-violet-400 font-mono">
                  {fk.column} → {fk.referencesTable}.{fk.referencesColumn}
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default function SchemaExplorer({ schema }: SchemaExplorerProps) {
  return (
    <div className="h-full flex flex-col">
      <div className="px-4 py-3 border-b border-gray-800">
        <h2 className="text-sm font-semibold text-gray-200">Schema</h2>
        <p className="text-xs text-gray-500 mt-0.5">{schema.tables.length} tables</p>
      </div>
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {schema.tables.map((table) => (
          <TableRow key={table.name} table={table} />
        ))}
      </div>
    </div>
  )
}
