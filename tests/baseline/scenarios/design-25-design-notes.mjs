// 设计说明：第三页用底部工具栏的「Design note」放一条说明并写字，在属性面板把它关联到「计数器」，
// 选中时关联画板高亮并有虚线；全屏播放「计数器」时右侧演示侧栏「说明」标签显示这条说明，外壳侧栏按钮可收起。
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
    // 悬停画布时应显示设计说明文档幽灵，而非黄色便签幽灵
    await page.mouse.move(1020, 110);
    await editor.getByTestId('mega-design-note-ghost').waitFor();
    await page.mouse.click(1020, 110);
    await page.keyboard.type('# Empty state\n- Show a `sign-in` prompt when logged out.');
    await page.keyboard.press('Escape');
    await editor.locator('[data-design-note] h1', { hasText: 'Empty state' }).waitFor();
    await session.saved();
    await session.shot('design-note-created');

    // 属性面板：通过「+」多选弹层关联「计数器」
    await page.locator('#panel').click();
    await editor.getByTestId('dc-design-note-add-board').click();
    await editor.getByTestId('dc-design-note-board-Counter.dc.html').click();
    await page.keyboard.press('Escape');
    await session.saved();
    await session.shot('linked-counter');
    await page.locator('#panel').click();

    await editor.getByTestId('mega-artboard-play-Counter.dc.html').click();
    await editor.getByText('Play full screen', { exact: true }).click();
    await editor.getByTestId('mdn-presentation-tab-notes').click();
    await editor.getByTestId('mega-design-notes-panel').waitFor();
    await session.shot('fullscreen-notes');

    await page.locator('#panel').click();
    await editor.getByTestId('mdn-presentation-panel').waitFor({ state: 'detached' });
    await session.shot('fullscreen-notes-collapsed');

    await page.keyboard.press('Escape');
    await session.shot('exited');
  },
};
