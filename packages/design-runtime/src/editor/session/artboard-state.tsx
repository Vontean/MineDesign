/** Restored application module; prepare first, initialize in original order. */
import { initializeCdsIndex } from "@minedesign/cds/index";
import { load_react, load_react_jsx_runtime } from "../../dependencies";
import { toModuleNamespace } from "../../module-helpers";
import { artboardStorePath } from "../../platform/file-content";

const SessionArtboardStateConstant = 3e4;
/** 可写性检查：回调，或无法判断时记录的原因字符串。 */
type ArtboardWritableCheck = ((file: string) => boolean) | "cannot tell" | null | undefined;
var SessionArtboardStateAlias: string | null;
var writableCheck: ArtboardWritableCheck;
var reactSessionArtboardState: typeof import("react");
var jsxSessionArtboardState: typeof import("react/jsx-runtime");
const SessionArtboardStatePausedCurrentTimeDurationConfig = {
  paused: true,
  currentTime: 0,
  duration: 0,
  ready: false,
  seekable: false,
  failed: false,
};
const SessionArtboardStateEscape = (annotationId: string): string =>
  '[data-mega-annotation="' + CSS.escape(annotationId) + '"] video';
const SessionArtboardStateHandler = (
  attribute: string,
  attributeValue: unknown,
): string => "video[" + attribute + '="' + String(attributeValue) + '"]';
function setArtboardWritableCheck(check?: ((file: string) => boolean) | string | null): void {
  // 调用方只在无法判断时传入 "cannot tell" 文案；按哨兵值收窄（本地化差异见汇报）。
  writableCheck = check as ArtboardWritableCheck;
}
function isArtboardWritable(file: string): boolean {
  return writableCheck === "cannot tell"
    ? SessionArtboardStateAlias === file
    : writableCheck?.(file) === true;
}
function currentEditingArtboardPath(): string | null {
  return SessionArtboardStateAlias === null
    ? null
    : artboardStorePath(SessionArtboardStateAlias);
}
function currentEditingArtboard(): string | undefined {
  // 实际返回 null 或文件名；调用处先做非 null 判断后填入可选聚焦字段，这里按可选值表达。
  return SessionArtboardStateAlias as string | undefined;
}
function setCurrentEditingArtboard(file: string | null): string | null {
  if (file === SessionArtboardStateAlias) return null;
  let previousPath = currentEditingArtboardPath();
  SessionArtboardStateAlias = file;
  return previousPath;
}
export {
  currentEditingArtboard,
  currentEditingArtboardPath,
  isArtboardWritable,
  jsxSessionArtboardState,
  reactSessionArtboardState,
  SessionArtboardStateAlias,
  SessionArtboardStateConstant,
  SessionArtboardStateEscape,
  SessionArtboardStateHandler,
  SessionArtboardStatePausedCurrentTimeDurationConfig,
  setArtboardWritableCheck,
  setCurrentEditingArtboard,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react、load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行；并调用 initializeCdsIndex）
export function installEditorSessionArtboardState(): () => void {
  return () => {
    SessionArtboardStateAlias = null;
    writableCheck = null;
    reactSessionArtboardState = toModuleNamespace(
      load_react(),
      1,
    );
    initializeCdsIndex();
    jsxSessionArtboardState = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
  };
}
