import { createContext, useContext, useState, type ReactNode } from 'react'
import type { DbConfig, Schema } from '../lib/types'

interface DbContextValue {
  dbConfig: DbConfig | null
  schema: Schema | null
  schemaStr: string
  setConnection: (config: DbConfig, schema: Schema, schemaStr: string) => void
  clearConnection: () => void
}

const DbContext = createContext<DbContextValue | null>(null)

export function DbProvider({ children }: { children: ReactNode }) {
  const [dbConfig, setDbConfig] = useState<DbConfig | null>(null)
  const [schema, setSchema] = useState<Schema | null>(null)
  const [schemaStr, setSchemaStr] = useState('')

  function setConnection(config: DbConfig, nextSchema: Schema, nextSchemaStr: string) {
    setDbConfig(config)
    setSchema(nextSchema)
    setSchemaStr(nextSchemaStr)
  }

  function clearConnection() {
    setDbConfig(null)
    setSchema(null)
    setSchemaStr('')
  }

  return (
    <DbContext.Provider value={{ dbConfig, schema, schemaStr, setConnection, clearConnection }}>
      {children}
    </DbContext.Provider>
  )
}

export function useDb() {
  const ctx = useContext(DbContext)
  if (!ctx) throw new Error('useDb must be used inside DbProvider')
  return ctx
}
