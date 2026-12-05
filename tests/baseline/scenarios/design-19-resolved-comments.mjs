import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

export default {
  fixture: 'design',
  async run(session) {
    const { page } = session;
    await page.clock.setFixedTime(new Date('2026-11-17T08:00:00Z'));
    await session.open();
    const editor = session.editor();
    const panel = editor.getByTestId('mdn-feedback');
    await editor.getByTestId('mdn-right-panel').waitFor();
    await editor.getByTestId('mega-artboard-title-Main.dc.html').click();
    await editor.getByTestId('mdn-tab-comments').click();
    await editor.getByTestId('mdn-feedback-add').click();

    // 按画板里的真实元素取点：右侧面板默认展开后画布宽度变化，固定坐标会落到别的元素上
    const addAndResolve = async (file, selector, text) => {
      const { x, y, height } = await editor.getByTestId(`mega-artboard-frame-${file}`).locator('iframe').contentFrame().locator(selector).first().boundingBox();
      await page.mouse.click(x + 16, y + height / 2);
      await page.locator('#comment').waitFor();
      await page.keyboard.type(text);
      await page.keyboard.press('Enter');
      await panel.getByTestId('mdn-feedback-resolve').click();
      await session.saved();
    };
    await addAndResolve('Main.dc.html', 'h1', '标题再大一点');
    await addAndResolve('Main.dc.html', 'p:has-text("让想法成为可以讨论和修改的设计。")', '说明改成两行');
    await addAndResolve('Detail.dc.html', 'h1', '详情标题再醒目一点');

    const list = path.join(session.home, 'annotations');
    const stored = () => JSON.parse(fs.readFileSync(path.join(list, fs.readdirSync(list).find(file => file.endsWith('.json'))), 'utf8'));
    const oldVersion = stored()[0].sourceVersion;
    assert.ok(oldVersion);
    assert.ok(stored().every(note => note.status === 'resolved' && note.sourceVersion === oldVersion));

    // 换掉原说明元素，保留标题。编辑器加载变更后再验证还原。
    const source = path.join(session.workspace, session.fixture, 'Main.dc.html');
    fs.writeFileSync(source, fs.readFileSync(source, 'utf8').replace(
      /<p[^>]*>让想法成为可以讨论和修改的设计。<\/p>/,
      '<p style="margin:0 0 40px">新说明，供预览对照。</p>',
    ));
    await editor.frameLocator('[data-testid="mega-artboard-frame-Main.dc.html"] iframe')
      .getByText('新说明，供预览对照。').waitFor();

    const filter = panel.getByTestId('mdn-feedback-filter');
    const choose = async name => {
      await filter.click();
      await editor.getByRole('menuitemradio', { name, exact: true }).click();
    };
    assert.match(await filter.innerText(), /Open/);
    assert.equal(await panel.locator('li[data-status="resolved"]').count(), 0);
    await session.shot('default');

    await choose('Resolved');
    assert.equal(await panel.locator('li[data-status="resolved"]').count(), 3);
    await choose('Selected artboards');
    assert.equal(await panel.locator('time[datetime="2026-11-17T08:00:00.000Z"]').count(), 2);
    await session.shot('history');
    const resolvedRow = text => panel.locator('li[data-status="resolved"]').filter({ hasText: text });
    await resolvedRow('说明改成两行').getByRole('button', { name: 'Restore as draft' }).click();
    await panel.getByRole('status').getByText(/can[’']t be restored/i).waitFor();
    assert.ok(stored().every(note => note.status === 'resolved'));
    await session.shot('missing-target');

    await editor.getByTestId('dc-pages').click();
    await editor.locator('[data-dc-pages-list] button', { hasText: 'Page 2' }).click();
    await session.settle();
    await choose('Entire file');
    await choose('Resolved');
    await session.settle();
    await resolvedRow('标题再大一点').getByRole('button', { name: 'Restore as draft' }).click();
    const draft = panel.locator('li[data-status="draft"]');
    await draft.getByText('标题再大一点').waitFor();
    const restored = stored().find(note => note.text === '标题再大一点');
    assert.equal(restored.status, 'draft');
    assert.ok(restored.sourceVersion && restored.sourceVersion !== oldVersion);
    assert.equal(restored.resolvedAt, undefined);
    assert.match(await editor.getByTestId('dc-pages').innerText(), /Page 1/);
    await session.shot('restored');
    await draft.getByTestId('mdn-feedback-edit').click();
    await draft.getByTestId('mdn-feedback-edit-field').fill('标题再加粗');
    await page.keyboard.press('Enter');
    await session.saved();
    assert.equal(stored().find(note => note.status === 'draft').text, '标题再加粗');
    await session.shot('edited');
  },
};
