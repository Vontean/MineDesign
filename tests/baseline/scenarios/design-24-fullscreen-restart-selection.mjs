// 全屏重新开始与退出恢复选中：第三页选中「计数器」画板后全屏播放，点按钮改变状态，
// 点「Restart prototype」回到初始状态；再按 Esc 退出，画板仍是选中状态。
// 另看静态画板「调节杆」全屏时没有重新开始按钮。
export default {
  fixture: 'design',
  async run(session) {
    const { page } = session;
    await session.open();
    const editor = session.editor();
    const frameTop = (await page.locator('#editor').boundingBox()).y;

    await editor.getByTestId('dc-pages').click();
    await editor.locator('[data-dc-pages-list] button', { hasText: 'Page 3' }).click();
    await session.settle();

    // 点「计数器」的名称条选中画板（播放按钮左侧的标题区域）
    const play = await editor.getByTestId('mega-artboard-play-Counter.dc.html').boundingBox();
    await page.mouse.click(play.x - 120, frameTop + play.y + play.height / 2);
    await session.shot('counter-selected');

    await editor.getByTestId('mega-artboard-play-Counter.dc.html').click();
    await editor.getByText('Play full screen', { exact: true }).click();
    await session.settle();
    await page.mouse.click(536, 499);
    await page.mouse.click(536, 499);
    await session.shot('clicked');

    await editor.getByTestId('mega-restart').click();
    await session.shot('restarted');

    await page.keyboard.press('Escape');
    await session.shot('exited-selection-restored');

    // 静态画板全屏：只有导出与尺寸切换
    await editor.getByTestId('mega-artboard-expand-Tweaks.dc.html').click();
    await session.shot('static-fullscreen');
  },
};
