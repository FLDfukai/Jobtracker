## 1.Architecture design
```mermaid
graph TD
  U["User"] --> W["Job Website (Browser)"]
  W --> X["Browser Extension (MV3)"]
  X --> L["Local Sync API (127.0.0.1)"]
  L --> A["Windows Desktop App (Electron)"]
  A --> DB["Local Database (SQLite)"]

  subgraph "Frontend Layer"
    A
  end

  subgraph "Browser Layer"
    W
    X
  end

  subgraph "Local Service Layer"
    L
  end

  subgraph "Data Layer"
    DB
  end
```

## 2.Technology Description
- Frontend (Desktop): Electron + React@18 + TypeScript + vite + tailwindcss
- Local Data: SQLite 文件（sql.js/wasm，无需 C++ 编译环境）+ JSON/CSV 导出
- Browser Extension: Chrome/Edge Extension (Manifest V3) + content script parser
- Backend: None (仅本机回环地址提供同步 API，不依赖云端)

## 3.Route definitions
| Route | Purpose |
|---|---|
| / | 首页/概览：同步状态、快捷入口 |
| /jobs | 岗位管理：列表、筛选、批量处理 |
| /jobs/:id | 岗位详情：信息编辑、快照、备注、进度 |

## 4.API definitions (Local Sync API)
> 由桌面端在本机启动 HTTP 服务（默认 `127.0.0.1:17890`），浏览器插件通过配对码换取本地 token，并在后续同步时携带。 

### 4.0 状态与配对码
```
GET /api/v1/status
POST /api/v1/pair-code/refresh
```
Response JSON:
| Field | Type | Description |
|---|---|---|
| pairCode | string | 6 位配对码 |
| lastImportAt | string\|null | 最近一次导入时间 |

### 4.1 配对与鉴权
```
POST /api/v1/pair
```
Request:
| Param Name| Param Type | isRequired | Description |
|---|---:|---:|---|
| pairCode | string | true | 桌面端显示的短配对码 |
Response:
| Param Name| Param Type | Description |
|---|---|---|
| token | string | 插件保存到本地，用于后续请求 Authorization |

### 4.2 岗位导入（插件 → 桌面端）
```
POST /api/v1/jobs/import
```
Headers:
- Authorization: Bearer <token>

Request JSON:
| Field | Type | Required | Description |
|---|---|---:|---|
| sourceUrl | string | true | 岗位详情页 URL |
| sourceSite | string | true | 站点标识（boss/lagou/linkedin等） |
| title | string | true | 职位标题 |
| companyName | string | true | 公司名称 |
| location | string | false | 城市/区域 |
| salaryText | string | false | 薪资文本 |
| jdText | string | false | JD 文本 |
| rawSnapshot | string | false | 原始快照（HTML 或摘要） |
| capturedAt | string | true | ISO 时间 |

Response JSON:
| Field | Type | Description |
|---|---|---|
| result | "created"|"duplicate"|"updated" | 入库结果 |
| jobId | string | 生成/命中的本地岗位 ID |
| message | string | 失败原因或去重提示 |

## 5.Server architecture diagram (Local API inside desktop app)
```mermaid
graph TD
  E["Browser Extension"] --> C["Local API Controller"]
  R["Desktop Renderer"] --> C
  C --> S["Service Layer (Dedup/Validate)"]
  S --> P["Repository Layer (SQLite)"]
  P --> D["SQLite File"]

  subgraph "Desktop App"
    R
    C
    S
    P
  end
```

## 6.Data model(if applicable)
### 6.1 Data model definition
```mermaid
erDiagram
  JOB_POSTING ||--o{ JOB_SNAPSHOT : has
  JOB_POSTING ||--o{ APPLICATION_EVENT : has
  JOB_POSTING }o--o{ TAG : tagged

  JOB_POSTING {
    text id
    text title
    text company_name
    text location
    text salary_text
    text jd_text
    text notes
    text source_url
    text source_site
    text status
    datetime captured_at
    datetime updated_at
  }

  JOB_SNAPSHOT {
    text id
    text job_id
    text raw_snapshot
    datetime captured_at
  }

  APPLICATION_EVENT {
    text id
    text job_id
    text event_type
    text note
    datetime event_at
  }

  TAG {
    text id
    text name
  }
```

### 6.2 Data Definition Language
```sql
-- Jobs
CREATE TABLE job_postings (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  company_name TEXT NOT NULL,
  location TEXT,
  salary_text TEXT,
  jd_text TEXT,
  notes TEXT,
  source_url TEXT NOT NULL,
  source_site TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  captured_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_job_postings_source_url ON job_postings(source_url);
CREATE INDEX idx_job_postings_status ON job_postings(status);

-- Snapshots
CREATE TABLE job_snapshots (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL,
  raw_snapshot TEXT,
  captured_at TEXT NOT NULL
);
CREATE INDEX idx_job_snapshots_job_id ON job_snapshots(job_id);

-- Timeline / progress events
CREATE TABLE application_events (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  note TEXT,
  event_at TEXT NOT NULL
);
CREATE INDEX idx_application_events_job_id ON application_events(job_id);

-- Tags
CREATE TABLE tags (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);

-- Job-Tag mapping
CREATE TABLE job_tags (
  job_id TEXT NOT NULL,
  tag_id TEXT NOT NULL,
  PRIMARY KEY (job_id, tag_id)
);
CREATE INDEX idx_job_tags_job_id ON job_tags(job_id);

-- Plugin tokens
CREATE TABLE plugin_tokens (
  token TEXT PRIMARY KEY,
  created_at TEXT NOT NULL
);

-- Meta KV
CREATE TABLE meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
```
