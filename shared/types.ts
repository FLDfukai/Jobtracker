export type JobPosting = {
  id: string
  title: string
  company_name: string
  location: string | null
  salary_text: string | null
  jd_text: string | null
  notes: string | null
  source_url: string
  source_site: string
  status: string
  captured_at: string
  updated_at: string
}

export type LocalApiStatus = {
  success: boolean
  port: number
  pairCode: string
  startedAt: string
  lastImportAt: string | null
}

