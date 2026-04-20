import type { VercelRequest, VercelResponse } from '@vercel/node'

function setCors(res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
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

  try {
    const { url } = await readJsonBody(req)
    if (!url) {
      res.status(400).json({ success: false, error: '缺少 URL 参数' })
      return
    }

    let parsedData: any = {
      company_name: '未知公司',
      position_title: '解析得到的岗位',
      source_platform: '未知平台',
      salary_range_min: null,
      salary_range_max: null,
      job_description: '请手动补充职位描述',
      application_link: url,
    }

    if (url.includes('zhipin.com')) {
      parsedData = {
        ...parsedData,
        company_name: 'Boss直聘某公司',
        position_title: '高级工程师 (模拟解析)',
        source_platform: 'Boss直聘',
        salary_range_min: '20',
        salary_range_max: '35',
        job_description: '1. 负责系统架构设计\n2. 具备丰富的开发经验\n(注：这是后端模拟解析结果，推荐使用浏览器插件获取真实数据)',
      }
    } else if (url.includes('tencent.com') || url.includes('qq.com')) {
      parsedData = {
        ...parsedData,
        company_name: '腾讯 (Tencent)',
        position_title: '开发工程师 (模拟解析)',
        source_platform: '腾讯招聘',
        job_description: '腾讯招聘岗位要求...\n(注：这是后端模拟解析结果，推荐使用浏览器插件获取真实数据)',
      }
    } else if (url.includes('xiaohongshu.com')) {
      parsedData = {
        ...parsedData,
        company_name: '小红书',
        position_title: '后端开发 (模拟解析)',
        source_platform: '小红书招聘',
        job_description: '小红书岗位要求...\n(注：这是后端模拟解析结果，推荐使用浏览器插件获取真实数据)',
      }
    } else {
      res.status(400).json({ success: false, error: '暂不支持解析该平台的链接' })
      return
    }

    res.status(200).json({ success: true, data: parsedData })
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message || '解析失败' })
  }
}

