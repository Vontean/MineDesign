// 设计说明：第三页用底部工具栏的「Design note」放一条说明并写字，在属性面板把它关联到「计数器」，
// 选中时关联画板高亮并有虚线；全屏播放「计数器」时底部显示这条说明，顶栏开关可收起。
// canvas.json 里这条便签带 spec.boards。
export default {
  fixture: 'design',
  async run(session) {
    const { page } = session;
    await session.open();
    const editor = session.editor();

    await editor.getByTestId('dc-pages').click();
    await editor.locator('[data-dc-pages-list] button', { hasText: 'Page 3' }).click();
    await session.settle();

    await editor.getByTestId('dc-tool-design-note').click();
    await page.mouse.click(1250, 150);
    await page.keyboard.type('Empty state: show a sign-in prompt when logged out.');
    await page.keyboard.press('Escape');
    await session.saved();
    await session.shot('design-note-created');

    // 属性面板：关联「计数器」
    await page.locator('#panel').click();
    await editor.getByTestId('dc-design-note-board-Counter.dc.html').click();
    await session.saved();
    await session.shot('linked-counter');
    await page.locator('#panel').click();

    await editor.getByTestId('mega-artboard-play-Counter.dc.html').click();
    await editor.getByText('Play full screen', { exact: true }).click();
    await session.shot('fullscreen-notes');

    await editor.getByTestId('mega-design-notes-toggle').click();
    await session.shot('fullscreen-notes-collapsed');

    await page.keyboard.press('Escape');
    await session.shot('exited');
  },
};
