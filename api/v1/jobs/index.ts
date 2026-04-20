import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createClient } from '@supabase/supabase-js'

function setCors(res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
}

function getSupabaseAdmin() {
  const supabaseUrl = process.env.SUPABASE_URL
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !supabaseServiceKey) return null
  return createClient(supabaseUrl, supabaseServiceKey)
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(res)

  if (req.method === 'OPTIONS') {
    res.status(204).end()
    return
  }

  if (req.method !== 'GET') {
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

  const q = String(req.query.q || '').trim().toLowerCase()
  const status = String(req.query.status || '').trim()
  const sourceSite = String(req.query.sourceSite || '').trim()

  const { data: users } = await supabase
    .from('users')
    .select('id')
    .order('created_at', { ascending: false })
    .limit(1)

  const userId = users?.[0]?.id
  if (!userId) {
    res.status(200).json({ success: true, data: [] })
    return
  }

  let query = supabase
    .from('job_applications')
    .select('*')
    .eq('user_id', userId)
    .neq('status', 'deleted')
    .order('created_at', { ascending: false })

  if (status) query = query.eq('status', status)
  if (sourceSite) query = query.eq('source_platform', sourceSite)

  const { data, error } = await query
  if (error) {
    res.status(500).json({ success: false, error: error.message })
    return
  }

  const mapped = (data || [])
    .map((j: any) => {
      const salaryText = j.salary_range_min && j.salary_range_max ? `${j.salary_range_min}k - ${j.salary_range_max}k` : null
      return {
        id: j.id,
        title: j.position_title,
        company_name: j.company_name,
        location: null,
        salary_text: salaryText,
        jd_text: j.job_description || null,
        source_url: j.application_link || null,
        source_site: j.source_platform || null,
        status: j.status || 'pending',
        captured_at: j.created_at || null,
        updated_at: j.updated_at || null,
      }
    })
    .filter((j: any) => {
      if (!q) return true
      return String(j.title || '').toLowerCase().includes(q) || String(j.company_name || '').toLowerCase().includes(q)
    })

  res.status(200).json({ success: true, data: mapped })
}

