import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

export default {
  fixture: 'presentation',
  async run(session) {
    const { page } = session;
    await session.open();
    const editor = session.editor();
    const toggleDevice = editor.getByTestId('mdn-device-appearance');
    const show = editor.getByRole('switch', { name: 'Show device appearance' });
    const board = editor.getByTestId('mega-artboard-frame-Main.dc.html').locator('iframe');
    const target = editor.getByTestId('mega-comment-target-Main.dc.html');
    const layer = editor.getByTestId('mega-comment-layer');
    const comment = page.locator('#comment');
    const annotations = path.join(session.home, 'annotations');

    async function checkInsideArtboard() {
      const frame = await board.boundingBox();
      const hit = await target.boundingBox();
      for (const edge of ['x', 'y', 'width', 'height']) {
        assert.ok(Math.abs(frame[edge] - hit[edge]) < 2, `Comment ${edge} follows the artboard: ${frame[edge]} / ${hit[edge]}`);
      }
    }

    await editor.getByTestId('mega-artboard-play-Main.dc.html').click();
    await editor.getByText('Play full screen', { exact: true }).click();
    await toggleDevice.click();
    await show.check();
    await toggleDevice.click();

    await page.keyboard.press('c');
    await layer.waitFor();
    await checkInsideArtboard();
    const heading = await board.contentFrame().locator('h1').boundingBox();
    await page.mouse.click(heading.x + 15, heading.y + 15);
    await comment.fill('Review the route title');
    await comment.press('Enter');
    await comment.waitFor({ state: 'hidden' });

    const screen = await board.boundingBox();
    await page.mouse.move(screen.x + screen.width * 0.15, screen.y + screen.height * 0.47);
    await page.mouse.down();
    await page.mouse.move(screen.x + screen.width * 0.73, screen.y + screen.height * 0.62, { steps: 10 });
    await page.mouse.up();
    await comment.fill('Review this area');
    await comment.press('Enter');
    await session.saved();
    const [file] = await readdir(annotations);
    const original = await readFile(path.join(annotations, file), 'utf8');
    assert.match(original, /Review the route title/);
    assert.match(original, /Review this area/);
    await session.shot('device-comments');

    await toggleDevice.click();
    await show.uncheck();
    await toggleDevice.click();
    await layer.waitFor();
    await checkInsideArtboard();
    await session.shot('artboard-comments');
    assert.equal(await readFile(path.join(annotations, file), 'utf8'), original);
  },
};
