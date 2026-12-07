// HTTP 与 MCP 共用的 annotations 线上协议：一个 action / tool 按参数区分三种具名操作。
// 带 restore 恢复，带 annotations 保存，都不带读取。同时带两者的请求无效：
// 传 null 交给 restoreAnnotation 报格式错误，保留先检查作品、再检查格式的顺序。
export function annotationsAction(service, id, { annotations, restore }) {
  if (restore !== undefined) return service.restoreAnnotation(id, annotations === undefined ? restore : null);
  if (annotations !== undefined) return service.saveAnnotations(id, annotations);
  return service.readAnnotations(id);
}
