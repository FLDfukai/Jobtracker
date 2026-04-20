import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Save, ArrowLeft, Wand2, Link } from 'lucide-react';
import { STATUS_OPTIONS } from './Jobs';
import { localApi } from '../lib/localApi';

export const JobForm: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = Boolean(id);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [parsingUrl, setParsingUrl] = useState(false);

  const [formData, setFormData] = useState({
    company_name: '',
    title: '',
    source_url: '',
    source_site: '',
    status: 'applied',
    salary_text: '',
    location: '',
    jd_text: '',
    notes: ''
  });

  useEffect(() => {
    if (!isEdit || !id) return;
    const fetchJob = async () => {
      try {
        const res = await localApi.getJob(id);
        const data = res.data;
        setFormData({
          company_name: data.company_name,
          title: data.title,
          source_url: data.source_url,
          source_site: data.source_site,
          status: data.status,
          salary_text: data.salary_text || '',
          location: data.location || '',
          jd_text: data.jd_text || '',
          notes: (data as any).notes || '',
        });
      } catch {
        setError('无法加载岗位信息');
      }
    };
    fetchJob();
  }, [id, isEdit]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  // ... existing code ...

  const handleParseUrl = async () => {
    if (!formData.source_url) {
      setError('请先输入岗位链接');
      return;
    }

    try {
      setParsingUrl(true);
      setError(null);

      const data = await localApi.parseUrl(formData.source_url);
      if (!data.success) throw new Error('解析失败，暂不支持该平台的链接');

      setFormData(prev => ({
        ...prev,
        company_name: data.data.company_name || prev.company_name,
        title: data.data.position_title || prev.title,
        source_site: data.data.source_platform || prev.source_site,
        salary_text: data.data.salary_text || prev.salary_text,
        location: data.data.location || prev.location,
        jd_text: data.data.job_description || prev.jd_text,
      }));
    } catch (err: any) {
      setError(err.message || '解析链接失败，请检查网络或稍后重试');
    } finally {
      setParsingUrl(false);
    }
  };

  // 新增：监听来自插件的数据 (可选的高级集成)
  useEffect(() => {
    // 如果插件通过 window.postMessage 注入了数据，这里可以接收
    const handleMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'JOB_EXTRACTED') {
        const data = event.data.payload;
        setFormData(prev => ({
          ...prev,
          company_name: data.company_name || prev.company_name,
          title: data.position_title || prev.title,
          source_site: data.source_platform || prev.source_site,
          salary_text: data.salary_text || prev.salary_text,
          jd_text: data.job_description || prev.jd_text,
          source_url: data.application_link || prev.source_url,
        }));
      }
    };
    
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    setLoading(true);
    setError(null);

    try {
      if (isEdit) {
        if (!id) throw new Error('缺少岗位 ID');
        await localApi.updateJob(id, {
          company_name: formData.company_name,
          title: formData.title,
          source_url: formData.source_url,
          source_site: formData.source_site,
          status: formData.status,
          salary_text: formData.salary_text || null,
          location: formData.location || null,
          jd_text: formData.jd_text || null,
          updated_at: new Date().toISOString(),
          ...(formData.notes ? ({ notes: formData.notes } as any) : {}),
        } as any);
      } else {
        await localApi.createJob({
          company_name: formData.company_name,
          title: formData.title,
          source_url: formData.source_url,
          source_site: formData.source_site || '手动添加',
          status: formData.status,
          salary_text: formData.salary_text || null,
          location: formData.location || null,
          jd_text: formData.jd_text || null,
          ...(formData.notes ? ({ notes: formData.notes } as any) : {}),
        } as any);
      }

      navigate('/jobs');
    } catch (err: any) {
      console.error('Error saving job:', err);
      setError(err.message || '保存失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center">
          <button 
            onClick={() => navigate('/jobs')}
            className="mr-4 text-gray-400 hover:text-gray-600"
          >
            <ArrowLeft className="h-6 w-6" />
          </button>
          <h1 className="text-2xl font-bold text-gray-900">
            {isEdit ? '编辑岗位投递' : '添加新投递'}
          </h1>
        </div>
      </div>

      {error && (
        <div className="rounded-md bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white shadow sm:rounded-lg">
        <div className="px-4 py-5 sm:p-6 space-y-6">
          
          {/* 智能解析区 (仅在新建时显示) */}
          {!isEdit && (
            <div className="bg-blue-50 border border-blue-200 rounded-md p-4">
              <h3 className="text-sm font-medium text-blue-800 flex items-center mb-3">
                <Wand2 className="h-4 w-4 mr-2" />
                通过链接智能解析
              </h3>
              <div className="flex space-x-3">
                <input
                  type="url"
                  name="source_url"
                  value={formData.source_url}
                  onChange={handleChange}
                  placeholder="粘贴 Boss直聘、腾讯招聘、小红书 等招聘平台的岗位链接"
                  className="block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
                />
                <button
                  type="button"
                  onClick={handleParseUrl}
                  disabled={parsingUrl || !formData.source_url}
                  className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300"
                >
                  {parsingUrl ? '解析中...' : '一键提取'}
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-y-6 gap-x-4 sm:grid-cols-2">
            <div className="sm:col-span-1">
              <label className="block text-sm font-medium text-gray-700">公司名称 *</label>
              <div className="mt-1">
                <input
                  type="text"
                  name="company_name"
                  required
                  value={formData.company_name}
                  onChange={handleChange}
                  className="block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
                />
              </div>
            </div>

            <div className="sm:col-span-1">
              <label className="block text-sm font-medium text-gray-700">职位名称 *</label>
              <div className="mt-1">
                <input
                  type="text"
                  name="title"
                  required
                  value={formData.title}
                  onChange={handleChange}
                  className="block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
                />
              </div>
            </div>

            <div className="sm:col-span-1">
              <label className="block text-sm font-medium text-gray-700">当前状态</label>
              <div className="mt-1">
                <select
                  name="status"
                  value={formData.status}
                  onChange={handleChange}
                  className="block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
                >
                  {STATUS_OPTIONS.filter(opt => opt.value !== 'all').map(opt => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="sm:col-span-1">
              <label className="block text-sm font-medium text-gray-700">来源渠道</label>
              <div className="mt-1">
                <input
                  type="text"
                  name="source_site"
                  placeholder="如: 官网, Boss, 内推等"
                  value={formData.source_site}
                  onChange={handleChange}
                  className="block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
                />
              </div>
            </div>

            <div className="sm:col-span-1">
              <label className="block text-sm font-medium text-gray-700">JD 网页链接</label>
              <div className="mt-1">
                <div className="flex space-x-2">
                  <input
                    type="url"
                    name="source_url"
                    value={formData.source_url}
                    onChange={handleChange}
                    placeholder="粘贴原始岗位详情链接"
                    className="block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
                  />
                  <a
                    href={formData.source_url || '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center justify-center rounded-md p-2 text-sm font-medium text-white shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 ${
                      formData.source_url
                        ? 'bg-blue-600 hover:bg-blue-700'
                        : 'bg-blue-300 pointer-events-none'
                    }`}
                    aria-disabled={!formData.source_url}
                    aria-label="打开 JD 网页链接"
                    title={formData.source_url ? '打开 JD 网页链接' : '请输入 JD 网页链接后可打开'}
                  >
                    <Link className="h-4 w-4" />
                  </a>
                </div>
              </div>
            </div>

            <div className="sm:col-span-1">
              <label className="block text-sm font-medium text-gray-700">薪资</label>
              <div className="mt-1">
                <input
                  type="text"
                  name="salary_text"
                  placeholder="例如：20-35K·14薪 / 面议"
                  value={formData.salary_text}
                  onChange={handleChange}
                  className="block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
                />
              </div>
            </div>

            <div className="sm:col-span-1">
              <label className="block text-sm font-medium text-gray-700">地点</label>
              <div className="mt-1">
                <input
                  type="text"
                  name="location"
                  placeholder="例如：北京 / 远程"
                  value={formData.location}
                  onChange={handleChange}
                  className="block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-gray-700">职位描述 (JD)</label>
              <div className="mt-1">
                <textarea
                  name="jd_text"
                  rows={4}
                  value={formData.jd_text}
                  onChange={handleChange}
                  className="block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-gray-700">备注</label>
              <div className="mt-1">
                <textarea
                  name="notes"
                  rows={2}
                  value={formData.notes}
                  onChange={handleChange}
                  className="block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
                />
              </div>
            </div>
          </div>
        </div>
        <div className="bg-gray-50 px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse rounded-b-lg">
          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-blue-600 text-base font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 sm:ml-3 sm:w-auto sm:text-sm disabled:bg-blue-400"
          >
            <Save className="mr-2 h-4 w-4" />
            {loading ? '保存中...' : '保存'}
          </button>
          <button
            type="button"
            onClick={() => navigate('/jobs')}
            className="mt-3 w-full inline-flex justify-center rounded-md border border-gray-300 shadow-sm px-4 py-2 bg-white text-base font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm"
          >
            取消
          </button>
        </div>
      </form>
    </div>
  );
};
