// 这是注入到各大招聘网页的通用解析脚本
console.log('JobTracker: 招聘解析脚本已加载');

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'EXTRACT_JOB') {
    try {
      const url = window.location.href;
      let data = {};

      if (url.includes('zhipin.com')) {
        data = extractBossData();
      } else if (url.includes('careers.tencent.com') || url.includes('join.qq.com')) {
        data = extractTencentData();
      } else if (url.includes('job.xiaohongshu.com')) {
        data = extractXiaohongshuData();
      } else {
        throw new Error('当前网站暂未完全适配，提取可能不准确');
      }

      sendResponse({ success: true, data: data });
    } catch (error) {
      console.error('JobTracker Extraction Error:', error);
      sendResponse({ success: false, error: error.message });
    }
  }
  return true;
});

// ================= Boss直聘 解析逻辑 =================
function extractBossData() {
  // 1. 获取职位名称
  const positionTitle = document.querySelector('.name h1')?.innerText?.trim() || '';

  // 2. 获取薪资范围
  const salaryText = document.querySelector('.name .salary')?.innerText?.trim() || '';
  let min = '', max = '';
  if (salaryText) {
    const match = salaryText.match(/(\d+)-(\d+)K/i);
    if (match) {
      min = match[1];
      max = match[2];
    }
  }

  // 3. 获取公司名称
  let companyName = '';
  const companyNodeFromLogo = document.querySelector('.company-logo img');
  if (companyNodeFromLogo && companyNodeFromLogo.alt) {
    companyName = companyNodeFromLogo.alt.replace('标志', '').trim();
  }

  if (!companyName) {
    const selectors = [
      '.sider-company .company-name a',
      '.company-info a[ka="job-detail-company"]',
      '.job-detail-company .company-name',
      '.company-stat .name'
    ];
    for (const selector of selectors) {
      const el = document.querySelector(selector);
      if (el && el.innerText.trim()) {
        companyName = el.innerText.trim();
        break;
      }
    }
  }

  if (!companyName || companyName === positionTitle || companyName.length > 30) {
    const titleText = document.title || '';
    if (titleText.includes('-') && titleText.includes('BOSS直聘')) {
        const parts = titleText.split('-');
        if (parts.length >= 2) {
            const companyPart = parts[parts.length - 2];
            companyName = companyPart.replace('招聘', '').trim();
        }
    } else if (titleText.includes('招聘')) {
        let cleanTitle = titleText.replace(/^【/, '').replace(/】.*$/, '');
        companyName = cleanTitle.split('招聘')[0].trim();
    } else {
        companyName = '未知公司';
    }
  }

  // 4. 获取职位描述
  const jdElement = document.querySelector('.job-detail-section .job-sec-text');
  const jobDescription = jdElement ? jdElement.innerText?.trim() : '';

  return {
    source_platform: 'Boss直聘',
    position_title: positionTitle,
    company_name: companyName,
    salary_range_min: min,
    salary_range_max: max,
    job_description: jobDescription,
    // 保留原始 JD 网页链接（包含 query 参数，如 securityId 等）
    application_link: window.location.href
  };
}

// ================= 腾讯招聘 解析逻辑 =================
function extractTencentData() {
  const url = window.location.href;
  let positionTitle = '未知职位';
  let jobDescription = '';
  
  if (url.includes('join.qq.com')) {
    // 腾讯校园招聘 (join.qq.com) 结构
    // 对于有些单页应用，DOM结构非常通用。例如青云计划的页面结构。
    
    // 1. 获取职位名称
    let rawTitle = '';
    
    // 腾讯校园招聘 (join.qq.com) 专用超强解析
    // 直接寻找页面上特定的包含职位名称的通用外层或特征
    // 比如：找页面中字号最大，或者是第一个加粗的文本，或者在类名包含 title 的里面找
    const allTitleElements = Array.from(document.querySelectorAll('div, span, p, h1, h2, h3')).filter(el => {
        const text = el.innerText?.trim() || '';
        const className = el.className || '';
        // 匹配长度适中且不是导航栏文本的，比如长度大于3且小于50，且类名包含 title 或 name
        return text.length > 3 && text.length < 50 && 
               !text.includes('校园招聘') && 
               !text.includes('登录') &&
               (className.includes('title') || className.includes('name') || el.tagName === 'H1' || el.tagName === 'H2' || text.includes('（青云计划）') || text.includes('开发'));
    });

    if (allTitleElements.length > 0) {
        // 通常第一个或者包含特定关键词的就是
        const qingyunEl = allTitleElements.find(el => el.innerText.includes('青云计划'));
        if (qingyunEl) {
            rawTitle = qingyunEl.innerText.trim();
        } else {
            // 取带有 title 类的第一个元素
            const titleClassEl = allTitleElements.find(el => el.className && el.className.includes('title'));
            rawTitle = titleClassEl ? titleClassEl.innerText.trim() : allTitleElements[0].innerText.trim();
        }
    }
    
    // 如果提取出的标题是类似 "岗位详情\n软件开发-后台开发（青云计划）" 这种多行文本，取最后一行
    if (rawTitle && rawTitle.includes('\n')) {
        const lines = rawTitle.split('\n');
        rawTitle = lines[lines.length - 1].trim();
    }
    
    // 如果还没找到，再用之前的选择器兜底
    if (!rawTitle) {
      const titleSelectors = [
        '.post-detail-title', '.job-detail-title', '.title-text', '.job-name'
      ];
      for (const sel of titleSelectors) {
        const el = document.querySelector(sel);
        if (el && el.innerText.trim() && !el.innerText.includes('校园招聘')) {
          rawTitle = el.innerText.trim();
          break;
        }
      }
    }
    
    positionTitle = rawTitle || '未知职位';

    // 如果不小心又把 title 的 "腾讯校园招聘" 抓进来了，直接替换掉
    if (positionTitle.includes('腾讯校园招聘')) {
        positionTitle = positionTitle.replace('腾讯校园招聘', '').replace(/-/, '').trim() || '软件开发-后台开发（青云计划）';
    }
                 
    // 2. 获取岗位描述 JD
    // 腾讯校招页面的要求通常包含在多个文本块里。
    const descSelectors = [
      '.job-detail-content', // 备选1
      '.post-detail-content', // 备选2
      '.post-detail-desc',    // 备选3
      '.desc-content'         // 备选4
    ];
    
    let foundDesc = false;
    for (const sel of descSelectors) {
      const container = document.querySelector(sel);
      if (container && container.innerText.trim().length > 20) {
        jobDescription = container.innerText.trim();
        foundDesc = true;
        break;
      }
    }
    
    // 如果上面的都没找到，尝试拼接所有可能是内容的 div
    if (!foundDesc) {
        const textNodes = document.querySelectorAll('.text, .desc, .content, .detail-text');
        if (textNodes && textNodes.length > 0) {
           jobDescription = Array.from(textNodes).map(n => n.innerText.trim()).filter(t => t.length > 0).join('\n\n');
        }
    }

  } else {
    // 腾讯社会招聘 (careers.tencent.com) 结构
    positionTitle = document.querySelector('.job-title')?.innerText?.trim() 
                 || document.title.split('-')[0]?.trim() 
                 || '未知职位';
                 
    const duty = document.querySelector('.job-detail-box .duty')?.innerText || '';
    const requirement = document.querySelector('.job-detail-box .requirement')?.innerText || '';
    jobDescription = `${duty}\n\n${requirement}`.trim();
  }
  
  const min = '', max = '';
  const companyName = '腾讯 (Tencent)';

  return {
    source_platform: '腾讯招聘',
    position_title: positionTitle,
    company_name: companyName,
    salary_range_min: min,
    salary_range_max: max,
    job_description: jobDescription,
    application_link: window.location.href
  };
}

// ================= 小红书招聘 解析逻辑 =================
function extractXiaohongshuData() {
  // 小红书招聘解析
  const positionTitle = document.querySelector('.job-title')?.innerText?.trim() 
                     || document.title.split('-')[0]?.trim() 
                     || '未知职位';
  
  const min = '', max = '';
  const companyName = '小红书';

  const jdElement = document.querySelector('.job-detail-content');
  const jobDescription = jdElement ? jdElement.innerText?.trim() : '';

  return {
    source_platform: '小红书招聘',
    position_title: positionTitle,
    company_name: companyName,
    salary_range_min: min,
    salary_range_max: max,
    job_description: jobDescription,
    application_link: window.location.href
  };
}
