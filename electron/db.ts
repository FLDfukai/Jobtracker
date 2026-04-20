import fs from 'fs'
import path from 'path'
import { createRequire } from 'module'
import initSqlJs from 'sql.js'
import type { Database, SqlJsStatic } from 'sql.js'

export type Db = {
  exec: (sql: string) => void
  all: (sql: string, params?: any[]) => any[]
  get: (sql: string, params?: any[]) => any | null
  run: (sql: string, params?: any[]) => void
  flush: () => void
  close: () => void
}

export async function openDb(dbPath: string): Promise<Db> {
  const require = createRequire(import.meta.url)
  const resolvedWasm = require.resolve('sql.js/dist/sql-wasm.wasm')
  const candidates = [
    resolvedWasm,
    resolvedWasm.includes('app.asar') ? resolvedWasm.replace('app.asar', 'app.asar.unpacked') : resolvedWasm,
  ]
  const wasmPath = candidates.find((p) => fs.existsSync(p)) || resolvedWasm
  const wasmDir = path.dirname(wasmPath)

  const SQL: SqlJsStatic = await initSqlJs({
    locateFile: (file) => path.join(wasmDir, file),
  })

  const buf = fs.existsSync(dbPath) ? new Uint8Array(fs.readFileSync(dbPath)) : undefined
  const db: Database = new SQL.Database(buf)

  const flush = () => {
    const out = db.export()
    fs.writeFileSync(dbPath, Buffer.from(out))
  }

  const run = (sql: string, params?: any[]) => {
    db.run(sql, params || [])
    flush()
  }

  const get = (sql: string, params?: any[]) => {
    const stmt = db.prepare(sql)
    stmt.bind(params || [])
    const ok = stmt.step()
    if (!ok) {
      stmt.free()
      return null
    }
    const obj = stmt.getAsObject()
    stmt.free()
    return obj
  }

  const all = (sql: string, params?: any[]) => {
    const stmt = db.prepare(sql)
    stmt.bind(params || [])
    const rows: any[] = []
    while (stmt.step()) {
      rows.push(stmt.getAsObject())
    }
    stmt.free()
    return rows
  }

  const exec = (sql: string) => {
    db.exec(sql)
    flush()
  }

  migrate({ exec })
  return { exec, run, get, all, flush, close: () => db.close() }
}

function migrate(db: Pick<Db, 'exec'>) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS plugin_tokens (
      token TEXT PRIMARY KEY,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS job_postings (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      company_name TEXT NOT NULL,
      location TEXT,
      salary_text TEXT,
      jd_text TEXT,
      notes TEXT,
      source_url TEXT NOT NULL,
      source_site TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'new',
      captured_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_job_postings_source_url ON job_postings(source_url);
    CREATE INDEX IF NOT EXISTS idx_job_postings_status ON job_postings(status);
    CREATE INDEX IF NOT EXISTS idx_job_postings_captured_at ON job_postings(captured_at);

    CREATE TABLE IF NOT EXISTS job_snapshots (
      id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL,
      raw_snapshot TEXT,
      captured_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_job_snapshots_job_id ON job_snapshots(job_id);

    CREATE TABLE IF NOT EXISTS application_events (
      id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      note TEXT,
      event_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_application_events_job_id ON application_events(job_id);

    CREATE TABLE IF NOT EXISTS tags (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE
    );

    CREATE TABLE IF NOT EXISTS job_tags (
      job_id TEXT NOT NULL,
      tag_id TEXT NOT NULL,
      PRIMARY KEY (job_id, tag_id)
    );
    CREATE INDEX IF NOT EXISTS idx_job_tags_job_id ON job_tags(job_id);
  `)
}
