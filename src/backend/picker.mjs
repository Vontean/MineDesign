import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { serviceError } from '@minedesign/contracts/service-errors';
import { readCanvasInfo } from '@minedesign/design-files';
import { readDesignSystemInfo } from '@minedesign/design-system-files';
import { inside } from './workspace.mjs';
import { PROJECT_FILE } from './projects.mjs';

// macOS 原生选择器：JXA 直接驱动 NSOpenPanel。AppleScript 的 choose file 在新系统上会忽略初始目录与提示文字，因此不用。
// 面板设为浮动层级并激活自身，弹在宿主窗口之上；可选文件或文件夹。取消时返回空字符串。
const PANEL=`ObjC.import('AppKit');
function run(argv){
  const app=$.NSApplication.sharedApplication;
  app.setActivationPolicy($.NSApplicationActivationPolicyAccessory);
  app.activateIgnoringOtherApps(true);
  const panel=$.NSOpenPanel.openPanel;
  panel.canChooseFiles=true;panel.canChooseDirectories=true;panel.allowsMultipleSelection=false;
  panel.message=argv[1];panel.prompt=argv[2];
  panel.directoryURL=$.NSURL.fileURLWithPathIsDirectory(argv[0],true);
  panel.level=$.NSFloatingWindowLevel;
  return panel.runModal==$.NSModalResponseOK?panel.URL.path.js:'';
}`;
export const canChoose = process.platform === 'darwin';

function chooseOnMac({ directory, message, prompt }) {
  return new Promise((resolve, reject) => execFile(
    'osascript',
    ['-l', 'JavaScript', '-e', PANEL, directory, message, prompt],
    { timeout: 0 },
    (error, stdout) => {
      if (error) reject(serviceError('pick_failed', '无法打开系统文件选择器'));
      else resolve(stdout.trim() || null);
    },
  ));
}

// 选中的位置 → 作品：project.json 取项目的第一个成员；其他文件取所在文件夹；从这里向上找到工作区根为止，
// 有 canvas.json 的是设计稿，有设计系统索引的是设计系统。
export async function resolvePicked(workspace, picked) {
  const target = await inside(workspace, picked);
  const root = await fs.realpath(workspace);
  const stat = await fs.stat(target);
  if (stat.isFile() && path.basename(target) === PROJECT_FILE) {
    const manifest = await fs.readFile(target, 'utf8').then(JSON.parse, () => null);
    for (const f of Array.isArray(manifest?.files) ? manifest.files : []) {
      if (typeof f?.path !== 'string' || !['design', 'design-system'].includes(f.kind)) continue;
      const dir = await inside(workspace, path.resolve(path.dirname(target), f.path)).catch(() => null);
      if (dir && await (f.kind === 'design' ? readCanvasInfo(dir) : readDesignSystemInfo(dir))) {
        return { path: dir, kind: f.kind };
      }
    }
    throw serviceError('pick_not_document', '选中的项目里没有可打开的作品');
  }
  for (let dir = stat.isFile() ? path.dirname(target) : target; ; dir = path.dirname(dir)) {
    if (await readCanvasInfo(dir)) return { path: dir, kind: 'design' };
    if (await readDesignSystemInfo(dir)) return { path: dir, kind: 'design-system' };
    if (dir === root || path.dirname(dir) === dir) break;
  }
  throw serviceError('pick_not_document', '选中的位置不是 MineDesign 作品');
}

// 选择是一次可能很长的用户操作，而宿主对单次工具调用有超时：先启动返回 id，再分段等待结果（每段不超过 25 秒）。
// 同一时间只开一个面板；重复启动返回同一个 id。结果被取走或 2 分钟无人领取后丢弃。
export function createPicker({ workspace, open, choose = canChoose ? chooseOnMac : null }) {
  const picks = new Map();
  let active = null;

  function start({ message, prompt }) {
    if (!choose) throw serviceError('pick_unsupported', '当前系统不支持从这里浏览文件');
    if (active && picks.has(active)) return active;
    const id = randomUUID();
    const result = choose({ directory: workspace, message, prompt }).then(async picked => {
      if (!picked) return { status: 'cancelled' };
      const found = await resolvePicked(workspace, picked);
      return { status: 'opened', document: await open(found.path, found.kind) };
    });
    result
      .catch(() => {})
      .finally(() => {
        if (active === id) active = null;
        setTimeout(() => picks.delete(id), 120000).unref?.();
      });
    picks.set(id, result);
    active = id;
    return id;
  }

  async function pick({ id, waitMs = 20000, message = '', prompt = '' } = {}) {
    const key = id ?? start({ message: String(message).slice(0, 200), prompt: String(prompt).slice(0, 40) });
    const result = picks.get(key);
    if (!result) throw serviceError('pick_expired', '这次选择已结束，请重新浏览');
    const wait = Math.max(0, Math.min(Number(waitMs) || 0, 25000));
    let timer;
    const pending = new Promise(resolve => {
      timer = setTimeout(() => resolve({ status: 'pending', id: key }), wait);
    });
    try {
      const outcome = await Promise.race([result, pending]);
      if (outcome.status !== 'pending') picks.delete(key);
      return outcome;
    } catch (error) {
      picks.delete(key);
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }
  return { pick, canPick: !!choose };
}
