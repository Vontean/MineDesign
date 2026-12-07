// 批注（评论）的状态与转换：外壳、后端与编辑器面板共用这一处规则。
// 状态：草稿、已发送、已解决。已解决的评论可以显式恢复为草稿。旧数据没有 status，视为草稿。
// 所有函数不修改入参、返回新数组；时间由调用方传入（ISO 字符串）。

export const ANNOTATION_STATES = Object.freeze(['draft', 'sent', 'resolved']);

/** 补上默认状态；未知状态也按草稿处理。 */
export function normalizeAnnotation(note) {
  return ANNOTATION_STATES.includes(note?.status) ? { ...note } : { ...note, status: 'draft' };
}

export function normalizeAnnotations(notes) {
  return Array.isArray(notes) ? notes.map(normalizeAnnotation) : [];
}

/** 引用列表的比较键：只看 URI 与顺序。 */
const refsKey = refs => (Array.isArray(refs) ? refs.map(ref => ref?.uri).join('\n') : '');

/**
 * 改一条草稿或已发送评论的文字（与 @ 引用），目标不变。空文字、内容未变、已解决或找不到时原样返回。
 * `refs` 省略时保留原引用；传入时替换（调用方已核对并去掉正文里不再出现的引用），空数组表示去掉全部引用。
 * 已发送的评论改过后回到草稿：去掉发送时间与来源版本，保存时按当前作品版本重新记录。
 */
export function editAnnotation(notes, id, text, refs) {
  const value = typeof text === 'string' ? text.trim() : '';
  return normalizeAnnotations(notes).map(note => {
    if (note.id !== id || !value || note.status === 'resolved') return note;
    const nextRefs = refs === undefined ? note.refs : refs;
    if (note.text === value && refsKey(note.refs) === refsKey(nextRefs)) return note;
    const { refs: _refs, ...base } = note;
    const changed = { ...base, text: value, ...(Array.isArray(nextRefs) && nextRefs.length ? { refs: nextRefs } : {}) };
    if (note.status === 'draft') return changed;
    const { sentAt: _sentAt, sourceVersion: _sourceVersion, ...rest } = changed;
    return { ...rest, status: 'draft' };
  });
}

/** 把一组草稿标为已发送；不是草稿或找不到的 id 忽略。 */
export function markAnnotationsSent(notes, ids, at) {
  const wanted = new Set(ids);
  return normalizeAnnotations(notes).map(note => wanted.has(note.id) && note.status === 'draft' ? { ...note, status: 'sent', sentAt: at } : note);
}

/** 把一组草稿或已发送评论标为已解决；已解决或找不到的 id 忽略。 */
export function markAnnotationsResolved(notes, ids, at) {
  const wanted = new Set(ids);
  return normalizeAnnotations(notes).map(note => wanted.has(note.id) && note.status !== 'resolved' ? { ...note, status: 'resolved', resolvedAt: at } : note);
}

/** 恢复指定的已解决评论，清除上一轮的时间，并记录这次核对的作品版本。 */
export function restoreAnnotation(notes, id, sourceVersion) {
  return normalizeAnnotations(notes).map(note => {
    if (note.id !== id || note.status !== 'resolved') return note;
    const { sentAt: _sentAt, resolvedAt: _resolvedAt, ...rest } = note;
    return { ...rest, status: 'draft', sourceVersion };
  });
}

/**
 * 外壳整组保存时与已存储内容合并：已解决是粘性的。
 * 存储里已解决的评论，传入的同 id 评论不能把它改回草稿或已发送；传入里没有的已解决评论保留（外壳可能还没读到）。
 * 存储里未解决、传入里没有的评论按删除处理。顺序按传入，保留下来的已解决评论排在后面。
 */
export function mergeSavedAnnotations(stored, incoming) {
  const resolved = new Map(normalizeAnnotations(stored).filter(note => note.status === 'resolved').map(note => [note.id, note]));
  const merged = normalizeAnnotations(incoming).map(note => resolved.get(note.id) ?? note);
  const kept = new Set(merged.map(note => note.id));
  return merged.concat([...resolved.values()].filter(note => !kept.has(note.id)));
}

/** 还没发送的评论：发送内容与过期判定只看它们。 */
export function draftAnnotations(notes) {
  return normalizeAnnotations(notes).filter(note => note.status === 'draft');
}

/** 列表与画布编号显示的评论：草稿与已发送，按原顺序。 */
export function visibleAnnotations(notes) {
  return normalizeAnnotations(notes).filter(note => note.status !== 'resolved');
}

/** 有草稿或补充说明时才能发送。 */
export function canSendFeedback(notes, message) {
  return draftAnnotations(notes).length > 0 || (typeof message === 'string' && message.trim() !== '');
}

const validRef = ref => typeof ref?.name === 'string' && ref.name && typeof ref?.uri === 'string' && ref.uri.startsWith('minedesign://');

/**
 * 一组评论引用到的对象，供 Agent 精确定位：`@名称`、种类、子分类、关键语义值（如色值、尺寸）与完整 URI。
 * 同一 URI 只列一次，按首次出现的顺序。
 */
export function feedbackReferences(notes) {
  const seen = new Set();
  const table = [];
  for (const note of notes) {
    for (const ref of Array.isArray(note?.refs) ? note.refs : []) {
      if (!validRef(ref) || seen.has(ref.uri)) continue;
      seen.add(ref.uri);
      table.push({ mention: `@${ref.name}`, kind: ref.kind, ...(ref.group ? { group: ref.group } : {}), ...(ref.detail ? { value: ref.detail } : {}), uri: ref.uri });
    }
  }
  return table;
}

/**
 * 发送给 Agent（以及复制）的一轮反馈：只含草稿。评论正文保持 `@名称`，每条只列它引用的名称；
 * 有引用时末尾附 `references` 映射表（见 `feedbackReferences`）。
 */
export function feedbackContent({ document, editor, annotations, message }) {
  const drafts = draftAnnotations(annotations);
  const references = feedbackReferences(drafts);
  const notes = drafts.map(({ refs, ...note }) => {
    const names = Array.isArray(refs) ? refs.filter(validRef).map(ref => `@${ref.name}`) : [];
    return names.length ? { ...note, references: names } : note;
  });
  return JSON.stringify({ kind: 'minedesign-feedback', document, editor, annotations: notes, message, ...(references.length ? { references } : {}) }, null, 2);
}
