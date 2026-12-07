// Tweaks 动效区：画板声明的 $motion 按组列出；选中一段只播这一段，改时长写回 edited，恢复默认删除 edited。
export default {
  fixture: 'design-motion',
  async run(session) {
    const { page } = session;
    await session.open();
    const editor = session.editor();

    await editor.getByTestId('mega-artboard-tweaks-open-Main.dc.html').click();
    const panel = editor.getByTestId('dc-motion-panel');
    await panel.waitFor();
    const divider = await panel.evaluate(el => getComputedStyle(el).borderTopWidth);
    if (divider !== '1px') throw new Error('组件参数和 Motion 之间应有面板分割线');
    await session.shot('motion-list');

    await editor.getByTestId('dc-motion-item-titleIn').click();
    await session.shot('transition-selected');

    const detail = editor.getByTestId('dc-motion-detail');
    await detail.locator('.mdn-motion-curve-axis-line').waitFor();
    for (const name of [/^Playback speed:/, /^Easing:/]) {
      const trigger = editor.getByRole('button', { name });
      await trigger.click();
      const menu = editor.getByRole('menu');
      await menu.waitFor();
      const anchor = await trigger.boundingBox();
      const popup = await menu.boundingBox();
      if (Math.abs(anchor.x - popup.x) > 0.5 || Math.abs(anchor.width - popup.width) > 0.5) {
        throw new Error(`菜单边缘应与触发器对齐：${name}`);
      }
      const clippedLabel = await menu.locator('[role^="menuitem"] .truncate').evaluateAll(labels =>
        labels.find(label => label.scrollWidth > label.clientWidth)?.textContent,
      );
      if (clippedLabel) throw new Error(`菜单选项文字被截断：${clippedLabel}`);
      await page.keyboard.press('Escape');
      await menu.waitFor({ state: 'hidden' });
    }
    await detail.getByRole('textbox', { name: 'Duration' }).fill('300');
    await page.keyboard.press('Enter');
    await session.saved();
    await session.shot('duration-edited');

    await editor.getByTestId('dc-motion-reset').click();
    await session.saved();
    await session.shot('reset');

    const curve = detail.getByTestId('dc-motion-curve');
    const graph = curve.locator('.mdn-motion-curve-svg');
    const handle = graph.locator('circle[data-point="1"]');
    const point = await handle.boundingBox();
    const topPoint = await graph.locator('circle[data-point="2"]').boundingBox();
    const origin = { x: point.x + point.width / 2, y: point.y + point.height / 2 };
    // 初始两点的 Y 分别是 0 和 1，以实际绘图区量取一个单位的高度。
    const pixelsPerUnit = origin.y - (topPoint.y + topPoint.height / 2);
    await page.mouse.move(origin.x, origin.y);
    await page.mouse.down();
    for (const y of [1.5, 2]) {
      await page.mouse.move(origin.x, origin.y - y * pixelsPerUnit, { steps: 8 });
      await curve.getByText(`Y ${y.toFixed(2)}`, { exact: true }).waitFor();
      const insideGraph = await handle.evaluate(point => {
        const graph = point.ownerSVGElement.getBoundingClientRect();
        const box = point.getBoundingClientRect();
        return box.top >= graph.top && box.bottom <= graph.bottom;
      });
      if (!insideGraph) throw new Error(`控制点 Y=${y} 超出曲线图`);
    }
    // 超过上限后往回拖，立即恢复变化，无需拖过超出上限的距离。
    await page.mouse.move(origin.x, origin.y - 2.2 * pixelsPerUnit, { steps: 4 });
    await page.mouse.move(origin.x, origin.y - 2.1 * pixelsPerUnit);
    await curve.getByText('Y 1.90', { exact: true }).waitFor();
    await page.mouse.move(origin.x, origin.y - 2.2 * pixelsPerUnit);
    await page.mouse.up();
    await session.saved();
    const savedY = await curve.getByRole('textbox', { name: 'Y', exact: true }).first().inputValue();
    if (Number(savedY) !== 2) throw new Error(`保存后控制点 Y 应为 2，实际为 ${savedY}`);
    await session.shot('drag-y-2-saved');

    await editor.getByTestId('dc-motion-item-spin').click();
    await session.shot('loop-selected');
  },
};
