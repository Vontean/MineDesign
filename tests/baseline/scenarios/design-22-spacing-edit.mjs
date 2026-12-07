// 测距标注就地改间距：按住 Alt 测距后双击标注。单一来源原地输入，叠加来源拆段分别编辑，
// space-between 的 Auto 改为固定间隔，无法编辑的距离给出原因；每次修改写回 Spacing.dc.html。
import assert from 'node:assert/strict';

export default {
  fixture: 'spacing',
  async run(session) {
    const { page } = session;
    await session.open();
    await session.fullCanvas();
    const editor = session.editor();
    const board = () => page.frames().find(frame => frame.parentFrame() === editor);
    const centerOf = async selector => {
      const box = await board().locator(selector).first().boundingBox();
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    // 选中一个元素，按住 Alt 悬停另一个元素显示测距
    const measure = async (selected, hovered, deep = false) => {
      await page.keyboard.press('Escape');
    await session.settle();
      await page.keyboard.press('Escape');
    await session.settle();
      const a = await centerOf(selected);
      if (deep) await page.keyboard.down('Meta');
      await page.mouse.click(a.x, a.y);
      if (deep) await page.keyboard.up('Meta');
      const b = await centerOf(hovered);
      await page.keyboard.down('Alt');
      await page.mouse.move(b.x, b.y, { steps: 4 });
      await editor.getByTestId('measure-label').first().waitFor();
    };
    const doubleClickLabel = async (text, steps = 3) => {
      const box = await editor.getByTestId('measure-label').filter({ hasText: new RegExp(`^${text}$`) }).first().boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps });
      await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
      await page.keyboard.up('Alt');
    };

    // 卡片 B 与 C 之间只有间隔：原地输入；编辑时若右侧面板隐藏会自动展开并选中父容器
    const rightPanel = editor.getByTestId('mdn-right-panel');
    assert.equal(await rightPanel.isVisible(), false);
    await measure('section > div:nth-child(2)', 'section > div:nth-child(3)');
    await doubleClickLabel('8');
    await rightPanel.waitFor({ state: 'visible' });
    await session.shot('single-input');
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('12');
    await page.keyboard.press('Enter');
    await session.saved();

    // 卡片 A 与 B 之间是间隔加上外边距：拆成两段，显示两个被测对象的红虚线框；改上外边距后连线伸长，撤销/重做同步回退与恢复
    await measure('section > div:nth-child(1)', 'section > div:nth-child(2)');
    await doubleClickLabel('18');
    assert.equal(await editor.locator('[data-testid="spacing-targets"] rect').count(), 2);
    await session.shot('split');
    const splitSpan = () => editor.locator('[data-testid="spacing-split"] svg line').evaluateAll(lines => {
      const ys = lines.flatMap(line => [Number(line.getAttribute('y1')), Number(line.getAttribute('y2'))]);
      return Math.max(...ys) - Math.min(...ys);
    });
    const beforeSpan = await splitSpan();
    await editor.getByTestId('spacing-part').filter({ hasText: 'Top margin 6' }).click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('10');
    await page.keyboard.press('Enter');
    await session.saved();
    await page.waitForTimeout(150);
    const afterSpan = await splitSpan();
    assert.ok(afterSpan > beforeSpan + 2, `expected split line to grow (${beforeSpan} -> ${afterSpan})`);
    await page.keyboard.press('ControlOrMeta+z');
    await session.saved();
    await page.waitForTimeout(150);
    const undoneSpan = await splitSpan();
    assert.ok(Math.abs(undoneSpan - beforeSpan) <= 1, `expected undo to restore split line (${undoneSpan} vs ${beforeSpan})`);
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await session.saved();
    await page.waitForTimeout(150);
    const redoneSpan = await splitSpan();
    assert.ok(Math.abs(redoneSpan - afterSpan) <= 1, `expected redo to restore split line (${redoneSpan} vs ${afterSpan})`);
    await page.keyboard.press('Escape');
    await session.settle();

    // 导航两项 space-between：多步斜向移到横向 235 标签也不应脱钩，Auto 改为固定间隔
    await measure('nav > div:nth-child(1)', 'nav > div:nth-child(2)', true);
    await doubleClickLabel('235', 14);
    await editor.getByTestId('spacing-editor').waitFor();
    await session.shot('auto');
    await page.keyboard.type('16');
    await page.keyboard.press('Enter');
    await session.saved();

    // 灰色容器到外层底边之间还隔着段落：给出原因，不弹输入框
    await page.keyboard.press('Escape');
    await session.settle();
    const box = await centerOf('section:nth-child(2) > div');
    await page.mouse.click(box.x, box.y + 30);
    await page.keyboard.down('Alt');
    await page.mouse.move(box.x + 60, box.y + 30, { steps: 4 });
    await editor.getByTestId('measure-label').first().waitFor();
    await doubleClickLabel('298');
    // 提示会自动消失，切换测距对象时也应立即销毁、不挂到新标签上
    await editor.getByTestId('spacing-hint').waitFor();
    await measure('section > div:nth-child(2)', 'section > div:nth-child(3)');
    assert.equal(await editor.getByTestId('spacing-hint').count(), 0);
    await page.keyboard.up('Alt');
  },
};
