// 动效时间轴：在 Tweaks 里选中一段动效，底部工具栏变形为时间轴；拖动色条改延迟写回并与 Tweaks 同步；完成编辑后变回工具栏。
export default {
  fixture: 'design-motion',
  async run(session) {
    const { page } = session;
    await session.open();
    const editor = session.editor();

    await editor.getByTestId('mega-artboard-tweaks-open-Main.dc.html').click();
    await editor.getByTestId('dc-motion-panel').waitFor();
    await editor.getByTestId('dc-motion-item-cardIn').click();
    await editor.getByTestId('dc-motion-timeline').waitFor();
    await session.shot('timeline-open');

    const waitForResponsiveWidth = (capped = false) => editor.waitForFunction((capped) => {
      const card = document.querySelector('.mdn-tool-dock-card[data-timeline][data-expanded]');
      if (!card) return false;
      const available = card.parentElement.getBoundingClientRect().width;
      const width = card.getBoundingClientRect().width;
      if (capped && available <= 1200) return false;
      return Math.abs(width - Math.min(available * 0.8, 960, available - 32)) < 1;
    }, capped);
    const viewport = page.viewportSize();
    await waitForResponsiveWidth();
    await page.setViewportSize({ ...viewport, width: 830 });
    await waitForResponsiveWidth();
    await page.setViewportSize({ ...viewport, width: 1700 });
    await waitForResponsiveWidth(true);
    await page.setViewportSize(viewport);
    await waitForResponsiveWidth();

    // 把「卡片入场」往右拖，延迟变大
    const bar = editor.getByTestId('dc-motion-timeline-bar-cardIn');
    const box = await bar.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2, { steps: 6 });
    await page.mouse.up();
    await session.saved();
    await session.shot('bar-dragged');

    await editor.getByTestId('dc-motion-timeline-done').click();
    await editor.getByTestId('dc-motion-timeline').waitFor({ state: 'detached' });
    await session.shot('toolbar-back');
  },
};
