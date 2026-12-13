import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { ROOT } from '../src/paths.mjs';
import { englishMessages as fullEn } from '../packages/contracts/src/ui-messages.ts';
import { englishMessages as shellEn } from '../packages/contracts/src/ui-messages-shell.ts';
import { englishMessages as designEn } from '../packages/contracts/src/ui-messages-design.ts';
import { englishMessages as dsEn } from '../packages/contracts/src/ui-messages-design-system.ts';

const ALL_KNOWN_KEYS = new Set(Object.keys(fullEn));
const KEY_LITERAL_RE = /["']((?:canvas|inspector|design-system|feedback|errors|start)\.[A-Za-z0-9._-]+)["']/g;

function scanBundleKeys(files) {
  const referenced = new Set();
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    for (const match of text.matchAll(KEY_LITERAL_RE)) {
      const key = match[1];
      if (ALL_KNOWN_KEYS.has(key)) referenced.add(key);
    }
  }
  return referenced;
}

function listJsFiles(dirRel) {
  const dir = path.join(ROOT, dirRel);
  return fs.readdirSync(dir).filter(f => f.endsWith('.js')).map(f => path.join(dir, f));
}

test('各端构建产物引用的全部文案键均存在于对应分端字典中', () => {
  const surfaces = [
    { name: 'shell (dist/app.js)', files: [path.join(ROOT, 'dist/app.js')], dict: shellEn },
    { name: 'design-editor', files: listJsFiles('apps/design-editor/dist/assets'), dict: designEn },
    { name: 'design-system-editor', files: listJsFiles('apps/design-system-editor/dist/assets'), dict: dsEn },
  ];
  for (const { name, files, dict } of surfaces) {
    const referenced = scanBundleKeys(files);
    assert.ok(referenced.size > 0, `${name}: expected referenced message keys`);
    const missing = [...referenced].filter(k => !(k in dict)).sort();
    assert.deepEqual(missing, [], `${name} 缺少文案键：${missing.join(', ')}`);
  }
});
