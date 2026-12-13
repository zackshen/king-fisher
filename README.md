# King-Fisher — PDF 定点数据提取与管理平台

基于 **React + TypeScript + Chakra UI**（前端）与 **Rust + Axum + SQLite**（后端）开发的 PDF 指定位置数据提取、原件关联管理与 Dashboard 展示应用。

## 核心功能

1. **Dashboard 数据看板**：KPI 指标卡、提取金额趋势柱状图、模板占比环形图、近期记录一键溯源。
2. **上传与提取工作台**：上传本地电子 PDF 文件，按模板归一化坐标自动提取文本，左图右表双向高亮校对并关联保存。
3. **模板区域标注器**：在样本 PDF 画布上鼠标拖拽绘制提取框，实时试提取预览并配置字段名与数据类型。
4. **结构化数据管理**：多条件筛选搜索、导出 CSV、原件溯源抽屉查看与在线编辑。
5. **PDF 文件库**：本地持久化存储上传的原始 PDF，支持与数据记录双向跳转及预览。

## 打包为单个可执行二进制文件

支持通过 `rust-embed` 将前端生产构建产物直接嵌入 Rust Release 二进制，生成零外部依赖的单文件可执行程序：

```bash
# macOS / Linux 本机打包
./scripts/build-single-binary.sh

# macOS 交叉编译 Windows x86_64 单文件（dist/king-fisher.exe）
./scripts/build-windows-binary.sh

# Windows 原生打包（PowerShell）
.\scripts\build-single-binary.ps1
```

打包完成后直接运行（默认监听 `http://127.0.0.1:8080`，支持通过 `HOST`、`PORT`、`KF_DATA_DIR` 环境变量自定义）：

```bash
./dist/king-fisher
# 或指定端口与数据目录：
PORT=9000 KF_DATA_DIR=./my-data ./dist/king-fisher
```

## 本地开发启动

### 1. 启动 Rust 后端（默认 `http://127.0.0.1:8080`）
```bash
cd backend
cargo run
```
首次启动会自动在 `backend/data/` 下创建 SQLite 数据库并生成 4 份真实样本 PDF 供立即体验。

### 2. 启动 React + Chakra UI 前端（默认 `http://localhost:5173`）
```bash
cd frontend
npm install
npm run dev
```
