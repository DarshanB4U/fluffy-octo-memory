// Accepts both AnyPool and @neondatabase/serverless Pool — they share the same interface
type QueryResultRow = Record<string, unknown>;
type AnyQueryResult = { rows: QueryResultRow[] };
type AnyPool = {
  query: (sql: string, params?: unknown[]) => Promise<AnyQueryResult>;
  connect: () => Promise<any>;
};

export interface ColumnInfo {
  name: string;
  type: string;
  nullable: boolean;
}

export interface ForeignKey {
  column: string;
  referencesTable: string;
  referencesColumn: string;
}

export interface TableInfo {
  name: string;
  columns: ColumnInfo[];
  foreignKeys: ForeignKey[];
  sampleValues: Record<string, unknown[]>;
  rowCount: number;
}

export interface Schema {
  tables: TableInfo[];
  analyzedAt: string;
}

export class SchemaAnalyzer {
  constructor(private readonly pool: AnyPool) {}

  async analyze(): Promise<Schema> {
    // Fetch all user tables (exclude system schemas) without checking out a client
    const tablesResult = await this.pool.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_type = 'BASE TABLE'
      ORDER BY table_name
    `);

    // The AnyPool will safely queue up the concurrent queries up to its `max` size limit!
    const tables: TableInfo[] = await Promise.all(
      tablesResult.rows.map((row) =>
        this.analyzeTable(String(row.table_name)),
      )
    );

    return { tables, analyzedAt: new Date().toISOString() };
  }

  private async analyzeTable(
    tableName: string,
  ): Promise<TableInfo> {
    // Columns
    const colResult = await this.pool.query(
      `
      SELECT column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = $1
      ORDER BY ordinal_position
      `,
      [tableName],
    );

    const columns: ColumnInfo[] = colResult.rows.map((r) => ({
      name: String(r.column_name),
      type: String(r.data_type),
      nullable: String(r.is_nullable) === "YES",
    }));

    // Foreign keys
    const fkResult = await this.pool.query(
      `
      SELECT
        kcu.column_name,
        ccu.table_name  AS foreign_table_name,
        ccu.column_name AS foreign_column_name
      FROM information_schema.table_constraints AS tc
      JOIN information_schema.key_column_usage  AS kcu
        ON tc.constraint_name = kcu.constraint_name
       AND tc.table_schema    = kcu.table_schema
      JOIN information_schema.constraint_column_usage AS ccu
        ON ccu.constraint_name = tc.constraint_name
       AND ccu.table_schema    = tc.table_schema
      WHERE tc.constraint_type = 'FOREIGN KEY'
        AND tc.table_schema    = 'public'
        AND tc.table_name      = $1
      `,
      [tableName],
    );

    const foreignKeys: ForeignKey[] = fkResult.rows.map((r) => ({
      column: String(r.column_name),
      referencesTable: String(r.foreign_table_name),
      referencesColumn: String(r.foreign_column_name),
    }));

    // Approximate row count (fast — uses pg stats)
    const countResult = await this.pool.query(
      `
      SELECT reltuples::bigint AS reltuples
      FROM pg_class
      WHERE relname = $1
      `,
      [tableName],
    );
    const rowCount = parseInt(String(countResult.rows[0]?.reltuples ?? "0"), 10);

    // Sample values — up to 3 distinct non-null values per column
    const sampleValues: Record<string, unknown[]> = {};
    for (const col of columns) {
      try {
        const sampleResult = await this.pool.query(
          `SELECT DISTINCT "${col.name}" FROM "${tableName}" WHERE "${col.name}" IS NOT NULL LIMIT 3`,
        );
        sampleValues[col.name] = sampleResult.rows.map((r) => r[col.name]);
      } catch {
        sampleValues[col.name] = [];
      }
    }

    return { name: tableName, columns, foreignKeys, sampleValues, rowCount };
  }

  static toPromptString(schema: Schema): string {
    const lines: string[] = [
      `Database schema (analyzed at ${schema.analyzedAt}):`,
      "",
    ];

    for (const table of schema.tables) {
      lines.push(`TABLE: ${table.name} (~${table.rowCount.toLocaleString()} rows)`);

      for (const col of table.columns) {
        const nullable = col.nullable ? " (nullable)" : "";
        lines.push(`  - ${col.name}: ${col.type}${nullable}`);

        const samples = schema.tables
          .find((t) => t.name === table.name)
          ?.sampleValues[col.name];

        if (samples && samples.length > 0) {
          const formatted = samples
            .map((v) => (typeof v === "string" ? `"${v}"` : String(v)))
            .join(", ");
          lines.push(`      sample values: ${formatted}`);
        }
      }

      if (table.foreignKeys.length > 0) {
        lines.push("  Foreign keys:");
        for (const fk of table.foreignKeys) {
          lines.push(
            `    ${fk.column} → ${fk.referencesTable}.${fk.referencesColumn}`,
          );
        }
      }

      lines.push("");
    }

    return lines.join("\n");
  }
}
