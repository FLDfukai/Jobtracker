export type LocalApiStatus = {
  success: boolean
  port: number
  pairCode: string
  startedAt: string
  lastImportAt: string | null
}

export type JobPosting = {
  id: string
  title: string
  company_name: string
  location: string | null
  salary_text: string | null
  jd_text: string | null
  source_url: string
  source_site: string
  status: string
  captured_at: string
  updated_at: string
}

const DEFAULT_LOCAL_API_BASE = 'http://127.0.0.1:17890'

function normalizeBaseUrl(value: string) {
  return value.replace(/\/$/, '')
}

export function getLocalApiBaseUrl() {
  const fromEnv = (import.meta.env.VITE_LOCAL_API_BASE_URL as string | undefined) || ''
  const normalized = normalizeBaseUrl(fromEnv || '')
  if (!normalized) {
    return ''
  }
  return normalized
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const base = getLocalApiBaseUrl()
  const url = base ? `${base}${path.startsWith('/') ? '' : '/'}${path}` : `${path.startsWith('/') ? '' : '/'}${path}`

  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  })

  const text = await res.text()
  let json: any = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = null
  }

  if (!res.ok) {
    const msg = (json && (json.error || json.message)) || `HTTP ${res.status}`
    throw new Error(msg)
  }

  return json as T
}

export const localApi = {
  getStatus: () => requestJson<LocalApiStatus>('/api/v1/status', { method: 'GET' }),

  refreshPairCode: () => requestJson<LocalApiStatus>('/api/v1/pair-code/refresh', { method: 'POST' }),

  listJobs: (params?: {
    q?: string
    status?: string
    sourceSite?: string
  }) => {
    const search = new URLSearchParams()
    if (params?.q) search.set('q', params.q)
    if (params?.status) search.set('status', params.status)
    if (params?.sourceSite) search.set('sourceSite', params.sourceSite)
    const qs = search.toString()
    return requestJson<{ success: boolean; data: JobPosting[] }>(`/api/v1/jobs${qs ? `?${qs}` : ''}`, {
      method: 'GET',
    })
  },

  getJob: (id: string) => requestJson<{ success: boolean; data: JobPosting }>(`/api/v1/jobs/${id}`, { method: 'GET' }),

  createJob: (payload: Partial<JobPosting> & { title: string; company_name: string; source_url: string; source_site: string }) =>
    requestJson<{ success: boolean; data: JobPosting }>(`/api/v1/jobs`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateJob: (id: string, payload: Partial<JobPosting>) =>
    requestJson<{ success: boolean; data: JobPosting }>(`/api/v1/jobs/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  parseUrl: (url: string) =>
    requestJson<{
      success: boolean
      data: {
        company_name?: string
        position_title?: string
        source_platform?: string
        salary_text?: string
        job_description?: string
        application_link?: string
        location?: string
      }
    }>(`/api/v1/parse-url`, {
      method: 'POST',
      body: JSON.stringify({ url }),
    }),
}
