// 素材导入白名单：同时导入一个 .exe 和一个 png，png 照常导入，exe 不写入文件，并提示被拒原因。
import fs from 'node:fs';
import path from 'node:path';

// 上传素材的缩略图：MCP 模式是 blob: 地址，浏览器模式直连同源 /_blob/；不放宽到任意 img，以免把占位图当成功
const UPLOADED_IMAGE = 'img[src^="blob:"], img[src*="/_blob/"]';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64');

const LOTTIE_JSON = Buffer.from('{"v":"5.7.0","fr":30,"ip":0,"op":60,"w":100,"h":100,"layers":[]}');
const DOT_LOTTIE = Buffer.from('UEsDBBQAAAAIAJVkfV26iXEJKwAAACwAAAANAAAAbWFuaWZlc3QuanNvbqtWKkstKs7Mz1OyUjJS0lFKzMvMTSwB8ouVrKKrlTJTgOIpqbn5SrWxtQBQSwMEFAAAAAgAlWR9XcGKg0Y3AAAAQAAAAAsAAABhL2RlbW8uanNvbqtWKlOyUjLVM9czUNJRSitSsjI20FHKLFCyAlL5QMoMSJcrWRkaAOkMKJ2TWJlaVKxkFR1bCwBQSwECFAMUAAAACACVZH1duolxCSsAAAAsAAAADQAAAAAAAAAAAAAAgAEAAAAAbWFuaWZlc3QuanNvblBLAQIUAxQAAAAIAJVkfV3BioNGNwAAAEAAAAALAAAAAAAAAAAAAACAAVYAAABhL2RlbW8uanNvblBLBQYAAAAAAgACAHQAAAC2AAAAAAA=', 'base64');

const listFiles = dir => fs.readdirSync(dir, { withFileTypes: true })
  .flatMap(entry => entry.isDirectory() ? listFiles(path.join(dir, entry.name)) : [path.join(dir, entry.name)]);

export default {
  fixture: 'design-system',
  kind: 'design-system',
  async run(session) {
    await session.open();
    await session.editor().getByTestId('ds-jump-assets').click();
    await session.settle();
    const chooser = session.page.waitForEvent('filechooser');
    await session.editor().getByTestId('ds-assets-upload-Icons').click();
    await (await chooser).setFiles([
      { name: 'virus.exe', mimeType: 'application/x-msdownload', buffer: Buffer.from('MZ\x90\x00 not an asset') },
      { name: 'animation.json', mimeType: 'application/json', buffer: LOTTIE_JSON },
      { name: 'animation.lottie', mimeType: 'application/zip+dotlottie', buffer: DOT_LOTTIE },
      { name: 'dot.png', mimeType: 'image/png', buffer: PNG },
    ]);

    await session.editor().getByText('“virus.exe” isn’t a supported asset type.').waitFor();
    await session.saved();
    await session.editor().locator(UPLOADED_IMAGE).first().waitFor();

    const files = listFiles(session.workspace);
    if (files.some(file => file.endsWith('.exe'))) throw new Error('virus.exe 不应写入工作区');
    // png 作为素材存储，不一定是工作区里的同名文件，以素材表里出现为准
    await session.editor().getByText('dot.png', { exact: true }).waitFor();
    for (const animation of ['animation.json', 'animation.lottie']) {
      await session.editor().getByText(animation, { exact: true }).waitFor();
    }
    const packed = files.find(file => file.endsWith('.lottie'));
    if (!packed || !fs.readFileSync(packed).equals(DOT_LOTTIE)) {
      throw new Error('dotLottie 素材应完整写入作品');
    }
    await session.shot('after-import');

    await session.page.locator('#about-open').click();
    await session.page.getByRole('radio', { name: '中文' }).click();
    await session.page.keyboard.press('Escape');
    const nextChooser = session.page.waitForEvent('filechooser');
    await session.editor().getByTestId('ds-assets-upload-Icons').click();
    await (await nextChooser).setFiles({
      name: 'config.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"theme":"light"}'),
    });
    await session.editor().getByText('「config.json」不是支持的素材类型。').waitFor();
    if (listFiles(session.workspace).some(file => file.endsWith('config.json'))) {
      throw new Error('普通 JSON 不应写入工作区');
    }
    await session.shot('unsupported-zh');
  },
};
