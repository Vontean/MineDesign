# Runtime 模块职责

本文列出设计稿运行时中画布、画板容器与画板 iframe 内编辑器的模块职责。路径相对 `packages/design-runtime/src/`；同一格里省略目录的文件与前一个文件同目录。领域归属、分层与依赖方向见 [ARCHITECTURE.md](../ARCHITECTURE.md#编辑器-runtime-的领域地图)。

| 运行位置 | 模块 | 职责 |
| --- | --- | --- |
| 画布编辑器 | `canvas/page-operations.ts` | 分配新页面的 ID 和名称，生成更新后的清单与撤销步骤；记录删除页面前的对象快照，并在撤销时恢复页面。 |
| 画布编辑器 | `canvas/design-canvas/page-menu.ts`、`page-navigation.ts` | 管理页面菜单的焦点和 Escape 关闭入口。切页、跨页聚焦、旧选区清除和落点选择由导航模块协调。新页就绪后放置首张画板并按需调整镜头。 |
| 画布编辑器 | `canvas/design-canvas/pages.tsx` | 渲染页面菜单，处理创建、重命名和删除页面，确认删除范围并恢复菜单焦点。 |
| 画布编辑器 | `canvas/empty-notice.tsx` | 根据页面内容和编辑状态显示空画布提示及创建状态播报。 |
| 画布编辑器 | `canvas/design-canvas/viewport.tsx` | 管理镜头初始化、工具栏可用区域和输入中断，计算适应页面与居中缩放，并在首屏内容到达时定位。 |
| 画布编辑器 | `canvas/design-canvas/playback.ts` | 管理画布内播放和全屏播放，回到画布时恢复相机、选择与焦点。 |
| 画布编辑器 | `canvas/design-canvas/preview.tsx` | 处理全屏按键及预览 iframe 的消息，验证消息来源并切换画板。 |
| 画布编辑器 | `canvas/design-canvas/view-toolbar.tsx` | 汇总缩放、撤销状态、播放列表和显示开关，向宿主顶栏发布状态并处理操作。浏览器内工具栏复用同一组控制。 |
| 画布编辑器 | `canvas/interaction-layer/gestures.ts` | 记录画布手势的开始和结束，在拖动期间屏蔽画板 iframe 的输入，并管理窗口指针监听。 |
| 画布交互 | `canvas/interaction-layer/drag.tsx` | 拥有画板与画布对象的拖动更新：阈值判定、吸附、跨画板落点检测、Alt 复制与悬停键序号。 |
| 画布编辑器 | `canvas/design-canvas/drag-ghost.ts` | 按拖动开始时的选区生成跟随指针的预览，组装项目资源并忽略失效的异步结果。 |
| 画布编辑器 | `canvas/design-canvas/drag-hover.ts` | 管理拖动悬停目标、排队发布落点预览并打开目标画板。 |
| 画布编辑器 | `canvas/design-canvas/drag-session.ts`、`pending-pictures.ts` | 拥有画布拖动会话：跟随预览、悬停落点、跨画板投放、等待落点历史与取消清理；宿主手势状态由入口传入。待放置图片按当前页面过滤占位。 |
| 画布编辑器 | `canvas/design-canvas/manifest.ts` | 保持本地画布清单与远端文件同步，在远端变化时合并清单历史，保存前补齐并发写入的元数据。 |
| 画布编辑器 | `canvas/design-canvas/messages.ts`、`shared.ts` | 画布子模块共用的叶子模块：按界面语言安装的文案，以及空集合、截图并发闸门、选区比较与剪贴板读取。子模块与编辑会话只从这里取共享值，不反向导入画布入口（`tests/runtime-layers.test.mjs` 断言）。 |
| 画布编辑器 | `canvas/design-canvas/paste-boards.ts` | 写入粘贴的画板和说明，清理失败写入，安排位置并更新选区和历史。 |
| 画布编辑器 | `canvas/design-canvas/document-activity.ts`、`context-reporting.ts` | 处理编辑占用、文件变化与上传提示，发布当前作品上下文和视口尺寸。 |
| 画布编辑器 | `canvas/design-canvas/outline-keyboard.ts` | 协调图层列表的键盘导航、画布选区和画板 iframe。 |
| 画布交互 | `canvas/interaction-layer/canvas-events.tsx` | 按工具与输入状态分发空白画布指针事件。画板拖绘、形状放置与自由绘制各自管理手势生命周期。 |
| 画布交互 | `canvas/interaction-layer/image-crop.ts` | 管理画布图片裁剪的会话、坐标转换、提交与取消。 |
| 画布交互 | `canvas/element-move-sessions.ts` | 管理元素拖动会话、目标预览、提交、取消和监听清理。 |
| 画布 | `canvas/file-uploads.ts` | 写入上传的图片、视频和设计文件，处理版本冲突与提示去重。 |
| 宿主桥接 | `platform/frame-host-validation.ts` | 维护宿主操作、导出格式、目标与时限校验，供宿主桥和导出注册复用。 |
| 设计稿文档 | `platform/design-stash-offer.ts` | 管理崩溃暂存的恢复提示、远端变化复核、用户答复与丢弃。文档继续负责内容合并和轮询。 |
| 设计稿文档 | `platform/board-clash.ts` | 拥有同名画板冲突：识别本地与远端的同名或删除冲突，暂扣远端文件直至焦点离开，处理采用对方、保留我的与另存副本，以及被覆盖保存的放回提示。 |
| 实时文档 | `platform/live-document-effective.ts`、`live-document-save-state.ts`、`live-document-write-order.ts` | 本地视角文档（待写补丁叠加、缓存与字节数、补丁合并与重基）；保存状态推导、去重通知与延后刷新；写入的到期标记与下一条选择。连接、重连、远端合并与写入确认共用大量标志，留在 `live-document.ts`。 |
| 画布评论 | `comments/anchor-resolution.ts`、`thread-placement.ts`、`element-rects.ts`、`mode-shortcuts.ts` | 把评论锚点解析为画布坐标，计算线程落点、卡片目标、区域描边与定位目标；每秒重测元素与页面矩形；评论模式的进出快捷键与点击外部退出。 |
| 编辑 Worker | `worker/css-declarations.ts`、`preview-form.ts`、`preview-svg.ts` | 画板沙箱 Worker 中的纯计算：内联样式声明的解析、合并与序列化；流式预览语句的形态解析与字符串字面量；未闭合 SVG data URL 的补全。求值、文件 SDK 与消息协议入口留在 `worker/runtime.ts`。 |
| 画布交互 | `canvas/interaction-layer/preview-lifecycle.ts`、`linked-artboards.ts` | 按视口和编辑状态挑选挂载的预览，管理延迟刷新和清理，合并作品及组件更新。 |
| 画布交互 | `canvas/interaction-layer/title-hover.ts`、`title-press.ts` | 跟踪画板标题与预览之间的悬停，按指针、选区和修饰键决定选择、聚焦或拖动。 |
| 画布交互 | `canvas/interaction-layer/hover-curtain.ts` | 处理选中画板的悬停遮罩、坐标刷新、修饰键订阅和清理。 |
| 画布交互 | `canvas/interaction-layer/artboard-slot.ts` | 由画板与画布状态推导单个画板槽位的聚焦、选中、遮罩形态、标题、预览存活与通知内容，纯计算。 |
| 画布交互 | `canvas/interaction-layer/artboard-slot-view.tsx` | 消费槽位派生结果，渲染单画板标题、选中和聚焦界面、遮罩、预览容器、播放入口及通知。入口按原次序调用视图，保留以画板文件名为 key 的 DOM 根节点。 |
| 画布交互 | `canvas/interaction-layer/artboard-slot-events.ts` | 处理单个画板槽位的指针事件：悬停进出、标题双击重命名与提交、尺寸手柄拖动与吸附、封面遮罩的选择、拖动、复制与双击。 |
| 画布编辑器 | `canvas/design-canvas/playback-toolbar.tsx` | 渲染播放菜单、全屏标题、画板尺寸和导出控制。 |
| 画布编辑器 | `canvas/design-canvas/frameless-sizing.ts` | 接收无框画板的实测内容尺寸，集中管理空白状态、延迟调整、限频和布局写回。 |
| 画布编辑器 | `canvas/design-canvas/commands.ts`、`keyboard.tsx` | 转发画板内的编辑命令，按组合选区、剪贴板与历史状态路由。画布按键监听在键盘模块注册。 |
| 画布编辑器 | `canvas/design-canvas/artboard-focus.ts` | 等待离开编辑后切换画板，返回先前画板，清除随焦点失效的画布选区并取消跨页的旧焦点请求。 |
| 画布编辑器 | `canvas/design-canvas/frame-selection.ts` | 管理画布与画板 iframe 的选区同步、回执和聚焦后的选区恢复。 |
| 画布编辑器 | `canvas/design-canvas/selection.tsx` | 执行画布选区命令，协调切页和选择变化的播报，作品变化后移除已经不存在的画板及批注。 |
| 画布编辑器 | `canvas/design-canvas/artboard-settings.ts` | 组装单画板属性，协调背景的即时反馈、节流写回和读取回执，维护尺寸、打印、纸张、圆角、参考线与层叠顺序等清单变更和撤销记录。 |
| 画布编辑器 | `canvas/design-canvas/inspector-panel.tsx` | 管理属性面板开关、快捷键和焦点恢复，协调宿主评论与属性面板，以及画板设置和 Tweaks 的入口。 |
| 画布编辑器 | `canvas/design-canvas/selection-inspector.ts` | 汇总选区和作品的字体、颜色与样式，读取预览中的计算值，同步属性面板与当前元素会话。 |
| 编辑会话 | `editor/session/text-edit.tsx`、`link-edit.ts`、`property-edits.ts` | 提交文字、链接及单项或批量属性修改，按写入目标更新模型、历史与界面。 |
| 编辑会话 | `editor/session/selection-inspection.ts` | 读取选区的属性、字体和对比度，丢弃过期的异步结果。 |
| 编辑会话 | `editor/session/arrange.tsx`、`model-events.tsx` | 以具名接口处理编组、解组、实例分离、自动布局和翻转，以及 DOM 同步与模型替换后的选区恢复。 |
| 编辑会话 | `editor/session/move-gesture.ts`、`gestures.tsx`、`insert.tsx` | 元素移动的预览和提交独立维护；其他手势、素材和元素插入经具名接口连接会话状态与历史。 |
| 编辑会话 | `editor/model/load-entry.ts`、`editor/session/text-edit-outside-pointer.ts` | 加载模型、处理并发读取和历史恢复，在文字编辑时管理外部指针监听。 |
| 编辑会话 | `editor/session/selection-image-export.ts`、`inspector-focus.ts` | 管理选区图片导出的预览、请求和并发限制，并在检查器、图层与画布之间维护焦点。 |
| 编辑会话 | `editor/session/picker-messages.ts` | 校验画板 iframe 消息来源与只读状态，分发文字编辑、链接、右键菜单、粘贴、选区与移动缩放旋转等消息。会话以具名分组的惰性 getter 提供状态与动作。 |
| 编辑会话 | `editor/session/settlement.ts` | 结束打开的文字编辑，合并重复的收尾请求并保存，向宿主登记会话收尾与退出保护。 |
| 编辑会话 | `editor/session/keyboard.tsx`、`outline-actions.ts` | 分发画布按键与画板 iframe 转发的按键：工具、层级选择、微调、翻转、删除、Escape 分级与命令组合键，同步拖动修饰键。大纲树的悬停高亮、隐藏、重命名与移动。 |
| 编辑会话 | `editor/session/selection-state.ts`、`selection-retarget.ts` | 持有会话选区的引用、序号与画布外点击/按键的选区同步监听；模型替换后的选区重定向为纯函数。选区 ref 的写入经 `createSelectionWriters` 的具名动作（序号推进、清空、记录清除序号、请求 picker 同步、待定选区）完成；`pendingHighlightSequenceRef` 属画布高亮，仍由入口持有，经 `notePendingHighlight` 写入。 |
| 设计系统编辑器 | `editor/new-token-validation.ts`、`typography-preview.ts` | 校验新增 token 的名称和字段，计算字体长度及预览样式。 |
| 设计系统编辑器 | `files/carry-storage.ts`、`files/ui/google-font-stylesheets.ts` | 管理超出内联限制的编辑暂存、恢复和回收，并同步字体样式表。 |
| 设计系统编辑器 | `files/hot-carry-snapshot.ts` | 收集未保存的文件与索引变化，暂存超长内容并按条件交接保存队列。 |
| 设计系统编辑器 | `files/hot-carry-restore.ts` | 热重载后一次性恢复携带的未保存编辑，处理三方合并、冲突标记和丢失提示，远端落地后补发晚到的删除说明。 |
| 设计系统编辑器 | `files/file-clash.ts` | 拥有同名文件冲突：标记与提示、按 mine/theirs/ask 策略分流、token 文件三方合并、同时发布后找回本地改动，以及用他们的、用我的与另存副本的用户选择。 |
| 设计系统编辑器 | `files/document-undo.ts` | 拥有设计系统的撤销栈：创建、应用与修剪撤销命令，记录外部索引变化与发布中的索引基线，被他人改过的 token 文件撤销时三方合并。 |
| 设计系统编辑器 | `files/generated-ownership.ts`、`regeneration.ts`、`generated-readme.ts` | 生成文件的所有权探测与外来文件提示、重试计时；派生文件的再生成、防抖与限流重试；缺失 README 的生成、Consuming 尾部维护与发布冲突后的重试。文档保存回调通过它们暴露的钩子接入。 |
| 设计系统编辑器 | `files/ui/asset-intake-queue.ts` | 将连续导入的字体与素材合并为一次串行保存，保留已有的手动编辑，导入后跳转到对应章节并释放自动保存暂停。 |
| 设计系统编辑器 | `files/ui/token-dialog.ts`、`storage-reclaim.ts` | 管理新增颜色、尺度、字体样式与阴影 token 的对话框、默认值、命名与提交定位；释放存储时先保存再确认，删除孤立素材并清空撤销历史。 |
| 设计系统编辑器 | `files/ui/welcome-upload.ts` | 管理欢迎面板的上传：面板开合、导入记录与结果播报、移除文件和由导入文件创建设计系统。导入队列经它提供的记录与播报动作回报结果。 |
| 设计系统编辑器 | `files/ui/token-editing.ts` | 把界面上颜色、尺度、阴影、字体样式与组件说明的修改、重命名和删除适配为文档命令，处理整组删除确认与撤销播报。 |
| 画布编辑器 | `canvas/design-canvas/inspector-actions.ts` | 将属性改动和拖动手势转发给选中的画板，提供文字、链接、裁剪与素材替换入口。 |
| 画布编辑器 | `canvas/design-canvas/inspector-media.ts` | 处理属性面板的图片与视频替换，校验文件和目标并上传素材。 |
| 画布编辑器 | `canvas/design-canvas/annotation-commands.ts` | 创建、复制与删除画布注释和形状，处理页面归属、选择与撤销记录。 |
| 画布编辑器 | `canvas/design-canvas/manifest-history-session.ts`、`history.tsx` | 由 `ManifestHistoryStacks` 保管作品级撤销栈，核对画板的编辑深度，合并连续操作，并应用页面、画板和批注的清单变更。 |
| 画布编辑器 | `canvas/design-canvas/session-history.ts` | 协调属性面板和画板的撤销与重做，承接画板历史的推入、撤回、应用与挤出事务。保存离开画板时的编辑历史，跨页撤销时载入对应画板，合并过期历史提醒。 |
| 画布编辑器 | `canvas/design-canvas/save.ts` | 登记待保存会话，协调保存与自动重试，处理退出时的写回和下次打开作品的视图。 |
| 画布编辑器 | `canvas/design-canvas/external-paste.ts` 及同名前缀模块 | 外部剪贴板粘贴统一管理并发、退出取消和等待清理。分别处理说明与图片、画板信任确认、资源传输、文件和清单写入、历史及结果提示。 |
| 画布编辑器 | `canvas/design-canvas/place-navigation.ts` | 接收作品位置链接，切换页面、画板或播放视图，并向宿主报告当前位置。 |
| 画布编辑器 | `canvas/design-canvas/context-menus.ts` | 生成画布、画板和批注的右键操作，管理打开条件、菜单状态及图层入口。 |
| 画布编辑器 | `canvas/error-notices.tsx`、`error-reporting.tsx` | 汇总当前页面的画板问题，协调提示、恢复与错误上报。 |
| 画布编辑器 | `canvas/design-canvas/layer-index.ts` | 管理图层树缓存和展开状态，按当前页面、选区及文件变更安排刷新。 |
| 画布编辑器 | `canvas/design-canvas/find.tsx` | 管理搜索结果定位、搜索中的画板挂载，以及查找栏与画板的键盘事件路由。 |
| 画布编辑器 | `canvas/design-canvas/export-commands.ts` | 管理导出选板、等待画板就绪、图片与 PDF 命令，以及宿主交付结果。 |
| 画布编辑器 | `canvas/design-canvas/export-html.ts` | 刷新画板编辑，读取 HTML 与字体，组装导出结果，处理导出失败和交付反馈。 |
| 画板容器 | `canvas/artboard-preview-lifecycle.ts` | 管理 iframe 代次、编译调度和外部文件刷新。根据编辑占用和项目变化选择原地更新或重建预览。 |
| 画板容器 | `canvas/artboard-edit-session.ts` | 接入画板编辑模型与撤销会话，采用外部更新时迁移选区，报告写入冲突和失败。 |
| 画板容器 | `canvas/preview-compilation.ts` | 读取预览文件，按资源来源组装文档、复用编译缓存并返回依赖清单。 |
| 画板容器 | `canvas/preview-connection.ts`、`preview/generation-gate.ts`、`canvas/preview-recovery.ts` | 处理 iframe 加载握手、运行时探测和就绪通知。按预览代次接收结果，忽略已退役预览的探测回执。运行时或发布资源加载失败时，按原策略重建预览或报告错误。 |
| 画板容器 | `canvas/frame-messages.ts`、`frame-gesture-events.ts` | 集中校验 iframe 来源，处理选择序号、文字格式、画板内容尺寸，路由预览、裁切及手势事件。 |
| 画板容器 | `canvas/preview-boot-messages.ts`、`preview-hot-updates.ts` | 每代预览登记启动并同步待应用的编辑。接收实时组件更新，重写资源引用，合并新增依赖和延迟刷新样式。 |
| 画板容器 | `canvas/artboard-picker-move.ts`、`artboard-element-moves.ts` | 驱动预览拖放，校验起拖与落点。文档侧在编辑会话中执行移动、跨画板插入与源元素移除，并保留失败时的恢复和移动后的样式核对。 |
| 画板容器 | `canvas/artboard-history.ts`、`artboard-model-serialization.ts` | 将画布撤销与重做转发给画板编辑会话，写回组件属性、脚本或模板。序列化提交检查编辑来源是否过期，并区分结构变更与同结构变更。 |
| 画板容器 | `canvas/artboard-tweak-session.ts`、`artboard-content-readers.ts` | 同步组件属性、默认值和撤销信息，查询选区描述、字体、颜色与画板内容。 |
| 画板容器 | `canvas/artboard-style-commands.ts` | 排队写入样式，按手势合并撤销，维护字体引用、箭头外观以及裁切的延迟写回。 |
| 画板容器 | `canvas/spacing-edit.ts` | 可编辑的测距叠层：鼠标停在标注上时钉住标注，双击后单一来源原地输入、叠加来源按来源拆段编辑，无法编辑时显示原因。写回经 `artboard-style-commands.ts` 的 `setSpacingStyles`，只接受间距属性的像素值与排列方式重置，一次修改一步撤销。 |
| 画板容器 | `canvas/artboard-selection-commands.ts`、`artboard-selection-clipboard.ts` | 执行选区导航、删除、复制副本、微移、重排与翻转。跨画板复制时按原组件属性与实时预览值生成可移植的 HTML。 |
| 画板容器 | `canvas/artboard-picker-selection.ts` | 管理点选和框选的预览查询、模板与标签核对，并向 iframe 同步选区和文字操作。 |
| 画板容器 | `canvas/artboard-insertion.ts`、`artboard-media-commands.ts` | 解析 HTML 与测量后的插入落点，处理图片和视频替换及旧裁切样式清理。 |
| 画板容器 | `canvas/artboard-crop.ts`、`artboard-pointer-gestures.ts` | 管理裁切目标与临时样式。裁切边框和变形控制点共享指针占用，分别处理拖动预览、提交和取消。 |
| 画板 iframe | `scripts/editor-picker/` | 剪贴板与 SVG 文字各自管理焦点、计时或选区。布局插入、对齐参考线、缩放计算、画布滚动条、SVG 线条和自由绘制按职责组织。 |
| 画板 iframe | `scripts/editor-picker/element-query.ts` | 按组件作用域查询模板实例，解析嵌套组件与 SVG 命中，识别画板根节点和背景。 |
| 画板 iframe | `scripts/editor-picker/comment-anchors.ts` | 创建和找回批注锚点，使用元素路径、模板编号和文字指纹定位页面、元素与框选区域。 |
| 画板 iframe | `scripts/editor-picker/element-bounds.ts` | 计算可见内容、文字和选区边界，作为批注定位和选区命中的几何基础。 |
| 画板 iframe | `scripts/editor-picker/element-inspection.ts`、`text-ground.ts` | 读取计算样式、继承值、字体和盒模型。基于透明图层与遮挡判断生成文字对比度所需的颜色。 |
| 画板 iframe | `scripts/editor-picker/preview-document.ts` | 为实时 DOM 标记模板编号、序列化作品结构，并对照预期模板报告父子关系或顺序差异。 |
| 画板 iframe | `scripts/editor-picker/selection-hit.ts` | 根据指针命中和当前选区确定选择层级，识别文字目标并区分画板背景与外部元素。 |
| 画板 iframe | `scripts/editor-picker/keyboard.ts`、`keyboard-shortcuts.ts`、`text-edit-keys.ts` | 按优先级分派画板按键，处理手势取消、宿主快捷键和文字编辑。 |
| 画板 iframe | `scripts/editor-picker/text-edit-session.ts`、`text-edit-view.ts` | 管理普通文字、SVG 和导入组件的编辑会话，附加或释放 DOM 编辑器，报告状态与提交结果。 |
| 画板 iframe | `scripts/editor-picker/text-formatting.ts` | 执行富文本格式命令，保存链接选区并处理新增、修改、移除和取消。 |
| 画板 iframe | `scripts/editor-picker/edit-double-click.ts`、`text-hit.ts` | 判断双击是否应深入选区、编辑文字或裁剪，处理 SVG 命中和无法编辑时的提示。 |
| 画板 iframe | `scripts/editor-picker/text-edit-targets.ts`、`text-edit-copy.ts` | 解析属性与脚本文字的目标，在重绘或写回时保留原节点和滚动位置。 |
| 画板 iframe | `scripts/editor-picker/text-edit-dom.ts` | 读取文字命中的插入点和可见范围，管理编辑选区与临时无障碍属性。 |
| 画板 iframe | `scripts/editor-picker/directive-selection.ts` | 解析条件和循环指令对应的元素，判断重复项并在渲染状态变化时通知画布。 |
| 画板 iframe | `scripts/editor-picker/pointer-presence.ts` | 报告鼠标进入、离开和坐标，合并连续坐标更新。 |
| 画板 iframe | `scripts/editor-picker/selection-press.ts`、`selection-click.ts` | 根据命中、修饰键和当前选区协调按下与点击，处理框选、拖拽准备、增减选区和进入文本选区。 |
| 画板 iframe | `scripts/editor-picker/context-menu.ts` | 处理右键、键盘菜单和延后打开的菜单，确定菜单打开时的选区。 |
| 画板 iframe | `scripts/editor-picker/text-placement-input.ts` | 放置文字后拦截上一手势残留的鼠标事件，防止切入错误目标。 |
| 画板 iframe | `scripts/editor-picker/preview-clicks.ts` | 路由预览点击，保留原生控件行为，并在编辑与文字映射就绪后接续双击。 |
| 画板 iframe | `scripts/editor-picker/lifecycle.ts` | 协调编辑、预览和平移缩放及仅显示选区的模式切换，管理监听、观察器和清理顺序。 |
| 画板 iframe | `scripts/editor-picker/preview-pan-zoom.ts` | 保存预览视角，计算缩放落点、内容边界和适应宽度，通过滚动条改变视角。 |
| 画板 iframe | `scripts/editor-picker/viewport-wheel.ts`、`wheel-targets.ts` | 判断滚动由作品、画板或宿主处理，保留播放内容自身的滚动、动画和交互。 |
| 画板 iframe | `scripts/editor-picker/viewport-gestures.ts` | 管理触控平移、双指缩放、鼠标平移、原生滚动策略及监听器清理。 |
| 画板 iframe | `scripts/editor-picker/selection-queries.ts`、`selection-candidates.ts` | 为点选、框选和协作选区读取可选元素与边界。框选与画板内交互共用候选规则。 |
| 画板 iframe | `scripts/editor-picker/marquee-selection.ts` | 管理框选启动、命中、候选刷新、提交和取消，画板编辑入口接收选区更新。 |
| 画板 iframe | `scripts/editor-picker/selection-transform-chrome.ts` | 计算单元素与编组选区的变形控制框、旋转限制和可裁剪状态。 |
| 画板 iframe | `scripts/editor-picker/selection-chrome.ts` | 绘制用的选区边界、距离线、悬停和加载状态在这里汇总。只在上报数据变化时通知宿主。测距标注附带距离来源；指针在可编辑测距线附近或标注上时保持当前悬停，测距不会因途经的元素跳走。 |
| 画板 iframe | `scripts/editor-picker/spacing-dom.ts` | 为测距标注采集选中元素、参照元素和中间容器的盒子与计算样式（含作者写的 auto 外边距），交给 `geometry/spacing-source.ts` 解析来源。 |
| 画板 iframe | `scripts/editor-picker/style-preview.ts`、`editor-backdrop.ts` | 管理临时样式、重绘后的手势预览与作品背景。临时样式随编辑或取消恢复，作品背景随样式表更新。 |
| 画板 iframe | `scripts/editor-picker/element-transform.ts` | 管理单元素和编组的缩放、旋转、样式预览与提交。变形取消时撤销临时样式，选区的旋转历史由同一模块维护。 |
| 画板 iframe | `scripts/editor-picker/authored-layout.ts` | 读取作品的尺寸和定位规则，让缩放及拖拽保留原有布局约束。 |
| 画板 iframe | `scripts/editor-picker/absolute-drag-snapping.ts` | 计算绝对定位元素拖拽时的对齐位移与参考线，兼顾原生滚动视口。 |
| 画板 iframe | `scripts/editor-picker/element-transform-geometry.ts`、`viewport-scale.ts` | 读取布局尺寸、CSS 变换和缩放，计算控制点方向与变形位移。 |
| 画板 iframe | `scripts/editor-picker/freehand-editing.ts` | 识别可编辑的自由笔路径，管理控制点预览、还原与提交。 |
| 画板 iframe | `scripts/editor-picker/frameless-content-hull.ts` | 观察无框作品的内容尺寸，合并测量并报告有效边界或空状态。 |
| 画板 iframe | `scripts/editor-picker/editable-svg-line.ts` | 判断 SVG 直线能否编辑，读取线端、箭头和样式，并计算包含箭头的选区边界。 |
| 画板 iframe | `scripts/editor-picker/stroke-endpoint-gesture.ts`、`svg-line-preview.ts` | 管理线条两端的预览与提交。单条线和编组共用 SVG 快照，按宿主写回或取消的结果释放、恢复预览。 |
| 画板 iframe | `scripts/editor-picker/host-drag-session.ts`、`cross-board-drop.ts` | 协调跨画板拖拽的会话、占位块及有效落点。处理宿主提交、用户点击取消、超时和目标容器写回。 |
| 画板 iframe | `scripts/editor-picker/media-drop.ts` | 管理文件拖入、落点提示和待插入素材。预览切回编辑后，按当前元素映射提交待插入的文件。 |
| 画板 iframe | `scripts/editor-picker/media-drop-target.ts`、`deck-target.ts` | 根据布局解析素材落点。处理幻灯片、缩略图和隐藏幻灯片的坐标转换与重新定位。 |
| 画板 iframe | `scripts/editor-picker/drawing-placement.ts`、`drawing-gestures.ts` | 解析图形落点与父容器，绘制形状和自由笔预览，将有效手势坐标换算后提交。 |
| 画板 iframe | `scripts/editor-picker/inserted-text.ts` | 等新文字元素与模板映射就绪后进入编辑，回放等待期间的按键。 |
| 画板 iframe | `scripts/editor-picker/pending-insert-overlay.ts` | 管理提交后保留的绘制预览，等元素出现或超时后移除。 |
| 画板 iframe | `scripts/editor-picker/flow-drop-preview.ts` | 计算普通流、flex 和 grid 布局中的插入位置，绘制并清除插入提示。 |
| 画板 iframe | `scripts/editor-picker/drop-container.ts`、`drop-nesting.ts` | 根据指针位置、布局和 HTML 嵌套规则选择拖放容器，供画板内拖拽和跨画板落点共用。 |
| 画板 iframe | `scripts/editor-picker/host-drag-commands.ts` | 处理画布发来的跨画板拖拽命令，包括开始、交接、返回、取消与提交。 |
| 画板 iframe | `scripts/editor-picker/source-drag-preview.ts` | 找回重绘后的拖拽元素和编组，恢复样式、更新落点预览并管理元素标记。 |
| 画板 iframe | `scripts/editor-picker/drag-proxy.ts` | 捕获拖拽预览，在捕获成本过高时使用轮廓，并管理单选和多选预览的位置。 |
| 画板 iframe | `scripts/editor-picker/source-drag-start.ts` | 校验拖动对象能否起拖，记录原布局，收集编组成员并建立拖拽预览。 |
| 画板 iframe | `scripts/editor-picker/source-drag-motion.ts`、`source-drag-release.ts` | 根据指针更新源画板的拖拽预览，处理离开、暂挂、返回、结束与取消。 |

`scripts/editor-picker.ts` 是注入入口，构建时把其依赖打入同一份脚本，画布和画板通过 picker 接口调用它。画布组合页面导航、选择与聚焦，并调度导出格式。画板容器编排编辑会话，把 iframe 消息和实时预览更新交给各自模块。iframe 注入入口管理选区状态和工具切换；元素查询、命中后的选择规则、拖拽各阶段、变形及端点编辑由相应模块负责。
