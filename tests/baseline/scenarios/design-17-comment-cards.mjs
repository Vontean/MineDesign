import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

export default {
  fixture: 'design',
  async run(session) {
    const { page } = session;
    await session.open();
    await session.fullCanvas();
    let editor = session.editor();
    const field = page.locator('#comment');
    await editor.getByTestId('dc-tool-comment').click();

    // 一条短评论、一条长评论，随后补齐列表长度供滚动验收。
    const longText = '请检查副标题的间距。'.repeat(50);
    for (const { x, y, text } of [
      { x: 137, y: 380, text: '标题再大一点' },
      { x: 920, y: 380, text: longText },
    ]) {
      await page.mouse.click(x, y);
      await field.fill(text);
      await field.press('Enter');
      await field.waitFor({ state: 'hidden' });
      await session.rest();
      await session.saved();
    }
    const notesDirectory = path.join(session.home, 'annotations');
    const [file] = await fs.readdir(notesDirectory);
    const notesPath = path.join(notesDirectory, file);
    const [first, last] = JSON.parse(await fs.readFile(notesPath, 'utf8'));
    const preceding = Array.from({ length: 18 }, (_, index) => ({
      ...first, id: `fixture-comment-${index}`, text: `检查标题 ${index + 1}`,
    }));
    await fs.writeFile(notesPath, JSON.stringify([first, ...preceding, last]));
    await session.open();
    editor = session.editor();

    const preview = editor.getByTestId('mdn-comment-preview');
    const number = editor.getByTestId('mdn-comment-marker').filter({ hasText: /^20$/ });
    // 只看画布标记：右侧面板展开时先收起。重新打开作品后面板沿用上次的开合，可能已经收起
    const panelToggle = page.getByRole('button', { name: /^(Hide|Show) side panel$/ });
    await panelToggle.waitFor();
    const hidePanel = page.getByRole('button', { name: 'Hide side panel' });
    if (await hidePanel.count()) await hidePanel.click();
    await editor.getByTestId('mdn-right-panel').waitFor({ state: 'hidden' });
    await editor.getByTestId('dc-tool-comment').click();
    await number.waitFor();
    await session.shot('markers-only');
    assert.equal(await preview.count(), 0);
    assert.equal(await editor.getByTestId('mdn-right-panel').isVisible(), false);

    const closedBox = await number.boundingBox();
    await number.hover();
    await page.waitForTimeout(500);
    assert.equal(await preview.count(), 0);
    await preview.waitFor();
    assert.equal((await preview.innerText()).trim(), longText);
    assert.deepEqual(await number.boundingBox(), closedBox);
    const previewBox = await preview.boundingBox();
    const horizontalInset = Math.min(closedBox.x - previewBox.x, previewBox.x + previewBox.width - closedBox.x - closedBox.width);
    const verticalInset = Math.min(closedBox.y - previewBox.y, previewBox.y + previewBox.height - closedBox.y - closedBox.height);
    assert.ok(horizontalInset >= 3.5 && verticalInset >= 3.5 && horizontalInset <= 5 && verticalInset <= 5);
    assert.ok(await preview.locator('p').evaluate(element => element.scrollHeight > element.clientHeight));
    await page.mouse.move(2, 2);
    await preview.waitFor({ state: 'hidden' });

    await number.dblclick();
    const panel = editor.getByTestId('mdn-feedback');
    const edit = panel.getByTestId('mdn-feedback-edit-field');
    await edit.waitFor();
    assert.equal(await edit.innerText(), longText);
    const geometry = await edit.evaluate(element => {
      const list = element.closest('ol');
      const visible = list.getBoundingClientRect();
      const editing = element.getBoundingClientRect();
      return { focused: document.activeElement === element, scroll: list.scrollTop, visible: editing.top >= visible.top && editing.bottom <= visible.bottom };
    });
    assert.equal(geometry.focused, true);
    assert.equal(geometry.visible, true);
    assert.ok(geometry.scroll > 0);
    assert.equal(await field.isVisible(), false);
    await session.shot('edit-in-sidebar');

    await edit.fill('副标题与标题的间距收紧一些');
    await edit.press('Enter');
    await panel.getByText('副标题与标题的间距收紧一些', { exact: true }).waitFor();
    await session.saved();
  },
};
