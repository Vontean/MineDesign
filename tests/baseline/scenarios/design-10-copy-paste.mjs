import fs from 'node:fs';
import path from 'node:path';

// 复制与粘贴：选中「工作台」说明段落，复制后粘贴出一份副本，写回 Main.dc.html。
export default {
  fixture: 'design',
  async run(session) {
    const { page } = session;
    await session.open();

    await page.mouse.click(137, 430);
    await session.shot('selected');
    await page.keyboard.press('ControlOrMeta+c');
    await session.settle();
    await page.keyboard.press('ControlOrMeta+v');
    await session.saved();
    await session.shot('pasted');

    const main = fs.readFileSync(path.join(session.workspace, 'design', 'Main.dc.html'), 'utf8');
    const canvas = JSON.parse(fs.readFileSync(path.join(session.workspace, 'design', 'canvas.json'), 'utf8'));
    const copiedParagraph = '让想法成为可以讨论和修改的设计。';
    if (main.split(copiedParagraph).length - 1 !== 2) throw new Error('复制的段落应在 Main 中保留原件并新增一份副本');
    if (Object.keys(canvas.boards).length !== 5 || canvas.order.length !== 5) throw new Error('粘贴元素不应创建新画板');

    await page.keyboard.press('Delete');
    await session.saved();
    const afterDelete = fs.readFileSync(path.join(session.workspace, 'design', 'Main.dc.html'), 'utf8');
    if (afterDelete.split(copiedParagraph).length - 1 !== 1 || !afterDelete.includes('margin:0 0 40px'))
      throw new Error('粘贴后的副本应保持选中；Delete 只删除副本并保留原段落');

    // 清除目标后把指针移回画板：鼠标悬停不能悄悄恢复旧落点。
    await page.mouse.click(137, 430);
    await page.keyboard.press('ControlOrMeta+c');
    await session.settle();
    await page.mouse.click(820, 600);
    await page.mouse.move(120, 440);
    await page.keyboard.press('ControlOrMeta+v');
    await page.waitForFunction(() => [...document.querySelectorAll('iframe')]
      .some(frame => frame.contentDocument?.body?.innerText.includes('Select an artboard before pasting.')));
    await session.shot('no-target');
    await session.saved();
    const unchanged = fs.readFileSync(path.join(session.workspace, 'design', 'Main.dc.html'), 'utf8');
    if (unchanged.split(copiedParagraph).length - 1 !== 1) throw new Error('无明确目标时不应把副本粘贴到鼠标悬停的画板');

    await page.mouse.click(880, 247);
    await page.keyboard.press('ControlOrMeta+v');
    await session.saved();
    await session.shot('other-board-pasted');
    const detail = fs.readFileSync(path.join(session.workspace, 'design', 'Detail.dc.html'), 'utf8');
    if (detail.split(copiedParagraph).length - 1 !== 2) throw new Error('主动选中另一画板后，副本应粘贴到该画板');
  },
};
