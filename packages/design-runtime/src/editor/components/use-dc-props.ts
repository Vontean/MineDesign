/** 画板组件属性（Tweaks）的读取、草稿、写回与动效编辑。 */
import { adoptComponentPropDefaults, cacheUnsavedComponentProp, clearUnsavedComponentProps } from "./prop-cache";
import { emptyDcPropsState, equalPropValues, isEditablePropMetadata, normalizePropString, normalizePropValues, omitUnchangedProps, parsePropsMetadata } from "./prop-validation";
import { applyComponentPropDefaults, type PropMetadataMap } from "./props";
import { getDcPropsJson, setDcPropsJson } from "../html/dc-props";
import { markLocalFileChange } from "../model/file-echoes";
import { applyMotionEdit, type MotionEdit } from "@minedesign/contracts/motion";
import { projectFilesystem } from "../../platform/file-content";
import { createPreviewHandle } from "../../preview/evaluation";
import * as reactComponentsPropCache from "react";

/** 预览里画板启动后送回的信息。 */
export interface DcBootInfo {
  rootName?: unknown;
  propsMeta?: unknown;
  motion?: unknown;
}

/** useDcProps 的输入：预览引用、当前文件与是否启用。 */
export interface UseDcPropsOptions {
  previewFrameRef: { current: HTMLIFrameElement | null };
  readyGen: number;
  projectPath: string;
  filePath: string;
  enabled: boolean;
  /** 文件被外部改动写回前，用读到的版本与内容更新编辑会话。 */
  onAdopted?(filePath: string, version: unknown, content: string): void;
  /** 写回成功后返回撤销这次回显的函数。 */
  onWritten?(filePath: string, contents: string): (() => void) | undefined;
}

/** 组件属性面板与 Tweaks 共用的对外状态。 */
export interface DcPropsState {
  booted: boolean;
  hasProps: boolean;
  lifecycleCallbacks: {
    onDcBooted(bootInfo: DcBootInfo): void;
  };
  propsMeta: PropMetadataMap;
  motion: unknown;
  /** 把一段动效的编辑写回文件；文件里已没有这段动效时返回 missing。 */
  saveMotionEdit(motionId: string, edit: MotionEdit | null): Promise<"saved" | "missing" | "failed">;
  values: Record<string, unknown>;
  setProp(propName: string, value: unknown): void;
  reset(): void;
  dirty: boolean;
  /** 把当前草稿保存为属性默认值；读写失败时保持原状态并打印错误。 */
  saveAsDefaults(): Promise<void>;
  adoptSavedDefaults(savedValues: Record<string, unknown> | undefined): void;
  saving: boolean;
  isSaving(): boolean;
  currentDefault(propName: string): unknown;
}

interface FileRead {
  content: string;
  version?: unknown;
  isBase64?: boolean;
}

/** 订阅预览里画板启动与属性变化，返回面板与 Tweaks 共用的属性状态。 */
function useDcProps(hookOptions: UseDcPropsOptions): DcPropsState {
  let {
      previewFrameRef: previewFrameRef,
      readyGen: readyGen,
      projectPath: projectPath,
      filePath: filePath,
      enabled: enabled,
    } = hookOptions,
    [propsMeta, setPropsMeta] = reactComponentsPropCache.useState<PropMetadataMap>({}),
    propsMetaRef = reactComponentsPropCache.useRef<PropMetadataMap>(propsMeta);
  propsMetaRef.current = propsMeta;
  let [rootName, setRootName] = reactComponentsPropCache.useState<string | null>(null),
    [bootCount, setBootCount] = reactComponentsPropCache.useState(0),
    [draftValues, setDraftValues] = reactComponentsPropCache.useState<Record<string, unknown>>({}),
    [isSaving, setIsSaving] = reactComponentsPropCache.useState(false),
    // data-props 的 `$motion` 原样：画板启动与文件更新时随 __dc_booted 送来
    [motionDeclaration, setMotionDeclaration] = reactComponentsPropCache.useState<unknown>(null),
    enabledRef = reactComponentsPropCache.useRef(enabled);
  enabledRef.current = enabled;
  let bootCountRef = reactComponentsPropCache.useRef(
    bootCount,
  );
  bootCountRef.current = bootCount;
  let handleDcBooted = reactComponentsPropCache.useCallback(
    (bootInfo: DcBootInfo): void => {
      if (!enabledRef.current) return;
      let normalizedRootName = normalizePropString(
        bootInfo.rootName,
      );
      setRootName(normalizedRootName);
      propsMetaRef.current = normalizedRootName
        ? parsePropsMetadata(bootInfo.propsMeta)
        : {};
      setPropsMeta(propsMetaRef.current);
      setMotionDeclaration(normalizedRootName ? (bootInfo.motion ?? null) : null);
      setBootCount((count: number): number => count + 1);
    },
    [],
  );
  reactComponentsPropCache.useEffect((): (() => void) | undefined => {
    if (!enabled || readyGen === 0) {
      propsMetaRef.current = {};
      setPropsMeta({});
      setMotionDeclaration(null);
      setRootName(null);
      return;
    }
    let previewHandle = createPreviewHandle(previewFrameRef.current);
    if (!previewHandle) return;
    let isCancelled = false,
      bootCountAtStart = bootCountRef.current,
      retryTimer: ReturnType<typeof setTimeout> | null = null,
      pollRegistry = (): void => {
        isCancelled ||
          bootCountRef.current !== bootCountAtStart ||
          previewHandle
            .executeJavaScript(
              "(function(){try{if(!window.__dcRootName)return null;var n=window.__dcRootName();var r=window.__dcRegistry&&window.__dcRegistry[n];if(!r)return null;return JSON.stringify({n:n,p:r.propsMeta||null,m:r.motion||null})}catch(e){return null}})()",
            )
            .then((registryJson: unknown): void => {
              if (isCancelled || bootCountRef.current !== bootCountAtStart) return;
              if (typeof registryJson != "string") {
                retryTimer = setTimeout(pollRegistry, 1e3);
                return;
              }
              let registry = JSON.parse(registryJson) as { n?: unknown; p?: unknown; m?: unknown };
              handleDcBooted({
                rootName: registry.n,
                propsMeta: registry.p,
                motion: registry.m,
              });
            })
            .catch((): void => {
              !isCancelled &&
                bootCountRef.current === bootCountAtStart &&
                (retryTimer = setTimeout(pollRegistry, 1e3));
            });
      };
    retryTimer = setTimeout(pollRegistry, 1500);
    return (): void => {
      isCancelled = true;
      retryTimer !== null && clearTimeout(retryTimer);
    };
  }, [enabled, readyGen, previewFrameRef, handleDcBooted]);
  reactComponentsPropCache.useEffect((): void => {
    setDraftValues({});
    propsMetaRef.current = {};
    setPropsMeta({});
    setMotionDeclaration(null);
    setRootName(null);
    setBootCount(0);
  }, [filePath]);
  let draftValuesRef = reactComponentsPropCache.useRef(
    draftValues,
  );
  draftValuesRef.current = draftValues;
  reactComponentsPropCache.useEffect((): void => {
    if (!enabled || bootCount === 0 || !rootName) return;
    let previewHandle = createPreviewHandle(previewFrameRef.current);
    if (!previewHandle) return;
    let state: Record<string, unknown> = {};
    for (let [propName, meta] of Object.entries(propsMetaRef.current))
      isEditablePropMetadata(meta) &&
        meta.default !== undefined &&
        (state[propName] = meta.default);
    for (let [propName, draftValue] of Object.entries(draftValuesRef.current))
      propName in propsMetaRef.current && (state[propName] = draftValue);
    let propsPayload: string = Object.keys(state).length
      ? JSON.stringify(state)
      : "null";
    previewHandle.executeJavaScriptUnchecked(
      `window.__dcSetProps&&window.__dcSetProps(${JSON.stringify(rootName)},${propsPayload})`,
    );
  }, [enabled, bootCount, rootName, draftValues, previewFrameRef]);
  let locationRef = reactComponentsPropCache.useRef({
    projectPath: projectPath,
    filePath: filePath,
  });
  locationRef.current = {
    projectPath: projectPath,
    filePath: filePath,
  };
  let isSavingRef = reactComponentsPropCache.useRef(false),
    readIsSaving = reactComponentsPropCache.useCallback(
      (): boolean => isSavingRef.current,
      [],
    ),
    readCurrentDefault = reactComponentsPropCache.useCallback(
      (propName: string): unknown => propsMetaRef.current[propName]?.default,
      [],
    ),
    setProp = reactComponentsPropCache.useCallback(
      (propName: string, propValue: unknown): void => {
        let { projectPath: currentProject, filePath: currentFile } =
          locationRef.current;
        currentProject &&
          currentFile &&
          cacheUnsavedComponentProp(
            currentProject,
            currentFile,
            propName,
            propValue,
          );
        setDraftValues((previousDrafts: Record<string, unknown>): Record<string, unknown> => {
          if (propValue === undefined) {
            if (!(propName in previousDrafts)) return previousDrafts;
            let state: Record<string, unknown> = {
              ...previousDrafts,
            };
            delete state[propName];
            return state;
          }
          return {
            ...previousDrafts,
            [propName]: propValue,
          };
        });
      },
      [],
    ),
    resetProps = reactComponentsPropCache.useCallback((): void => {
      let { projectPath: currentProject, filePath: currentFile } =
        locationRef.current;
      currentProject &&
        currentFile &&
        clearUnsavedComponentProps(currentProject, currentFile);
      setDraftValues({});
    }, []),
    hasProps = reactComponentsPropCache.useMemo(
      (): boolean =>
        Object.values(propsMeta).some(isEditablePropMetadata),
      [propsMeta],
    ),
    isDirty = reactComponentsPropCache.useMemo((): boolean => {
      for (let [propName, draftValue] of Object.entries(draftValues))
        if (
          propName in propsMeta &&
          !equalPropValues(propsMeta[propName]?.default, draftValue)
        )
          return true;
      return false;
    }, [draftValues, propsMeta]),
    onAdoptedRef = reactComponentsPropCache.useRef(
      hookOptions.onAdopted,
    );
  onAdoptedRef.current = hookOptions.onAdopted;
  let onWrittenRef = reactComponentsPropCache.useRef(
    hookOptions.onWritten,
  );
  onWrittenRef.current = hookOptions.onWritten;
  let saveAsDefaults = reactComponentsPropCache
      .useCallback(async (): Promise<void> => {
      let { projectPath: currentProject, filePath: currentFile } =
        locationRef.current;
      if (!currentProject || !currentFile) return;
      isSavingRef.current = true;
      setIsSaving(true);
      let undoWriteEcho: (() => void) | undefined;
      try {
        let fullPath = `${currentProject}/${currentFile}`,
          fileRead: FileRead = projectFilesystem.readFileWithVersion
            ? await projectFilesystem.readFileWithVersion(fullPath)
            : {
                content: await projectFilesystem.readFile(fullPath),
                version: undefined,
              },
          content = fileRead.content,
          propsJson = getDcPropsJson(content);
        if (propsJson == null) {
          console.error(
            "[dc-props] could not read data-props from",
            currentFile,
          );
          return;
        }
        let parsedProps: Record<string, unknown>;
        try {
          parsedProps = JSON.parse(propsJson) as Record<string, unknown>;
        } catch {
          console.error(
            "[dc-props] data-props is not valid JSON in",
            currentFile,
          );
          return;
        }
        if (
          parsedProps == null ||
          typeof parsedProps != "object" ||
          Array.isArray(parsedProps)
        ) {
          console.error(
            "[dc-props] data-props is not an object in",
            currentFile,
          );
          return;
        }
        let nextProps: Record<string, unknown> = parsedProps,
          propsMetaSnapshot = propsMetaRef.current,
          state: Record<string, unknown> = {
            ...draftValuesRef.current,
          };
        for (let [propName, draftValue] of Object.entries(state)) {
          if (!(propName in propsMetaSnapshot)) continue;
          let baseMeta = nextProps[propName] ?? propsMetaSnapshot[propName],
            metaRecord: Record<string, unknown> =
              baseMeta && typeof baseMeta == "object" && !Array.isArray(baseMeta)
                ? baseMeta as Record<string, unknown>
                : {};
          nextProps[propName] = {
            ...metaRecord,
            default: draftValue,
          };
        }
        let newContent = setDcPropsJson(
          content,
          JSON.stringify(nextProps),
        );
        if (newContent == null) {
          console.error(
            "[dc-props] could not splice data-props in",
            currentFile,
          );
          return;
        }
        fileRead.version !== undefined &&
          !fileRead.isBase64 &&
          onAdoptedRef.current?.(currentFile, fileRead.version, content);
        undoWriteEcho = onWrittenRef.current?.(currentFile, newContent);
        await projectFilesystem.writeFile(fullPath, newContent);
        undoWriteEcho = undefined;
        markLocalFileChange(currentProject, currentFile);
        let knownDefaults: Record<string, unknown> = {};
        for (let [propName, draftValue] of Object.entries(state))
          propName in propsMetaSnapshot && (knownDefaults[propName] = draftValue);
        adoptComponentPropDefaults(currentProject, currentFile, knownDefaults);
        locationRef.current.projectPath === currentProject &&
          locationRef.current.filePath === currentFile &&
          ((propsMetaRef.current = applyComponentPropDefaults(
            propsMetaRef.current,
            state,
          )),
          setPropsMeta(
            (previousMeta: PropMetadataMap): PropMetadataMap =>
              applyComponentPropDefaults(previousMeta, state),
          ),
          setDraftValues(
            (previousDrafts: Record<string, unknown>): Record<string, unknown> =>
              omitUnchangedProps(previousDrafts, knownDefaults),
          ));
      } catch (error) {
        undoWriteEcho?.();
        console.error("[dc-props] save as defaults failed:", error);
      } finally {
        isSavingRef.current = false;
        setIsSaving(false);
      }
    }, []),
    // 把一段动效的 edited（null = 恢复默认）写回作品文件；返回 saved / missing（文件里已没有这段动效）/ failed
    saveMotionEdit = reactComponentsPropCache.useCallback(
      async (motionId: string, edit: MotionEdit | null): Promise<"saved" | "missing" | "failed"> => {
        let { projectPath: currentProject, filePath: currentFile } =
          locationRef.current;
        if (!currentProject || !currentFile) return "failed";
        let undoWriteEcho: (() => void) | undefined;
        try {
          let fullPath = `${currentProject}/${currentFile}`,
            fileRead: FileRead = projectFilesystem.readFileWithVersion
              ? await projectFilesystem.readFileWithVersion(fullPath)
              : { content: await projectFilesystem.readFile(fullPath), version: undefined },
            content = fileRead.content,
            propsJson = getDcPropsJson(content),
            parsedProps: Record<string, unknown> | null =
              propsJson == null ? null : JSON.parse(propsJson) as Record<string, unknown>;
          if (parsedProps == null || typeof parsedProps != "object" || Array.isArray(parsedProps)) return "failed";
          // 文件里已没有这段动效（Agent 改过）时不写
          let nextMotion = applyMotionEdit(parsedProps.$motion, motionId, edit);
          if (!nextMotion) return "missing";
          let newContent = setDcPropsJson(
            content,
            JSON.stringify({ ...parsedProps, $motion: nextMotion }),
          );
          if (newContent == null) return "failed";
          fileRead.version !== undefined &&
            !fileRead.isBase64 &&
            onAdoptedRef.current?.(currentFile, fileRead.version, content);
          undoWriteEcho = onWrittenRef.current?.(currentFile, newContent);
          await projectFilesystem.writeFile(fullPath, newContent);
          undoWriteEcho = undefined;
          markLocalFileChange(currentProject, currentFile);
          locationRef.current.filePath === currentFile && setMotionDeclaration(nextMotion);
          return "saved";
        } catch (error) {
          undoWriteEcho?.();
          console.error("[dc-props] saving motion failed:", error);
          return "failed";
        }
      },
      [],
    ),
    adoptSavedDefaults = reactComponentsPropCache.useCallback(
      (savedValues: Record<string, unknown>): void => {
        let propsMetaSnapshot = propsMetaRef.current,
          normalizedValues = normalizePropValues(savedValues),
          state: Record<string, unknown> = {};
        for (let [propName, propValue] of Object.entries(normalizedValues))
          Object.hasOwn(propsMetaSnapshot, propName) && (state[propName] = propValue);
        if (Object.keys(state).length === 0) return;
        let { projectPath: currentProject, filePath: currentFile } =
          locationRef.current;
        currentProject &&
          currentFile &&
          adoptComponentPropDefaults(currentProject, currentFile, state);
        propsMetaRef.current = applyComponentPropDefaults(
          propsMetaRef.current,
          state,
        );
        setPropsMeta(
          (previousMeta: PropMetadataMap): PropMetadataMap =>
            applyComponentPropDefaults(previousMeta, state),
        );
        setDraftValues(
          (previousDrafts: Record<string, unknown>): Record<string, unknown> =>
            omitUnchangedProps(previousDrafts, state),
        );
      },
      [],
    );
  return enabled
    ? {
        booted: bootCount > 0,
        hasProps: hasProps,
        lifecycleCallbacks: {
          onDcBooted: handleDcBooted,
        },
        propsMeta: propsMeta,
        motion: motionDeclaration,
        saveMotionEdit: saveMotionEdit,
        values: draftValues,
        setProp: setProp,
        reset: resetProps,
        dirty: isDirty,
        saveAsDefaults: saveAsDefaults,
        adoptSavedDefaults: adoptSavedDefaults,
        saving: isSaving,
        isSaving: readIsSaving,
        currentDefault: readCurrentDefault,
      }
    : emptyDcPropsState;
}
export {
  useDcProps,
};
