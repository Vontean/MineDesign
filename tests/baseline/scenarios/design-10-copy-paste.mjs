import fs from 'node:fs';
import path from 'node:path';

// 复制与粘贴：选中「工作台」说明段落，复制后粘贴出一份副本，写回 Main.dc.html。
export default {
  fixture: 'design',
  async run(session) {
    const { page } = session;
    const designPath = path.join(session.workspace, 'design');
    const read = file => fs.readFileSync(path.join(designPath, file), 'utf8');
    const manifest = () => JSON.parse(read('canvas.json'));
    await session.open();
    await session.fullCanvas();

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

    // 清除目标后悬停在原段落上，副本应仍然插入画板根层，并使用鼠标坐标。
    await page.mouse.click(137, 430);
    await page.keyboard.press('ControlOrMeta+c');
    await session.settle();
    await page.mouse.click(820, 600);
    await page.mouse.move(120, 440);
    await page.keyboard.press('ControlOrMeta+v');
    await page.mouse.move(810, 185);
    await session.saved();
    await session.shot('pointer-on-artboard');
    const pointedMain = read('Main.dc.html');
    const pastedAtRoot = pointedMain.match(/<\/main><p style="[^"]*position: absolute; left: ([\d.]+)px; top: ([\d.]+)px;[^"]*">让想法成为可以讨论和修改的设计。<\/p>/);
    if (!pastedAtRoot || Math.abs(Number(pastedAtRoot[1]) - 87) > 2 || Math.abs(Number(pastedAtRoot[2]) - 211) > 2 ||
        pointedMain.split(copiedParagraph).length - 1 !== 2 || manifest().order.length !== 5) {
      throw new Error(`无选中时应按鼠标坐标粘到画板根层，实际偏移 ${pastedAtRoot?.slice(1).join(', ') ?? '未匹配'}`);
    }

    await page.mouse.click(880, 247);
    await page.keyboard.press('ControlOrMeta+v');
    await session.saved();
    await session.shot('other-board-pasted');
    const detail = read('Detail.dc.html');
    if (detail.split(copiedParagraph).length - 1 !== 2) throw new Error('主动选中另一画板后，副本应粘贴到该画板');

    const originalBoards = new Set(manifest().order);
    const newBoard = () => {
      const current = manifest();
      const created = current.order.filter(file => !originalBoards.has(file));
      if (created.length !== 1 || !read(created[0]).includes(copiedParagraph)) {
        throw new Error('无落入画板的目标时应新建一个画板承载副本');
      }
      return current.boards[created[0]];
    };
    const assertCenter = async (screenPoint, label) => {
      const mainFrame = await session.editor().getByTestId('mega-artboard-frame-Main.dc.html').boundingBox();
      const mainBoard = manifest().boards['Main.dc.html'];
      const scale = mainFrame.width / mainBoard.w;
      const board = newBoard();
      const x = mainFrame.x + (board.x + board.w / 2 - mainBoard.x) * scale;
      const y = mainFrame.y + (board.y + board.h / 2 - mainBoard.y) * scale;
      if (Math.abs(x - screenPoint.x) > 3 || Math.abs(y - screenPoint.y) > 3) {
        throw new Error(`${label}，预期 ${screenPoint.x}, ${screenPoint.y}，实际 ${x.toFixed(1)}, ${y.toFixed(1)}`);
      }
    };

    await page.mouse.click(820, 600);
    const emptyPoint = { x: 810, y: 185 };
    await page.mouse.move(emptyPoint.x, emptyPoint.y);
    await page.keyboard.press('ControlOrMeta+v');
    await session.saved();
    await assertCenter(emptyPoint, '空白处应在鼠标位置新建画板');
    await session.shot('pointer-on-blank');

    await page.keyboard.press('ControlOrMeta+z');
    await session.saved();
    if (manifest().order.some(file => !originalBoards.has(file))) throw new Error('撤销应移除粘贴新建的画板');

    await page.mouse.click(820, 600);
    const bounds = await session.editor().getByTestId('mega-canvas').boundingBox();
    await page.mouse.move(100, 20);
    await page.keyboard.press('ControlOrMeta+v');
    await session.saved();
    await assertCenter({ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }, '鼠标在顶栏时应在画布可视区域中央新建画板');
    await session.shot('pointer-outside-canvas');
  },
};
