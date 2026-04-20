document.addEventListener('DOMContentLoaded', () => {
  const extractBtn = document.getElementById('extractBtn');
  const statusMsg = document.getElementById('statusMsg');

  const apiBaseUrlInput = document.getElementById('apiBaseUrlInput');
  const saveApiBaseUrlBtn = document.getElementById('saveApiBaseUrlBtn');
  const setLocalBtn = document.getElementById('setLocalBtn');
  const setOnlineBtn = document.getElementById('setOnlineBtn');

  const pairCodeInput = document.getElementById('pairCodeInput');
  const pairBtn = document.getElementById('pairBtn');
  const pairHint = document.getElementById('pairHint');

  const LOCAL_API_BASE_URL = 'http://localhost:3001';
  const ONLINE_API_BASE_URL = 'https://trae6opyi9eu.vercel.app';
  const DEFAULT_API_BASE_URL = ONLINE_API_BASE_URL;

  const normalizeBaseUrl = (value) => {
    if (!value) return '';
    return String(value).trim().replace(/\/$/, '');
  };

  const loadApiBaseUrlToInput = () => {
    chrome.storage.local.get(['apiBaseUrl'], (cfg) => {
      const apiBaseUrl = normalizeBaseUrl(cfg.apiBaseUrl || DEFAULT_API_BASE_URL);
      if (apiBaseUrlInput) apiBaseUrlInput.value = apiBaseUrl;
    });
  };

  const saveApiBaseUrl = (value) => {
    const apiBaseUrl = normalizeBaseUrl(value);
    chrome.storage.local.set({ apiBaseUrl }, () => {
      if (apiBaseUrlInput) apiBaseUrlInput.value = apiBaseUrl;
    });
  };

  const loadPairStatus = () => {
    chrome.storage.local.get(['localToken'], (cfg) => {
      const token = cfg.localToken || '';
      if (!pairHint) return;
      if (token) {
        pairHint.textContent = '已配对：可以同步到本地桌面软件';
        pairHint.style.color = '#059669';
      } else {
        pairHint.textContent = '未配对：先配对再同步';
        pairHint.style.color = '#6b7280';
      }
    });
  };

  const doPair = async () => {
    const pairCode = (pairCodeInput ? pairCodeInput.value : '').trim();
    if (!pairCode) {
      alert('请输入桌面软件上的 6 位配对码');
      return;
    }

    chrome.storage.local.get(['apiBaseUrl'], async (cfg) => {
      const apiBaseUrl = normalizeBaseUrl(cfg.apiBaseUrl || (apiBaseUrlInput ? apiBaseUrlInput.value : DEFAULT_API_BASE_URL) || DEFAULT_API_BASE_URL);
      const endpoint = `${apiBaseUrl}/api/v1/pair`;
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pairCode }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.success) {
          throw new Error((json && json.error) || `HTTP ${res.status}`);
        }
        chrome.storage.local.set({ localToken: json.token }, () => {
          loadPairStatus();
          alert('配对成功，可以开始同步');
        });
      } catch (e) {
        alert('配对失败：' + ((e && e.message) || '未知错误'));
      }
    });
  };

  const isOnlineBase = (apiBaseUrl) => {
    const v = String(apiBaseUrl || '')
    return v.startsWith(ONLINE_API_BASE_URL)
  }

  const updatePairUi = () => {
    chrome.storage.local.get(['apiBaseUrl', 'localToken'], (cfg) => {
      const apiBaseUrl = normalizeBaseUrl(cfg.apiBaseUrl || (apiBaseUrlInput ? apiBaseUrlInput.value : DEFAULT_API_BASE_URL) || DEFAULT_API_BASE_URL);
      const online = isOnlineBase(apiBaseUrl)

      if (online) {
        if (pairHint) {
          pairHint.textContent = '线上模式：无需配对，直接同步到网页版'
          pairHint.style.color = '#2563eb'
        }
        if (pairCodeInput) pairCodeInput.disabled = true
        if (pairBtn) pairBtn.disabled = true
      } else {
        if (pairCodeInput) pairCodeInput.disabled = false
        if (pairBtn) pairBtn.disabled = false
        loadPairStatus()
      }
    })
  }

  if (saveApiBaseUrlBtn) {
    saveApiBaseUrlBtn.addEventListener('click', () => {
      saveApiBaseUrl(apiBaseUrlInput ? apiBaseUrlInput.value : '');
      updatePairUi();
    });
  }
  if (setLocalBtn) {
    setLocalBtn.addEventListener('click', () => {
      saveApiBaseUrl(LOCAL_API_BASE_URL);
      updatePairUi();
    });
  }
  if (setOnlineBtn) {
    setOnlineBtn.addEventListener('click', () => {
      saveApiBaseUrl(ONLINE_API_BASE_URL);
      updatePairUi();
    });
  }

  loadApiBaseUrlToInput();
  updatePairUi();

  if (pairBtn) {
    pairBtn.addEventListener('click', () => {
      doPair();
    });
  }

  extractBtn.addEventListener('click', async () => {
    // 获取当前活动标签页
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    if (!tab) return;

    // 检查是否在支持的网站列表内
    const isSupported = tab.url.includes('zhipin.com/job_detail/') || 
                        tab.url.includes('careers.tencent.com') ||
                        tab.url.includes('join.qq.com/post_detail.html') ||
                        tab.url.includes('job.xiaohongshu.com');

    if (isSupported) {
      // 向 Content Script 发送提取消息
      chrome.tabs.sendMessage(tab.id, { action: 'EXTRACT_JOB' }, (response) => {
        if (chrome.runtime.lastError) {
          console.error(chrome.runtime.lastError);
          alert('请先刷新招聘网页，然后再试。');
          return;
        }

        if (response && response.success) {
          console.log('提取到的数据:', response.data);
          
          extractBtn.style.display = 'none';
          statusMsg.innerText = '⏳ 正在同步到 JobTracker...';
          statusMsg.style.display = 'block';
          statusMsg.style.color = '#ca8a04'; // yellow
          
          // 将提取的数据保存到本地存储，前端页面可以读取
          chrome.storage.local.set({ lastExtractedJob: response.data });

          // 发送数据到我们的后端 API
          // 默认走线上地址，也可通过 chrome.storage.local 覆盖为本地（如 http://localhost:3001）
          chrome.storage.local.get(['apiBaseUrl', 'localToken'], (cfg) => {
            const apiBaseUrl = normalizeBaseUrl(cfg.apiBaseUrl || (apiBaseUrlInput ? apiBaseUrlInput.value : DEFAULT_API_BASE_URL) || DEFAULT_API_BASE_URL);
            const online = isOnlineBase(apiBaseUrl)

            const endpoint = online
              ? `${apiBaseUrl}/api/extension/job`
              : `${apiBaseUrl}/api/v1/jobs/import`;

            const headers = { 'Content-Type': 'application/json' }
            const token = cfg.localToken || ''
            if (!online) {
              if (!token) {
                statusMsg.innerText = '❌ 未配对：请先在弹窗中输入配对码并点击“配对”';
                statusMsg.style.color = '#dc2626';
                extractBtn.style.display = 'block';
                return;
              }
              headers['Authorization'] = `Bearer ${token}`
            }

            fetch(endpoint, {
              method: 'POST',
              headers,
              body: JSON.stringify(response.data)
            })
            .then(res => {
              if (!res.ok) {
                return res.json().then(err => { throw new Error(err.error || 'HTTP error ' + res.status); })
                       .catch(() => { throw new Error('HTTP error ' + res.status); });
              }
              return res.json();
            })
            .then(apiResponse => {
              if (apiResponse.success) {
                statusMsg.innerText = online ? '✅ 同步成功！请前往网页版查看。' : '✅ 同步成功！请返回桌面软件查看。';
                statusMsg.style.color = '#059669'; // green
              } else {
                throw new Error(apiResponse.error || '同步失败');
              }
            })
            .catch(err => {
              console.error('API Error:', err);
              statusMsg.innerText = '❌ 同步失败: ' + (err.message || '网络或服务器错误');
              statusMsg.style.color = '#dc2626'; // red
              extractBtn.style.display = 'block';
            });
          });
          
        } else {
          alert('提取失败，可能页面结构已改变或当前页面不是岗位详情页。');
        }
      });
    } else {
      alert('暂不支持此网站！\n目前支持：Boss直聘、腾讯招聘、小红书招聘的岗位详情页。');
    }
  });
});
