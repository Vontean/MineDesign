// 评论：评论工具点元素与框选区域各留一条，在右侧「评论」标签里定位，删除一条，再编辑剩下的一条并保存，最后把它标为已解决。
import assert from 'node:assert/strict';

export default {
  fixture: 'design',
  async run(session) {
    const { page } = session;
    await session.open();
    await session.fullCanvas();
    const editor = session.editor();

    await page.getByRole('button', { name: 'Show side panel' }).click();
    await session.settle();
    const comments = editor.getByTestId('mdn-tab-comments');
    const properties = editor.getByTestId('dc-mode-pro');
    const add = editor.getByTestId('mdn-feedback-add');
    const tool = editor.getByTestId('dc-tool-comment');
    const layer = editor.getByTestId('mega-comment-layer');
    const adding = editor.locator('[data-testid="mega-comment-layer"][data-adding="true"]');
    const comment = page.locator('#comment');
    const board = editor.getByTestId('mega-artboard-frame-Main.dc.html').locator('iframe');
    const heading = board.contentFrame().locator('h1');
    const clickHeading = async () => {
      const { x, y, height } = await heading.boundingBox();
      await page.mouse.click(x + 16, y + height / 2);
    };
    await comments.click();
    await layer.waitFor();
    assert.equal((await add.innerText()).trim(), 'Add');
    const addBox = await add.boundingBox();
    const filterBox = await editor.getByTestId('mdn-feedback-filter').boundingBox();
    assert.ok(addBox.x + addBox.width <= filterBox.x && filterBox.x - addBox.x - addBox.width <= 8);
    assert.equal(await tool.getAttribute('aria-pressed'), 'false');
    assert.equal(await layer.evaluate(element => getComputedStyle(element).pointerEvents), 'none');
    await page.mouse.click(490, 140);
    assert.equal(await comment.isVisible(), false);
    await add.click();
    await adding.waitFor();
    await session.settle();
    await clickHeading();
    await comment.waitFor();
    await session.settle();
    await page.keyboard.type('标题再大一点');
    await page.keyboard.press('Enter');
    await session.shot('element-comment');

    await properties.click();
    await adding.waitFor();
    await comments.click();
    await page.getByRole('button', { name: 'Hide side panel' }).click();
    await editor.getByTestId('mdn-right-panel').waitFor({ state: 'hidden' });
    await adding.waitFor();

    // 拖出一块空白区域作为区域评论
    await session.settle();
    const { x, y, width, height } = await board.boundingBox();
    await page.mouse.move(x + width * 0.08, y + height * 0.8);
    await page.mouse.down();
    await page.mouse.move(x + width * 0.42, y + height * 0.93, { steps: 10 });
    await page.mouse.up();
    await comment.waitFor();
    await session.settle();
    await page.keyboard.type('这里留白太多');
    await page.keyboard.press('Enter');
    await comment.waitFor({ state: 'hidden' });
    await page.getByRole('button', { name: 'Show side panel' }).click();
    await editor.getByTestId('mdn-feedback').waitFor();
    await tool.focus();
    await page.keyboard.press('Escape');
    await adding.waitFor({ state: 'hidden' });
    await layer.waitFor();
    await session.shot('region-comment');

    // 点列表里第二条定位，再悬停并点垃圾桶删除
    const secondRow = editor.getByTestId('mdn-feedback').locator('li').filter({ hasText: '这里留白太多' });
    await secondRow.locator('.mdn-feedback-target').click();
    await editor.getByTestId('mdn-comment-reveal-ring').waitFor();
    await session.shot('located');
    await secondRow.hover();
    await secondRow.getByRole('button', { name: 'Delete comment 2', exact: true }).click();
    await session.settle();
    await session.shot('deleted');

    // 悬停剩下的一条，点铅笔进入编辑，键盘补充文字后 Enter 保存
    await editor.getByTestId('mdn-feedback-edit').click();
    await page.keyboard.type('，字重也加粗');
    await session.shot('editing');
    await page.keyboard.press('Enter');
    await session.settle();
    await session.shot('edited');

    // 悬停后点对勾标为已解决：列表与画布编号里都不再有它
    await editor.getByTestId('mdn-feedback-resolve').click();
    await session.settle();
    await session.shot('resolved');

    await tool.click();
    await adding.waitFor();
    await editor.getByTestId('dc-tool-select').click();
    await adding.waitFor({ state: 'hidden' });
    assert.equal(await comments.getAttribute('aria-selected'), 'true');
    await properties.click();
    await layer.waitFor({ state: 'hidden' });
    await tool.click();
    await adding.waitFor();
    assert.equal(await properties.getAttribute('aria-selected'), 'true');
    const hidePanel = page.getByRole('button', { name: 'Hide side panel' });
    await hidePanel.click();
    await editor.getByTestId('mdn-right-panel').waitFor({ state: 'hidden' });
    await adding.waitFor();
    await page.keyboard.press('Escape');
    await adding.waitFor({ state: 'hidden' });
  },
};
