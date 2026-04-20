import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, Clock, CheckCircle, XCircle, ChevronRight, Plus, Copy, RefreshCcw, Plug } from 'lucide-react';
import { getStatusBadge, getStatusText } from './Jobs';
import { localApi, type LocalApiStatus, type JobPosting } from '../lib/localApi';

interface DashboardStats {
  total: number;
  interviewing: number;
  offers: number;
  rejected: number;
}

export const Dashboard: React.FC = () => {
  const [stats, setStats] = useState<DashboardStats>({
    total: 0,
    interviewing: 0,
    offers: 0,
    rejected: 0,
  });
  const [recentJobs, setRecentJobs] = useState<JobPosting[]>([]);
  const [loading, setLoading] = useState(true);
  const [localStatus, setLocalStatus] = useState<LocalApiStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [copyOk, setCopyOk] = useState(false);

  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        setLoading(true);
        setStatusError(null);
        const status = await localApi.getStatus();
        setLocalStatus(status);

        const jobsRes = await localApi.listJobs();
        const jobs = jobsRes.data || [];

        const newStats = {
          total: jobs.filter((j) => j.status !== 'deleted').length,
          interviewing: jobs.filter((j) => ['interview_1', 'interview_2', 'interview_final', 'interview_hr'].includes(j.status)).length,
          offers: jobs.filter((j) => j.status === 'offer' || j.status === 'accepted').length,
          rejected: jobs.filter((j) => j.status === 'rejected' || j.status === 'declined').length,
        };
        setStats(newStats);

        const recent = jobs
          .slice()
          .sort((a, b) => new Date(b.captured_at).getTime() - new Date(a.captured_at).getTime())
          .slice(0, 5);

        setRecentJobs(recent);

      } catch (error) {
        setStatusError(error?.message || '无法连接本地服务，请确认桌面端已启动');
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, []);

  const handleCopyPairCode = async () => {
    if (!localStatus?.pairCode) return;
    await navigator.clipboard.writeText(localStatus.pairCode);
    setCopyOk(true);
    window.setTimeout(() => setCopyOk(false), 1200);
  };

  const handleRefreshPairCode = async () => {
    try {
      setStatusError(null);
      const status = await localApi.refreshPairCode();
      setLocalStatus(status);
    } catch (e: any) {
      setStatusError(e?.message || '刷新配对码失败');
    }
  };

  const statCards = [
    { name: '总投递数', value: stats.total, icon: Briefcase, color: 'text-blue-600', bgColor: 'bg-blue-100' },
    { name: '面试中', value: stats.interviewing, icon: Clock, color: 'text-yellow-600', bgColor: 'bg-yellow-100' },
    { name: '已获 Offer', value: stats.offers, icon: CheckCircle, color: 'text-green-600', bgColor: 'bg-green-100' },
    { name: '已拒绝/未通过', value: stats.rejected, icon: XCircle, color: 'text-red-600', bgColor: 'bg-red-100' },
  ];

  if (loading) {
    return <div className="flex h-64 items-center justify-center">加载中...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">求职概览</h1>
        <div className="flex space-x-3">
          <Link
            to="/jobs/new"
            className="inline-flex items-center justify-center rounded-md border border-transparent bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 sm:w-auto"
          >
            <Plus className="-ml-1 mr-2 h-5 w-5" />
            添加投递
          </Link>
        </div>
      </div>

      {statusError && (
        <div className="rounded-md bg-red-50 p-4 text-sm text-red-700">
          {statusError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="overflow-hidden rounded-lg bg-white shadow">
          <div className="p-5">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center text-sm font-medium text-gray-700">
                  <Plug className="mr-2 h-4 w-4 text-blue-600" />
                  插件同步配对码
                </div>
                <div className="mt-2 flex items-center">
                  <div className="text-2xl font-bold tracking-widest text-gray-900">
                    {localStatus?.pairCode || '----'}
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyPairCode}
                    className="ml-3 inline-flex items-center rounded-md border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                    disabled={!localStatus?.pairCode}
                  >
                    <Copy className="mr-1.5 h-4 w-4" />
                    {copyOk ? '已复制' : '复制'}
                  </button>
                  <button
                    type="button"
                    onClick={handleRefreshPairCode}
                    className="ml-2 inline-flex items-center rounded-md border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                    disabled={!localStatus}
                  >
                    <RefreshCcw className="mr-1.5 h-4 w-4" />
                    刷新
                  </button>
                </div>
                <div className="mt-2 text-xs text-gray-500">
                  本机地址：127.0.0.1:{localStatus?.port ?? 17890}；最近同步：{localStatus?.lastImportAt ? new Date(localStatus.lastImportAt).toLocaleString() : '暂无'}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="overflow-hidden rounded-lg bg-white shadow">
          <div className="p-5">
            <div className="text-sm font-medium text-gray-700">使用提示</div>
            <div className="mt-2 text-sm text-gray-600 leading-6">
              1) 打开浏览器插件 → 输入配对码完成授权
              <br />
              2) 在招聘网站岗位详情页点击“提取当前岗位”
              <br />
              3) 回到本软件在“岗位管理”中查看与更新状态
            </div>
          </div>
        </div>
      </div>

      {/* 状态卡片 */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((item) => (
          <div key={item.name} className="overflow-hidden rounded-lg bg-white shadow">
            <div className="p-5">
              <div className="flex items-center">
                <div className="flex-shrink-0">
                  <div className={`rounded-md p-3 ${item.bgColor}`}>
                    <item.icon className={`h-6 w-6 ${item.color}`} aria-hidden="true" />
                  </div>
                </div>
                <div className="ml-5 w-0 flex-1">
                  <dl>
                    <dt className="truncate text-sm font-medium text-gray-500">{item.name}</dt>
                    <dd>
                      <div className="text-lg font-medium text-gray-900">{item.value}</div>
                    </dd>
                  </dl>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* 最近投递列表 */}
      <div className="overflow-hidden rounded-lg bg-white shadow">
        <div className="border-b border-gray-200 px-4 py-5 sm:px-6 flex justify-between items-center">
          <h3 className="text-lg font-medium leading-6 text-gray-900">近期投递动态</h3>
          <Link to="/jobs" className="text-sm font-medium text-blue-600 hover:text-blue-500 flex items-center">
            查看全部
            <ChevronRight className="ml-1 h-4 w-4" />
          </Link>
        </div>
        <ul className="divide-y divide-gray-200">
          {recentJobs.length > 0 ? (
            recentJobs.map((job) => (
              <li key={job.id}>
                <Link to={`/jobs/${job.id}`} className="block hover:bg-gray-50">
                  <div className="px-4 py-4 sm:px-6">
                    <div className="flex items-center justify-between">
                      <p className="truncate text-sm font-medium text-blue-600">{job.title}</p>
                      <div className="ml-2 flex flex-shrink-0">
                        <p className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold leading-5 ${getStatusBadge(job.status)}`}>
                          {getStatusText(job.status)}
                        </p>
                      </div>
                    </div>
                    <div className="mt-2 sm:flex sm:justify-between">
                      <div className="sm:flex">
                        <p className="flex items-center text-sm text-gray-500">
                          <Briefcase className="mr-1.5 h-4 w-4 flex-shrink-0 text-gray-400" />
                          {job.company_name}
                        </p>
                      </div>
                      <div className="mt-2 flex items-center text-sm text-gray-500 sm:mt-0">
                        <Clock className="mr-1.5 h-4 w-4 flex-shrink-0 text-gray-400" />
                        <p>
                          抓取于 {new Date(job.captured_at).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                  </div>
                </Link>
              </li>
            ))
          ) : (
            <li className="px-4 py-12 text-center text-sm text-gray-500">
              暂无投递记录，点击右上角"添加投递"开始管理你的求职进度
            </li>
          )}
        </ul>
      </div>
    </div>
  );
};
