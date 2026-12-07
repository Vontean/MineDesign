// 清理未使用的文件（#44）：上传素材 → 撤销 → 素材区底部出现清理链接 → 确认 → _blobs/ 里的孤立文件被移除。
// 刚上传的素材有一小时宽限，且本次会话里上传过的素材不进可清理列表：把文件改成旧时间后重新载入页面，等同于用户隔天再回来。
import fs from 'node:fs';
import path from 'node:path';

// 1×1 的 PNG，内容固定，素材 id 因此固定
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64');

export default {
  fixture: 'design-system',
  kind: 'design-system',
  async run(session) {
    const { page } = session;
    await session.open();
    const editor = session.editor();
    const dir = path.join(session.workspace, session.fixture);
    const blobs = () => (fs.existsSync(path.join(dir, '_blobs')) ? fs.readdirSync(path.join(dir, '_blobs')).filter(name => /^[0-9a-f]{32}\./.test(name)) : []);
    const text = async (frame, testId) => (await frame.getByTestId(testId).innerText()).replace(/\s+/g, ' ').trim();
    const expectText = (actual, expected, what) => { if (actual !== expected) throw new Error(`${what}应为「${expected}」，实际「${actual}」`); };

    // 上传一张图到 Logos 分组，再撤销这次导入
    const upload = path.join(session.workspace, 'pixel.png');
    fs.writeFileSync(upload, PNG);
    await editor.getByTestId('ds-jump-assets').click();
    await session.settle();
    const chooser = page.waitForEvent('filechooser');
    await editor.getByTestId('ds-assets-upload-Logos').click();
    await (await chooser).setFiles(upload);
    await session.saved();
    if (blobs().length !== 1) throw new Error(`上传后 _blobs/ 应有 1 个文件，实际 ${JSON.stringify(blobs())}`);
    await page.mouse.click(700, 120);
    await page.keyboard.press('ControlOrMeta+z');
    await session.saved();
    if (blobs().length !== 1) throw new Error('撤销只移除作品里的记录，_blobs/ 里的文件应还在');

    // 重新载入前把文件改成旧时间
    const old = new Date(Date.now() - 2 * 3600 * 1000);
    for (const name of blobs()) fs.utimesSync(path.join(dir, '_blobs', name), old, old);
    await page.reload();
    await page.waitForFunction(() => document.getElementById('viewport-state')?.hidden === true && !document.getElementById('editor').hidden, null, { timeout: 15000 });
    const reloaded = session.editor();
    await reloaded.waitForSelector('[data-testid="ds-readme-rendered"]', { timeout: 15000 });
    await reloaded.waitForTimeout(3000);
    await reloaded.getByTestId('ds-jump-assets').click();
    await session.settle();

    // 素材区底部：用量只显示文件数与大小，后面是清理链接
    await reloaded.getByTestId('ds-storage-used').scrollIntoViewIfNeeded();
    await reloaded.getByTestId('ds-free-space').waitFor({ timeout: 10000 });
    expectText(await text(reloaded, 'ds-storage-used'), 'Asset files: 1 · 1 KB Clean up unused files (1 KB)', '素材区底部');
    await session.shot('cleanup-link');

    // 确认框：标题、正文、按钮
    await reloaded.getByTestId('ds-free-space').click();
    const confirmButton = reloaded.getByRole('button', { name: 'Delete permanently' });
    await confirmButton.waitFor({ timeout: 10000 });
    const body = (await reloaded.locator('body').innerText()).replace(/\s+/g, ' ');
    for (const part of ['Clean up unused files?', 'This permanently deletes 1 unused file (1 KB), such as assets you removed or whose import you undid.', 'Files this design system uses are not affected.', 'After cleanup, you can’t undo earlier edits.', 'Cancel', 'Delete permanently']) {
      if (!body.includes(part)) throw new Error(`确认框缺少「${part}」，实际「${body}」`);
    }
    await session.shot('confirm');

    // 确认后删除：文件与索引记录都没了，完成通知出现，链接消失
    await confirmButton.click();
    await reloaded.getByText('Cleaned up 1 file and freed 1 KB.').waitFor({ timeout: 10000 });
    for (let i = 0; i < 50 && blobs().length > 0; i++) await page.waitForTimeout(100);
    if (blobs().length !== 0) throw new Error(`清理后 _blobs/ 不应有素材文件，实际 ${JSON.stringify(blobs())}`);
    const index = path.join(dir, '_blobs', 'index.json');
    if (fs.existsSync(index) && Object.keys(JSON.parse(fs.readFileSync(index, 'utf8'))).length > 0) throw new Error('清理后 _blobs/index.json 不应再有记录');
    await session.settle();
    if (await reloaded.getByTestId('ds-free-space').count()) throw new Error('清理完成后不应再有清理链接');
    await session.shot('cleaned');
    fs.rmSync(upload);
  },
};
