// 素材分组上传：在 Icons 分组里导入一张图片，缩略图经桥读取素材，不能让浏览器按虚拟地址直接请求 /_blob（会得到 404）。
// 上传后与重新打开后各检查一次：期间不能出现失败的 /_blob 响应，也不能有控制台资源加载错误。
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64');

export default {
  fixture: 'design-system',
  kind: 'design-system',
  async run(session) {
    await session.open();
    const problems = [];
    session.page.on('response', response => {
      if (response.url().includes('/_blob/') && !response.ok()) problems.push(`${response.status()} ${new URL(response.url()).pathname}`);
    });
    session.page.on('console', message => {
      if (message.type() === 'error') problems.push(`console.error ${message.text()}`);
    });
    const expectNoProblems = step => {
      if (problems.length) throw new Error(`${step}出现资源加载失败：${problems.join('；')}`);
    };

    await session.editor().getByTestId('ds-jump-assets').click();
    await session.settle();
    const chooser = session.page.waitForEvent('filechooser');
    await session.editor().getByTestId('ds-assets-upload-Icons').click();
    await (await chooser).setFiles({ name: 'dot.png', mimeType: 'image/png', buffer: PNG });
    await session.saved();
    await session.editor().locator('img[src^="blob:"]').first().waitFor();
    expectNoProblems('分组上传后');
    await session.shot('uploaded');

    // 重新打开：已保存的素材同样不能触发 404
    await session.open();
    await session.editor().getByTestId('ds-jump-assets').click();
    await session.editor().locator('img[src^="blob:"]').first().waitFor();
    await session.settle();
    expectNoProblems('重新打开后');
  },
};
