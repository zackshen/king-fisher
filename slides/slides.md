---
theme: default
colorSchema: light
title: King-Fisher · 实验数据报告管理平台汇报
info: |
  King-Fisher 实验数据报告管理平台产品汇报
class: text-center
drawings:
  persist: false
transition: slide-left
mdc: true
---

<div class="flex flex-col items-center justify-center h-full">
  <div class="inline-flex items-center gap-3 px-4 py-1.5 rounded-full bg-blue-50 text-blue-700 text-sm font-semibold mb-6 border border-blue-200">
    <span>产品汇报 · 效率与数据资产化方案</span>
  </div>

  <h1 class="!text-5xl !font-extrabold tracking-tight text-slate-900 mb-4">
    King-Fisher 实验数据报告管理平台
  </h1>

  <p class="text-xl text-slate-600 max-w-2xl mb-10">
    让 PDF 报告自动转化为<strong>可管理、可溯源、可多维分析</strong>的结构化数据资产
  </p>

  <div class="grid grid-cols-4 gap-4 w-full max-w-3xl text-left">
    <div class="p-4 rounded-xl bg-slate-50 border border-slate-200">
      <div class="text-blue-600 font-bold text-lg">定点提取</div>
      <div class="text-xs text-slate-500 mt-1">框选一次，同类报告自动提取</div>
    </div>
    <div class="p-4 rounded-xl bg-slate-50 border border-slate-200">
      <div class="text-emerald-600 font-bold text-lg">无人值守</div>
      <div class="text-xs text-slate-500 mt-1">目录自动监控，放入即入库</div>
    </div>
    <div class="p-4 rounded-xl bg-slate-50 border border-slate-200">
      <div class="text-purple-600 font-bold text-lg">原件溯源</div>
      <div class="text-xs text-slate-500 mt-1">每条数据一键定位原始 PDF</div>
    </div>
    <div class="p-4 rounded-xl bg-slate-50 border border-slate-200">
      <div class="text-amber-600 font-bold text-lg">动态看板</div>
      <div class="text-xs text-slate-500 mt-1">维度 × 指标自动生成图表</div>
    </div>
  </div>
  <div class="mt-8">
    <a href="https://github.com/zackshen/king-fisher" target="_blank" class="inline-flex items-center gap-2 text-xs text-slate-500 hover:text-blue-600 transition-colors !border-none">
      <span class="font-semibold text-slate-600">GitHub:</span>
      <span class="font-mono underline underline-offset-4">https://github.com/zackshen/king-fisher</span>
    </a>
  </div>
</div>

---
layout: default
---

# 一、业务痛点：为什么需要 King-Fisher？

日常实验分析、质检与业务流转中，大量核心数据沉淀在 PDF 报告里，传统手工方式存在 **4 大瓶颈**：

<div class="grid grid-cols-2 gap-5 mt-8">
  <div class="p-5 rounded-xl bg-red-50/70 border border-red-200">
    <div class="text-red-600 font-bold text-lg mb-2">1. 人工抄录耗时且易出错</div>
    <div class="text-sm text-slate-700 leading-relaxed">
      每份 PDF 报告需逐项复制粘贴到 Excel，重复劳动重、容易录错小数位或漏录，且难以发现重复提交的报告。
    </div>
  </div>

  <div class="p-5 rounded-xl bg-amber-50/70 border border-amber-200">
    <div class="text-amber-700 font-bold text-lg mb-2">2. 数据与原件脱节，审计难溯源</div>
    <div class="text-sm text-slate-700 leading-relaxed">
      汇总表与原始 PDF 分开存放，复核异常数值时需翻找文件夹逐份核对，缺乏「数据 → 原件位置」的直接关联。
    </div>
  </div>

  <div class="p-5 rounded-xl bg-blue-50/70 border border-blue-200">
    <div class="text-blue-700 font-bold text-lg mb-2">3. 报告类型多样，看板无法复用</div>
    <div class="text-sm text-slate-700 leading-relaxed">
      不同仪器/业务导出的报告字段各异（粒径、比表面积、合格率、金额等），传统硬编码看板无法适配新报告类型。
    </div>
  </div>

  <div class="p-5 rounded-xl bg-purple-50/70 border border-purple-200">
    <div class="text-purple-700 font-bold text-lg mb-2">4. 跨平台部署繁琐、数据安全顾虑</div>
    <div class="text-sm text-slate-700 leading-relaxed">
      实验报告属于内部敏感数据，不宜上传公有云；传统 Web 系统部署依赖环境多，现场人员难以开箱即用。
    </div>
  </div>
</div>

---
layout: default
---

# 二、多角度价值：King-Fisher 解决什么问题？

从 **效率、质量、决策、运维** 四个视角，打通 PDF 报告的全生命周期：

<div class="grid grid-cols-2 gap-5 mt-6">
  <div class="p-5 rounded-xl bg-white border-2 border-blue-100 shadow-sm">
    <div class="text-xs font-bold uppercase tracking-wider text-blue-600 mb-1">效率视角 · 降本增效</div>
    <div class="text-lg font-bold text-slate-900 mb-2">从「逐份手工录」到「放入目录自动入库」</div>
    <ul class="text-sm text-slate-600 space-y-1">
      <li>支持<strong>多选 / 拖拽批量上传</strong>，秒级完成提取</li>
      <li>支持<strong>目录递归监控</strong>，仪器导出 PDF 自动捕获入库</li>
    </ul>
  </div>

  <div class="p-5 rounded-xl bg-white border-2 border-emerald-100 shadow-sm">
    <div class="text-xs font-bold uppercase tracking-wider text-emerald-600 mb-1">质量视角 · 准确合规</div>
    <div class="text-lg font-bold text-slate-900 mb-2">零重复入库，任意数据一键溯源原件</div>
    <ul class="text-sm text-slate-600 space-y-1">
      <li><strong>SHA-256 内容防重</strong>，数据库级彻底拦截重复文件</li>
      <li><strong>左图右表联动校对</strong>，审计复核一键定位 PDF 原位置</li>
    </ul>
  </div>

  <div class="p-5 rounded-xl bg-white border-2 border-purple-100 shadow-sm">
    <div class="text-xs font-bold uppercase tracking-wider text-purple-600 mb-1">决策视角 · 实时洞察</div>
    <div class="text-lg font-bold text-slate-900 mb-2">按报告字段自动生成多维分析看板</div>
    <ul class="text-sm text-slate-600 space-y-1">
      <li>自动识别数值与单位（如 <span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 font-mono text-xs">m²/kg</span>、<span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 font-mono text-xs">%</span>、<span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 font-mono text-xs">$</span>）</li>
      <li>任意组合<strong>分组维度 × 统计指标 × 聚合方式</strong>出图</li>
    </ul>
  </div>

  <div class="p-5 rounded-xl bg-white border-2 border-amber-100 shadow-sm">
    <div class="text-xs font-bold uppercase tracking-wider text-amber-600 mb-1">运维与安全视角 · 开箱即用</div>
    <div class="text-lg font-bold text-slate-900 mb-2">单文件离线运行，数据 100% 留存本地</div>
    <ul class="text-sm text-slate-600 space-y-1">
      <li>前后端打包为<strong>单个可执行文件（~10MB）</strong>，双击即用</li>
      <li>原生支持 <strong>Windows / macOS / Linux</strong>，无需外网与云端</li>
    </ul>
  </div>
</div>

---
layout: default
---

# 三、核心工作闭环：4 步实现自动化流转

<div class="mt-8 mb-8">

```mermaid
flowchart LR
    A["1. 模板标注<br/>上传样本 PDF 框选坐标"] --> B["2. 自动采集<br/>批量拖拽 / 目录递归监控"]
    B --> C["3. 防重与校对<br/>SHA-256 去重 · 左图右表核对"]
    C --> D["4. 管理与决策<br/>原件溯源 · 多维动态看板"]
```

</div>

<div class="grid grid-cols-3 gap-5 mt-8 text-sm">
  <div class="p-4 rounded-xl bg-slate-50 border border-slate-200">
    <div class="font-bold text-slate-900 mb-1">零代码扩展新报告</div>
    <div class="text-slate-600">新增任意实验/业务报告类型，只需鼠标框选字段，无需研发改代码。</div>
  </div>
  <div class="p-4 rounded-xl bg-slate-50 border border-slate-200">
    <div class="font-bold text-slate-900 mb-1">全流程可追溯</div>
    <div class="text-slate-600">原始 PDF 与提取记录强关联，任何页面点击文件名即可高亮溯源。</div>
  </div>
  <div class="p-4 rounded-xl bg-slate-50 border border-slate-200">
    <div class="font-bold text-slate-900 mb-1">实时通知提醒</div>
    <div class="text-slate-600">后台监控发现新报告即推送至顶栏通知中心，点击直达数据详情。</div>
  </div>
</div>

---
layout: default
---

# 功能 1：模板区域标注

<div class="grid grid-cols-12 gap-6 mt-4 items-center">
  <div class="col-span-4 space-y-4">
    <span class="inline-block px-3 py-1 rounded-full bg-blue-50 text-blue-700 font-bold text-xs border border-blue-200">
      解决：多格式报告适配难
    </span>
    <div class="text-lg font-bold text-slate-900 leading-snug">
      一次框选，永久复用至同类报告
    </div>
    <div class="space-y-3 text-sm text-slate-600">
      <div class="p-3 rounded-lg bg-slate-50 border border-slate-200">
        <div class="font-bold text-slate-800 mb-0.5">① 所见即所得框选</div>
        <div>上传样本 PDF 直接鼠标拖拽画框，自动记录归一化坐标。</div>
      </div>
      <div class="p-3 rounded-lg bg-slate-50 border border-slate-200">
        <div class="font-bold text-slate-800 mb-0.5">② 300% 缩放 + 抓手平移</div>
        <div>高密度实验报告可放大任意细节，四向平移精准标注。</div>
      </div>
      <div class="p-3 rounded-lg bg-slate-50 border border-slate-200">
        <div class="font-bold text-slate-800 mb-0.5">③ 实时试提取预览</div>
        <div>框选完成立刻看到提取结果，确保字段准确无误。</div>
      </div>
    </div>
  </div>

  <div class="col-span-8">
    <img src="/images/03-templates.png" class="rounded-xl shadow-lg border border-slate-200 w-full object-contain" />
  </div>
</div>

---
layout: default
---

# 功能 2：批量上传与智能提取

<div class="grid grid-cols-12 gap-6 mt-4 items-center">
  <div class="col-span-8">
    <img src="/images/04-upload-extract.png" class="rounded-xl shadow-lg border border-slate-200 w-full object-contain" />
  </div>

  <div class="col-span-4 space-y-4">
    <span class="inline-block px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 font-bold text-xs border border-emerald-200">
      解决：人工录数慢 & 重复入库
    </span>
    <div class="text-lg font-bold text-slate-900 leading-snug">
      批量拖拽即提取，防重零失误
    </div>
    <div class="space-y-3 text-sm text-slate-600">
      <div class="p-3 rounded-lg bg-slate-50 border border-slate-200">
        <div class="font-bold text-slate-800 mb-0.5">① 多选 / 拖拽批量上传</div>
        <div>一次拖入多份报告，自动排队提取，支持一键全部保存。</div>
      </div>
      <div class="p-3 rounded-lg bg-slate-50 border border-slate-200">
        <div class="font-bold text-slate-800 mb-0.5">② SHA-256 严格防重</div>
        <div>基于文件内容哈希比对，重复 PDF 自动拦截，杜绝脏数据。</div>
      </div>
      <div class="p-3 rounded-lg bg-slate-50 border border-slate-200">
        <div class="font-bold text-slate-800 mb-0.5">③ 左图右表高亮联动</div>
        <div>点击字段自动高亮原件位置，人工抽检一目了然。</div>
      </div>
    </div>
  </div>
</div>

---
layout: default
---

# 功能 3：目录自动监控 & 通知中心

<div class="grid grid-cols-12 gap-6 mt-4 items-center">
  <div class="col-span-4 space-y-4">
    <span class="inline-block px-3 py-1 rounded-full bg-purple-50 text-purple-700 font-bold text-xs border border-purple-200">
      解决：高频报告无人值守自动化
    </span>
    <div class="text-lg font-bold text-slate-900 leading-snug">
      仪器导出即自动入库，实时消息提醒
    </div>
    <div class="space-y-3 text-sm text-slate-600">
      <div class="p-3 rounded-lg bg-slate-50 border border-slate-200">
        <div class="font-bold text-slate-800 mb-0.5">① 原生目录选择器</div>
        <div>前台一键唤起系统文件夹弹窗，支持 2 秒 ~ 1 天多档扫描间隔。</div>
      </div>
      <div class="p-3 rounded-lg bg-slate-50 border border-slate-200">
        <div class="font-bold text-slate-800 mb-0.5">② 递归扫描所有子目录</div>
        <div>自动校验 PDF 写入完整性并按默认模板提取，重复文件自动跳过。</div>
      </div>
      <div class="p-3 rounded-lg bg-slate-50 border border-slate-200">
        <div class="font-bold text-slate-800 mb-0.5">③ 顶栏通知中心</div>
        <div>新报告入库实时红点提示，点击通知直达原件溯源详情。</div>
      </div>
    </div>
  </div>

  <div class="col-span-8">
    <img src="/images/07-monitor-notify.png" class="rounded-xl shadow-lg border border-slate-200 w-full object-contain" />
  </div>
</div>

---
layout: default
---

# 功能 4：数据管理 & 原件一键溯源

<div class="flex justify-center mt-2 mb-3">
  <img src="/images/05-records-trace.png" class="rounded-xl shadow-lg border border-slate-200 max-h-[345px] object-contain" />
</div>

<div class="grid grid-cols-3 gap-4 text-xs">
  <div class="p-3 rounded-lg bg-blue-50/70 border border-blue-200">
    <div class="font-bold text-blue-800 mb-1">多维检索 + 一键导出 CSV</div>
    <div class="text-slate-600">支持按关键词、模板、审核状态与日期范围组合筛选，随时导出表格。</div>
  </div>
  <div class="p-3 rounded-lg bg-red-50/70 border border-red-200">
    <div class="font-bold text-red-700 mb-1">原件溯源抽屉高亮定位</div>
    <div class="text-slate-600">点击任意记录即弹出原 PDF，直观高亮每个字段来源，满足质量审计。</div>
  </div>
  <div class="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200">
    <div class="font-bold text-emerald-700 mb-1">在线修订即时同步</div>
    <div class="text-slate-600">支持对照原件在线修正数值并确认入库，看板统计实时联动更新。</div>
  </div>
</div>

---
layout: default
---

# 功能 5：PDF 文件库

<div class="grid grid-cols-12 gap-6 mt-4 items-center">
  <div class="col-span-8">
    <img src="/images/06-files.png" class="rounded-xl shadow-lg border border-slate-200 w-full object-contain" />
  </div>

  <div class="col-span-4 space-y-4">
    <span class="inline-block px-3 py-1 rounded-full bg-amber-50 text-amber-700 font-bold text-xs border border-amber-200">
      解决：原始文档散落难管理
    </span>
    <div class="text-lg font-bold text-slate-900 leading-snug">
      原件集中归档，数据文件双向互查
    </div>
    <div class="space-y-3 text-sm text-slate-600">
      <div class="p-3 rounded-lg bg-slate-50 border border-slate-200">
        <div class="font-bold text-slate-800 mb-0.5">① 统一归档检索</div>
        <div>手动上传与自动监控捕获的 PDF 集中存储，支持按文件名与上传日期筛选。</div>
      </div>
      <div class="p-3 rounded-lg bg-slate-50 border border-slate-200">
        <div class="font-bold text-slate-800 mb-0.5">② 双向关联溯源</div>
        <div>直接查看每份 PDF 关联的提取记录数，一键打开原件或跳转对应数据。</div>
      </div>
      <div class="p-3 rounded-lg bg-slate-50 border border-slate-200">
        <div class="font-bold text-slate-800 mb-0.5">③ 多选批量清理</div>
        <div>支持勾选批量删除冗余文件并级联清理关联数据，保持库内整洁。</div>
      </div>
    </div>
  </div>
</div>

---
layout: default
---

# 功能 6：Dashboard 全局总览

<div class="grid grid-cols-12 gap-6 mt-4 items-center">
  <div class="col-span-4 space-y-4">
    <span class="inline-block px-3 py-1 rounded-full bg-blue-50 text-blue-700 font-bold text-xs border border-blue-200">
      解决：整体进度不透明
    </span>
    <div class="text-lg font-bold text-slate-900 leading-snug">
      一屏掌握报告总量、趋势与分类结构
    </div>
    <div class="space-y-3 text-sm text-slate-600">
      <div class="p-3 rounded-lg bg-slate-50 border border-slate-200">
        <div class="font-bold text-slate-800 mb-0.5">① 核心运营指标</div>
        <div>实时展示模板数、已归档 PDF、已确认与待校对报告数。</div>
      </div>
      <div class="p-3 rounded-lg bg-slate-50 border border-slate-200">
        <div class="font-bold text-slate-800 mb-0.5">② 入库趋势 & 占比分布</div>
        <div>直观呈现按日报告增量和各类型报告占比，点击即可下钻。</div>
      </div>
      <div class="p-3 rounded-lg bg-slate-50 border border-slate-200">
        <div class="font-bold text-slate-800 mb-0.5">③ 明暗双主题自适应</div>
        <div>默认跟随系统浅色/深色主题，兼顾日常办公与大屏展示。</div>
      </div>
    </div>
  </div>

  <div class="col-span-8">
    <img src="/images/01-dashboard-overview.png" class="rounded-xl shadow-lg border border-slate-200 w-full object-contain" />
  </div>
</div>

---
layout: default
---

# 功能 7：多维动态统计看板

<div class="flex justify-center mt-2 mb-3">
  <img src="/images/02-dashboard-multidim.png" class="rounded-xl shadow-lg border border-slate-200 max-h-[345px] object-contain" />
</div>

<div class="grid grid-cols-3 gap-4 text-xs">
  <div class="p-3 rounded-lg bg-purple-50/70 border border-purple-200">
    <div class="font-bold text-purple-800 mb-1">告别硬编码 · 自动生成</div>
    <div class="text-slate-600">根据每种报告模板的实际字段自动解析数值与单位，零开发即可生成专属看板。</div>
  </div>
  <div class="p-3 rounded-lg bg-blue-50/70 border border-blue-200">
    <div class="font-bold text-blue-800 mb-1">维度 × 指标自由交叉</div>
    <div class="text-slate-600">任意切换分组维度、统计指标与聚合方式（均值/合计/极值），柱状/面积图一键切换。</div>
  </div>
  <div class="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200">
    <div class="font-bold text-emerald-800 mb-1">自动生成交叉汇总表</div>
    <div class="text-slate-600">同步输出各分组样本数、均值与极值范围，直接支撑实验对比与管理汇报。</div>
  </div>
</div>

---
layout: default
---

# 四、落地优势与交付现状

<div class="grid grid-cols-3 gap-5 mt-8">
  <div class="p-5 rounded-xl bg-blue-50/70 border border-blue-200">
    <div class="text-blue-700 font-extrabold text-2xl mb-1">1 个文件</div>
    <div class="font-bold text-slate-900 mb-2">零依赖单文件交付</div>
    <div class="text-sm text-slate-600">
      前后端打包为单个可执行程序（约 8~12 MB），无需安装数据库或运行环境，双击即可启动。
    </div>
  </div>

  <div class="p-5 rounded-xl bg-emerald-50/70 border border-emerald-200">
    <div class="text-emerald-700 font-extrabold text-2xl mb-1">3 大平台</div>
    <div class="font-bold text-slate-900 mb-2">全平台自动构建</div>
    <div class="text-sm text-slate-600">
      已接入 GitHub Actions CI，自动产出 <strong>Windows / macOS / Linux</strong> 三端安装包，开箱即用。
    </div>
  </div>

  <div class="p-5 rounded-xl bg-purple-50/70 border border-purple-200">
    <div class="text-purple-700 font-extrabold text-2xl mb-1">100% 本地</div>
    <div class="font-bold text-slate-900 mb-2">内网离线安全可控</div>
    <div class="text-sm text-slate-600">
      所有 PDF 原件与 SQLite 数据均保存在本地目录，不依赖外部云服务，保障实验数据安全。
    </div>
  </div>
</div>

<div class="mt-10 p-5 rounded-xl bg-slate-900 text-white text-center">
  <div class="text-lg font-bold mb-1.5">已具备立即可用条件 · 欢迎现场演示与反馈</div>
  <div class="text-xs text-slate-300 flex items-center justify-center gap-3 flex-wrap">
    <span>King-Fisher 实验数据报告管理平台</span>
    <span class="text-slate-600">|</span>
    <a
      href="https://github.com/zackshen/king-fisher"
      target="_blank"
      class="font-mono text-blue-300 hover:text-blue-200 underline underline-offset-4 !border-none"
    >
      https://github.com/zackshen/king-fisher
    </a>
  </div>
</div>
