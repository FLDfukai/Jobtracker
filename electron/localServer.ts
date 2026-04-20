import path from 'path'
import crypto from 'crypto'
import express, { type Request, type Response, type NextFunction } from 'express'
import cors from 'cors'
import { openDb, type Db } from './db.js'

export type LocalServerOptions = {
  dataDir: string
  host: string
  port: number
}

export type LocalServerHandle = {
  port: number
  close: () => Promise<void>
}

type LocalStatus = {
  success: boolean
  port: number
  pairCode: string
  startedAt: string
  lastImportAt: string | null
}

function nowIso() {
  return new Date().toISOString()
}

function generatePairCode() {
  const n = crypto.randomInt(0, 1000000)
  return String(n).padStart(6, '0')
}

function generateToken() {
  return crypto.randomBytes(24).toString('base64url')
}

function inferSite(url: string) {
  const u = url.toLowerCase()
  if (u.includes('zhipin.com')) return 'Boss直聘'
  if (u.includes('tencent.com') || u.includes('qq.com')) return '腾讯招聘'
  if (u.includes('xiaohongshu.com')) return '小红书招聘'
  return '未知平台'
}

function buildSalaryText(min: any, max: any) {
  const a = min === null || min === undefined || min === '' ? null : String(min)
  const b = max === null || max === undefined || max === '' ? null : String(max)
  if (a && b) return `${a}-${b}K`
  if (a) return `${a}K+`
  if (b) return `${b}K`
  return null
}

function pickBody(req: Request) {
  return req.body && typeof req.body === 'object' ? req.body : {}
}

function requireToken(db: Db) {
  return (req: Request, res: Response, next: NextFunction) => {
    const auth = String(req.headers.authorization || '')
    const token = auth.startsWith('Bearer ') ? auth.slice('Bearer '.length).trim() : ''
    if (!token) {
      res.status(401).json({ success: false, error: 'Missing Authorization token' })
      return
    }
    const row = db.get('SELECT token FROM plugin_tokens WHERE token = ?', [token])
    if (!row) {
      res.status(401).json({ success: false, error: 'Invalid token' })
      return
    }
    next()
  }
}

function upsertJobFromImport(db: Db, input: any) {
  const sourceUrl = String(input.sourceUrl || input.source_url || input.application_link || '').trim()
  const companyName = String(input.companyName || input.company_name || '').trim()
  const title = String(input.title || input.position_title || '').trim()
  if (!sourceUrl || !companyName || !title) {
    throw new Error('缺少必填字段：company_name / title / source_url')
  }

  const sourceSite = String(input.sourceSite || input.source_site || input.source_platform || inferSite(sourceUrl)).trim()
  const location = input.location ? String(input.location) : null
  const salaryText = input.salary_text ? String(input.salary_text) : buildSalaryText(input.salary_range_min, input.salary_range_max)
  const jdText = input.jdText || input.jd_text || input.job_description || null
  const notes = input.notes || null
  const capturedAt = String(input.capturedAt || input.captured_at || nowIso())
  const updatedAt = nowIso()

  const existed = db.get('SELECT id FROM job_postings WHERE source_url = ?', [sourceUrl]) as any
  if (existed && existed.id) {
    db.run(
      'UPDATE job_postings SET title = ?, company_name = ?, location = ?, salary_text = ?, jd_text = ?, notes = ?, source_site = ?, updated_at = ? WHERE id = ?',
      [title, companyName, location, salaryText, jdText, notes, sourceSite, updatedAt, existed.id]
    )

    const snapshot = input.rawSnapshot || input.raw_snapshot || null
    if (snapshot) {
      db.run('INSERT INTO job_snapshots (id, job_id, raw_snapshot, captured_at) VALUES (?, ?, ?, ?)', [
        crypto.randomUUID(),
        existed.id,
        String(snapshot),
        capturedAt,
      ])
    }

    return { result: 'updated', jobId: existed.id }
  }

  const id = crypto.randomUUID()
  const status = String(input.status || 'pending')
  db.run(
    'INSERT INTO job_postings (id, title, company_name, location, salary_text, jd_text, notes, source_url, source_site, status, captured_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [id, title, companyName, location, salaryText, jdText, notes, sourceUrl, sourceSite, status, capturedAt, updatedAt]
  )

  const snapshot = input.rawSnapshot || input.raw_snapshot || null
  if (snapshot) {
    db.run('INSERT INTO job_snapshots (id, job_id, raw_snapshot, captured_at) VALUES (?, ?, ?, ?)', [
      crypto.randomUUID(),
      id,
      String(snapshot),
      capturedAt,
    ])
  }

  return { result: 'created', jobId: id }
}

export async function startLocalServer(opts: LocalServerOptions): Promise<LocalServerHandle> {
  const dbPath = path.join(opts.dataDir, 'jobtracker.sqlite')
  const db = await openDb(dbPath)

  const app = express()
  app.disable('x-powered-by')
  app.use(cors({ origin: '*', allowedHeaders: ['Content-Type', 'Authorization'], methods: ['GET', 'POST', 'PATCH', 'OPTIONS'] }))
  app.use(express.json({ limit: '2mb' }))

  const state: { pairCode: string; startedAt: string; lastImportAt: string | null } = {
    pairCode: generatePairCode(),
    startedAt: nowIso(),
    lastImportAt: null,
  }

  const getStatus = (): LocalStatus => ({
    success: true,
    port: opts.port,
    pairCode: state.pairCode,
    startedAt: state.startedAt,
    lastImportAt: state.lastImportAt,
  })

  app.get('/api/v1/status', (_req, res) => {
    res.json(getStatus())
  })

  app.post('/api/v1/pair-code/refresh', (_req, res) => {
    state.pairCode = generatePairCode()
    res.json(getStatus())
  })

  app.post('/api/v1/pair', (req, res) => {
    const body = pickBody(req)
    const pairCode = String(body.pairCode || '').trim()
    if (!pairCode) {
      res.status(400).json({ success: false, error: '缺少 pairCode' })
      return
    }
    if (pairCode !== state.pairCode) {
      res.status(401).json({ success: false, error: '配对码错误' })
      return
    }
    const token = generateToken()
    db.run('INSERT INTO plugin_tokens (token, created_at) VALUES (?, ?)', [token, nowIso()])
    res.json({ success: true, token })
  })

  app.post('/api/v1/jobs/import', requireToken(db), (req, res) => {
    try {
      const body = pickBody(req)
      const { result, jobId } = upsertJobFromImport(db, body)
      state.lastImportAt = nowIso()
      const job = db.get('SELECT * FROM job_postings WHERE id = ?', [jobId])
      res.json({ success: true, result, jobId, data: job })
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || '导入失败' })
    }
  })

  app.post('/api/extension/job', requireToken(db), (req, res) => {
    try {
      const body = pickBody(req)
      const { result, jobId } = upsertJobFromImport(db, body)
      state.lastImportAt = nowIso()
      const job = db.get('SELECT * FROM job_postings WHERE id = ?', [jobId])
      res.json({ success: true, result, jobId, data: job })
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || '导入失败' })
    }
  })

  app.get('/api/v1/jobs', (req, res) => {
    const q = String(req.query.q || '').trim()
    const status = String(req.query.status || '').trim()
    const sourceSite = String(req.query.sourceSite || '').trim()

    const where: string[] = []
    const params: any[] = []
    if (q) {
      where.push('(title LIKE ? OR company_name LIKE ?)')
      params.push(`%${q}%`, `%${q}%`)
    }
    if (status) {
      where.push('status = ?')
      params.push(status)
    }
    if (sourceSite) {
      where.push('source_site = ?')
      params.push(sourceSite)
    }

    const clause = where.length ? `WHERE ${where.join(' AND ')}` : ''
    const rows = db.all(`SELECT * FROM job_postings ${clause} ORDER BY datetime(captured_at) DESC LIMIT 5000`, params)
    res.json({ success: true, data: rows })
  })

  app.get('/api/v1/jobs/:id', (req, res) => {
    const id = String(req.params.id || '')
    const row = db.get('SELECT * FROM job_postings WHERE id = ?', [id])
    if (!row) {
      res.status(404).json({ success: false, error: 'Not Found' })
      return
    }
    res.json({ success: true, data: row })
  })

  app.post('/api/v1/jobs', (req, res) => {
    try {
      const body = pickBody(req)
      const id = crypto.randomUUID()
      const createdAt = nowIso()
      const title = String(body.title || '').trim()
      const companyName = String(body.company_name || '').trim()
      const sourceUrl = String(body.source_url || '').trim()
      const sourceSite = String(body.source_site || '手动添加').trim()
      if (!title || !companyName || !sourceUrl) {
        res.status(400).json({ success: false, error: '缺少必填字段：company_name / title / source_url' })
        return
      }

      db.run(
        'INSERT INTO job_postings (id, title, company_name, location, salary_text, jd_text, notes, source_url, source_site, status, captured_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          id,
          title,
          companyName,
          body.location || null,
          body.salary_text || null,
          body.jd_text || null,
          body.notes || null,
          sourceUrl,
          sourceSite,
          String(body.status || 'pending'),
          createdAt,
          createdAt,
        ]
      )

      const row = db.get('SELECT * FROM job_postings WHERE id = ?', [id])
      res.json({ success: true, data: row })
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || '创建失败' })
    }
  })

  app.patch('/api/v1/jobs/:id', (req, res) => {
    try {
      const id = String(req.params.id || '')
      const body = pickBody(req)
      const existed = db.get('SELECT id FROM job_postings WHERE id = ?', [id])
      if (!existed) {
        res.status(404).json({ success: false, error: 'Not Found' })
        return
      }

      const allowed = ['title', 'company_name', 'location', 'salary_text', 'jd_text', 'notes', 'source_url', 'source_site', 'status', 'updated_at']
      const sets: string[] = []
      const params: any[] = []
      for (const k of allowed) {
        if (Object.prototype.hasOwnProperty.call(body, k)) {
          sets.push(`${k} = ?`)
          params.push(body[k])
        }
      }
      if (!sets.length) {
        const row = db.get('SELECT * FROM job_postings WHERE id = ?', [id])
        res.json({ success: true, data: row })
        return
      }
      if (!sets.includes('updated_at = ?')) {
        sets.push('updated_at = ?')
        params.push(nowIso())
      }
      params.push(id)
      db.run(`UPDATE job_postings SET ${sets.join(', ')} WHERE id = ?`, params)

      const row = db.get('SELECT * FROM job_postings WHERE id = ?', [id])
      res.json({ success: true, data: row })
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || '更新失败' })
    }
  })

  app.get('/api/v1/export/json', (_req, res) => {
    const rows = db.all('SELECT * FROM job_postings ORDER BY datetime(captured_at) DESC')
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Content-Disposition', `attachment; filename="jobtracker-export-${Date.now()}.json"`)
    res.send(JSON.stringify({ exportedAt: nowIso(), jobs: rows }, null, 2))
  })

  app.get('/api/v1/export/csv', (_req, res) => {
    const rows = db.all('SELECT * FROM job_postings ORDER BY datetime(captured_at) DESC') as any[]
    const cols = ['id', 'title', 'company_name', 'location', 'salary_text', 'source_url', 'source_site', 'status', 'captured_at', 'updated_at', 'notes']
    const esc = (v: any) => {
      const s = v === null || v === undefined ? '' : String(v)
      const q = s.replace(/"/g, '""')
      return `"${q}"`
    }
    const header = cols.join(',')
    const lines = rows.map((r) => cols.map((c) => esc(r[c])).join(','))
    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    res.setHeader('Content-Disposition', `attachment; filename="jobtracker-export-${Date.now()}.csv"`)
    res.send([header, ...lines].join('\n'))
  })

  app.post('/api/v1/parse-url', (req, res) => {
    const body = pickBody(req)
    const url = String(body.url || '').trim()
    if (!url) {
      res.status(400).json({ success: false, error: '缺少 URL 参数' })
      return
    }
    const platform = inferSite(url)
    if (platform === '未知平台') {
      res.status(400).json({ success: false, error: '暂不支持解析该平台的链接' })
      return
    }
    res.json({
      success: true,
      data: {
        company_name: platform.includes('Boss') ? 'Boss直聘某公司' : platform.includes('腾讯') ? '腾讯 (Tencent)' : '小红书',
        position_title: platform.includes('Boss') ? '高级工程师 (模拟解析)' : platform.includes('腾讯') ? '开发工程师 (模拟解析)' : '后端开发 (模拟解析)',
        source_platform: platform,
        salary_text: platform.includes('Boss') ? '20-35K' : null,
        job_description: '这是本地模拟解析结果，推荐使用浏览器插件获取真实数据',
        application_link: url,
      },
    })
  })

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const msg = err?.message || 'Server internal error'
    res.status(500).json({ success: false, error: msg })
  })

  const server = await new Promise<import('http').Server>((resolve) => {
    const s = app.listen(opts.port, opts.host, () => resolve(s))
  })

  return {
    port: opts.port,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((e) => {
          try {
            db.close()
          } catch {}
          if (e) reject(e)
          else resolve()
        })
      }),
  }
}
