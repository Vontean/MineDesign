import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import type { Dispatch, SetStateAction } from "react";
import { TextInput } from "@minedesign/cds/components/text-input";
import { reactKeyboardEditActions } from "../keyboard/edit-actions";

const OutlineRenameLimit: number = 3e3;
function OutlineRenameInput({
  label: label,
  onDone: onDone,
}: {
  label: string;
  onDone: (newName?: string | null, shouldRefocus?: boolean) => void;
}): React.ReactElement {
  useUiLocale();
  let [value, setValue]: [string, Dispatch<SetStateAction<string>>] = (0,
    reactKeyboardEditActions.useState)(label),
    hasFinishedRef: { current: boolean } = (0, reactKeyboardEditActions.useRef)(false),
    callback = (
      committedLabel?: string | null,
      shouldRefocus: boolean = false,
    ): void => {
      hasFinishedRef.current || ((hasFinishedRef.current = true), onDone(committedLabel, shouldRefocus));
    };
  (0, reactKeyboardEditActions.useEffect)(
    (): (() => void) => (): void => callback(null),
    [],
  );
  return (
    <TextInput
      size={"sm"}
      fullWidth={false}
      className={"min-w-0 flex-1"}
      aria-label={uiMessage("inspector.rename.artboardName")}
      autoFocus={true}
      value={value}
      onChange={(event: React.ChangeEvent<HTMLInputElement>): void => setValue(event.target.value)}
      onClick={(event: React.MouseEvent<HTMLInputElement>): void => event.stopPropagation()}
      onDoubleClick={(event: React.MouseEvent<HTMLInputElement>): void => event.stopPropagation()}
      onPointerDown={(event: React.PointerEvent<HTMLInputElement>): void => event.stopPropagation()}
      onContextMenu={(event: React.MouseEvent<HTMLInputElement>): void => event.stopPropagation()}
      onFocus={(event: React.FocusEvent<HTMLInputElement>): void => event.currentTarget.select()}
      onBlur={(): void => callback(value.trim() || null)}
      onKeyDown={(event: React.KeyboardEvent<HTMLInputElement>): void => {
        event.key === "Enter"
          ? callback(value.trim() || null, true)
          : event.key === "Escape" && callback(null, true);
        event.stopPropagation();
      }}
    />
  );
}
function consumeOutlineRefocus(refocusState: { refocusAt: number }): boolean {
  let value =
    refocusState.refocusAt !== 0 &&
    Date.now() - refocusState.refocusAt <= OutlineRenameLimit;
  refocusState.refocusAt = 0;
  return value;
}
export {
  consumeOutlineRefocus,
  OutlineRenameInput,
  OutlineRenameLimit,
};
