# Spec · 类型补全与控件缺陷修复

记录日期：2026-12-07。状态：已确认，待实施。接续 [代码终局规范化](codebase-endgame.md)（E0–E5 已随 #81 合入 dev）。对应 GitHub Issue：类型补全 #82（按批次拆成子 issue），控件缺陷 #83。本阶段期间不加新功能。

术语：Module、Interface、Seam、Adapter、Depth、Locality 按 codebase-design 的定义使用。

## Problem Statement

E0–E5 之后，结构已经到位，但设计稿 runtime 的类型保护仍然缺位：

- **`Dynamic` 41,767 处**（`any` 的别名）。几乎都在 `packages/design-runtime`，按目录：editor 约 1.5 万、canvas 约 8.4 千、platform 约 6.8 千、fast-edit 约 3.9 千、scripts 约 3.7 千、worker 约 1.3 千，其余约 2.6 千。设计系统 runtime 只剩 1 处。
- **只删标注是假下降**：已验证只删除局部变量与 catch 上的标注，数字能降到约 2.7 万，但值的来源仍是 `Dynamic`，类型错误从 104 升到 2,474。实质下降需要给函数参数与返回值写类型，涉及约 990 个文件、近 2 万处签名。
- **`installXxx` 257 个**：剩余的初始化函数都在求值时执行跨模块调用或读取其他模块的值，E5 按 257 锁定，约定随类型补全按领域清理。
- **三处控件缺陷（#83）**：补类型时发现，按"缺陷不混入重构"原则未修：
  1. 设计系统素材详情的两个按钮传了不存在的 `variant="outline"`，实际没有描边外观；
  2. Button / Menu / Tooltip 的类型允许快捷键传数组，但实现直接调用 `.trim()`，传数组会抛错；
  3. `MenuProps.style` 声明收到 `MenuPopupState`，同一函数也被传给 `Menu.Trigger`，以 `MenuTriggerState` 调用，读取 side / align / nested 会得到 undefined。

实际影响：在设计稿 runtime 里改名或改错字段，编译期不报错，只能靠浏览器基线兜底；修改仍需要阅读实现才能确认 interface。

## Solution

分成两条互不混合的交付：

| 交付 | 内容 | 分支 | 用户可见变化 |
| --- | --- | --- | --- |
| A · 缺陷修复 | #83 三处问题 | 从 `dev` 建 `fix/control-defects` | 有（第 1 项外观）；另开 PR 审阅 |
| B · 类型补全 | #82 全部批次 | 从 `dev` 建 `refactor/typing` | 无 |

A 先做（量小，B 补 cds 类型时就不必绕开这些缺陷）。B 的批次：

| 批次 | 范围 | 说明 |
| --- | --- | --- |
| T0 边界类型 | 作品文档模型、宿主消息、编辑器消息、共享契约 | 先写边界，下游局部变量随之推导；放在 `contracts` 或对应领域的类型文件中 |
| T1 platform | `platform/` | 文件内容、实时文档、宿主访问 |
| T2 editor | `editor/` | 量最大，按子目录再拆多个 PR 内批次（如 model / undo / session / components 等） |
| T3 canvas | `canvas/` | 三个入口与各领域子模块 |
| T4 其余领域 | worker、find、design-system、application、collaboration、根目录，以及 export / properties 的 install | |
| T5 fast-edit | `fast-edit/` | 功能开关关闭但仍可达 |
| T6 scripts | `scripts/`（画板页面内的选择脚本） | 运行在画板 iframe，与编辑器进程分离 |

每个批次在补类型的同时清理该领域的 `installXxx`。T5、T6 开始前先评估：如果补类型的成本明显高于收益，向用户提出"锁定并注明原因"的方案，确认后再决定做或锁定。

## User Stories

1. 作为维护者，我希望在设计稿 runtime 里改名或改错字段时编译期就报错，以便不靠基线兜底。
2. 作为维护者，我希望读函数签名就知道它接受和返回什么，以便不读实现。
3. 作为维护者，我希望作品文档、宿主消息、编辑器消息有一处权威类型，以便消息改动时所有收发方一起报错。
4. 作为维护者，我希望初始化时机直观可见，以便不再有隐式的 install 顺序依赖。
5. 作为设计师，我希望设计系统素材详情里的次级按钮有正确的描边外观。
6. 作为设计师，我希望类型补全期间编辑器的画面、交互、保存与导出完全不变。

## Implementation Decisions

**A · 缺陷修复**

- 第 1 项：按 DESIGN.md 的按钮规范，次级操作使用描边按钮，对应 cds 的 `secondary`（其 paint 层自带描边与投影）。把两处调用改为 `secondary`，不新增 `outline` 变体（只有一个调用场景，不为它新增 seam）。改后截图给用户确认外观。
- 第 2 项：在 `splitShortcutChords` 一处同时支持字符串与数组，类型与实现一致；补模块测试覆盖两种输入。
- 第 3 项：点击菜单的自定义、默认及纯图标触发器使用 Base UI 的 Trigger style 类型，验证回调收到 open / disabled。Popup style 按弹层状态声明，包含 side / align。
- 受影响的基线场景允许更新，并在提交说明和 PR 中逐项说明原因；其余场景零差异。

**B · 类型补全规则**

- 只补类型，不改行为。禁止用 `any`、`as unknown as`、`@ts-ignore`、`@ts-expect-error` 或放宽 tsconfig 绕过；类型断言只用于确有运行时保证的位置，并在旁边注明保证来源。
- 先写 interface（函数参数、返回值、模块导出），局部变量交给推导；不为了降数字删除标注。
- 类型描述现有数据形态，不改变数据本身。发现与类型不符的真实缺陷时，登记新 issue，不在本分支修复。
- `installXxx` 清理沿用 E5 审计规则：顶层常量的初始化不得在求值时读取其他模块的值（TDZ）；延迟初始化不得改成启动时立即执行；改回 install 赋值的 `var` 不能只声明不赋值。逐个确认执行时机，不能安全提升的保留并注明原因。

**质量门槛**

- `tests/quality-metrics.test.mjs` 保持"必须等于"。每批 `Dynamic`、`installXxx` 下降时在同一提交下调记录值；tsc 错误 0、显式 any 57、长文件 108 不变。
- 每批合并条件：构建成功；`npm test` 与 `npx vitest run packages` 通过；浏览器基线全部场景零差异。

**完成标准**

- design-runtime 内 `Dynamic` 为 0；确需保留的位置经用户确认，在模块内注明原因，并在本 spec 的"例外"中列出。
- `installXxx` 为 0，或剩余项经用户确认按原因锁定。
- #83 三项修复合入 dev。

## Testing Decisions

- 类型补全的主要证据是 tsc 零错误加基线零差异；不为补类型新增复述实现的测试。
- 缺陷修复在 cds 模块测试中覆盖修复后的行为。
- 自动化、浏览器基线、用户外观确认分别报告。

## Out of Scope

- 任何新功能、交互或视觉变化（A 的第 1 项除外）。
- 为降低长文件数而拆分文件。
- `generated/` 生成物。
- 合入 `main` 或发布生产版。

## 例外

### 保留的 `installXxx`

用户确认（T1 期间）：属于下列四类的 install 保留并锁定，每个函数上方用一行注释写明类别与原因；不属于这四类的保留项另行确认。

1. **懒加载**：经 `load_react*` 取得 React/ReactDOM 命名空间，或由 `initializeOnce` 包装的延迟初始化。必须在启动注入 React 之后、或首次使用时执行。
2. **跨模块读取**：赋值需要读取其他模块的常量。提升到顶层会在模块求值时读取对方模块，循环导入下有 TDZ 风险。
3. **跨模块调用或副作用**：赋值需要调用其他模块的函数，或启动时安装监听、拦截等副作用。
4. **宿主 API**：创建 `TextEncoder`、`TextDecoder` 等非 JS 内置对象。部分求值环境（如 `tests/preview-origin.test.mjs` 的 vm）没有这些 API。

| 批次 | 类别 | install |
| --- | --- | --- |
| T1 platform | 1 懒加载 | `installFrameHostValidation`、`installPlatformCdsIsland`、`installPlatformClaudeActivity`、`installPlatformDesignSource`、`installPlatformFrameHostBridge`、`installPlatformReactRuntime`、`installPlatformTheme` |
| T1 platform | 2 跨模块读取 | `installPlatformDatabaseCodec`、`installPlatformDesignDocumentAdapter`、`installPlatformExternalFiles`、`installPlatformFilesDesignDocument` |
| T1 platform | 3 跨模块调用或副作用 | `installPlatformPublish`、`installPlatformDesignFilesPort`、`installPlatformHealthAndAnalytics`、`installPlatformHotReload`、`installPlatformMigrationInput` |
| T1 platform | 4 宿主 API | `installPlatformSha256`、`installPlatformFileContent`、`installPlatformRateLimiter`（创建时读取 `performance.now()`） |
| T2 editor | 1 懒加载 | `installEditorAccessibilityAnnouncer`、`installEditorAttributeValidation`、`installEditorChromeFocus`、`installEditorChromeInspectorSheet`、`installEditorChromeOverlayState`、`installEditorChromePanelClose`、`installEditorChromePanelShell`、`installEditorChromePendingToasts`、`installEditorChromePopover`、`installEditorChromeResizeGrip`、`installEditorChromeRoot`、`installEditorChromeSaveStatus`、`installEditorChromeScrollbar`、`installEditorChromeTheme`、`installEditorChromeToast`、`installEditorClipboardNative`、`installEditorClipboardTrustDialog`、`installEditorClipboardWorkingFiles`、`installEditorCodeDesignColorTokens`、`installEditorCodeInspectorCodePanel`、`installEditorCodeScriptLiterals`、`installEditorColorContrastCopy`、`installEditorColorContrastUi`、`installEditorColorPickerPrimitives`、`installEditorHooksAlternateCursor`、`installEditorHooksElementAndDismissal`、`installEditorHooksLatestCallback`、`installEditorInspectorAnnotation`、`installEditorInspectorArtboardGuides`、`installEditorInspectorArtboardRadius`、`installEditorInspectorClassTargets`、`installEditorInspectorContextPart2`、`installEditorInspectorContext`、`installEditorInspectorEditor`、`installEditorInspectorLinkPopover`、`installEditorKeyboardEditActions`、`installEditorMediaPlaybackControls`、`installEditorNotesBlocks`、`installEditorNotesInlineMarkdown`、`installEditorNotesLinkEditing`、`installEditorOutlineAnnotations`、`installEditorOutlineGlyphs`、`installEditorSessionArtboardState`、`installEditorSessionElementState`、`installEditorSessionStripPointerState`、`installEditorSessionStripPopover`、`installEditorSessionStripPopups`、`installEditorSessionStripReveal`、`installEditorSessionStripText`、`installEditorSessionTouchAndHistory`、`installEditorToolbarLayout`、`installEditorToolbarPrimitives`、`installEditorTypographyCensusStore`、`installEditorTypographySpacing`、`installEditorVectorPathEditor`、`installEditorVectorToolState` |
| T2 editor | 2 跨模块读取 | `installEditorStyleSchemaValidation`、`installEditorClipboardTemplateFlattening`、`installEditorCodePropertyCode`、`installEditorInsertElementKinds`、`installEditorInspectorPopoverPosition`、`installEditorInspectorStyleMetadata`、`installEditorPrimaryModifier`、`installEditorPropertiesAlignmentRow`、`installEditorPropertiesCssEffects`、`installEditorPropertiesEffectPopup`、`installEditorPropertiesPrimitives`、`installEditorPropertiesShadowEffects`、`installEditorPropertiesTokenColorPicker`、`installEditorStyleSchemaShadow`、`installEditorTextTypingTarget`、`installEditorTypographyFontVariants` |
| T2 editor | 3 跨模块调用或副作用 | `installEditorAccessibilityAnnouncements`、`installEditorChromeToolSelector`、`installEditorHtmlAuthoring`、`installEditorInspectorPropertySchema`、`installEditorLinksNavigation`、`installEditorMediaVideoPlayback`、`installEditorModelFileEchoes`、`installEditorOutlineDcOutline`、`installEditorPropertiesAppearanceSection`、`installEditorPropertiesStyleBag`、`installEditorSessionStripSessionStrip`、`installEditorStyleSchemaColorAndFont`、`installEditorStyleSchemaGradient`、`installEditorStyleSchemaStructuredValues`、`installEditorStyleSchemaValues`、`installEditorTools` |
| T2 editor | 4 宿主 API | `installEditorClipboardArtboards`、`installEditorInspectorColorPick`、`installEditorKeyboardFind` |
| T4 | 1 懒加载 | `installApplicationBootstrap`、`installApplicationDesignBootstrap`、`installApplicationDesignCover`、`installCollaborationPeerBadge`、`installCollaborationPeerCursors`、`installCollaborationPeerSelections`、`installCollaborationSelectionPaths`、`installDesignSystemStore`、`installFindBar`、`installFindController` |
| T4 | 2 跨模块读取 | `installDesignSystemPublishedFiles`、`installExportHtmlProducer`、`installExportStaticArtboard`、`installPropertiesQuickPanels` |
| T4 | 3 跨模块调用或副作用 | `installApplicationMain`、`installExportArtboardMenu`、`installExportDeliveryUi`、`installExportPdfTextEncoding`、`installExportPicker`、`installPropertiesAnnotationQuickActions` |
| T4 | 4 宿主 API | `installDesignSystemTypeDeclarations` |
| T3 canvas | 1 懒加载 | `installAssetsImagePlacement`、`installCanvasAnnotationShapeStyle`、`installCanvasClaudeHandoff`、`installCanvasCreationProgress`、`installCanvasCreationPrompt`、`installCanvasDialogs`、`installCanvasEmptyNotice`、`installCanvasErrorNotices`、`installCanvasErrorReporting`、`installCanvasInteractionGeometry`、`installCanvasKeyRouting`、`installCanvasKeyboardFocus`、`installCanvasKeyboardNavigation`、`installCanvasLayoutGuides`、`installCanvasMeasurements`、`installCanvasNote`、`installCanvasPanZoom`、`installCanvasPendingArtboards`、`installCanvasPhoneVisibility`、`installCanvasSelectionChrome`、`installCanvasShape`、`installCanvasSpacePan`、`installCanvasWorkingLabelAnimation`、`installCanvasWorkingState`、`installCanvasZoom` |
| T3 canvas | 2 跨模块读取 | `installCanvasShared` |
| T3 canvas | 3 跨模块调用或副作用 | `installCanvasDesignCanvas`、`installCanvasInteractionLayer`、`installCanvasViewportStore` |
| T3 canvas | 4 宿主 API | `installCanvasArtboardFrame`、`installCanvasChrome` |
| T5 fast-edit | 整体锁定（用户确认） | `installFastEditArtboardOperations`、`installFastEditComposer`、`installFastEditController`、`installFastEditDebugPanel`、`installFastEditDebugStore`、`installFastEditDraftPreviews`、`installFastEditElementTargets`、`installFastEditOutcomeMetrics`、`installFastEditPageStyle`、`installFastEditPromptContext`、`installFastEditRequest`、`installFastEditSandboxAdapter`、`installFastEditSandbox`、`installFastEditSession`、`installFastEditStatementParser`、`installFastEditStaticPreview`、`installFastEditSystemPrompts`、`installFastEditTemplateValidation` |

### 保留的 `Dynamic`

用户确认（T3 收尾时）：

- **fast-edit 整体锁定**：`fast-edit/` 功能开关关闭，补类型成本高于收益，整个目录保留 `Dynamic` 与 install，不做 T5。每个含 `Dynamic` 的文件开头、每个 install 上方都有一行注释说明。`scripts/` 中的 fast-edit 探针脚本属于 T6，照常补类型。
- **缺陷导致的位置**：调用方传入的值与真实类型冲突，不改代码就写不出类型。保留 `Dynamic`，在代码旁注明，缺陷修复后再补类型。

| 位置 | 原因（缺陷见 #95） |
| --- | --- |
| `editor/keyboard/edit-actions.tsx` 的 `label` | `context-menus.ts` 用 `label + objectCount > 1` 把标签与数字拼接后比较 |
| `editor/picker/bridge.ts` 的 `moveId`（2 处） | `artboard-picker-move.ts` 传入 `SessionSelection` 对象 |
| `editor/notes/formatting.ts` 的 `messages` | 调用方传入字符串，默认值是提示对象 |
| `editor/session-strip/popups.tsx` 的 `SessionActionsPopover` | `face` 收到 React 元素，却被当作 `CustomIconData` 交给 CDS `Icon` |

- **TypeScript 收窄限制**：`canvas/navigation.ts` 中 `resolveCanvasPlaceAction` 的返回值。调用方在函数声明 `applyPlaceAction` 里使用结果，TypeScript 不在函数声明中保留收窄；改成箭头函数会改变编译产物，所以保留动态类型。
- **类型定义本身**：`runtime-types.ts` 的 `Dynamic = any` 仍供 fast-edit 和上面这些例外使用，所以保留。`worker/types.ts` 中无人引用的同名别名已删除，显式 any 由 57 降到 56。
