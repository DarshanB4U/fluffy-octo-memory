export interface User {
  id: string
  name: string
  email: string
}

export type ChartHint = 'line' | 'bar' | 'pie' | 'grouped_bar' | 'scatter' | 'table'

export interface QueryResult {
  sql: string
  columns: string[]
  rows: Record<string, unknown>[]
  rowCount: number
  executionMs: number
  chartHint: ChartHint
}

export interface ConversationTurn {
  role: 'user' | 'assistant'
  content: string
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  result?: QueryResult
  chartType?: ChartHint
}

export type DbMode = 'demo' | 'custom'

export interface DbConfig {
  mode: DbMode
  connectionString?: string
}

// Schema types (from backend)
export interface ColumnInfo {
  name: string
  type: string
  nullable: boolean
}

export interface ForeignKey {
  column: string
  referencesTable: string
  referencesColumn: string
}

export interface TableInfo {
  name: string
  columns: ColumnInfo[]
  foreignKeys: ForeignKey[]
  sampleValues: Record<string, unknown[]>
  rowCount: number
}

export interface Schema {
  tables: TableInfo[]
  analyzedAt: string
}

export interface Widget {
  id: string
  dashboardId: string
  question: string
  sql: string
  chartType: string
  chartHint: string
  resultData: Record<string, unknown>
  position: number
  createdAt: string
}

export interface Dashboard {
  id: string
  title: string
  userId: string
  createdAt: string
  widgets: Widget[]
}
