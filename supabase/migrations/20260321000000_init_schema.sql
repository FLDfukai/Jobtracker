-- 启用 uuid-ossp 扩展
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 创建用户表 (扩展 Supabase Auth)
CREATE TABLE public.users (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email VARCHAR(255) UNIQUE NOT NULL,
    full_name VARCHAR(100),
    avatar_url VARCHAR(500),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 创建简历表
CREATE TABLE public.resumes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_url VARCHAR(500) NOT NULL,
    version_number INTEGER NOT NULL,
    description TEXT,
    parsed_data JSONB, -- AI解析后的结构化简历数据
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 创建岗位投递表
CREATE TABLE public.job_applications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    company_name VARCHAR(200) NOT NULL,
    position_title VARCHAR(200) NOT NULL,
    job_description TEXT,
    application_link VARCHAR(500),
    source_platform VARCHAR(100), -- 采集来源(如 Boss, 拉勾)
    resume_id UUID REFERENCES public.resumes(id),
    match_score INTEGER CHECK (match_score >= 0 AND match_score <= 100), -- AI匹配度得分
    status VARCHAR(50) DEFAULT 'applied' CHECK (status IN ('applied', 'screening', 'interview', 'offer', 'rejected', 'withdrawn')),
    application_date DATE DEFAULT CURRENT_DATE,
    salary_range_min DECIMAL(10,2),
    salary_range_max DECIMAL(10,2),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 创建状态历史表
CREATE TABLE public.application_statuses (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    application_id UUID NOT NULL REFERENCES public.job_applications(id) ON DELETE CASCADE,
    status VARCHAR(50) NOT NULL,
    notes TEXT,
    source VARCHAR(50) DEFAULT 'manual', -- 状态更新来源: manual, email_sync, extension
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 创建索引
CREATE INDEX idx_users_email ON public.users(email);
CREATE INDEX idx_resumes_user_id ON public.resumes(user_id);
CREATE INDEX idx_resumes_version ON public.resumes(user_id, version_number);
CREATE INDEX idx_applications_user_id ON public.job_applications(user_id);
CREATE INDEX idx_applications_status ON public.job_applications(status);
CREATE INDEX idx_applications_created_at ON public.job_applications(created_at DESC);

-- 设置 RLS (Row Level Security)
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resumes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.application_statuses ENABLE ROW LEVEL SECURITY;

-- 创建 RLS 策略
-- Users policies
CREATE POLICY "Users can view their own profile" ON public.users FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can update their own profile" ON public.users FOR UPDATE USING (auth.uid() = id);

-- Resumes policies
CREATE POLICY "Users can view their own resumes" ON public.resumes FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own resumes" ON public.resumes FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own resumes" ON public.resumes FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete their own resumes" ON public.resumes FOR DELETE USING (auth.uid() = user_id);

-- Job Applications policies
CREATE POLICY "Users can view their own job applications" ON public.job_applications FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own job applications" ON public.job_applications FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own job applications" ON public.job_applications FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete their own job applications" ON public.job_applications FOR DELETE USING (auth.uid() = user_id);

-- Application Statuses policies
-- 这里我们需要关联查询来验证所属关系
CREATE POLICY "Users can view statuses of their applications" ON public.application_statuses FOR SELECT USING (
    EXISTS (
        SELECT 1 FROM public.job_applications ja 
        WHERE ja.id = application_statuses.application_id 
        AND ja.user_id = auth.uid()
    )
);
CREATE POLICY "Users can insert statuses for their applications" ON public.application_statuses FOR INSERT WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.job_applications ja 
        WHERE ja.id = application_id 
        AND ja.user_id = auth.uid()
    )
);
CREATE POLICY "Users can update statuses of their applications" ON public.application_statuses FOR UPDATE USING (
    EXISTS (
        SELECT 1 FROM public.job_applications ja 
        WHERE ja.id = application_statuses.application_id 
        AND ja.user_id = auth.uid()
    )
);
CREATE POLICY "Users can delete statuses of their applications" ON public.application_statuses FOR DELETE USING (
    EXISTS (
        SELECT 1 FROM public.job_applications ja 
        WHERE ja.id = application_statuses.application_id 
        AND ja.user_id = auth.uid()
    )
);

-- 授权 anon 和 authenticated 角色
GRANT SELECT, INSERT, UPDATE, DELETE ON public.users TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.resumes TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.job_applications TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.application_statuses TO anon, authenticated;

-- 创建触发器：自动在 auth.users 创建时同步到 public.users
CREATE OR REPLACE FUNCTION public.handle_new_user() 
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.users (id, email, full_name, avatar_url)
  VALUES (
    NEW.id,
    NEW.email,
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'avatar_url'
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- 创建触发器：自动更新 updated_at 字段
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON public.users FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();
CREATE TRIGGER update_resumes_updated_at BEFORE UPDATE ON public.resumes FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();
CREATE TRIGGER update_job_applications_updated_at BEFORE UPDATE ON public.job_applications FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();