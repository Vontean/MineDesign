// 同一文件冲突：下钻到 layout.md 后本地双击进入编辑时外部也改了它，弹出三选一；选择保留我的后写回本地版本（#43）。
import fs from 'node:fs';
import path from 'node:path';

export default {
  fixture: 'design-system',
  kind: 'design-system',
  async run(session) {
    const { page } = session;
    await session.open();
    const editor = session.editor();
    const file = path.join(session.workspace, session.fixture, 'layout.md');

    await editor.getByTestId('ds-doc-card-layout.md').click();
    await editor.getByTestId('ds-guidance-text-layout.md').waitFor();
    await editor.getByTestId('ds-guidance-text-layout.md').dblclick();
    await editor.getByTestId('ds-guidance-text-layout.md-input').waitFor();
    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.type('本地补充一句。');
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/\n*$/, '\n\n外部补充一句。\n'));
    await page.waitForTimeout(1500);
    await editor.getByTestId('ds-drilldown-back').click();
    await editor.getByTestId('ds-flagged-mine').waitFor({ timeout: 15000 });
    await session.settle();
    await session.shot('conflict');

    await editor.getByTestId('ds-flagged-mine').click();
    await session.saved();
    await editor.getByTestId('ds-flagged-files').waitFor({ state: 'detached', timeout: 15000 });
    await session.shot('kept-mine');
  },
};
