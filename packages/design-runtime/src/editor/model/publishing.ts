/** Restored application module; prepare first, initialize in original order. */
import { parseDcHtmlDocument, replaceDcTemplate } from "../html/dc-document";
import { getDcPropsJson, setDcScript } from "../html/dc-props";
import { getPendingPropKeys, getSavedPendingProps } from "./pending-props";
import type {
  EditorModelEntry,
  ModelFileClient,
  ModelPublishResult,
  ModelWriteCallOptions,
  ParsedDcDocument,
  VersionedFile,
} from "../../contracts/editor-model";

/** 元素标签到描述文字的映射。 */
const ModelPublishingH1H2H3Config: Record<string, string> = {
  h1: "a heading",
  h2: "a heading",
  h3: "a heading",
  h4: "a heading",
  h5: "a heading",
  h6: "a heading",
  p: "a paragraph",
  a: "a link",
  button: "a button",
  img: "an image",
  li: "a list item",
  label: "a label",
  td: "a table cell",
  th: "a table cell",
  span: "a piece of text",
  div: "a block",
  section: "a section",
};
const ModelPublishingHandler = (tagName: string): string =>
  Object.hasOwn(ModelPublishingH1H2H3Config, tagName.toLowerCase())
    ? ModelPublishingH1H2H3Config[tagName.toLowerCase()]
    : "an element";
async function publishModelChanges(
  doc: EditorModelEntry,
  projectRoot: string,
  fileClient: ModelFileClient,
  templateOverride: string | undefined,
  callOptions: ModelWriteCallOptions,
): Promise<ModelPublishResult> {
  let src = doc.src,
    originalTemplate = doc.originalTemplate,
    baseVersion = doc.baseVersion,
    // 调用方总是传入序列化后的模板。
    currentTemplate = templateOverride!,
    pendingScript =
      callOptions && "pendingScriptAtCall" in callOptions
        ? callOptions.pendingScriptAtCall
        : doc.pendingScript,
    pendingScriptBase =
      callOptions && "pendingScriptBaseAtCall" in callOptions
        ? callOptions.pendingScriptBaseAtCall
        : doc.pendingScriptBase,
    pendingProps =
      callOptions && "pendingPropsAtCall" in callOptions
        ? callOptions.pendingPropsAtCall
        : doc.pendingProps,
    pendingPropsBase =
      callOptions && "pendingPropsBaseAtCall" in callOptions
        ? callOptions.pendingPropsBaseAtCall
        : doc.pendingPropsBase,
    buildNextSource = (sourceText: string, parsedSource: ParsedDcDocument): string => {
      let rewrittenSource: string = replaceDcTemplate(
        sourceText,
        parsedSource,
        currentTemplate,
      );
      if (pendingScript !== undefined) {
        let parsedNextSource: ParsedDcDocument | null = parseDcHtmlDocument(rewrittenSource);
        parsedNextSource &&
          (rewrittenSource = setDcScript(rewrittenSource, parsedNextSource, pendingScript));
      }
      if (pendingProps !== undefined) {
        let nextSourceWithProps = getPendingPropKeys(
          rewrittenSource,
          pendingProps,
        );
        if (nextSourceWithProps == null)
          throw new Error(
            "data-props became unspliceable; prop edit kept pending",
          );
        rewrittenSource = nextSourceWithProps;
      }
      return rewrittenSource;
    };
  !callOptions?.hasQueuedSuccessor &&
    (templateOverride === undefined || doc.model.serialize() === currentTemplate) &&
    doc.pendingScript === pendingScript &&
    doc.pendingProps === pendingProps &&
    (doc.dirty = false);
  let parsedCurrentSource: ParsedDcDocument | null = parseDcHtmlDocument(src);
  if (!parsedCurrentSource) {
    doc.dirty = true;
    return {
      kind: "failed",
      error: new Error("dc source is not parseable; edit kept pending"),
    };
  }
  if (
    pendingProps !== undefined &&
    getPendingPropKeys(src, pendingProps) == null
  ) {
    doc.dirty = true;
    return {
      kind: "failed",
      error: new Error(
        "data-props is not spliceable; prop edit kept pending",
      ),
    };
  }
  let settlePendingScript = (): void => {
      pendingScript !== undefined &&
        (doc.pendingScript === pendingScript
          ? ((doc.pendingScript = undefined),
            (doc.pendingScriptBase = undefined))
          : (doc.pendingScriptBase = pendingScript));
    },
    settlePendingProps = (savedSource: string): void => {
      pendingProps !== undefined &&
        (doc.pendingProps === pendingProps
          ? ((doc.pendingProps = undefined),
            (doc.pendingPropsBase = undefined))
          : doc.pendingProps === undefined
            ? (doc.pendingPropsBase = undefined)
            : (doc.pendingPropsBase =
                getDcPropsJson(savedSource) ??
                doc.pendingPropsBase));
    },
    nextSource = buildNextSource(src, parsedCurrentSource),
    needsMirrorWrite =
      nextSource === src &&
      callOptions.diskIsMirror === true &&
      callOptions.mirrored !== nextSource;
  if (nextSource === src && !needsMirrorWrite) {
    settlePendingScript();
    settlePendingProps(src);
    let unchangedSettledProps = getSavedPendingProps(src, pendingProps);
    doc.originalTemplate = currentTemplate;
    return unchangedSettledProps !== undefined
      ? {
          kind: "noop",
          settledProps: unchangedSettledProps,
        }
      : {
          kind: "noop",
        };
  }
  let filePath = `${projectRoot}/${doc.path}`,
    wasRebased = false,
    localBaseline =
      baseVersion !== undefined
        ? {
            occToken: baseVersion,
          }
        : undefined,
    baseline: { occToken: bigint; content?: string } | undefined =
      localBaseline !== undefined
        ? callOptions?.baselineAtCall?.occToken === localBaseline.occToken
          ? callOptions.baselineAtCall
          : localBaseline
        : callOptions?.baselineAtCall,
    readVersion: bigint | undefined;
  if (fileClient.readWithVersion && !needsMirrorWrite) {
    let diskFile: VersionedFile | null = null;
    try {
      diskFile = await fileClient.readWithVersion(filePath);
    } catch {}
    try {
      if (
        diskFile &&
        !diskFile.isBase64 &&
        diskFile.content &&
        diskFile.content !== callOptions.mirrored
      ) {
        let diskDocument: ParsedDcDocument | null = parseDcHtmlDocument(
          diskFile.content,
        );
        if (
          diskDocument &&
          diskDocument.template === originalTemplate &&
          (pendingScript === undefined || diskDocument.js === pendingScriptBase) &&
          (pendingProps === undefined ||
            getDcPropsJson(diskFile.content) === pendingPropsBase) &&
          (diskFile.version !== undefined &&
            ((baseline = {
              occToken: diskFile.version,
              content: diskFile.content,
            }),
            (readVersion = diskFile.version),
            (doc.baseVersion === undefined ||
              diskFile.version > doc.baseVersion) &&
              (doc.baseVersion = diskFile.version)),
          diskFile.content !== src &&
            ((doc.src = diskFile.content),
            (nextSource = buildNextSource(diskFile.content, diskDocument)),
            (wasRebased = true),
            nextSource === diskFile.content))
        ) {
          settlePendingScript();
          settlePendingProps(diskFile.content);
          let diskSettledProps = getSavedPendingProps(
            diskFile.content,
            pendingProps,
          );
          return diskSettledProps !== undefined
            ? {
                kind: "noop",
                version: diskFile.version,
                settledProps: diskSettledProps,
              }
            : {
                kind: "noop",
                version: diskFile.version,
              };
        }
      }
    } catch (readError) {
      doc.dirty = true;
      return {
        kind: "failed",
        error: readError,
        version: readVersion,
      };
    }
  }
  let writeVersion: bigint | undefined;
  try {
    writeVersion = (
      await fileClient.write(
        filePath,
        nextSource,
        baseline
          ? {
              baseline: baseline,
            }
          : undefined,
      )
    )?.version;
  } catch (writeError) {
    doc.dirty = true;
    return {
      kind: "failed",
      error: writeError,
      version: readVersion,
    };
  }
  doc.src = nextSource;
  settlePendingScript();
  settlePendingProps(nextSource);
  let settledProps = getSavedPendingProps(nextSource, pendingProps);
  doc.originalTemplate = currentTemplate;
  doc.carriedEditCount = 0;
  {
    let latestVersion = writeVersion ?? readVersion;
    latestVersion !== undefined &&
      (doc.baseVersion === undefined || latestVersion > doc.baseVersion) &&
      (doc.baseVersion = latestVersion);
  }
  let savedVersion = writeVersion ?? readVersion;
  try {
    let savedSource = await fileClient.read(filePath);
    if (savedSource !== nextSource) {
      doc.src = savedSource;
      let savedSettledProps = getSavedPendingProps(
        savedSource,
        pendingProps,
      );
      return wasRebased
        ? {
            kind: "saved-adopted",
            saved: savedSource,
            rebased: true,
            version: savedVersion,
            ...(savedSettledProps !== undefined
              ? {
                  settledProps: savedSettledProps,
                }
              : {}),
          }
        : {
            kind: "saved-adopted",
            saved: savedSource,
            version: savedVersion,
            ...(savedSettledProps !== undefined
              ? {
                  settledProps: savedSettledProps,
                }
              : {}),
          };
    }
  } catch (adoptReadError) {
    console.warn("[dc-editor] post-save adopt read failed:", adoptReadError);
  }
  return wasRebased
    ? {
        kind: "saved",
        rebased: true,
        version: savedVersion,
        ...(settledProps !== undefined
          ? {
              settledProps: settledProps,
            }
          : {}),
      }
    : {
        kind: "saved",
        version: savedVersion,
        ...(settledProps !== undefined
          ? {
              settledProps: settledProps,
            }
          : {}),
      };
}
export {
  ModelPublishingH1H2H3Config,
  ModelPublishingHandler,
  publishModelChanges,
};
