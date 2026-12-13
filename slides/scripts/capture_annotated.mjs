import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = 'http://127.0.0.1:8098';
const OUT_DIR = path.resolve(process.cwd(), 'public/images');
fs.mkdirSync(OUT_DIR, { recursive: true });

/**
 * Draws crisp SVG callout boxes + numbered badges + Chinese labels directly onto the live page
 * before taking a 2x Retina screenshot, then removes the overlay cleanly.
 */
async function screenshotWithAnnotations(page, filename, annotations) {
  await page.evaluate((items) => {
    const existing = document.getElementById('__kf_anno_overlay__');
    if (existing) existing.remove();

    const root = document.createElement('div');
    root.id = '__kf_anno_overlay__';
    root.style.position = 'fixed';
    root.style.inset = '0';
    root.style.pointerEvents = 'none';
    root.style.zIndex = '999999';

    // 1. Render all boxes first
    for (const item of items) {
      const color = item.color || '#E53E3E';
      const box = document.createElement('div');
      box.style.position = 'fixed';
      box.style.left = `${item.x}px`;
      box.style.top = `${item.y}px`;
      box.style.width = `${item.w}px`;
      box.style.height = `${item.h}px`;
      box.style.border = `2.5px solid ${color}`;
      box.style.borderRadius = '10px';
      box.style.background = color === '#2563EB'
        ? 'rgba(37, 99, 235, 0.04)'
        : 'rgba(229, 62, 62, 0.04)';
      box.style.boxShadow = `0 0 0 2px rgba(255,255,255,0.85)`;
      box.style.zIndex = '1';
      root.appendChild(box);
    }

    // 2. Render all label pills on top so no box border ever overlaps a pill
    for (const item of items) {
      const color = item.color || '#E53E3E';
      const pill = document.createElement('div');
      pill.style.position = 'fixed';
      const lx = item.lx ?? item.x;
      const ly = item.ly ?? Math.max(8, item.y - 34);
      pill.style.left = `${lx}px`;
      pill.style.top = `${ly}px`;
      pill.style.zIndex = '10';
      pill.style.display = 'inline-flex';
      pill.style.alignItems = 'center';
      pill.style.gap = '6px';
      pill.style.padding = '4px 11px 4px 6px';
      pill.style.borderRadius = '999px';
      pill.style.background = color;
      pill.style.color = '#FFFFFF';
      pill.style.fontFamily = '-apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      pill.style.fontSize = '13px';
      pill.style.fontWeight = '700';
      pill.style.whiteSpace = 'nowrap';
      pill.style.boxShadow = '0 4px 14px rgba(0,0,0,0.22)';

      const num = document.createElement('span');
      num.textContent = item.num;
      num.style.display = 'inline-flex';
      num.style.alignItems = 'center';
      num.style.justifyContent = 'center';
      num.style.width = '20px';
      num.style.height = '20px';
      num.style.borderRadius = '50%';
      num.style.background = '#FFFFFF';
      num.style.color = color;
      num.style.fontSize = '12px';
      num.style.fontWeight = '800';

      const txt = document.createElement('span');
      txt.textContent = item.label;

      pill.appendChild(num);
      pill.appendChild(txt);
      root.appendChild(pill);
    }

    document.body.appendChild(root);
  }, annotations);

  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT_DIR, filename), type: 'png' });

  await page.evaluate(() => {
    document.getElementById('__kf_anno_overlay__')?.remove();
  });
  console.log(`Captured ${filename}`);
}

async function seedMonitorNotification() {
  // Copy one seeded PDF with a modified comment byte so SHA-256 is unique, into /tmp/kf-slide-watch
  const srcPdf = '/tmp/kf-slide-demo/pdfs/pdf-seed-1.pdf';
  const watchDir = '/tmp/kf-slide-watch/batch-2026';
  fs.mkdirSync(watchDir, { recursive: true });
  const raw = fs.readFileSync(srcPdf);
  // Insert a harmless PDF comment right before %%EOF so it's valid PDF with unique SHA-256
  const str = raw.toString('latin1').replace('%%EOF', '% monitor-demo\n%%EOF');
  fs.writeFileSync(path.join(watchDir, 'INV-2026-0999_AutoWatch.pdf'), Buffer.from(str, 'latin1'));

  await fetch(`${BASE_URL}/api/monitor/config`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      enabled: true,
      watch_dir: '/tmp/kf-slide-watch',
      template_id: 'tpl-invoice',
      poll_interval_secs: 5,
    }),
  });
  await fetch(`${BASE_URL}/api/monitor/scan`, { method: 'POST' });
}

async function main() {
  await seedMonitorNotification();

  const browser = await chromium.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true,
  });

  const context = await browser.newContext({
    viewport: { width: 1440, height: 860 },
    deviceScaleFactor: 2,
  });

  const page = await context.newPage();

  // Force crisp Light mode for projector/leadership slide clarity
  await page.addInitScript(() => {
    localStorage.setItem('kf-theme-preference', 'light');
    localStorage.setItem('chakra-ui-color-mode', 'light');
  });

  // 1. Dashboard Overview (also lets the background worker auto-extract the monitored PDF!)
  await page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(4200); // wait for charts + auto-extract completion

  await screenshotWithAnnotations(page, '01-dashboard-overview.png', [
    { num: '1', label: '按报告模板一键切换专属看板', x: 256, y: 78, w: 690, h: 46, lx: 960, ly: 86, color: '#E53E3E' },
    { num: '2', label: '全局核心 KPI 实时汇总', x: 256, y: 136, w: 1160, h: 120, lx: 1120, ly: 238, color: '#2563EB' },
    { num: '3', label: '趋势柱状图 + 模板占比环形图', x: 256, y: 270, w: 1160, h: 350, lx: 270, ly: 604, color: '#E53E3E' },
    { num: '4', label: '动态字段摘要 + 一键溯源 PDF', x: 256, y: 638, w: 1160, h: 205, lx: 1050, ly: 622, color: '#2563EB' },
  ]);

  // 2. Dashboard Multi-Dimensional Analysis (click Commercial Invoice tab)
  await page.getByRole('tab', { name: /Commercial Invoice/i }).click();
  await page.waitForTimeout(1000);
  await screenshotWithAnnotations(page, '02-dashboard-multidim.png', [
    { num: '1', label: '点击任意数值 KPI 卡切换主指标', x: 256, y: 136, w: 1160, h: 120, lx: 1090, ly: 92, color: '#2563EB' },
    { num: '2', label: '分组维度 × 统计指标 × 聚合方式自由组合', x: 256, y: 270, w: 1160, h: 68, lx: 270, ly: 244, color: '#E53E3E' },
    { num: '3', label: '柱状 / 面积图实时对比 + 占比排行', x: 256, y: 352, w: 1160, h: 375, lx: 270, ly: 736, color: '#E53E3E' },
  ]);

  // 3. Template Designer (select Commercial Invoice so real sample PDF & 5 boxes show)
  await page.goto(`${BASE_URL}/templates`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  const newTplBtn = page.getByRole('button', { name: /\+ 新建模板（未保存）/ });
  if (await newTplBtn.isVisible().catch(() => false)) {
    await newTplBtn.click();
    await page.waitForTimeout(300);
    await page.getByRole('menuitem', { name: 'Commercial Invoice' }).click();
    await page.waitForTimeout(1800);
  } else {
    await page.waitForTimeout(1200);
  }
  await screenshotWithAnnotations(page, '03-templates.png', [
    { num: '1', label: '样本 PDF 画布：鼠标拖拽框选坐标区域', x: 258, y: 138, w: 630, h: 650, lx: 270, ly: 798, color: '#E53E3E' },
    { num: '2', label: '支持 300% 缩放、分页与抓手四向平移', x: 646, y: 146, w: 234, h: 36, lx: 580, ly: 102, color: '#2563EB' },
    { num: '3', label: '字段类型配置 + 实时试提取预览', x: 904, y: 138, w: 510, h: 620, lx: 1090, ly: 768, color: '#E53E3E' },
  ]);

  // 4. Upload & Extract Workbench
  await page.goto(`${BASE_URL}/upload`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1800);
  await screenshotWithAnnotations(page, '04-upload-extract.png', [
    { num: '1', label: '支持多选 / 拖拽批量上传，SHA-256 自动防重', x: 256, y: 80, w: 1160, h: 86, lx: 960, ly: 170, color: '#E53E3E' },
    { num: '2', label: '左图：PDF 原始位置高亮框', x: 258, y: 184, w: 630, h: 600, lx: 270, ly: 792, color: '#2563EB' },
    { num: '3', label: '右表：提取结果双向联动校对入库', x: 904, y: 184, w: 510, h: 540, lx: 1070, ly: 734, color: '#E53E3E' },
  ]);

  // 5. Data Management + Trace Drawer
  await page.goto(`${BASE_URL}/records`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: /溯源/ }).first().click();
  await page.waitForTimeout(1600);
  await screenshotWithAnnotations(page, '05-records-trace.png', [
    { num: '1', label: '点击任意记录弹出原件溯源抽屉', x: 360, y: 10, w: 1070, h: 72, lx: 760, ly: 24, color: '#2563EB' },
    { num: '2', label: '原始 PDF 精准高亮每个字段提取位置', x: 380, y: 96, w: 560, h: 670, lx: 390, ly: 774, color: '#E53E3E' },
    { num: '3', label: '支持在线修正数据并重新确认', x: 956, y: 96, w: 460, h: 520, lx: 1090, ly: 626, color: '#E53E3E' },
  ]);

  // 6. PDF File Library (select 2 checkboxes to highlight batch delete!)
  await page.goto(`${BASE_URL}/files`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(900);
  const checkboxes = page.locator('tbody input[type="checkbox"]');
  if ((await checkboxes.count()) >= 2) {
    await checkboxes.nth(0).click({ force: true });
    await checkboxes.nth(1).click({ force: true });
    await page.waitForTimeout(300);
  }
  await screenshotWithAnnotations(page, '06-files.png', [
    { num: '1', label: '文件名搜索 + 日期范围过滤 + 批量删除', x: 256, y: 78, w: 720, h: 44, lx: 990, ly: 84, color: '#E53E3E' },
    { num: '2', label: '多选勾选，一键清理冗余文件及关联记录', x: 258, y: 136, w: 1158, h: 280, lx: 270, ly: 428, color: '#2563EB' },
  ]);

  // 7. Directory Monitor + Notification Center open
  await page.goto(`${BASE_URL}/monitor`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: '通知中心' }).click();
  await page.waitForTimeout(500);
  await screenshotWithAnnotations(page, '07-monitor-notify.png', [
    { num: '1', label: '开关即时生效 + 原生系统目录选择器', x: 256, y: 80, w: 472, h: 552, lx: 270, ly: 642, color: '#2563EB' },
    { num: '2', label: '通知中心实时提醒，点击直达原件详情', x: 774, y: 52, w: 386, h: 164, lx: 774, ly: 226, color: '#E53E3E' },
    { num: '3', label: '递归扫描子目录，自动入库实时日志', x: 742, y: 80, w: 674, h: 210, lx: 1120, ly: 300, color: '#2563EB' },
  ]);

  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
