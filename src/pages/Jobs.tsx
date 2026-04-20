import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, DollarSign, Calendar, Plus, Search, Filter, Trash2, Link as LinkIcon } from 'lucide-react';
import Select from 'react-select';
import { localApi, type JobPosting } from '../lib/localApi';

// 扩展的状态定义
export const STATUS_OPTIONS = [
  { value: 'all', label: '全部状态' },
  { value: 'pending', label: '待投递' },
  { value: 'applied', label: '已投递' },
  { value: 'viewed', label: '已查看' },
  { value: 'test', label: '笔试/测评' },
  { value: 'interview_1', label: '一面' },
  { value: 'interview_2', label: '二面' },
  { value: 'interview_final', label: '终面' },
  { value: 'interview_hr', label: 'HR面' },
  { value: 'offer', label: 'Offer' },
  { value: 'accepted', label: '已接受' },
  { value: 'rejected', label: '未通过' },
  { value: 'declined', label: '已拒绝' },
];

export const getStatusBadge = (status: string) => {
  switch (status) {
    case 'pending': return 'bg-gray-100 text-gray-800';
    case 'applied': return 'bg-blue-50 text-blue-600';
    case 'viewed': return 'bg-indigo-100 text-indigo-800';
    case 'test': return 'bg-purple-100 text-purple-800';
    case 'interview_1': return 'bg-yellow-100 text-yellow-800';
    case 'interview_2': return 'bg-orange-100 text-orange-800';
    case 'interview_final': return 'bg-pink-100 text-pink-800';
    case 'interview_hr': return 'bg-rose-100 text-rose-800';
    case 'offer': return 'bg-green-100 text-green-800 border border-green-200';
    case 'accepted': return 'bg-emerald-500 text-white shadow-sm';
    case 'rejected': return 'bg-red-100 text-red-800';
    case 'declined': return 'bg-gray-200 text-gray-600 line-through';
    case 'deleted': return 'bg-stone-100 text-stone-500';
    default: return 'bg-gray-100 text-gray-800';
  }
};

export const getStatusText = (status: string) => {
  return STATUS_OPTIONS.find(opt => opt.value === status)?.label || status;
};

export const Jobs: React.FC = () => {
  const [jobs, setJobs] = useState<JobPosting[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  
  // 新版多选过滤状态
  const [selectedStatuses, setSelectedStatuses] = useState<any[]>([]);
  const [selectedPlatforms, setSelectedPlatforms] = useState<any[]>([]);
  
  // 从岗位数据中提取唯一的来源渠道
  const availablePlatforms = useMemo(() => {
    const platforms = new Set(jobs.map(job => job.source_site).filter(Boolean));
    return Array.from(platforms).map(p => ({ value: p, label: p }));
  }, [jobs]);

  const fetchJobs = async () => {
    try {
      setLoading(true);

      const res = await localApi.listJobs();
      setJobs(res.data || []);
    } catch (error) {
      console.error('Error fetching jobs:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchJobs();
  }, []);

  // 前端多维过滤逻辑
  const filteredJobs = useMemo(() => {
    let result = jobs;

    // 1. 搜索词过滤
    if (searchTerm) {
      const lowerSearch = searchTerm.toLowerCase();
      result = result.filter(job => 
        job.company_name.toLowerCase().includes(lowerSearch) || 
        job.title.toLowerCase().includes(lowerSearch)
      );
    }

    // 2. 状态多选过滤
    if (selectedStatuses.length > 0) {
      const statusValues = selectedStatuses.map(s => s.value);
      result = result.filter(job => statusValues.includes(job.status));
    }

    // 3. 来源渠道多选过滤
    if (selectedPlatforms.length > 0) {
      const platformValues = selectedPlatforms.map(p => p.value);
      result = result.filter(job => platformValues.includes(job.source_site));
    }

    return result;
  }, [jobs, searchTerm, selectedStatuses, selectedPlatforms]);

  const handleStatusChange = async (jobId: string, newStatus: string, e: React.MouseEvent) => {
    e.preventDefault(); // 阻止链接跳转
    e.stopPropagation();
    
    try {
      await localApi.updateJob(jobId, { status: newStatus, updated_at: new Date().toISOString() });
      
      // 更新本地状态
      if (newStatus === 'deleted') {
        setJobs(jobs.filter(job => job.id !== jobId));
      } else {
        setJobs(jobs.map(job => job.id === jobId ? { ...job, status: newStatus } : job));
      }
    } catch (error) {
      console.error('Error updating status:', error);
      alert('状态更新失败');
    }
  };

  return (
    <div className="space-y-6">
      <div className="sm:flex sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold text-gray-900">岗位管理</h1>
        <div className="mt-4 sm:mt-0 flex space-x-3">
          <Link
            to="/jobs/new"
            className="inline-flex items-center justify-center rounded-md border border-transparent bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
          >
            <Plus className="-ml-1 mr-2 h-5 w-5" />
            添加投递
          </Link>
        </div>
      </div>

      <div className="flex flex-col space-y-4">
        {/* 搜索框单独占一行或在一侧 */}
        <div className="relative w-full md:w-1/2">
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
            <Search className="h-5 w-5 text-gray-400" />
          </div>
          <input
            type="text"
            className="block w-full rounded-md border-gray-300 pl-10 focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
            placeholder="搜索公司或岗位名称..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        {/* 高级多维筛选区 */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-gray-50 p-4 rounded-lg border border-gray-200">
          <div className="flex flex-col">
            <label className="text-xs font-medium text-gray-700 mb-1 flex items-center">
              <Filter className="h-3 w-3 mr-1" /> 投递状态 (多选)
            </label>
            <Select
              isMulti
              options={STATUS_OPTIONS.filter(opt => opt.value !== 'all' && opt.value !== 'deleted')}
              value={selectedStatuses}
              onChange={(newValue) => setSelectedStatuses(newValue as any[])}
              placeholder="全部状态"
              className="text-sm"
              classNamePrefix="react-select"
            />
          </div>

          <div className="flex flex-col">
            <label className="text-xs font-medium text-gray-700 mb-1 flex items-center">
              <MapPin className="h-3 w-3 mr-1" /> 来源渠道 (多选)
            </label>
            <Select
              isMulti
              options={availablePlatforms}
              value={selectedPlatforms}
              onChange={(newValue) => setSelectedPlatforms(newValue as any[])}
              placeholder="全部渠道"
              className="text-sm"
              classNamePrefix="react-select"
            />
          </div>
        </div>
      </div>

      <div className="bg-white shadow sm:rounded-md">
        {loading ? (
          <div className="p-10 text-center text-gray-500">加载中...</div>
        ) : filteredJobs.length > 0 ? (
          <ul className="divide-y divide-gray-200">
            {filteredJobs.map((job) => (
              <li key={job.id}>
                <Link to={`/jobs/${job.id}`} className="block hover:bg-gray-50">
                  <div className="px-4 py-4 sm:px-6">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center">
                        <div className="flex-shrink-0 h-10 w-10 rounded bg-blue-50 flex items-center justify-center border border-blue-100">
                          <span className="text-lg font-bold text-blue-700">
                            {job.company_name.charAt(0)}
                          </span>
                        </div>
                        <div className="ml-4 min-w-0">
                          <div className="flex items-center min-w-0">
                            <p className="truncate text-lg font-medium text-blue-600">{job.title}</p>
                            {job.source_url && (
                              <button
                                type="button"
                                className="ml-2 inline-flex items-center justify-center rounded-md p-1.5 text-blue-600 hover:bg-blue-50 hover:text-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                                title="打开 JD 网页链接"
                                aria-label="打开 JD 网页链接"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  window.open(job.source_url, '_blank', 'noopener,noreferrer');
                                }}
                              >
                                <LinkIcon className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                          <p className="text-sm text-gray-500">{job.company_name}</p>
                        </div>
                      </div>
                      <div className="ml-2 flex flex-shrink-0 items-center space-x-2">
                        <select
                          className={`inline-flex rounded-full px-4 py-1 text-xs font-semibold appearance-none cursor-pointer border-none focus:ring-2 focus:ring-blue-500 focus:outline-none text-center text-center-last ${getStatusBadge(job.status)}`}
                          value={job.status}
                          onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}
                          onChange={(e) => handleStatusChange(job.id, e.target.value, e as any)}
                        >
                          {STATUS_OPTIONS.filter(opt => opt.value !== 'all').map(opt => (
                            <option key={opt.value} value={opt.value} className="bg-white text-gray-900 font-normal">
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        
                        <button
                          onClick={(e) => handleStatusChange(job.id, 'deleted', e)}
                          className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-full transition-colors"
                          title="移至垃圾桶"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    <div className="mt-4 sm:flex sm:justify-between">
                      <div className="sm:flex sm:space-x-6">
                        <p className="flex items-center text-sm text-gray-500">
                          <DollarSign className="mr-1.5 h-4 w-4 flex-shrink-0 text-gray-400" />
                          {job.salary_text || '面议'}
                        </p>
                        {job.source_site && (
                          <p className="mt-2 flex items-center text-sm text-gray-500 sm:mt-0">
                            <MapPin className="mr-1.5 h-4 w-4 flex-shrink-0 text-gray-400" />
                            来源: {job.source_site}
                          </p>
                        )}
                      </div>
                      <div className="mt-2 flex items-center text-sm text-gray-500 sm:mt-0">
                        <Calendar className="mr-1.5 h-4 w-4 flex-shrink-0 text-gray-400" />
                        <p>
                          抓取于 {new Date(job.captured_at).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="p-10 text-center text-gray-500">
            没有找到符合条件的岗位，快去添加吧！
          </div>
        )}
      </div>
    </div>
  );
};
