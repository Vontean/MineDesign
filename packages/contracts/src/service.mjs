// 两个传输适配器共享操作名称与结果封装；协议名称保持兼容。
export const OPERATIONS = Object.freeze({
  open: {http:'open',tool:'minedesign_open_document',field:'document'},
  annotations: {http:'annotations',tool:'minedesign_annotations',field:'annotations'},
  prepareFeedback: {http:'prepare-feedback',tool:'minedesign_prepare_feedback'},
  // Agent 报告已处理的评论；结果为 {resolved 本次解决条数, remaining 仍未解决的可见条数}
  resolveFeedback: {http:'resolve-feedback',tool:'minedesign_resolve_feedback'},
  // 评论 @ 面板：当前作品与关联设计系统里可引用的对象（mentions.ts 的 MentionCatalog）
  references: {http:'references',tool:'minedesign_references',field:'references'},
  http: {http:'http',tool:'minedesign_http'},
  events: {http:'events',tool:'minedesign_events'},
  shell: {http:'shell',tool:'minedesign_shell'},
  about: {http:'about',tool:'minedesign_about'},
  settings: {http:'settings',tool:'minedesign_settings'},
  update: {http:'update',tool:'minedesign_update'},
  // 空状态的「浏览」：本机弹出系统选择器；先启动再分段等待，结果为 {status:'pending',id} | {status:'cancelled'} | {status:'opened',document}
  pick: {http:'pick',tool:'minedesign_pick_document'},
});
