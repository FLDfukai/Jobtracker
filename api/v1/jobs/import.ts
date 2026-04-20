import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createClient } from '@supabase/supabase-js'

function setCors(res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
}

function getSupabaseAdmin() {
  const supabaseUrl = process.env.SUPABASE_URL
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !supabaseServiceKey) return null
  return createClient(supabaseUrl, supabaseServiceKey)
}

async function readJsonBody(req: VercelRequest): Promise<any> {
  if (req.body && typeof req.body === 'object') return req.body

  const chunks: Buffer[] = []
  await new Promise<void>((resolve, reject) => {
    req.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)))
    req.on('end', () => resolve())
    req.on('error', reject)
  })

  const raw = Buffer.concat(chunks).toString('utf-8')
  if (!raw) return {}
  return JSON.parse(raw)
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(res)

  if (req.method === 'OPTIONS') {
    res.status(204).end()
    return
  }

  if (req.method !== 'POST') {
    res.status(405).json({ success: false, error: 'Method Not Allowed' })
    return
  }

  const supabase = getSupabaseAdmin()
  if (!supabase) {
    res.status(500).json({
      success: false,
      error: 'Server is not configured: missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY',
    })
    return
  }

  const auth = String(req.headers.authorization || '')
  if (!auth.startsWith('Bearer ')) {
    res.status(401).json({ success: false, error: 'Missing Authorization token' })
    return
  }

  try {
    const body = await readJsonBody(req)
    if (!body?.position_title) {
      res.status(400).json({ success: false, error: 'Invalid job data' })
      return
    }

    const { data: users } = await supabase
      .from('users')
      .select('id')
      .order('created_at', { ascending: false })
      .limit(1)

    const userId = users?.[0]?.id
    if (!userId) {
      res.status(400).json({ success: false, error: '系统中暂无用户，请先在网页版注册一个账号' })
      return
    }

    const parseSalary = (val: any) => {
      if (!val) return null
      const parsed = parseFloat(val)
      return Number.isNaN(parsed) ? null : parsed
    }

    const payload = {
      user_id: userId,
      company_name: body.company_name || '未知公司',
      position_title: body.position_title,
      application_link: body.application_link || body.url || null,
      source_platform: body.source_platform || '浏览器插件',
      job_description: body.job_description,
      salary_range_min: parseSalary(body.salary_range_min),
      salary_range_max: parseSalary(body.salary_range_max),
      status: 'pending',
      notes: '由 JobTracker 浏览器插件自动采集',
    }

    const { data, error } = await supabase.from('job_applications').insert([payload]).select()
    if (error) {
      res.status(500).json({ success: false, error: error.message || 'Insert failed' })
      return
    }

    res.status(200).json({ success: true, result: 'created', jobId: data?.[0]?.id })
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message || 'Internal server error' })
  }
}

