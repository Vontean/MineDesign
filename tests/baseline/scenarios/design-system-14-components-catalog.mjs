// #35：组件库走查页面（分组目录卡片网格、下钻总览与筛选、变体+实时试玩+属性+规范、复杂组件优雅降级、明暗预览切换）。
import fs from 'node:fs';
import path from 'node:path';

function findDesignSystemDir(rootDir) {
  for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
    if (entry.isFile() && entry.name === 'design-system.json') return rootDir;
    if (entry.isDirectory()) {
      const found = findDesignSystemDir(path.join(rootDir, entry.name));
      if (found) return found;
    }
  }
  return null;
}

const TABS_PREVIEW = `<!-- @dsCard group="导航" height=112 -->
<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8"><title>Tabs</title></head>
<body>
<div id="root"></div>
<script>
  var P = window.Pine, h = React.createElement;
  ReactDOM.createRoot(document.getElementById('root')).render(h('div',{className:'pn-col'},h(P.Tabs,{items:[{value:'all',label:'全部',count:24},{value:'review',label:'待评审',count:3},{value:'done',label:'已完成'}]})));
</script>
</body>
</html>`;

const TABS_README = `# Tabs

line 用于页面级切换，pill 用于同一区域内的视图切换。

## 何时使用

同级导航控制在 2–5 项，避免嵌套使用。`;

const DIALOG_PREVIEW = `<!-- @dsCard group="容器" height=320 -->
<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8"><title>Dialog</title></head>
<body>
<div id="root"></div>
<script>
  var P = window.Pine, h = React.createElement;
  ReactDOM.createRoot(document.getElementById('root')).render(h('div',{style:{position:'relative',height:320}},h(P.Dialog,{inline:true,title:'邀请成员',description:'被邀请的人会收到一封邮件'})));
</script>
</body>
</html>`;

const DIALOG_README = `# Dialog

对话框只用于需要用户立刻决定的事。`;

export default {
  fixture: 'design-system',
  kind: 'design-system',
  async run(session) {
    const { page } = session;
    const systemDir = findDesignSystemDir(session.workspace);
    if (!systemDir) throw new Error('未在工作区找到 design-system.json');

    fs.mkdirSync(path.join(systemDir, 'components/Tabs'), { recursive: true });
    fs.writeFileSync(path.join(systemDir, 'components/Tabs/preview.html'), TABS_PREVIEW, 'utf8');
    fs.writeFileSync(path.join(systemDir, 'components/Tabs/README.md'), TABS_README, 'utf8');
    fs.mkdirSync(path.join(systemDir, 'components/Dialog'), { recursive: true });
    fs.writeFileSync(path.join(systemDir, 'components/Dialog/preview.html'), DIALOG_PREVIEW, 'utf8');
    fs.writeFileSync(path.join(systemDir, 'components/Dialog/README.md'), DIALOG_README, 'utf8');

    const bundlePath = path.join(systemDir, 'components/bundle.js');
    const bundleSource = fs.readFileSync(bundlePath, 'utf8');
    const updatedBundle = bundleSource.replace(
      '[{"name":"Button"},{"name":"Badge"}]',
      '[{"name":"Button"},{"name":"Badge"},{"name":"Tabs"},{"name":"Dialog"}]',
    );
    if (updatedBundle === bundleSource) {
      throw new Error('未能更新临时工作区 bundle.js 的组件声明列表');
    }
    fs.writeFileSync(bundlePath, updatedBundle, 'utf8');

    await session.open();
    const editor = session.editor();

    // 1. 主视图：Components 分组卡片网格（div[role="button"]，无嵌套 button）
    await editor.getByTestId('ds-jump-components').click();
    await editor.getByTestId('ds-components').waitFor();
    await editor.getByTestId('ds-comp-preview-Button').frameLocator('iframe').getByText('创建任务').waitFor();
    await editor.getByTestId('ds-comp-Tabs').scrollIntoViewIfNeeded();
    await editor.getByTestId('ds-comp-preview-Tabs').frameLocator('iframe').getByText('待评审').waitFor();

    const buttonCardTag = await editor.getByTestId('ds-comp-Button').evaluate((el) => ({
      tag: el.tagName,
      role: el.getAttribute('role'),
      nestedButtons: el.querySelectorAll('button').length,
    }));
    if (buttonCardTag.tag === 'BUTTON' || buttonCardTag.role !== 'button' || buttonCardTag.nestedButtons !== 0) {
      throw new Error(`组件卡片容器语义不符合要求：${JSON.stringify(buttonCardTag)}`);
    }
    await session.shot('main-grouped-grid');

    // 2. 下钻进入 All components 总览页：侧栏分组目录、搜索与分组筛选 pill
    await editor.getByTestId('ds-open-all-components').click();
    await editor.getByTestId('ds-components-overview').waitFor();
    await editor.getByTestId('ds-drilldown-back').waitFor();
    await editor.getByTestId('ds-comp-nav-all').waitFor();

    await editor.getByTestId('ds-comp-filter-导航').click();
    await editor.getByTestId('ds-comp-Tabs').waitFor();
    if ((await editor.getByTestId('ds-comp-Button').count()) !== 0) {
      throw new Error('筛选“导航”组后 Button 不应出现在网格中');
    }
    await editor.getByTestId('ds-comp-filter-all').click();
    await editor.getByTestId('ds-comp-Button').waitFor();

    const navSearchInput = editor.getByTestId('ds-comp-nav-search');
    await navSearchInput.fill('Tab');
    await editor.getByTestId('ds-comp-nav-Tabs').waitFor();
    if ((await editor.getByTestId('ds-comp-nav-Button').count()) !== 0) {
      throw new Error('侧栏搜索 Tab 后不应显示 Button');
    }
    await navSearchInput.fill('');
    await session.shot('overview-drilldown');

    // 3. 进入 Button 单组件走查页：变体 + 常驻试玩实时联动 + Reset + Props 表 + 规范双击写回
    await editor.getByTestId('ds-comp-Button').click();
    await editor.getByTestId('ds-comp-detail-Button').waitFor();
    await editor.getByTestId('ds-comp-preview-Button').frameLocator('iframe').getByText('创建任务').waitFor();
    await editor.getByTestId('ds-comp-sec-playground').waitFor();
    await editor.getByTestId('ds-comp-playground-preview-Button').frameLocator('iframe').getByText('Button').waitFor();

    const childrenInput = editor.getByRole('textbox', { name: 'children' });
    await childrenInput.fill('立即提交');
    await editor.getByTestId('ds-comp-playground-preview-Button').frameLocator('iframe').getByText('立即提交').waitFor();
    await editor.getByTestId('ds-comp-props-reset-Button').click();
    await editor.getByTestId('ds-comp-playground-preview-Button').frameLocator('iframe').getByText('Button').waitFor();

    await editor.getByTestId('ds-comp-props-table').getByText('variant', { exact: true }).waitFor();
    await editor.getByTestId('ds-comp-guidelines-toggle').click();
    await editor.getByTestId('ds-comp-guide-Button').waitFor();
    await editor.getByTestId('ds-comp-guide-Button').dblclick();
    const guideInput = editor.getByTestId('ds-comp-guide-Button-input');
    await guideInput.waitFor();
    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.type('\n\n补充：按钮最小高度 28px。');
    await page.keyboard.press('Escape');
    await session.saved();
    const updatedGuide = await editor.getByTestId('ds-comp-guide-Button').innerText();
    if (!updatedGuide.includes('补充：按钮最小高度 28px。')) {
      throw new Error(`期望组件使用规范写回生效，实际：${updatedGuide}`);
    }
    await editor.getByTestId('ds-comp-detail-title').scrollIntoViewIfNeeded();
    await session.shot('detail-button-playground');

    // 4. 切换到 Tabs：必填 items: TabItem[] 优雅隐藏 Playground
    await editor.getByTestId('ds-comp-nav-Tabs').click();
    await editor.getByTestId('ds-comp-detail-Tabs').waitFor();
    await editor.getByTestId('ds-comp-preview-Tabs').frameLocator('iframe').getByText('待评审').waitFor();
    if ((await editor.getByTestId('ds-comp-sec-playground').count()) !== 0) {
      throw new Error('Tabs 含必填复杂数组 items，不应展示 Playground');
    }
    await editor.getByTestId('ds-comp-props-table').getByText('items', { exact: true }).waitFor();
    await session.shot('detail-tabs-degraded');

    // 5. 切换到 Dialog：弹窗受控优雅隐藏 Playground
    await editor.getByTestId('ds-comp-nav-Dialog').click();
    await editor.getByTestId('ds-comp-detail-Dialog').waitFor();
    if ((await editor.getByTestId('ds-comp-sec-playground').count()) !== 0) {
      throw new Error('Dialog 为浮层受控组件，不应展示 Playground');
    }

    // 6. 侧栏 TOC 切换与浅/深色主题切换，以及一次 Back 退出组件库回主页面
    await editor.getByTestId('ds-comp-nav-Tabs').click();
    await editor.getByTestId('ds-comp-detail-Tabs').waitFor();
    await editor.getByTestId('ds-theme-dark').click();
    await editor.getByTestId('ds-comp-preview-Tabs').frameLocator('iframe').getByText('待评审').waitFor();
    await session.shot('detail-tabs-dark');
    await editor.getByTestId('ds-theme-light').click();

    await editor.getByTestId('ds-drilldown-back').click();
    await editor.getByTestId('ds-components').waitFor();
  },
};
