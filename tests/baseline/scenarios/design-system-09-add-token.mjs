// 新增 token：在外壳 iframe 里用「添加」对话框新增间距与圆角，分别用 Add 按钮和回车提交；
// 对话框里的原生表单提交受 iframe sandbox 约束，缺 allow-forms 时提交无反应，tokens.json / tokens.css 不会变化（#40）。
import fs from 'node:fs';
import path from 'node:path';

export default {
  fixture: 'design-system',
  kind: 'design-system',
  async run(session) {
    const { page } = session;
    await session.open();
    const editor = session.editor();
    const dir = path.join(session.workspace, session.fixture);
    const tokens = () => JSON.parse(fs.readFileSync(path.join(dir, 'tokens.json'), 'utf8'));
    const css = () => fs.readFileSync(path.join(dir, 'tokens.css'), 'utf8');

    await editor.getByTestId('ds-jump-spacing').click();
    await session.settle();
    await editor.getByTestId('ds-page-add-spacing').click();
    const dialog = editor.getByTestId('ds-add-dialog');
    await dialog.getByTestId('ds-add-dialog-name').fill('space-pro');
    await dialog.getByTestId('ds-add-dialog-value').locator('input').first().fill('52');
    await session.shot('spacing-dialog');
    await dialog.getByTestId('ds-add-dialog-submit').click();
    await dialog.waitFor({ state: 'hidden', timeout: 5000 });
    await session.saved();

    await editor.getByTestId('ds-jump-corners').click();
    await session.settle();
    await editor.getByTestId('ds-page-add-corners').click();
    await dialog.getByTestId('ds-add-dialog-name').fill('radius-pro');
    await dialog.getByTestId('ds-add-dialog-value').locator('input').first().fill('14');
    await page.keyboard.press('Enter');
    await dialog.waitFor({ state: 'hidden', timeout: 5000 });
    await session.saved();
    await session.shot('added');

    const find = (section, name) => tokens()[section]?.tokens?.find(token => token.name === name);
    const spacing = find('spacing', 'space-pro'), radius = find('radius', 'radius-pro');
    if (spacing?.value !== '52px') throw new Error(`tokens.json 应有 space-pro=52px，实际 ${JSON.stringify(spacing)}`);
    if (radius?.value !== '14px') throw new Error(`tokens.json 应有 radius-pro=14px，实际 ${JSON.stringify(radius)}`);
    if (!/--space-pro:\s*52px/.test(css()) || !/--radius-pro:\s*14px/.test(css())) throw new Error('tokens.css 应同步写入 space-pro 与 radius-pro');
  },
};
