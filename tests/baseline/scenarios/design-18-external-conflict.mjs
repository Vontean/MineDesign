// 本地未保存的编辑遇到外部改写（#41）：改的不是同一处时自动合并；改了同一处时弹出三选一，选择另存副本。
import fs from 'node:fs';
import path from 'node:path';

export default {
  fixture: 'design',
  async run(session) {
    const { page } = session;
    await session.open();
    await session.fullCanvas();
    const editor = session.editor();
    const dir = path.join(session.workspace, session.fixture);
    const main = path.join(dir, 'Main.dc.html');
    const editTitle = async text => {
      await page.mouse.click(137, 380);
      await page.mouse.dblclick(137, 380);
      await page.keyboard.press('ControlOrMeta+a');
      await page.keyboard.type(text);
    };
    const waitFor = async (check, message) => {
      const deadline = Date.now() + 15000;
      while (!check()) {
        if (Date.now() > deadline) throw new Error(message);
        await page.waitForTimeout(200);
      }
    };

    // 改的不是同一处：标题是本地的，段落是外部的，文件与画面都包含两处
    await editTitle('本地标题');
    fs.writeFileSync(main, fs.readFileSync(main, 'utf8').replace('让想法成为可以讨论和修改的设计。', '外部改写的段落。'));
    await page.waitForTimeout(1500);
    await page.keyboard.press('Escape');
    await waitFor(() => { const html = fs.readFileSync(main, 'utf8'); return html.includes('本地标题') && html.includes('外部改写的段落。'); }, '两处改动没有合并进文件');
    await session.saved();
    await session.shot('merged');

    // 改了同一处：弹出三选一；另存副本后原画板是外部版本，副本是本地版本
    await editTitle('本地再改');
    fs.writeFileSync(main, fs.readFileSync(main, 'utf8').replace('>本地标题</h1>', '>外部标题</h1>'));
    await page.waitForTimeout(1500);
    await page.keyboard.press('Escape');
    await editor.getByTestId('mega-board-clash-copy').waitFor({ timeout: 15000 });
    await session.shot('conflict');
    await editor.getByTestId('mega-board-clash-copy').click();
    const copy = path.join(dir, 'Main-my-copy.dc.html');
    await waitFor(() => fs.existsSync(copy) && fs.readFileSync(copy, 'utf8').includes('本地再改'), '没有写出本地版本的副本');
    await session.saved();
    if (!fs.readFileSync(main, 'utf8').includes('外部标题')) throw new Error('原画板不是外部版本');
    await session.shot('kept-copy');
  },
};
