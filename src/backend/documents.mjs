import { serviceError } from '@minedesign/contracts/service-errors';
import {
  normalizeAnnotations,
  draftAnnotations,
  visibleAnnotations,
  markAnnotationsResolved,
  mergeSavedAnnotations,
  restoreAnnotation as reopenResolvedAnnotation,
} from '@minedesign/contracts/annotations';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { inside } from './workspace.mjs';
import { projectOf } from './projects.mjs';
import { referenceCatalog } from './references.mjs';
import { readCanvasInfo, checkCanvas, designAssetType, DESIGN_ASSET_MAX_BYTES } from '@minedesign/design-files';
import {
  readDesignSystemInfo,
  checkDesignSystem,
  designSystemAssetType,
  isImportableAssetGroup,
  importedAssetEntry,
  DESIGN_SYSTEM_ASSET_MAX_BYTES,
} from '@minedesign/design-system-files';

const KINDS = ['design', 'design-system'];
const MAX_VISIBLE_ANNOTATIONS = 100;
const MAX_ANNOTATIONS_JSON_LENGTH = 200000;
const MAX_ANNOTATION_ID_LENGTH = 100;

const readInfo = (dir, kind) => (kind === 'design' ? readCanvasInfo(dir) : readDesignSystemInfo(dir));

export function createDocumentService({ workspace, editors, origin, annotationRoot }) {
  const opened = new Map();

  const currentVersion = async doc => (await editors.storeOf(doc.path, doc.kind).listing()).ver;

  function openedDocument(id) {
    const doc = opened.get(id);
    if (!doc) throw serviceError('unknown_document', '未知作品');
    return doc;
  }

  async function open(given, kind = 'design') {
    if (!KINDS.includes(kind)) throw serviceError('unknown_editor', '未知编辑器类型');
    const dir = await inside(workspace, given);
    const info = await readInfo(dir, kind);
    if (!info) throw serviceError('invalid_document', '目录缺少有效的设计稿或设计系统索引');
    const grant = await editors.open(dir, kind);
    const version = (await editors.storeOf(dir, kind).listing()).ver;
    const record = {
      id: createHash('sha256').update(`${kind}:${dir}`).digest('hex').slice(0, 20),
      path: dir,
      title: info.title || path.basename(dir),
      kind,
      version,
      editorPath: `/${kind}/${grant}/`,
      editorUrl: `${origin()}/${kind}/${grant}/`,
      project: await projectOf(workspace, dir, kind),
    };
    opened.set(record.id, record);
    return record;
  }

  async function check(given, kind = 'design') {
    const dir = await inside(workspace, given);
    const result = await (kind === 'design' ? checkCanvas(dir) : checkDesignSystem(dir));
    return { ...result, problems: result.issues.length, notChecked: '结构校验不证明渲染、视觉或交互正确' };
  }

  // 素材的类型、大小上限与索引位置由两种作品的格式模块决定；这里只编排读取、校验与上传。
  async function importAsset(given, source, kind = 'design', group) {
    const doc = await open(given, kind);
    const file = await inside(workspace, source);
    const stat = await fs.stat(file);
    const system = kind === 'design-system';
    if (system && group !== undefined && !isImportableAssetGroup(group)) throw serviceError('asset_invalid_group', '无效的素材组名');
    const type = (system ? designSystemAssetType : designAssetType)(file, stat.size);
    if (!type || !stat.isFile()) throw serviceError('asset_not_supported', '不支持的素材或素材超过大小限制');
    const bytes = await fs.readFile(file);
    // 文件可能在 stat 之后变大
    if (bytes.length > (system ? DESIGN_SYSTEM_ASSET_MAX_BYTES : DESIGN_ASSET_MAX_BYTES)) throw serviceError('asset_too_large', '素材超过大小限制');
    const uploaded = await editors.storeOf(doc.path, kind).putBlob(bytes, type);
    if (!system) return { ...uploaded, src: uploaded.url, bytes: uploaded.sizeBytes, contentType: type };
    return { ...uploaded, src: uploaded.url, ...importedAssetEntry(file, type, uploaded, group) };
  }

  // 批注按作品 id 存为一个 JSON 文件；同一作品的写入串行，读到的总是上一次写入完成后的内容。
  const annotationFile = docId => path.join(annotationRoot, `${docId}.json`);
  const annotationWrites = new Map();

  async function changeAnnotations(id, change) {
    const update = (annotationWrites.get(id) ?? Promise.resolve()).catch(() => {}).then(change);
    annotationWrites.set(id, update);
    try {
      return await update;
    } finally {
      if (annotationWrites.get(id) === update) annotationWrites.delete(id);
    }
  }

  async function readStoredAnnotations(docId) {
    const text = await fs.readFile(annotationFile(docId), 'utf8').catch(error => {
      if (error.code === 'ENOENT') return '[]';
      throw error;
    });
    return normalizeAnnotations(JSON.parse(text));
  }

  async function writeStoredAnnotations(docId, notes) {
    await fs.mkdir(annotationRoot, { recursive: true });
    const file = annotationFile(docId);
    const temp = `${file}.${randomBytes(6).toString('hex')}.tmp`;
    await fs.writeFile(temp, JSON.stringify(notes));
    await fs.rename(temp, file);
  }

  /** 读取作品的全部批注（含已解决）。 */
  async function readAnnotations(docId) {
    openedDocument(docId);
    return readStoredAnnotations(docId);
  }

  /** 保存外壳传来的整组批注，返回合并后的结果；缺少来源版本的批注记为当前作品版本。 */
  async function saveAnnotations(docId, notes) {
    const doc = openedDocument(docId);
    return changeAnnotations(docId, async () => {
      // 条数上限只算未解决的评论：外壳会连同已解决的一起传回
      if (!Array.isArray(notes) || visibleAnnotations(notes).length > MAX_VISIBLE_ANNOTATIONS || JSON.stringify(notes).length > MAX_ANNOTATIONS_JSON_LENGTH) {
        throw serviceError('invalid_annotations', '批注格式或大小错误');
      }
      const sourceVersion = await currentVersion(doc);
      // 已解决是粘性的：外壳的旧副本不能把它改回去，也不能因为没传而丢掉
      const merged = mergeSavedAnnotations(await readStoredAnnotations(docId), notes)
        .map(note => ({ ...note, sourceVersion: note.sourceVersion || sourceVersion }));
      await writeStoredAnnotations(docId, merged);
      return merged;
    });
  }

  /**
   * 把一条已解决的评论恢复为草稿。target 为 {id, version, resolvedAt?}：
   * 该评论已不是 target 描述的那次解决时原样返回全部批注；作品版本不等于 version 时报 feedback_stale。
   */
  async function restoreAnnotation(docId, target) {
    const doc = openedDocument(docId);
    const valid = target
      && typeof target.id === 'string' && target.id && target.id.length <= MAX_ANNOTATION_ID_LENGTH
      && typeof target.version === 'string'
      && (target.resolvedAt === undefined || typeof target.resolvedAt === 'string');
    if (!valid) throw serviceError('invalid_annotations', '批注格式错误');
    return changeAnnotations(docId, async () => {
      const notes = await readStoredAnnotations(docId);
      const note = notes.find(n => n.id === target.id);
      if (note?.status !== 'resolved' || note.resolvedAt !== target.resolvedAt) return notes;
      const version = await currentVersion(doc);
      if (version !== target.version) throw serviceError('feedback_stale', '作品版本已变化');
      const next = reopenResolvedAnnotation(notes, target.id, version);
      if (visibleAnnotations(next).length > MAX_VISIBLE_ANNOTATIONS) throw serviceError('invalid_annotations', '批注条数过多');
      await writeStoredAnnotations(docId, next);
      return next;
    });
  }

  // 把指定评论标为已解决，时间取当前时间；未知 id 与已解决的忽略
  async function resolveAnnotations(docId, ids) {
    openedDocument(docId);
    return changeAnnotations(docId, async () => {
      const notes = markAnnotationsResolved(await readStoredAnnotations(docId), ids, new Date().toISOString());
      await writeStoredAnnotations(docId, notes);
      return notes;
    });
  }

  // Agent 报告已处理的评论：按打开作品的同一流程取得记录，再标为已解决
  async function resolveFeedback(given, kind = 'design', ids) {
    const validIds = Array.isArray(ids) && ids.length && ids.length <= MAX_VISIBLE_ANNOTATIONS
      && ids.every(id => typeof id === 'string' && id && id.length <= MAX_ANNOTATION_ID_LENGTH);
    if (!validIds) throw serviceError('invalid_feedback_ids', '评论 id 必须是 1 到 100 个非空字符串');
    const doc = await open(given, kind);
    const before = new Set(visibleAnnotations(await readStoredAnnotations(doc.id)).map(note => note.id));
    const notes = await resolveAnnotations(doc.id, ids);
    return {
      resolved: notes.filter(note => before.has(note.id) && note.status === 'resolved').length,
      remaining: visibleAnnotations(notes).length,
    };
  }

  async function prepareFeedback(docId) {
    const doc = openedDocument(docId);
    const version = await currentVersion(doc);
    // 已发送的评论不再随反馈发送，作品变化后也不算过期
    const notes = draftAnnotations(await readAnnotations(docId));
    return { version, annotations: notes, stale: notes.some(note => !note.sourceVersion || note.sourceVersion !== version) };
  }

  // 评论 @ 面板的可引用对象；按打开时记录的项目归属找关联设计系统
  async function references(docId) {
    return referenceCatalog(openedDocument(docId));
  }

  // 不打开、只描述一个作品（标题与项目），供最近列表使用；不在工作区内或已不是有效作品时返回 null
  async function describe(given, kind) {
    if (!KINDS.includes(kind)) return null;
    const dir = await inside(workspace, given).catch(() => null);
    const info = dir && await readInfo(dir, kind).catch(() => null);
    if (!info) return null;
    return { path: dir, kind, title: info.title || path.basename(dir), project: await projectOf(workspace, dir, kind) };
  }

  return {
    open,
    describe,
    check,
    importAsset,
    readAnnotations,
    saveAnnotations,
    restoreAnnotation,
    resolveAnnotations,
    resolveFeedback,
    prepareFeedback,
    references,
    documents: () => [...opened.values()],
  };
}
