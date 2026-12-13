# AGENTS.md — King-Fisher（实验数据报告管理平台）

本文档为在本仓库中协作开发的代码代理（AI Agents）与开发者提供架构说明、开发规范与常用命令。

## 1. 项目概览

King-Fisher 是一款面向固定/半固定版式电子 PDF（如实验分析报告、质检报告、单据等）的 Web 应用，支持：
- **模板区域标注**：上传样本 PDF，在画布上拖拽框选归一化坐标 `(page, x, y, width, height)` 定义提取字段。
- **PDF 上传与定点提取**：上传本地电子 PDF，基于 `pdfjs-dist` 从指定坐标区域精准提取文本，左图右表联动校对并持久化关联原件。
- **结构化数据管理 & PDF 文件库**：检索、按日期范围与模板过滤、批量删除、导出 CSV，以及点击原件弹出抽屉高亮溯源与编辑。
- **动态 Dashboard**：按每种报告模板定义的实际字段自动解析数值/单位与分类分布，动态生成 KPI、图表与数据表。

## 2. 目录结构

```text
king-fisher/
├── backend/                     # Rust + Axum + SQLite 后端
│   ├── Cargo.toml
│   ├── data/                    # 运行时生成：SQLite 数据库与上传的原始 PDF
│   └── src/
│       ├── main.rs              # 路由注册、CORS、50MB 上传限制、监听 127.0.0.1:8080
│       ├── db.rs                # SQLite 建表、初始样本数据、CRUD 与聚合查询
│       ├── handlers.rs          # REST API 处理器与 multipart PDF 上传
│       ├── models.rs            # 请求/响应结构体
│       └── sample_pdf.rs        # 纯 Rust 样本 PDF 1.4 生成器
├── frontend/                    # React 18 + TypeScript + Vite + Chakra UI v2
│   ├── index.html
│   ├── package.json
│   ├── vite.config.ts           # /api 代理至 http://127.0.0.1:8080
│   └── src/
│       ├── main.tsx             # ColorModeScript + ChakraProvider 入口
│       ├── theme.ts             # Chakra UI 主题（默认跟随系统、Card overflow:hidden）
│       ├── App.tsx              # 左侧边栏 + 64px 对齐顶栏 + URL 路由 + 三态主题切换
│       ├── types.ts             # 前后端共享类型定义
│       ├── api/client.ts        # REST API 封装
│       ├── utils/
│       │   ├── pdf.ts           # pdfjs-dist 渲染与严格中心点坐标文本提取
│       │   └── analytics.ts     # 模板字段自动数值/单位解析与动态看板统计引擎
│       ├── components/
│       │   ├── KingfisherLogo.tsx    # 两色翠鸟剪影 SVG Logo
│       │   ├── ChakraSelect.tsx      # 纯 Chakra UI 下拉选择器（替代原生 select）
│       │   ├── DateRangePicker.tsx   # 纯 Chakra UI 日历日期范围选择器
│       │   ├── PdfViewerCanvas.tsx   # PDF 画布（分页/300%缩放/四向滚动/框选与抓手平移）
│       │   └── TraceDrawer.tsx       # 原件溯源与字段在线编辑抽屉
│       └── pages/
│           ├── DashboardPage.tsx     # 全部总览 + 按模板字段自动生成的动态看板
│           ├── UploadExtractPage.tsx # 上传提取工作台（无模板时引导先建模板）
│           ├── TemplatesPage.tsx     # 模板新建/编辑/删除与样本框选标注
│           ├── RecordsPage.tsx       # 数据管理（搜索/模板/状态/日期范围/CSV 导出）
│           └── FilesPage.tsx         # PDF 文件库（搜索/日期范围/多选批量删除）
└── prototype/                   # 早期单文件 HTML 原型（仅作历史参考）
```

## 3. 构建与运行命令

### 后端（Rust）
```bash
cd backend
cargo check          # 快速类型检查
cargo build          # 编译 debug 二进制
cargo run            # 启动服务，监听 http://127.0.0.1:8080
```

### 前端（React + Vite）
```bash
cd frontend
npm install          # 安装依赖
npm run dev          # 启动开发服务器，监听 http://localhost:5173
npm run build        # TypeScript 校验 (tsc -b) + 生产构建
```

### 单文件二进制打包
```bash
./scripts/build-single-binary.sh    # macOS/Linux：构建前端并嵌入 Rust release 二进制，输出至 dist/king-fisher
./scripts/build-windows-binary.sh   # macOS 交叉编译 Windows x86_64 单文件，输出至 dist/king-fisher.exe
.\scripts\build-single-binary.ps1   # Windows 原生 PowerShell 打包，输出至 dist\king-fisher.exe
./dist/king-fisher                  # 直接运行（支持 HOST / PORT / KF_DATA_DIR 环境变量）
```

## 4. 后端 REST API 约定

所有接口以 `/api` 为前缀（前端开发态通过 Vite proxy 转发至 `127.0.0.1:8080`）：
- `GET /api/health` — 健康检查
- `GET /api/dashboard?template_id=...` — 汇总统计
- `GET / POST /api/templates`，`PUT / DELETE /api/templates/:id` — 提取模板及字段坐标管理
- `GET / POST /api/files`，`DELETE /api/files/:id`，`GET /api/files/:id/content` — PDF 文件上传、列表、删除与原件预览
- `GET / POST /api/records`，`PUT / DELETE /api/records/:id` — 提取记录管理

SQLite 启用 `PRAGMA foreign_keys = ON`：删除模板会级联删除其 `template_fields` 与关联的 `extracted_records`；删除 PDF 文件会级联删除关联记录并清理本地文件。

## 5. 前端开发与 UI 约束（必须遵守）

1. **纯 Chakra UI 组件体系**：
   - 禁止使用浏览器原生 `<select>` / Chakra `<Select>`（原生弹窗）或原生 `<input type="date">`。
   - 下拉选择统一使用 `src/components/ChakraSelect.tsx`，日期范围过滤统一使用 `src/components/DateRangePicker.tsx`。
2. **明暗主题兼容**：
   - 主题默认跟随系统（`system`），支持 `system / light / dark` 三态切换。
   - 新增容器、表格、输入框或高亮背景时，必须同时考虑深色模式（使用 `useColorModeValue` 或 `_dark`）。
3. **布局与圆角细节**：
   - 左侧边栏顶部与主内容区顶栏保持统一高度 `64px` 及对齐底边框。
   - `Card` 保持 `overflow: 'hidden'`，避免表格表头或选中行背景溢出遮蔽圆角。
4. **路由持久化**：
   - 页面切换需同步更新浏览器路径（`/dashboard`、`/upload`、`/templates`、`/records`、`/files`），确保刷新后保持当前视图。
5. **通用动态看板原则**：
   - Dashboard 不得硬编码特定行业字段（如固定“金额”或“单据编号”）；新增图表或指标应通过 `src/utils/analytics.ts` 从模板字段与提取结果动态推导。
6. **PDF 标注画布体验**：
   - 保持 `PdfViewerCanvas` 使用块级滚动容器（`overflow="auto"` + `mx="auto" w="fit-content"`），切勿改为 `Flex (align="center" justify="center")` 导致放大后顶部/左侧无法滚动。
   - 坐标提取逻辑位于 `src/utils/pdf.ts`，采用文本中心点严格落入归一化选框的策略，避免误提取相邻行。

## 6. 变更验证清单

修改代码后，在提交或交付前应执行：
- 前端改动：运行 `npm run build --prefix frontend` 确保 `tsc -b` 与 Vite 构建零错误。
- 后端改动：运行 `cargo check --manifest-path backend/Cargo.toml` 确保零编译错误与警告。
