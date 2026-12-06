import type { OverlayActions, PublicOverlayActions } from "@minedesign/cds/contracts/ui";
import * as reactOverlaysImperativeHandle from "react";

/** 保留空初始化供旧调用方使用。 */
export function initializeOverlaysImperativeHandle(): void {}

export function useOverlayImperativeHandle(
  actionsRef: React.RefObject<OverlayActions | null>,
  publicRef?: React.Ref<PublicOverlayActions>,
): void {
  (0, reactOverlaysImperativeHandle.useImperativeHandle)(
    publicRef,
    () => ({
      close: () => actionsRef.current?.close?.(),
      unmount: () => actionsRef.current?.unmount(),
    }),
    [actionsRef],
  );
}

export { reactOverlaysImperativeHandle };
