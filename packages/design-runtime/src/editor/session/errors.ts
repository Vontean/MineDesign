import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../../runtime-types";

const SessionBusyError = class extends Error {
  declare name: Dynamic;
  constructor() {
    super(uiMessage("inspector.errors.anOpenDialogOwnsThe"));
    this.name = "SessionBusyError";
  }
};
const UnsettledEditsError = class extends Error {
  declare name: Dynamic;
  constructor() {
    super(uiMessage("inspector.errors.someEditsCouldNotBe"));
    this.name = "SettleIncompleteError";
  }
};
export {
  SessionBusyError,
  UnsettledEditsError,
};
