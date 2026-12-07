import { useUiLocale } from '../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type { ReactElement } from "react";
import { CanvasWorkingLabelAnimationLabel, ClaudeWorkingLabel } from "./working-label-animation";
import { Button } from "@minedesign/cds/button/button";
import { initializeCdsIndex } from "@minedesign/cds/index";
import { PeerBadge } from "../collaboration/peer-badge";
import { load_react_jsx_runtime } from "../dependencies";
import { toModuleNamespace } from "../module-helpers";
import { useClaudeActivity } from "../platform/claude-activity";
import { useHostDrawsClaudeTips } from "../platform/frame-host-bridge";

const designCreationTips: Array<() => string> = [
  () => "Double-click text to edit it.",

  () => uiMessage("canvas.creationPrompt.commentOnAnyPartAnd"),
  () => uiMessage("canvas.creationPrompt.invitePeopleToViewComment"),
  () => uiMessage("canvas.creationPrompt.useInACommentTo"),
  () => uiMessage("canvas.creationPrompt.dragInAPictureFrom"),
  () => uiMessage("canvas.creationPrompt.everyEditSavesAutomatically"),
  () => uiMessage("canvas.creationPrompt.peopleYouShareWithSee"),
  () => uiMessage("canvas.creationPrompt.dragAnArtboardByIts"),
  () => uiMessage("canvas.creationPrompt.selectAnyElementToComment"),
];
var jsx_xu: typeof import("react/jsx-runtime");
var AddArtboardPromptButton: (onAddClick?: () => void, isTucked?: boolean) => ReactElement;
var CreationWorkingAnnouncement: () => ReactElement;
function designCreationTipIndex(elapsedMs: number): number {
  return elapsedMs < 3e3
    ? -1
    : Math.floor((elapsedMs - 3e3) / 5e3) % designCreationTips.length;
}
function timeUntilNextDesignCreationTip(elapsedMs: number): number {
  return elapsedMs < 3e3 ? 3e3 - elapsedMs : 5e3 - ((elapsedMs - 3e3) % 5e3);
}
interface EmptyCanvasPromptProps {
  sentence: string;
  onAdd: () => void;
}
function EmptyCanvasPrompt({
  sentence: sentence,
  onAdd: onAdd,
}: EmptyCanvasPromptProps): ReactElement {
  useUiLocale();
  return (
    <jsx_xu.Fragment>
      <p className={"m-0 text-[13px] text-secondary"}>{sentence}</p>
      {AddArtboardPromptButton(onAdd)}
    </jsx_xu.Fragment>
  );
}
interface BusyCanvasPromptProps {
  prompt: boolean;
  tucked?: boolean;
  sentence: string;
  busy: boolean;
  onAdd: () => void;
}
function BusyCanvasPrompt({
  prompt: prompt,
  tucked = false,
  sentence: sentence,
  busy: busy,
  onAdd: onAdd,
}: BusyCanvasPromptProps): ReactElement {
  useUiLocale();
  let value: boolean = useClaudeActivity() === "working";
  return (
    <ClaudeWorkingLabel
      working={value}
      busy={busy}
      tint={"violet"}
      idle={
        <p
          className={
            "m-0 text-[13px] text-secondary" + (prompt ? "" : " invisible")
          }
          aria-hidden={prompt ? undefined : true}
        >
          {sentence}
        </p>
      }
      action={prompt ? AddArtboardPromptButton(onAdd, tucked) : null}
    />
  );
}
interface DesignCreationPromptProps {
  tip: number;
  card?: boolean;
  prompt: boolean;
  tucked?: boolean;
  sentence: string;
  busy: boolean;
  onAdd: () => void;
}
function DesignCreationPrompt({
  tip: tip,
  card = false,
  prompt: prompt,
  tucked = false,
  sentence: sentence,
  busy: busy,
  onAdd: onAdd,
}: DesignCreationPromptProps): ReactElement {
  useUiLocale();
  let value: boolean = useHostDrawsClaudeTips(),
    peerBadge = (
      <PeerBadge
        tint={"violet"}
        label={
          value ? ({
                kind: "name",
                // MineDesign: user-facing copy calls the agent "the agent", not Claude.
                text: "Agent",
              }) : ({
                kind: "words",
                text:
                  tip < 0
                    ? CanvasWorkingLabelAnimationLabel()
                    : designCreationTips[tip]?.(),
                index: tip,
                shimmer: true,
                outMs: 80,
                inMs: 120,
              })
        }
      />
    );
  return card ? (
    <div
      data-testid={"dc-creation-tips"}
      className={"flex flex-col items-center gap-3"}
    >
      <div className={"relative"} aria-busy={busy ? true : undefined}>
        <div
          aria-hidden={"true"}
          className={"dc-creation-card aspect-[20/1]"}
        />
        <div
          aria-hidden={"true"}
          data-testid={"dc-creation-card"}
          className={"dc-creation-card aspect-[4/3] mc-claude-box"}
        />
        <div
          aria-hidden={"true"}
          className={
            "absolute inset-x-0 bottom-0 flex aspect-[4/3] items-center justify-center pb-12"
          }
        >
          {peerBadge}
        </div>
      </div>
      {prompt ? (AddArtboardPromptButton(onAdd, true)) : (null)}
      <span className={"sr-only"}>
        {CanvasWorkingLabelAnimationLabel()}
      </span>
    </div>
  ) : (
    <div
      data-testid={"dc-creation-tips"}
      className={"flex flex-col items-center gap-3"}
    >
      <div className={"relative"} aria-busy={busy ? true : undefined}>
        <p
          className={"invisible m-0 text-[13px] text-secondary"}
          aria-hidden={"true"}
        >
          {sentence}
        </p>
        <div
          className={
            "absolute inset-x-0 -bottom-3 flex items-center justify-center"
          }
          style={{
            height: "max(100% + 68px, 156px)",
          }}
          aria-hidden={"true"}
        >
          {peerBadge}
        </div>
      </div>
      {prompt ? (AddArtboardPromptButton(onAdd, tucked)) : (null)}
      <span className={"sr-only"}>
        {CanvasWorkingLabelAnimationLabel()}
      </span>
    </div>
  );
}
export {
  AddArtboardPromptButton,
  BusyCanvasPrompt,
  CreationWorkingAnnouncement,
  DesignCreationPrompt,
  designCreationTipIndex,
  designCreationTips,
  EmptyCanvasPrompt,
  jsx_xu,
  timeUntilNextDesignCreationTip,
};
export function installCanvasCreationPrompt(): () => void {
  return () => {
    initializeCdsIndex();
    jsx_xu = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    AddArtboardPromptButton = (
      onAddClick?: () => void,
      isTucked: boolean = false,
    ): ReactElement => (
      <span
        data-tucked={isTucked || undefined}
        className={
          isTucked ? "sr-only has-[:focus-visible]:not-sr-only" : "contents"
        }
      >
        <Button
          variant={"secondary"}
          className={"pointer-events-auto"}
          data-testid={"dc-empty-page-add"}
          onClick={onAddClick}
        >
          {uiMessage("canvas.creationPrompt.addAnArtboard")}
        </Button>
      </span>
    );
    CreationWorkingAnnouncement = (): ReactElement => (
      <span className={"sr-only"} data-testid={"dc-creation-working"}>
        {CanvasWorkingLabelAnimationLabel()}
      </span>
    );
  };
}
