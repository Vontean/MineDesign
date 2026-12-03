import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

function frameSize(iframe) {
  return iframe.evaluate(frame => {
    const style = frame.contentWindow.getComputedStyle(frame.contentDocument.documentElement);
    return [
      frame.contentWindow.innerWidth, frame.contentWindow.innerHeight,
      style.getPropertyValue('--mdn-safe-top').trim(), style.getPropertyValue('--mdn-safe-bottom').trim(),
    ];
  });
}

async function checkDownload(page, menu, label, kind, expectedWidth, expectedHeight, device = false) {
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 20_000 }),
    menu.getByText(label, { exact: true }).click(),
  ]);
  assert.equal(download.suggestedFilename().endsWith(`-device.${kind}`), device);
  const bytes = await readFile(await download.path());
  assert.ok(bytes.length > 1000);
  if (kind === 'png') {
    assert.equal(bytes.subarray(1, 4).toString(), 'PNG');
    assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [expectedWidth, expectedHeight]);
  } else {
    assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
    assert.match(bytes.toString('latin1'), new RegExp(`/MediaBox \\[0 0 ${expectedWidth} ${expectedHeight}\\]`));
  }
}

export default {
  fixture: 'presentation',
  async run(session) {
    const { page } = session;
    await session.open();
    const editor = () => session.editor();
    const option = name => editor().getByRole('radio', { name, exact: true });
    const shell = () => editor().getByTestId('mdn-device-shell');
    const panel = () => editor().getByTestId('mdn-presentation-panel');
    const activeName = () => editor().getByTestId('mdn-device-active-name');
    const on = () => editor().getByRole('switch', { name: 'Show device appearance' });
    const viewport = () => editor().getByTestId('mega-artboard-frame-Main.dc.html').locator('iframe');
    const preset = id => editor().getByTestId(`mdn-device-preset-${id}`);
    const settingsFile = path.join(session.workspace, session.fixture, 'canvas.json');
    const source = path.join(session.workspace, session.fixture, 'Main.dc.html');
    const original = await readFile(source, 'utf8');

    async function openPlayback() {
      await editor().getByTestId('mega-artboard-play-Main.dc.html').click();
      await editor().getByText('Play full screen', { exact: true }).click();
      await panel().waitFor();
    }

    assert.equal(await panel().count(), 0);
    await openPlayback();
    assert.equal(await shell().count(), 0);
    assert.equal(await activeName().count(), 0);
    await on().check();
    await shell().waitFor();
    assert.equal((await activeName().textContent()).trim(), 'iPhone 18 / 18 Pro');
    assert.deepEqual(await frameSize(viewport()), [402, 874, '59px', '34px']);
    await editor().getByRole('checkbox', { name: 'Show safe area guides' }).check();
    await shell().locator('[data-device-guides]').waitFor({ state: 'attached' });
    await option('Hidden').click();
    assert.equal(await shell().locator('[data-device-system-bar]').count(), 0);
    assert.deepEqual(await frameSize(viewport()), [402, 874, '59px', '34px']);
    await option('Dark').click();
    await session.shot('app-options');
    await viewport().contentFrame().getByRole('button', { name: 'Save route', exact: true }).click();

    await option('Landscape').click();
    assert.deepEqual(await frameSize(viewport()), [874, 402, '20px', '20px']);
    await viewport().contentFrame().getByRole('button', { name: 'Route saved', exact: true }).waitFor();
    await option('Portrait').click();
    await preset('duo-outer').click();
    await preset('duo-inner').click();
    assert.equal(await shell().getAttribute('data-preset'), 'duo-inner');
    assert.deepEqual(await frameSize(viewport()), [626, 890, '28px', '22px']);
    await preset('iphone-18-pro').click();

    const exportMenu = () => editor().getByTestId('mega-export');
    await exportMenu().click();
    const include = editor().getByRole('menuitemcheckbox', { name: 'Include device appearance' });
    assert.equal(await include.getAttribute('aria-checked'), 'false');
    await checkDownload(page, editor(), 'PNG 1×', 'png', 720, 580);
    await exportMenu().click();
    await checkDownload(page, editor(), 'PDF (.pdf)', 'pdf', 540, 435);
    await exportMenu().click();
    await include.click();
    assert.equal(await include.getAttribute('aria-checked'), 'true');
    await checkDownload(page, editor(), 'PNG 1×', 'png', 430, 902, true);
    await exportMenu().click();
    await checkDownload(page, editor(), 'PDF (.pdf)', 'pdf', 322.5, 676.5, true);
    assert.deepEqual(await frameSize(viewport()), [402, 874, '59px', '34px']);
    const dismiss = editor().getByRole('button', { name: 'Dismiss', exact: true });
    if (await dismiss.isVisible()) await dismiss.click();

    await preset('web-768').click();
    assert.equal((await frameSize(viewport()))[0], 768);
    assert.equal((await activeName().textContent()).trim(), 'Tablet 768');
    await session.shot('web-tablet');

    await option('This artboard').click();
    await preset('macbook-14').click();
    await option('Titanium silver').click();
    assert.equal(await shell().getAttribute('data-finish'), 'silver');
    assert.equal((await activeName().textContent()).trim(), 'MacBook Pro 14"');
    await session.shot('macbook');

    // 通过外壳顶栏侧栏按钮收起全屏侧栏，再检查 Fill 全宽铺满
    await page.locator('#panel').click();
    await panel().waitFor({ state: 'detached' });
    await option('Fill').click();
    const filled = await shell().boundingBox();
    assert.ok(filled.width >= 1439);
    assert.deepEqual(await frameSize(viewport()), [1512, 982, '0px', '0px']);
    await option('Fit').click();

    const initial = await shell().boundingBox();
    await page.setViewportSize({ width: 1440, height: 680 });
    await session.settle();
    const resized = await shell().boundingBox();
    assert.ok(resized.height < initial.height && resized.y >= 0 && resized.y + resized.height <= 680);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('#panel').click();
    await panel().waitFor();

    await session.saved();
    const index = JSON.parse(await readFile(settingsFile, 'utf8'));
    assert.equal(index.deviceChrome.preset, 'web-768');
    assert.deepEqual(index.boards['Main.dc.html'].deviceChrome, { ...index.deviceChrome, preset: 'macbook-14', finish: 'silver' });
    assert.equal(await readFile(source, 'utf8'), original);

    await editor().getByTestId('mega-collapse').click();
    await shell().waitFor({ state: 'detached' });
    await session.open();
    await openPlayback();
    assert.equal(await shell().getAttribute('data-preset'), 'macbook-14');
    await editor().getByRole('button', { name: 'Use work default' }).click();
    assert.equal(await shell().getAttribute('data-preset'), 'web-768');
    await preset('iphone-18-pro').click();
    assert.deepEqual(await frameSize(viewport()), [402, 874, '59px', '34px']);
    await on().uncheck();
    assert.equal(await shell().count(), 0);
    assert.equal(await activeName().count(), 0);
    assert.equal(await preset('iphone-18-pro').count(), 0);
    assert.deepEqual(await frameSize(viewport()), [720, 580, '0px', '0px']);
    await panel().waitFor();
  },
};
