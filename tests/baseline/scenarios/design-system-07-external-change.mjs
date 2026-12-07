// 外部改动就地应用：本地改 space-2 并保存后，外部改 space-4；界面直接显示 33，撤销只撤回本地的 space-2（#43）。
import fs from 'node:fs';
import path from 'node:path';

export default {
  fixture: 'design-system',
  kind: 'design-system',
  async run(session) {
    const { page } = session;
    await session.open();
    const editor = session.editor();
    const file = path.join(session.workspace, session.fixture, 'tokens.json');
    const spacing = name => JSON.parse(fs.readFileSync(file, 'utf8')).spacing.tokens.find(token => token.name === name).value;

    await editor.getByTestId('ds-jump-spacing').click();
    await session.settle();
    await editor.getByLabel('space-2 value').fill('6');
    await page.keyboard.press('Enter');
    await session.saved();

    const tokens = JSON.parse(fs.readFileSync(file, 'utf8'));
    tokens.spacing.tokens.find(token => token.name === 'space-4').value = '33px';
    fs.writeFileSync(file, JSON.stringify(tokens, null, 2) + '\n');
    await editor.getByLabel('space-4 value').and(editor.locator('[value="33"]')).waitFor({ timeout: 15000 });
    await session.settle();
    await session.shot('applied');

    await page.mouse.click(700, 120);
    await page.keyboard.press('ControlOrMeta+z');
    await session.saved();
    if (spacing('space-2') !== '8px' || spacing('space-4') !== '33px') {
      throw new Error(`撤销后应为 space-2=8px、space-4=33px，实际 ${spacing('space-2')}、${spacing('space-4')}`);
    }
    await session.shot('undone');
  },
};
