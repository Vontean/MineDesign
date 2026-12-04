// 设计说明的编辑：第三页放一条说明并关联「计数器」，全屏底部直接改文字（写回 canvas.json）；再次输入时外部同时改了这条说明，出现三选一，选「保留我的版本为副本」；
// 退出全屏后画布上的说明是外部版本，副本是本地版本。
// 对说明留评论的描述带随机的便签 id，基线无法稳定比较，由 comments/labels.test.ts 覆盖。
import fs from 'node:fs';
import path from 'node:path';

export default {
  fixture: 'design',
  async run(session) {
    const { page } = session;
    await session.open();
    const editor = session.editor();
    const canvasPath = path.join(session.workspace, session.fixture, 'canvas.json');
    const notes = () => JSON.parse(fs.readFileSync(canvasPath, 'utf8')).notes;
    const waitFor = async (check, message) => {
      const deadline = Date.now() + 15000;
      while (!check()) {
        if (Date.now() > deadline) throw new Error(message);
        await page.waitForTimeout(200);
      }
    };

    await editor.getByTestId('dc-pages').click();
    await editor.locator('[data-dc-pages-list] button', { hasText: 'Page 3' }).click();
    await session.settle();
    await editor.getByTestId('dc-tool-design-note').click();
    await page.mouse.click(760, 120);
    await page.keyboard.type('Clicks are stored locally.');
    await page.keyboard.press('Escape');
    await editor.getByTestId('dc-design-note-add-board').click();
    await editor.getByTestId('dc-design-note-board-Counter.dc.html').click();
    await page.keyboard.press('Escape');
    await session.saved();
    const id = Object.keys(notes()).find((key) => notes()[key].spec);

    // 全屏右侧演示侧栏「说明」标签里改文字：停顿后写回 canvas.json
    await editor.getByTestId('mega-artboard-play-Counter.dc.html').click();
    await editor.getByText('Play full screen', { exact: true }).click();
    await editor.getByTestId('mdn-presentation-tab-notes').click();
    await session.settle();
    const box = editor.getByTestId(`mega-design-note-${id}`);
    await box.click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('Clicks are stored on the server; show a retry hint when saving fails.');
    await waitFor(() => notes()[id].text.includes('retry hint'), '全屏里的编辑没有写回 canvas.json');
    await page.keyboard.press('Escape');
    await session.saved();
    await session.shot('fullscreen-edited');

    // 再次输入时外部同时改了同一条说明：三选一，保留我的版本为副本
    await box.click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('Local wording.');
    const external = JSON.parse(fs.readFileSync(canvasPath, 'utf8'));
    external.notes[id].text = 'External wording.';
    fs.writeFileSync(canvasPath, JSON.stringify(external, null, 2));
    await editor.getByTestId(`mega-design-note-conflict-${id}`).waitFor({ timeout: 15000 });
    await session.shot('conflict');
    await editor.getByTestId('mega-design-note-keep-copy').click();
    await waitFor(() => Object.values(notes()).some((item) => item.text === 'Local wording.'), '没有写出本地版本的副本');
    await session.saved();
    await session.shot('kept-copy');

    await page.keyboard.press('Escape');
    await session.shot('exited');
  },
};
