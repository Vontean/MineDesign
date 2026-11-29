// 说明文档：总览看 README 与文档卡片，点击下钻 layout.md，双击进入编辑并写回。
export default {
  fixture: 'design-system',
  kind: 'design-system',
  async run(session) {
    const { page } = session;
    await session.open();
    const editor = session.editor();
    await session.shot('read');

    await editor.getByTestId('ds-doc-card-layout.md').click();
    await editor.getByTestId('ds-guidance-text-layout.md').waitFor();
    await editor.getByTestId('ds-guidance-text-layout.md').dblclick();
    const input = editor.getByTestId('ds-guidance-text-layout.md-input');
    await input.waitFor();
    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.type('\n\n补充：卡片阴影只用 shadow-sm。');
    await page.keyboard.press('Escape');
    await session.saved();

    const bodyText = await editor.getByTestId('ds-guidance-text-layout.md').innerText();
    if (!bodyText.includes('补充：卡片阴影只用 shadow-sm。')) {
      throw new Error(`期望退出编辑后正文显示新增内容，实际：${bodyText}`);
    }
    await session.shot('edited');
  },
};
