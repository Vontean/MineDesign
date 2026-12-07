/** Restored application module; prepare first, initialize in original order. */
import type { DcEditorModelInstance } from "./dc-editor-model";
import { modelSelectionIdentityGuard, relocateModelElementIds } from "./selection-relocation";

/** 采纳外部模型后要交给宿主的选区跟随函数。 */
interface PendingSelectionArm {
  drop(): void;
  arm(
    notify: ((ready: () => boolean) => void) | undefined,
    stillValid: (model: DcEditorModelInstance) => boolean,
  ): void;
}

/** 画布发起的一次模型采纳。 */
interface ModelAdoption {
  adopt(): void;
  own(): DcEditorModelInstance | undefined;
  prev: DcEditorModelInstance;
  heldElsewhere(): boolean;
  pending: PendingSelectionArm;
  tellHost(
    relocate: ((ids: number[]) => (number | null)[]) | null,
    arm: ((ids: number[], armOptions?: (ready: () => boolean) => void) => void) | null,
  ): void;
  log(message: string, details: unknown): void;
}

function adoptModelAndRelocateSelection(adoption: ModelAdoption) {
  let relocateSelection: ((ids: number[]) => (number | null)[]) | null = null,
    ownedModel: DcEditorModelInstance | undefined;
  try {
    adoption.adopt();
    ownedModel = adoption.own();
    if (ownedModel === undefined || ownedModel === adoption.prev) return;
    let prev = adoption.prev,
      ownedModelSnapshot = ownedModel;
    prev &&
      (relocateSelection = (ids: number[]) =>
        relocateModelElementIds(prev, ownedModelSnapshot, ids));
  } catch (relocationError) {
    adoption.log("the selection could not be followed and is dropped", relocationError);
  }
  try {
    adoption.pending.drop();
    let ownedModelSnapshot = ownedModel;
    adoption.tellHost(
      relocateSelection,
      !ownedModelSnapshot || adoption.heldElsewhere()
        ? null
        : (ids: number[], armOptions?: (ready: () => boolean) => void) =>
            adoption.pending.arm(
              armOptions,
              modelSelectionIdentityGuard(ownedModelSnapshot, ids),
            ),
    );
  } catch (hostError) {
    adoption.log("the host could not correct its selection", hostError);
  }
}
export {
  adoptModelAndRelocateSelection,
};
