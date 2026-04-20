import express, { type Request, type Response } from 'express';
import { createClient } from '@supabase/supabase-js';

const router = express.Router();

const getSupabaseAdmin = () => {
  const supabaseUrl = process.env.SUPABASE_URL || '';
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!supabaseUrl || !supabaseServiceKey) {
    return null;
  }
  return createClient(supabaseUrl, supabaseServiceKey);
};

/**
 * 接收来自浏览器插件的投递数据
 */
router.post('/job', async (req: Request, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      res.status(500).json({
        success: false,
        error: 'Server is not configured (missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY)'
      })
      return
    }

    const jobData = req.body;
    
    // 1. 数据校验
    if (!jobData || !jobData.position_title) {
      res.status(400).json({ success: false, error: 'Invalid job data' });
      return;
    }

    // 注意：在真实的生产环境中，插件调用 API 时应该带上用户的身份 Token (JWT)。
    // 由于是黑客松演示，我们这里为了演示全链路，临时采取一种“绑定最新活跃用户”的策略，
    // 或者你可以要求用户在插件里先登录。这里我们取数据库里最新注册的一个用户作为演示归属。
    const { data: users, error: userErr } = await supabase
      .from('users')
      .select('id')
      .order('created_at', { ascending: false })
      .limit(1);

    if (userErr || !users || users.length === 0) {
       res.status(400).json({ success: false, error: '系统中暂无用户，请先在网页端注册一个账号' });
       return;
    }

    const userId = users[0].id;

    // 2. 构造插入数据
    // 修复：确保 salary_range_min 和 max 是合法的数字，或者是 null
    const parseSalary = (val: any) => {
      if (!val) return null;
      const parsed = parseFloat(val);
      return isNaN(parsed) ? null : parsed;
    };

    const payload = {
      user_id: userId,
      company_name: jobData.company_name || '未知公司',
      position_title: jobData.position_title,
      application_link: jobData.application_link || jobData.url || null,
      source_platform: jobData.source_platform || '浏览器插件',
      job_description: jobData.job_description,
      salary_range_min: parseSalary(jobData.salary_range_min),
      salary_range_max: parseSalary(jobData.salary_range_max),
      status: 'pending',
      notes: '由 JobTracker 浏览器插件自动采集'
    };

    console.log('Inserting payload:', payload);

    // 3. 写入 Supabase
    const { data, error } = await supabase
      .from('job_applications')
      .insert([payload])
      .select();

    if (error) {
      console.error('Supabase Insert Error:', error);
      throw error;
    }

    res.status(200).json({
      success: true,
      message: 'Job extracted and saved successfully',
      data: data
    });

  } catch (error: any) {
    console.error('Extension API Error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Internal server error'
    });
  }
});

/**
 * 前端网页直接请求解析链接的接口 (通过后端爬虫)
 */
router.post('/parse-url', async (req: Request, res: Response) => {
  try {
    const { url } = req.body;
    
    if (!url) {
      res.status(400).json({ success: false, error: '缺少 URL 参数' });
      return;
    }

    // 这里由于是后端，没法像插件那样直接读取当前浏览器 DOM，
    // 我们模拟一个简单的抓取返回（或者将来可以接入 Puppeteer / Playwright 真实抓取）
    
    // 模拟网络请求延迟
    await new Promise(resolve => setTimeout(resolve, 1500));

    let parsedData = {
      company_name: '未知公司',
      position_title: '解析得到的岗位',
      source_platform: '未知平台',
      salary_range_min: null,
      salary_range_max: null,
      job_description: '请手动补充职位描述'
    };

    if (url.includes('zhipin.com')) {
      parsedData = {
        company_name: 'Boss直聘某公司',
        position_title: '高级工程师 (模拟解析)',
        source_platform: 'Boss直聘',
        salary_range_min: '20',
        salary_range_max: '35',
        job_description: '1. 负责系统架构设计\n2. 具备丰富的开发经验\n(注：这是后端模拟解析结果，推荐使用浏览器插件获取真实数据)'
      };
    } else if (url.includes('tencent.com') || url.includes('qq.com')) {
      parsedData = {
        company_name: '腾讯 (Tencent)',
        position_title: '开发工程师 (模拟解析)',
        source_platform: '腾讯招聘',
        salary_range_min: null,
        salary_range_max: null,
        job_description: '腾讯招聘岗位要求...\n(注：这是后端模拟解析结果，推荐使用浏览器插件获取真实数据)'
      };
    } else if (url.includes('xiaohongshu.com')) {
      parsedData = {
        company_name: '小红书',
        position_title: '后端开发 (模拟解析)',
        source_platform: '小红书招聘',
        salary_range_min: null,
        salary_range_max: null,
        job_description: '小红书岗位要求...\n(注：这是后端模拟解析结果，推荐使用浏览器插件获取真实数据)'
      };
    } else {
      res.status(400).json({ success: false, error: '暂不支持解析该平台的链接' });
      return;
    }

    res.status(200).json({
      success: true,
      data: parsedData
    });

  } catch (error: any) {
    console.error('URL Parsing Error:', error);
    res.status(500).json({
      success: false,
      error: error.message || '解析失败'
    });
  }
});

export default router;
