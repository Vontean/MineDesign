// Tweaks 动效区：画板声明的 $motion 按组列出；选中一段只播这一段，改时长写回 edited，恢复默认删除 edited。
export default {
  fixture: 'design-motion',
  async run(session) {
    const { page } = session;
    await session.open();
    const editor = session.editor();

    await editor.getByTestId('mega-artboard-tweaks-open-Main.dc.html').click();
    await editor.getByTestId('dc-motion-panel').waitFor();
    await session.shot('motion-list');

    await editor.getByTestId('dc-motion-item-titleIn').click();
    await session.shot('transition-selected');

    const detail = editor.getByTestId('dc-motion-detail');
    await detail.getByRole('textbox', { name: 'Duration' }).fill('300');
    await page.keyboard.press('Enter');
    await session.saved();
    await session.shot('duration-edited');

    await editor.getByTestId('dc-motion-reset').click();
    await session.saved();
    await session.shot('reset');

    await editor.getByTestId('dc-motion-item-spin').click();
    await session.shot('loop-selected');
  },
};
