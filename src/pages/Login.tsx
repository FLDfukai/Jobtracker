import React from 'react';
import { Link } from 'react-router-dom';
import { Briefcase } from 'lucide-react';

export const Login: React.FC = () => {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-md space-y-6 bg-white p-8 rounded-xl shadow-md">
        <div>
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blue-100">
            <Briefcase className="h-8 w-8 text-blue-600" />
          </div>
          <h2 className="mt-6 text-center text-2xl font-bold tracking-tight text-gray-900">本地桌面版无需登录</h2>
          <p className="mt-2 text-center text-sm text-gray-600">请直接进入首页使用岗位管理与插件同步</p>
        </div>
        <Link
          to="/"
          className="flex w-full justify-center rounded-md border border-transparent bg-blue-600 py-2 px-4 text-sm font-medium text-white hover:bg-blue-700"
        >
          进入首页
        </Link>
      </div>
    </div>
  );
};
