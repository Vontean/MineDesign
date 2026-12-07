import { useUiLocale } from '../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type { CSSProperties, RefObject } from "react";
import { recordDesignEditActivity } from "./compilation-cache";
import { joinClassNames } from "../editor/chrome/overlay-state";
import { vectorToolStateReact as React } from "../editor/vector/tool-state";
/** 交互层把 dragGhost.ghost 暂存为 unknown，实际是 DragGhost（见 design-canvas/drag-ghost）。 */
interface PlacementGhostProps {
  srcdoc?: string;
  boot?: { doc: string; parts: Record<string, Blob>; urls: Record<string, string> } | null;
}
interface PlacementGhostFrameProps {
  ghost: PlacementGhostProps;
  style: CSSProperties;
}
function PlacementGhostFrame({
  ghost: ghost,
  style: style,
}: PlacementGhostFrameProps) {
  useUiLocale();
  let iframeRef: RefObject<HTMLIFrameElement | null> = (0, React.useRef)(null),
    hasBootedRef: RefObject<boolean> = (0, React.useRef)(false),
    [isBooted, setIsBooted] = (0, React.useState)(
      false,
    );
  (0, React.useEffect)(() => {
    let handleMessage: (messageEvent: MessageEvent<{ type?: unknown } | null>) => void = (messageEvent: MessageEvent<{ type?: unknown } | null>): void => {
      let messageData = messageEvent.data;
      messageEvent.source !== null &&
        messageEvent.source === iframeRef.current?.contentWindow &&
        messageData &&
        typeof messageData == "object" &&
        messageData.type === "__dc_booted" &&
        setIsBooted(true);
    };
    window.addEventListener("message", handleMessage);
    return (): void =>
      window.removeEventListener("message", handleMessage);
  }, []);
  (0, React.useLayoutEffect)(
    () => recordDesignEditActivity,
    [],
  );
  return (
    <iframe
      ref={iframeRef}
      title={uiMessage("canvas.placementGhost.dragPreview")}
      aria-hidden={true}
      tabIndex={-1}
      sandbox={"allow-scripts allow-same-origin"}
      srcDoc={ghost.srcdoc}
      onLoad={(): void => {
        ghost.boot &&
          !hasBootedRef.current &&
          ((hasBootedRef.current = true),
          iframeRef.current?.contentWindow?.postMessage(
            {
              __dc_doc: 1,
              doc: ghost.boot.doc,
              parts: ghost.boot.parts,
              urls: ghost.boot.urls,
            },
            "*",
          ));
      }}
      className={joinClassNames(
        "pointer-events-none absolute left-0 top-0 border-0 transition-opacity duration-100",
        isBooted ? "opacity-80" : "opacity-0",
      )}
      style={style}
    />
  );
}
export {
  PlacementGhostFrame,
};
