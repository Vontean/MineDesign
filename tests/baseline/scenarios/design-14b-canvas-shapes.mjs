// 画布图形：依次画矩形、椭圆、线、箭头和钢笔批注，再选中钢笔批注（#37 曾在这两步白屏）。
// 图形写入 canvas.json 的 annotations。
async function drag(page, from, to) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 10 });
  await page.mouse.up();
}

export default {
  fixture: 'design',
  async run(session) {
    const { page } = session;
    await session.open();

    // 先点空白处让画布取得键盘焦点，快捷键才会生效
    await page.mouse.click(300, 150);
    await page.keyboard.press('r');
    await drag(page, [560, 90], [660, 170]);
    await page.keyboard.press('o');
    await drag(page, [680, 90], [780, 170]);
    await page.keyboard.press('l');
    await drag(page, [800, 90], [900, 170]);
    await page.keyboard.press('Shift+L');
    await drag(page, [920, 90], [1020, 170]);
    await page.keyboard.press('p');
    await drag(page, [1040, 90], [1140, 170]);
    await session.saved();
    await session.shot('shapes');

    await page.keyboard.press('Escape');
    await page.mouse.click(1090, 130);
    await session.settle();
    await session.shot('pen-selected');
  },
};
