// 画布说明：便签工具在画板上方放一张便签并输入文字，写入 canvas.json 的 notes。
export default {
  fixture: 'design',
  async run(session) {
    const { page } = session;
    await session.open();

    // 按测试标识点便签工具，不依赖它在底部工具栏里的位置
    await session.editor().getByTestId('dc-tool-note').click();
    await page.mouse.click(300, 120);
    await session.settle();
    await page.keyboard.type('便签内容');
    await page.keyboard.press('Escape');
    await session.saved();
    await session.shot('note');
  },
};
